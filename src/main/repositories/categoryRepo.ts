import crypto from 'node:crypto';
import type { Db } from '../db/database';
import { parseCategoryIdsJson } from '../../shared/categoryUtils';
import type {
  Category,
  CreateCategoryInput,
  DeleteResult,
  UpdateCategoryInput,
} from '../../shared/types';

interface CategoryRow {
  id: number;
  name: string;
  kind: 'income' | 'expense';
  icon: string;
  color: string;
  is_default: number;
  is_archived: number;
  tx_count: number;
}

function mapCategoryRow(row: CategoryRow): Category {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    icon: row.icon,
    color: row.color,
    isDefault: row.is_default === 1,
    isArchived: row.is_archived === 1,
    transactionCount: row.tx_count ?? 0,
  };
}

function buildTxCountMap(db: Db): Map<number, number> {
  const rows = db
    .prepare('SELECT category_id, category_ids_json FROM transactions WHERE deleted_at IS NULL')
    .all() as Array<{ category_id: number | null; category_ids_json: string | null }>;
  const counts = new Map<number, number>();
  for (const row of rows) {
    for (const cid of parseCategoryIdsJson(row.category_ids_json, row.category_id)) {
      counts.set(cid, (counts.get(cid) ?? 0) + 1);
    }
  }
  return counts;
}

export function listCategories(db: Db, includeArchived = false): Category[] {
  const where = includeArchived
    ? 'WHERE c.deleted_at IS NULL'
    : 'WHERE c.deleted_at IS NULL AND c.is_archived = 0';
  const rows = db
    .prepare(
      `SELECT c.*, 0 AS tx_count
       FROM categories c
       ${where}
       ORDER BY c.is_archived ASC, c.kind ASC, c.id ASC`,
    )
    .all() as unknown as CategoryRow[];
  const counts = buildTxCountMap(db);
  return rows.map((r) => mapCategoryRow({ ...r, tx_count: counts.get(r.id) ?? 0 }));
}

export function getCategoryById(db: Db, id: number): Category | null {
  const row = db
    .prepare(`SELECT c.*, 0 AS tx_count FROM categories c WHERE c.id = ? AND c.deleted_at IS NULL`)
    .get(id) as unknown as CategoryRow | undefined;
  if (!row) return null;
  const counts = buildTxCountMap(db);
  return mapCategoryRow({ ...row, tx_count: counts.get(id) ?? 0 });
}

export function createCategory(db: Db, input: CreateCategoryInput): Category {
  const name = input.name.trim();
  if (!name) throw new Error('Category name is required');
  const nowIso = new Date().toISOString();
  const res = db
    .prepare(
      `INSERT INTO categories (name, kind, icon, color, is_default, is_archived, sync_id, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, 0, 0, ?, ?, NULL)`,
    )
    .run(name, input.kind, input.icon || 'Tag', input.color || '#64748b', crypto.randomUUID(), nowIso);
  return getCategoryById(db, Number(res.lastInsertRowid))!;
}

export function updateCategory(db: Db, input: UpdateCategoryInput): Category {
  const existing = getCategoryById(db, input.id);
  if (!existing) throw new Error('Category not found');
  const name = input.name.trim();
  if (!name) throw new Error('Category name is required');
  db.prepare('UPDATE categories SET name = ?, icon = ?, color = ?, updated_at = ? WHERE id = ?').run(
    name,
    input.icon || existing.icon,
    input.color || existing.color,
    new Date().toISOString(),
    input.id,
  );
  return getCategoryById(db, input.id)!;
}

export function archiveCategory(db: Db, id: number, archived: boolean): Category {
  const existing = getCategoryById(db, id);
  if (!existing) throw new Error('Category not found');
  db.prepare('UPDATE categories SET is_archived = ?, updated_at = ? WHERE id = ?').run(
    archived ? 1 : 0,
    new Date().toISOString(),
    id,
  );
  return getCategoryById(db, id)!;
}

export function removeCategory(db: Db, id: number): DeleteResult {
  const existing = getCategoryById(db, id);
  if (!existing) throw new Error('Category not found');

  const txRefCount = buildTxCountMap(db).get(id) ?? 0;
  const recRows = db
    .prepare('SELECT category_id, category_ids_json FROM recurring_rules WHERE deleted_at IS NULL')
    .all() as Array<{ category_id: number | null; category_ids_json: string | null }>;
  const hasRecRef = recRows.some((r) =>
    parseCategoryIdsJson(r.category_ids_json, r.category_id).includes(id),
  );
  const budgetRef = db
    .prepare('SELECT COUNT(1) AS cnt FROM budgets WHERE deleted_at IS NULL AND category_id = ?')
    .get(id) as { cnt: number };

  if (txRefCount > 0 || hasRecRef || budgetRef.cnt > 0) {
    return { action: 'must_archive' };
  }

  const nowIso = new Date().toISOString();
  db.prepare('UPDATE categories SET deleted_at = ?, updated_at = ? WHERE id = ?').run(
    nowIso,
    nowIso,
    id,
  );
  return { action: 'deleted' };
}
