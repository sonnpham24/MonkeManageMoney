import type { Db } from '../db/database';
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

export function listCategories(db: Db, includeArchived = false): Category[] {
  const where = includeArchived ? '' : 'WHERE c.is_archived = 0';
  const rows = db
    .prepare(
      `SELECT c.*,
        (SELECT COUNT(1) FROM transactions t WHERE t.category_id = c.id) AS tx_count
       FROM categories c
       ${where}
       ORDER BY c.is_archived ASC, c.kind ASC, c.id ASC`,
    )
    .all() as unknown as CategoryRow[];
  return rows.map(mapCategoryRow);
}

export function getCategoryById(db: Db, id: number): Category | null {
  const row = db
    .prepare(
      `SELECT c.*,
        (SELECT COUNT(1) FROM transactions t WHERE t.category_id = c.id) AS tx_count
       FROM categories c WHERE c.id = ?`,
    )
    .get(id) as unknown as CategoryRow | undefined;
  return row ? mapCategoryRow(row) : null;
}

export function createCategory(db: Db, input: CreateCategoryInput): Category {
  const name = input.name.trim();
  if (!name) throw new Error('Category name is required');
  const res = db
    .prepare(
      `INSERT INTO categories (name, kind, icon, color, is_default, is_archived)
       VALUES (?, ?, ?, ?, 0, 0)`,
    )
    .run(name, input.kind, input.icon || 'Tag', input.color || '#64748b');
  return getCategoryById(db, Number(res.lastInsertRowid))!;
}

export function updateCategory(db: Db, input: UpdateCategoryInput): Category {
  const existing = getCategoryById(db, input.id);
  if (!existing) throw new Error('Category not found');
  const name = input.name.trim();
  if (!name) throw new Error('Category name is required');
  db.prepare('UPDATE categories SET name = ?, icon = ?, color = ? WHERE id = ?').run(
    name,
    input.icon || existing.icon,
    input.color || existing.color,
    input.id,
  );
  return getCategoryById(db, input.id)!;
}

export function archiveCategory(db: Db, id: number, archived: boolean): Category {
  const existing = getCategoryById(db, id);
  if (!existing) throw new Error('Category not found');
  db.prepare('UPDATE categories SET is_archived = ? WHERE id = ?').run(archived ? 1 : 0, id);
  return getCategoryById(db, id)!;
}

export function removeCategory(db: Db, id: number): DeleteResult {
  const existing = getCategoryById(db, id);
  if (!existing) throw new Error('Category not found');

  const txRef = db
    .prepare('SELECT COUNT(1) AS cnt FROM transactions WHERE category_id = ?')
    .get(id) as { cnt: number };
  const recRef = db
    .prepare('SELECT COUNT(1) AS cnt FROM recurring_rules WHERE category_id = ?')
    .get(id) as { cnt: number };
  const budgetRef = db
    .prepare('SELECT COUNT(1) AS cnt FROM budgets WHERE category_id = ?')
    .get(id) as { cnt: number };

  if (txRef.cnt > 0 || recRef.cnt > 0 || budgetRef.cnt > 0) {
    return { action: 'must_archive' };
  }

  db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  return { action: 'deleted' };
}

