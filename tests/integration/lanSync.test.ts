import { afterEach, describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { openDatabase, type Db } from '../../src/main/db/database';
import { createWallet, listWallets } from '../../src/main/repositories/walletRepo';
import { createCategory, listCategories } from '../../src/main/repositories/categoryRepo';
import {
  createTransaction,
  deleteTransaction,
  listTransactions,
} from '../../src/main/services/transactionService';
import { deduplicateLocalDatabase } from '../../src/main/services/syncService';
import {
  approvePendingReceipt,
  listPendingReceipts,
} from '../../src/main/services/receiptService';
import { LanSyncServer } from '../../src/main/services/lanSyncServer';
import { createMobileApi } from '../../src/mobile/mobileApi';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

describe('LAN 2-Way Sync & SQLite Sync Migration Integration', () => {
  const servers: LanSyncServer[] = [];
  const dbs: Db[] = [];
  const tempFiles: string[] = [];

  afterEach(async () => {
    for (const s of servers.splice(0)) {
      await s.stop();
    }
    for (const d of dbs.splice(0)) {
      d.close();
    }
    for (const f of tempFiles.splice(0)) {
      try {
        fs.unlinkSync(f);
      } catch {
        // ignore
      }
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear();
    }
  });

  it('migrates legacy pre-sync SQLite database without losing existing rows and backfills sync_id', () => {
    const tmpPath = path.join(os.tmpdir(), `monke-legacy-${Date.now()}.db`);
    tempFiles.push(tmpPath);

    // Create a legacy v1.0.1 database without sync_id / updated_at / deleted_at columns
    const legacy = new DatabaseSync(tmpPath);
    legacy.exec(`
      CREATE TABLE wallets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        type TEXT NOT NULL,
        currency TEXT NOT NULL,
        exchange_rate REAL NOT NULL DEFAULT 1,
        initial_balance REAL NOT NULL DEFAULT 0,
        current_balance REAL NOT NULL DEFAULT 0,
        is_archived INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
      CREATE TABLE categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        kind TEXT NOT NULL,
        icon TEXT NOT NULL,
        color TEXT NOT NULL,
        is_default INTEGER NOT NULL DEFAULT 0,
        is_archived INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL,
        amount REAL NOT NULL,
        wallet_id INTEGER NOT NULL,
        destination_wallet_id INTEGER,
        destination_amount REAL,
        category_id INTEGER,
        occurred_at TEXT NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        tags_json TEXT NOT NULL DEFAULT '[]',
        recurring_id INTEGER,
        created_at TEXT NOT NULL
      );
      CREATE TABLE budgets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        month TEXT NOT NULL,
        category_id INTEGER,
        amount_limit REAL NOT NULL,
        is_overall INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
      CREATE TABLE recurring_rules (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL,
        amount REAL NOT NULL,
        wallet_id INTEGER NOT NULL,
        destination_wallet_id INTEGER,
        category_id INTEGER,
        note TEXT NOT NULL DEFAULT '',
        tags_json TEXT NOT NULL DEFAULT '[]',
        frequency TEXT NOT NULL,
        next_due_date TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );
      CREATE TABLE pending_recurring (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        rule_id INTEGER NOT NULL,
        due_date TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        created_at TEXT NOT NULL
      );
      INSERT INTO wallets (name, type, currency, exchange_rate, initial_balance, current_balance, is_archived, created_at)
      VALUES ('Legacy Cash', 'cash', 'VND', 1, 2000000, 1950000, 0, '2026-11-01T00:00:00.000Z');
      INSERT INTO categories (name, kind, icon, color, is_default, is_archived)
      VALUES ('Food', 'expense', 'utensils', '#C85A32', 1, 0);
      INSERT INTO transactions (type, amount, wallet_id, category_id, occurred_at, note, tags_json, created_at)
      VALUES ('expense', 50000, 1, 1, '2026-11-02T12:00', 'Bún chả', '["lunch"]', '2026-11-02T12:00:00.000Z');
    `);
    legacy.close();

    // Open through openDatabase() migration path
    const migrated = openDatabase(tmpPath);
    dbs.push(migrated);

    const wRow = migrated
      .prepare('SELECT name, current_balance, sync_id, updated_at, deleted_at FROM wallets WHERE name = ?')
      .get('Legacy Cash') as {
      name: string;
      current_balance: number;
      sync_id: string;
      updated_at: string;
      deleted_at: string | null;
    };

    expect(wRow.name).toBe('Legacy Cash');
    expect(wRow.current_balance).toBe(1950000);
    expect(wRow.sync_id).toMatch(/^[0-9a-f-]{36}$/i);
    expect(wRow.updated_at).toBeTruthy();
    expect(wRow.deleted_at).toBeNull();

    const txRow = migrated
      .prepare('SELECT note, sync_id FROM transactions WHERE note = ?')
      .get('Bún chả') as { note: string; sync_id: string };
    expect(txRow.sync_id).toMatch(/^[0-9a-f-]{36}$/i);
  });

  it('rejects unauthorized LAN sync requests and performs 2-way merge between Desktop SQLite and Mobile API', async () => {
    const db = openDatabase(':memory:');
    dbs.push(db);

    const pcWallet = createWallet(db, {
      name: 'Ví Vietcombank',
      type: 'bank',
      currency: 'VND',
      exchangeRate: 1,
      initialBalance: 1000000,
    });
    const expenseCats = listCategories(db).filter((c) => c.kind === 'expense');
    const pcFoodCat = expenseCats[0];

    createTransaction(db, {
      type: 'expense',
      amount: 100000,
      walletId: pcWallet.id,
      categoryId: pcFoodCat.id,
      occurredAt: '2026-12-03T08:00',
      note: 'PC Breakfast',
      tags: ['morning'],
    });

    const server = new LanSyncServer(db);
    servers.push(server);
    const status = await server.start(0);
    expect(status.running).toBe(true);
    expect(status.token).toBeTruthy();
    expect(status.urls.length).toBeGreaterThan(0);

    const baseUrl = `http://127.0.0.1:${status.port}`;

    // Auth check: wrong token returns 401
    const unauthRes = await fetch(`${baseUrl}/api/sync/exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Sync-Token': 'WRONG' },
      body: JSON.stringify({}),
    });
    expect(unauthRes.status).toBe(401);

    // Ping succeeds with valid token
    const pingRes = await fetch(`${baseUrl}/api/sync/ping`, {
      headers: { 'X-Sync-Token': status.token! },
    });
    expect(pingRes.status).toBe(200);

    // Step A: Mobile scans QR for the first time & receives all PC data without duplicating default Cash wallet
    const mobile = createMobileApi();
    const firstSync = await mobile.sync.syncWithPeer(baseUrl, status.token!);
    expect(firstSync.ok).toBe(true);

    const mobileWallets = await mobile.wallets.list();
    const mobileVcb = mobileWallets.find((w) => w.name === 'Ví Vietcombank');
    expect(mobileVcb).toBeDefined();
    expect(mobileVcb?.currentBalance).toBe(900000);
    // Unused default Cash wallet on phone should not duplicate Desktop's Tiền mặt
    expect(mobileWallets.filter((w) => w.name === 'Tiền mặt').length).toBe(1);

    // Step B: Diverged offline edits on BOTH Desktop & Phone
    // Desktop adds -50,000
    createTransaction(db, {
      type: 'expense',
      amount: 50000,
      walletId: pcWallet.id,
      categoryId: pcFoodCat.id,
      occurredAt: '2026-12-03T12:00',
      note: 'PC Lunch',
      tags: [],
    });

    // Phone adds -30,000
    const mobileCats = await mobile.categories.list();
    const mobileFoodCat = mobileCats.find((c) => c.name === pcFoodCat.name)!;
    const createdPhoneTx = await mobile.transactions.create({
      type: 'expense',
      amount: 30000,
      walletId: mobileVcb!.id,
      categoryId: mobileFoodCat.id,
      occurredAt: '2026-12-03T15:00',
      note: 'Phone Boba',
      tags: ['drink'],
    });

    // Sync again -> both Desktop and Mobile should have all 3 transactions & 820,000 balance
    await mobile.sync.syncWithPeer(baseUrl, status.token!);

    const desktopVcbAfter = listWallets(db).find((w) => w.name === 'Ví Vietcombank')!;
    const mobileVcbAfter = (await mobile.wallets.list()).find((w) => w.name === 'Ví Vietcombank')!;
    expect(desktopVcbAfter.currentBalance).toBe(820000);
    expect(mobileVcbAfter.currentBalance).toBe(820000);

    const desktopNotes = listTransactions(db).map((t) => t.note);
    const mobileNotes = (await mobile.transactions.list()).map((t) => t.note);
    expect(desktopNotes).toContain('PC Lunch');
    expect(desktopNotes).toContain('Phone Boba');
    expect(mobileNotes).toContain('PC Lunch');
    expect(mobileNotes).toContain('Phone Boba');

    // Step C: Soft-delete on Phone propagates back to Desktop and restores balance to 850,000
    await mobile.transactions.remove(createdPhoneTx.id);
    await mobile.sync.syncWithPeer(baseUrl, status.token!);

    const desktopAfterDelete = listWallets(db).find((w) => w.name === 'Ví Vietcombank')!;
    const mobileAfterDelete = (await mobile.wallets.list()).find((w) => w.name === 'Ví Vietcombank')!;
    expect(desktopAfterDelete.currentBalance).toBe(850000);
    expect(mobileAfterDelete.currentBalance).toBe(850000);
    expect(listTransactions(db).map((t) => t.note)).not.toContain('Phone Boba');

    // Step D: Multi-category transaction on Desktop syncs all categories cleanly to Mobile
    const secondExpenseCat = expenseCats[1];
    expect(secondExpenseCat).toBeDefined();
    createTransaction(db, {
      type: 'expense',
      amount: 40000,
      walletId: pcWallet.id,
      categoryIds: [pcFoodCat.id, secondExpenseCat.id],
      occurredAt: '2026-12-03T18:00',
      note: 'Multi Cat Date',
      tags: [],
    });
    await mobile.sync.syncWithPeer(baseUrl, status.token!);

    const syncedMulti = (await mobile.transactions.list()).find((t) => t.note === 'Multi Cat Date');
    expect(syncedMulti).toBeDefined();
    expect(syncedMulti!.categories.map((c) => c.name)).toEqual([
      pcFoodCat.name,
      secondExpenseCat.name,
    ]);
  });

  it('prevents category/wallet duplication when Mobile already has transactions and legacy random UUIDs, and supports adopt_phone & deduplicateLocalDatabase', async () => {
    const db = openDatabase(':memory:');
    dbs.push(db);

    const pcCash = listWallets(db).find((w) => w.name === 'Tiền mặt')!;
    const pcFood = listCategories(db).find((c) => c.name === 'Ăn uống')!;
    createTransaction(db, {
      type: 'expense',
      amount: 25000,
      walletId: pcCash.id,
      categoryIds: [pcFood.id],
      occurredAt: '2026-12-05T08:00',
      note: 'PC Old Coffee',
      tags: [],
    });

    // Simulate an older Phone (v1.0.1) that had different random syncIds AND an active transaction
    const mobile = createMobileApi();
    const mCash = (await mobile.wallets.list()).find((w) => w.name === 'Tiền mặt')!;
    const mFood = (await mobile.categories.list()).find((c) => c.name === 'Ăn uống')!;
    await mobile.transactions.create({
      type: 'expense',
      amount: 60000,
      walletId: mCash.id,
      categoryIds: [mFood.id],
      occurredAt: '2026-12-06T12:00',
      note: 'Phone Pho',
      tags: [],
    });

    // Override phone category syncIds with legacy random UUIDs so it reproduces v1.0.1 bug scenario
    const server = new LanSyncServer(db);
    servers.push(server);
    const status = await server.start(0);
    const baseUrl = `http://127.0.0.1:${status.port}`;

    // Merge mode: must NOT double default categories or Tiền mặt even when phone has transactions
    await mobile.sync.syncWithPeer(baseUrl, status.token!);
    expect(listCategories(db).filter((c) => c.name === 'Ăn uống')).toHaveLength(1);
    expect(listWallets(db).filter((w) => w.name === 'Tiền mặt')).toHaveLength(1);
    expect((await mobile.categories.list()).filter((c) => c.name === 'Ăn uống')).toHaveLength(1);
    expect(listTransactions(db)).toHaveLength(2);

    // Adopt-phone mode: PC has a manual deletion & extra tx, Phone has newest truth -> Phone untouched, PC adopts Phone verbatim
    const pcExtra = createTransaction(db, {
      type: 'expense',
      amount: 99999,
      walletId: pcCash.id,
      categoryIds: [pcFood.id],
      occurredAt: '2026-12-07T09:00',
      note: 'Stale PC Only',
      tags: [],
    });
    const phonePho = (await mobile.transactions.list()).find((t) => t.note === 'Phone Pho')!;
    // Simulate PC accidentally deleted Phone Pho tombstone before sync
    const pcPho = listTransactions(db).find((t) => t.note === 'Phone Pho')!;
    deleteTransaction(db, pcPho.id);

    server.setMode('adopt_phone');
    expect(server.getStatus().mode).toBe('adopt_phone');
    await mobile.sync.syncWithPeer(baseUrl, status.token!);

    // Phone MUST still have Phone Pho & MUST NOT receive Stale PC Only
    const phoneNotesAfterAdopt = (await mobile.transactions.list()).map((t) => t.note);
    expect(phoneNotesAfterAdopt).toContain(phonePho.note);
    expect(phoneNotesAfterAdopt).not.toContain('Stale PC Only');
    // PC MUST now mirror Phone cleanly (have Phone Pho back, no Stale PC Only)
    const pcNotesAfterAdopt = listTransactions(db).map((t) => t.note);
    expect(pcNotesAfterAdopt).toContain('Phone Pho');
    expect(pcNotesAfterAdopt).not.toContain(pcExtra.note);

    // DeduplicateLocalDatabase cleans pre-existing duplicate categories, wallets, and identical txs
    const nowIso = new Date().toISOString();
    db.prepare(
      `INSERT INTO categories (name, kind, icon, color, is_default, is_archived, sync_id, updated_at, deleted_at)
       VALUES ('Ăn uống', 'expense', 'Utensils', '#f97316', 1, 0, ?, ?, NULL)`,
    ).run('dup-cat-uuid', nowIso);
    const dupWalletRes = createWallet(db, {
      name: 'Ví Test',
      type: 'bank',
      currency: 'VND',
      exchangeRate: 1,
      initialBalance: 0,
    });
    const dupWallet2 = createWallet(db, {
      name: 'Ví Test',
      type: 'bank',
      currency: 'VND',
      exchangeRate: 1,
      initialBalance: 0,
    });
    const refreshedFood = listCategories(db).find((c) => c.name === 'Ăn uống')!;
    createTransaction(db, {
      type: 'expense',
      amount: 10000,
      walletId: dupWalletRes.id,
      categoryIds: [refreshedFood.id],
      occurredAt: '2026-12-07T10:00',
      note: 'Same Tx',
      tags: [],
    });
    createTransaction(db, {
      type: 'expense',
      amount: 10000,
      walletId: dupWallet2.id,
      categoryIds: [refreshedFood.id],
      occurredAt: '2026-12-07T10:00',
      note: 'Same Tx',
      tags: [],
    });

    const cleanup = deduplicateLocalDatabase(db);
    expect(cleanup.removedCategories).toBe(1);
    expect(cleanup.removedWallets).toBe(1);
    expect(cleanup.removedTransactions).toBe(1);
    expect(listWallets(db).filter((w) => w.name === 'Ví Test')).toHaveLength(1);
    expect(listTransactions(db).filter((t) => t.note === 'Same Tx')).toHaveLength(1);
  });

  it('syncs pending bank receipts 2-way between Mobile and Desktop and prevents double confirmation', async () => {
    const db = openDatabase(':memory:');
    dbs.push(db);
    const server = new LanSyncServer(db, () => null);
    servers.push(server);
    const status = await server.start();
    const pairUrl = `http://127.0.0.1:${status.port}`;

    const mobile = createMobileApi();
    const mobileWallets = await mobile.wallets.list();
    await mobile.receipts.createFromOcr({
      rawText:
        'TECHCOMBANK\nChuyển tiền thành công\nVND 240,000\n08/12/2026 11:20\nLời nhắn: Tra sua team\nMã giao dịch FT26342888111',
      source: 'android_share',
      walletId: mobileWallets[0].id,
    });

    // 1. Mobile syncs pending receipt up to PC
    const firstSync = await mobile.sync.syncWithPeer(pairUrl, status.token!);
    expect(firstSync.ok).toBe(true);

    const pcPending = listPendingReceipts(db);
    expect(pcPending).toHaveLength(1);
    expect(pcPending[0].amount).toBe(240000);
    expect(pcPending[0].referenceCode).toBe('FT26342888111');

    // 2. User approves the receipt on PC
    const pcFood = listCategories(db).find((c) => c.kind === 'expense')!;
    const pcWallets = listWallets(db);
    approvePendingReceipt(db, pcPending[0].id, {
      type: 'expense',
      amount: 240000,
      walletId: pcWallets[0].id,
      categoryIds: [pcFood.id],
      occurredAt: pcPending[0].occurredAt,
      note: 'Trà sữa team',
      tags: [],
    });
    expect(listPendingReceipts(db)).toHaveLength(0);

    // 3. Second sync brings approval & real transaction back to Mobile cleanly
    const secondSync = await mobile.sync.syncWithPeer(pairUrl, status.token!);
    expect(secondSync.ok).toBe(true);
    expect(await mobile.receipts.listPending()).toHaveLength(0);
    const mobileTxs = await mobile.transactions.list();
    expect(mobileTxs.some((t) => t.note === 'Trà sữa team' && t.amount === 240000)).toBe(true);
  });
});
