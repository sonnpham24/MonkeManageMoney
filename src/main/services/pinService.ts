import crypto from 'node:crypto';
import { runInTransaction, type Db } from '../db/database';
import { seedInitialData } from '../db/seed';
import {
  deleteRawSetting,
  getRawSetting,
  setRawSetting,
} from '../repositories/settingsRepo';
import type { PinEnableResult } from '../../shared/types';

const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function assertValidPin(pin: string): void {
  if (!/^\d{4,6}$/.test(pin)) {
    throw new Error('PIN must be 4 to 6 digits');
  }
}

function hashSecret(secret: string, saltHex: string): string {
  return crypto.scryptSync(secret, saltHex, 64).toString('hex');
}

function timingSafeMatch(actualHex: string, expectedHex: string): boolean {
  const a = Buffer.from(actualHex, 'hex');
  const b = Buffer.from(expectedHex, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function generateRecoveryCode(): string {
  const bytes = crypto.randomBytes(12);
  let raw = '';
  for (let i = 0; i < 12; i++) {
    raw += RECOVERY_ALPHABET[bytes[i] % RECOVERY_ALPHABET.length];
  }
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

function normalizeRecoveryCode(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function isPinEnabled(db: Db): boolean {
  return getRawSetting(db, 'pin_enabled') === 'true';
}

export function enablePin(db: Db, pin: string): PinEnableResult {
  assertValidPin(pin);

  const pinSalt = crypto.randomBytes(16).toString('hex');
  const pinHash = hashSecret(pin, pinSalt);

  const recoveryCode = generateRecoveryCode();
  const recoverySalt = crypto.randomBytes(16).toString('hex');
  const recoveryHash = hashSecret(normalizeRecoveryCode(recoveryCode), recoverySalt);

  runInTransaction(db, () => {
    setRawSetting(db, 'pin_salt', pinSalt);
    setRawSetting(db, 'pin_hash', pinHash);
    setRawSetting(db, 'recovery_salt', recoverySalt);
    setRawSetting(db, 'recovery_hash', recoveryHash);
    setRawSetting(db, 'pin_enabled', 'true');
  });

  return { recoveryCode };
}

export function verifyPin(db: Db, pin: string): boolean {
  if (!isPinEnabled(db)) return true;
  const salt = getRawSetting(db, 'pin_salt');
  const expected = getRawSetting(db, 'pin_hash');
  if (!salt || !expected) return false;
  const actual = hashSecret(pin, salt);
  return timingSafeMatch(actual, expected);
}

export function disablePin(db: Db, currentPin: string): boolean {
  if (!verifyPin(db, currentPin)) {
    return false;
  }
  runInTransaction(db, () => {
    deleteRawSetting(db, 'pin_salt');
    deleteRawSetting(db, 'pin_hash');
    deleteRawSetting(db, 'recovery_salt');
    deleteRawSetting(db, 'recovery_hash');
    setRawSetting(db, 'pin_enabled', 'false');
  });
  return true;
}

export function resetPinWithRecovery(db: Db, recoveryCode: string, newPin: string): boolean {
  assertValidPin(newPin);
  const recoverySalt = getRawSetting(db, 'recovery_salt');
  const expectedHash = getRawSetting(db, 'recovery_hash');
  if (!recoverySalt || !expectedHash) return false;

  const actualHash = hashSecret(normalizeRecoveryCode(recoveryCode), recoverySalt);
  if (!timingSafeMatch(actualHash, expectedHash)) {
    return false;
  }

  const newPinSalt = crypto.randomBytes(16).toString('hex');
  const newPinHash = hashSecret(newPin, newPinSalt);

  runInTransaction(db, () => {
    setRawSetting(db, 'pin_salt', newPinSalt);
    setRawSetting(db, 'pin_hash', newPinHash);
    setRawSetting(db, 'pin_enabled', 'true');
  });
  return true;
}

export function factoryReset(db: Db): void {
  runInTransaction(db, () => {
    db.exec(`
      DELETE FROM pending_recurring;
      DELETE FROM recurring_rules;
      DELETE FROM budgets;
      DELETE FROM transactions;
      DELETE FROM categories;
      DELETE FROM wallets;
      DELETE FROM settings;
    `);
    seedInitialData(db);
  });
}

