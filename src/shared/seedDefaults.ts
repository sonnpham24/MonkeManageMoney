import type { CategoryKind } from './types';

export interface SeedCategoryDef {
  syncId: string;
  name: string;
  kind: CategoryKind;
  icon: string;
  color: string;
}

export const DEFAULT_SEED_SETTINGS: Record<string, string> = {
  language: 'vi',
  primary_currency: 'VND',
  theme: 'light',
  pin_enabled: 'false',
};

export const DEFAULT_CASH_WALLET_SYNC_ID = '20000000-0000-4000-8000-000000000001';

export const DEFAULT_SEED_CATEGORIES: SeedCategoryDef[] = [
  { syncId: '10000000-0000-4000-8000-000000000001', name: 'Ăn uống', kind: 'expense', icon: 'Utensils', color: '#f97316' },
  { syncId: '10000000-0000-4000-8000-000000000002', name: 'Di chuyển', kind: 'expense', icon: 'Car', color: '#3b82f6' },
  { syncId: '10000000-0000-4000-8000-000000000003', name: 'Nhà cửa & Hóa đơn', kind: 'expense', icon: 'Home', color: '#8b5cf6' },
  { syncId: '10000000-0000-4000-8000-000000000004', name: 'Mua sắm', kind: 'expense', icon: 'ShoppingBag', color: '#ec4899' },
  { syncId: '10000000-0000-4000-8000-000000000005', name: 'Sức khỏe', kind: 'expense', icon: 'HeartPulse', color: '#ef4444' },
  { syncId: '10000000-0000-4000-8000-000000000006', name: 'Giải trí', kind: 'expense', icon: 'Gamepad2', color: '#14b8a6' },
  { syncId: '10000000-0000-4000-8000-000000000007', name: 'Giáo dục', kind: 'expense', icon: 'BookOpen', color: '#6366f1' },
  { syncId: '10000000-0000-4000-8000-000000000008', name: 'Chi khác', kind: 'expense', icon: 'MoreHorizontal', color: '#64748b' },
  { syncId: '10000000-0000-4000-8000-000000000009', name: 'Lương', kind: 'income', icon: 'Briefcase', color: '#10b981' },
  { syncId: '10000000-0000-4000-8000-000000000010', name: 'Thưởng', kind: 'income', icon: 'Gift', color: '#22c55e' },
  { syncId: '10000000-0000-4000-8000-000000000011', name: 'Đầu tư', kind: 'income', icon: 'TrendingUp', color: '#06b6d4' },
  { syncId: '10000000-0000-4000-8000-000000000012', name: 'Thu khác', kind: 'income', icon: 'PlusCircle', color: '#64748b' },
];

