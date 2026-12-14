export type Language = 'vi' | 'en';
export type ThemeMode = 'light' | 'dark';
export type TransactionType = 'income' | 'expense' | 'transfer';
export type CategoryKind = 'income' | 'expense';
export type RecurringFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly';
export type PeriodPreset = 'day' | 'week' | 'lastWeek' | 'month' | 'lastMonth' | 'year' | 'custom';
export type BudgetAlertLevel = 'ok' | 'warning' | 'exceeded';

export interface Wallet {
  id: number;
  name: string;
  type: string;
  currency: string;
  exchangeRate: number; // 1 unit of wallet currency = exchangeRate units of primary currency
  initialBalance: number;
  currentBalance: number;
  isArchived: boolean;
  transactionCount?: number;
  createdAt: string;
}

export interface CreateWalletInput {
  name: string;
  type: string;
  currency: string;
  exchangeRate: number;
  initialBalance: number;
}

export interface UpdateWalletInput {
  id: number;
  name: string;
  type: string;
  currency: string;
  exchangeRate: number;
  currentBalance?: number;
}

export interface Category {
  id: number;
  name: string;
  kind: CategoryKind;
  icon: string;
  color: string;
  isDefault: boolean;
  isArchived: boolean;
  transactionCount?: number;
}

export interface CreateCategoryInput {
  name: string;
  kind: CategoryKind;
  icon: string;
  color: string;
}

export interface UpdateCategoryInput {
  id: number;
  name: string;
  icon: string;
  color: string;
}

export interface CategorySummary {
  id: number;
  name: string;
  color: string;
  icon: string;
}

export interface Transaction {
  id: number;
  type: TransactionType;
  amount: number;
  walletId: number;
  destinationWalletId: number | null;
  destinationAmount: number | null;
  categoryId: number | null;
  categoryIds: number[];
  occurredAt: string; // ISO local datetime string YYYY-MM-DDTHH:mm
  note: string;
  tags: string[];
  recurringId: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface TransactionWithDetails extends Transaction {
  walletName: string;
  walletCurrency: string;
  walletExchangeRate: number;
  destinationWalletName: string | null;
  destinationWalletCurrency: string | null;
  categoryName: string | null;
  categoryColor: string | null;
  categoryIcon: string | null;
  categories: CategorySummary[];
  primaryAmount: number;
}

export interface CreateTransactionInput {
  type: TransactionType;
  amount: number;
  walletId: number;
  destinationWalletId?: number | null;
  destinationAmount?: number | null;
  categoryId?: number | null;
  categoryIds?: number[];
  occurredAt: string;
  note?: string;
  tags?: string[];
  recurringId?: number | null;
}

export interface UpdateTransactionInput extends CreateTransactionInput {
  id: number;
}

export interface TransactionFilter {
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  type?: TransactionType | 'all';
  categoryId?: number | 'all';
  walletId?: number | 'all';
  tag?: string | 'all';
  sortBy?: 'occurredAt' | 'amount';
  sortDir?: 'asc' | 'desc';
  limit?: number;
}

export interface Budget {
  id: number;
  month: string; // YYYY-MM
  categoryId: number | null; // null = overall monthly budget
  limitAmount: number; // in primary currency
}

export interface BudgetStatus extends Budget {
  categoryName: string | null;
  categoryColor: string | null;
  spentAmount: number; // in primary currency
  percentage: number;
  alertLevel: BudgetAlertLevel;
}

export interface UpsertBudgetInput {
  month: string;
  categoryId: number | null;
  limitAmount: number;
}

export interface RecurringRule {
  id: number;
  type: TransactionType;
  amount: number;
  walletId: number;
  destinationWalletId: number | null;
  destinationAmount: number | null;
  categoryId: number | null;
  categoryIds: number[];
  note: string;
  tags: string[];
  frequency: RecurringFrequency;
  nextDueDate: string; // YYYY-MM-DD
  timeOfDay: string; // HH:mm
  isActive: boolean;
  walletName?: string;
  destinationWalletName?: string | null;
  categoryName?: string | null;
  categories?: CategorySummary[];
}

export interface CreateRecurringRuleInput {
  type: TransactionType;
  amount: number;
  walletId: number;
  destinationWalletId?: number | null;
  destinationAmount?: number | null;
  categoryId?: number | null;
  categoryIds?: number[];
  note?: string;
  tags?: string[];
  frequency: RecurringFrequency;
  nextDueDate: string;
  timeOfDay?: string;
}

export interface UpdateRecurringRuleInput extends CreateRecurringRuleInput {
  id: number;
  isActive: boolean;
}

export interface PendingRecurring {
  id: number;
  ruleId: number;
  dueDate: string;
  status: 'pending' | 'approved' | 'skipped';
  snapshot: {
    type: TransactionType;
    amount: number;
    walletId: number;
    walletName: string;
    walletCurrency: string;
    destinationWalletId: number | null;
    destinationWalletName: string | null;
    destinationAmount: number | null;
    categoryId: number | null;
    categoryIds?: number[];
    categoryName: string | null;
    categoryNames?: string[];
    note: string;
    tags: string[];
    frequency: RecurringFrequency;
    timeOfDay: string;
  };
}

export interface DashboardQuery {
  preset: PeriodPreset;
  dateFrom?: string;
  dateTo?: string;
  chartKind?: CategoryKind;
}

export interface CategoryBreakdownItem {
  categoryId: number | null;
  categoryName: string;
  color: string;
  totalPrimary: number;
  percentage: number;
}

export interface TrendPoint {
  bucket: string;
  label: string;
  incomePrimary: number;
  expensePrimary: number;
}

export interface TagStatItem {
  tag: string;
  expensePrimary: number;
  incomePrimary: number;
  count: number;
}

export interface CategoryComparisonItem {
  categoryId: number | null;
  categoryName: string;
  color: string;
  currentPrimary: number;
  previousPrimary: number;
  deltaPrimary: number;
  deltaPercent: number | null;
}

export interface WalletExpenseShare {
  walletId: number;
  walletName: string;
  currency: string;
  totalPrimary: number;
  percentage: number;
}

export interface TopExpenseItem {
  id: number;
  note: string;
  categoryName: string;
  categoryColor: string;
  walletName: string;
  occurredAt: string;
  primaryAmount: number;
}

export interface SpendingPaceMetrics {
  savingsRatePercent: number | null;
  daysElapsed: number;
  totalDays: number;
  avgDailyExpensePrimary: number;
  projectedExpensePrimary: number;
  isPeriodCompleted: boolean;
}

export interface DashboardSummary {
  dateFrom: string;
  dateTo: string;
  totalBalancePrimary: number;
  totalIncomePrimary: number;
  totalExpensePrimary: number;
  netPrimary: number;
  overallBudgetPrimary?: number | null;
  overallBudgetMonth?: string;
  spendingPace?: SpendingPaceMetrics;
  categoryComparison?: CategoryComparisonItem[];
  expenseByWallet?: WalletExpenseShare[];
  topExpenses?: TopExpenseItem[];
  wallets: Wallet[];
  categoryBreakdown: CategoryBreakdownItem[];
  trend: TrendPoint[];
  tagStats: TagStatItem[];
  recentTransactions: TransactionWithDetails[];
}

export interface AppSettings {
  language: Language;
  primaryCurrency: string;
  theme: ThemeMode;
  pinEnabled: boolean;
  defaultReceiptWalletId?: number | null;
}

export type PendingReceiptStatus = 'pending' | 'approved' | 'discarded';
export type PendingReceiptSource = 'android_share' | 'image_upload';

export interface PendingReceipt {
  id: number;
  status: PendingReceiptStatus;
  source: PendingReceiptSource;
  type: Exclude<TransactionType, 'transfer'>;
  amount: number;
  walletId: number | null;
  walletName: string | null;
  categoryIds: number[];
  categoryNames: string[];
  occurredAt: string;
  note: string;
  tags: string[];
  referenceCode: string;
  fingerprint: string;
  rawText: string;
  createdAt: string;
}

export interface CreatePendingReceiptInput {
  rawText: string;
  source?: PendingReceiptSource;
  type?: Exclude<TransactionType, 'transfer'>;
  amount?: number;
  walletId?: number | null;
  categoryIds?: number[];
  occurredAt?: string;
  note?: string;
  tags?: string[];
  referenceCode?: string;
  fingerprint?: string;
}

export interface ReceiptOcrResult {
  rawText: string;
  parsed: {
    type: Exclude<TransactionType, 'transfer'>;
    amount: number;
    occurredAt: string;
    note: string;
    referenceCode: string;
    fingerprint: string;
    bankHint: string;
  };
}

export interface SuggestionResult {
  categoryId: number | null;
  categoryIds?: number[];
  tags: string[];
}

export interface ImportMapping {
  occurredAt: string;
  type: string;
  amount: string;
  walletName: string;
  destinationWalletName?: string;
  destinationAmount?: string;
  categoryName?: string;
  note?: string;
  tags?: string;
}

export interface ParsedSpreadsheet {
  headers: string[];
  rows: Record<string, string>[];
}

export interface ImportPreviewRow {
  rowNumber: number;
  valid: boolean;
  error: string | null;
  parsed: {
    occurredAt: string;
    type: TransactionType;
    amount: number;
    walletName: string;
    destinationWalletName: string | null;
    destinationAmount: number | null;
    categoryName: string | null;
    categoryNames?: string[];
    note: string;
    tags: string[];
  } | null;
}

export interface ImportCommitResult {
  importedCount: number;
  skippedCount: number;
}

export interface PinEnableResult {
  recoveryCode: string;
}

export interface DeleteResult {
  action: 'deleted' | 'must_archive';
}

export type UpdaterStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error'
  | 'not-packaged';

export interface UpdaterState {
  status: UpdaterStatus;
  currentVersion: string;
  availableVersion: string | null;
  releaseNotes: string | null;
  downloadPercent: number;
  errorMessage: string | null;
}

export interface SyncBaseRecord {
  syncId: string;
  updatedAt: string; // ISO UTC timestamp
  deletedAt: string | null;
}

export interface SyncWalletRecord extends SyncBaseRecord {
  name: string;
  type: string;
  currency: string;
  exchangeRate: number;
  initialBalance: number;
  currentBalance: number;
  isArchived: boolean;
  createdAt: string;
}

export interface SyncCategoryRecord extends SyncBaseRecord {
  name: string;
  kind: CategoryKind;
  icon: string;
  color: string;
  isDefault: boolean;
  isArchived: boolean;
}

export interface SyncTransactionRecord extends SyncBaseRecord {
  type: TransactionType;
  amount: number;
  walletSyncId: string;
  destinationWalletSyncId: string | null;
  destinationAmount: number | null;
  categorySyncId: string | null;
  categorySyncIds?: string[];
  occurredAt: string;
  note: string;
  tags: string[];
  recurringSyncId: string | null;
  createdAt: string;
}

export interface SyncBudgetRecord extends SyncBaseRecord {
  month: string;
  categorySyncId: string | null;
  limitAmount: number;
}

export interface SyncRecurringRuleRecord extends SyncBaseRecord {
  type: TransactionType;
  amount: number;
  walletSyncId: string;
  destinationWalletSyncId: string | null;
  destinationAmount: number | null;
  categorySyncId: string | null;
  categorySyncIds?: string[];
  note: string;
  tags: string[];
  frequency: RecurringFrequency;
  nextDueDate: string;
  timeOfDay: string;
  isActive: boolean;
}

export interface SyncPendingRecurringRecord extends SyncBaseRecord {
  ruleSyncId: string;
  dueDate: string;
  status: 'pending' | 'approved' | 'skipped';
  snapshot: PendingRecurring['snapshot'] & {
    walletSyncId?: string;
    destinationWalletSyncId?: string | null;
    categorySyncId?: string | null;
    categorySyncIds?: string[];
  };
}

export interface SyncPendingReceiptRecord extends SyncBaseRecord {
  status: PendingReceiptStatus;
  source: PendingReceiptSource;
  type: Exclude<TransactionType, 'transfer'>;
  amount: number;
  walletSyncId: string | null;
  categorySyncIds: string[];
  occurredAt: string;
  note: string;
  tags: string[];
  referenceCode: string;
  fingerprint: string;
  rawText: string;
  createdAt: string;
}

export interface SyncDataset {
  wallets: SyncWalletRecord[];
  categories: SyncCategoryRecord[];
  transactions: SyncTransactionRecord[];
  budgets: SyncBudgetRecord[];
  recurringRules: SyncRecurringRuleRecord[];
  pendingRecurring: SyncPendingRecurringRecord[];
  pendingReceipts?: SyncPendingReceiptRecord[];
  settings?: Pick<AppSettings, 'language' | 'primaryCurrency' | 'theme'>;
}

export type SyncMode = 'merge' | 'adopt_phone' | 'push_pc';

export interface DeduplicateResult {
  removedCategories: number;
  removedWallets: number;
  removedTransactions: number;
  removedBudgets: number;
  removedRecurring: number;
  removedReceipts?: number;
}

export interface LanServerStatus {
  running: boolean;
  urls: string[];
  port: number | null;
  token: string | null;
  mode?: SyncMode;
  apkUrl: string;
  lanApkUrl: string | null;
}

export interface SyncConfig {
  pairedUrl: string | null;
  token: string | null;
  lastSyncedAt: string | null;
}

export interface SyncRunResult {
  ok: boolean;
  syncedAt: string;
  pushed: number;
  pulled: number;
  error?: string;
}

export interface MonkeApi {
  settings: {
    get: () => Promise<AppSettings>;
    update: (
      patch: Partial<Pick<AppSettings, 'language' | 'primaryCurrency' | 'theme' | 'defaultReceiptWalletId'>>,
    ) => Promise<AppSettings>;
  };
  pin: {
    isLocked: () => Promise<boolean>;
    verify: (pin: string) => Promise<boolean>;
    enable: (pin: string) => Promise<PinEnableResult>;
    disable: (currentPin: string) => Promise<boolean>;
    resetWithRecovery: (recoveryCode: string, newPin: string) => Promise<boolean>;
    factoryReset: () => Promise<void>;
  };
  wallets: {
    list: (includeArchived?: boolean) => Promise<Wallet[]>;
    create: (input: CreateWalletInput) => Promise<Wallet>;
    update: (input: UpdateWalletInput) => Promise<Wallet>;
    archive: (id: number, archived: boolean) => Promise<Wallet>;
    remove: (id: number) => Promise<DeleteResult>;
  };
  categories: {
    list: (includeArchived?: boolean) => Promise<Category[]>;
    create: (input: CreateCategoryInput) => Promise<Category>;
    update: (input: UpdateCategoryInput) => Promise<Category>;
    archive: (id: number, archived: boolean) => Promise<Category>;
    remove: (id: number) => Promise<DeleteResult>;
  };
  transactions: {
    list: (filter?: TransactionFilter) => Promise<TransactionWithDetails[]>;
    listTags: () => Promise<string[]>;
    create: (input: CreateTransactionInput) => Promise<TransactionWithDetails>;
    update: (input: UpdateTransactionInput) => Promise<TransactionWithDetails>;
    duplicate: (id: number) => Promise<TransactionWithDetails>;
    remove: (id: number) => Promise<void>;
    suggest: (note: string, type: CategoryKind) => Promise<SuggestionResult>;
  };
  budgets: {
    listStatuses: (month: string) => Promise<BudgetStatus[]>;
    upsert: (input: UpsertBudgetInput) => Promise<Budget>;
    remove: (id: number) => Promise<void>;
  };
  recurring: {
    listRules: () => Promise<RecurringRule[]>;
    createRule: (input: CreateRecurringRuleInput) => Promise<RecurringRule>;
    updateRule: (input: UpdateRecurringRuleInput) => Promise<RecurringRule>;
    removeRule: (id: number) => Promise<void>;
    syncDue: () => Promise<PendingRecurring[]>;
    listPending: () => Promise<PendingRecurring[]>;
    approvePending: (id: number) => Promise<TransactionWithDetails>;
    skipPending: (id: number) => Promise<void>;
  };
  receipts: {
    listPending: () => Promise<PendingReceipt[]>;
    ocrImageDataUrl: (dataUrl: string) => Promise<ReceiptOcrResult>;
    createFromOcr: (input: CreatePendingReceiptInput) => Promise<{ receipt: PendingReceipt; deduplicated: boolean }>;
    approve: (id: number, txInput: CreateTransactionInput) => Promise<TransactionWithDetails>;
    discard: (id: number) => Promise<void>;
  };
  dashboard: {
    getSummary: (query: DashboardQuery) => Promise<DashboardSummary>;
  };
  importExport: {
    exportTransactions: (format: 'csv' | 'xlsx', filter?: TransactionFilter) => Promise<{ canceled: boolean; filePath?: string; count?: number }>;
    downloadTemplate: (format: 'csv' | 'xlsx') => Promise<{ canceled: boolean; filePath?: string }>;
    pickAndParseSpreadsheet: () => Promise<{ canceled: boolean; fileName?: string; data?: ParsedSpreadsheet }>;
    previewImport: (rows: Record<string, string>[], mapping: ImportMapping) => Promise<ImportPreviewRow[]>;
    commitImport: (rows: Record<string, string>[], mapping: ImportMapping) => Promise<ImportCommitResult>;
  };
  backup: {
    exportJson: () => Promise<{ canceled: boolean; filePath?: string }>;
    importJson: () => Promise<{ canceled: boolean; restored?: boolean; error?: string }>;
    exportDb: () => Promise<{ canceled: boolean; filePath?: string }>;
  };
  updater: {
    getState: () => Promise<UpdaterState>;
    checkForUpdates: (silent?: boolean) => Promise<UpdaterState>;
    downloadUpdate: () => Promise<void>;
    installUpdate: () => Promise<void>;
    onStateChange: (cb: (state: UpdaterState) => void) => () => void;
  };
  sync: {
    getServerStatus: () => Promise<LanServerStatus>;
    startServer: () => Promise<LanServerStatus>;
    stopServer: () => Promise<LanServerStatus>;
    setServerMode?: (mode: SyncMode) => Promise<LanServerStatus>;
    deduplicateLocal?: () => Promise<DeduplicateResult>;
    getSyncConfig: () => Promise<SyncConfig>;
    saveSyncConfig: (patch: Partial<SyncConfig>) => Promise<SyncConfig>;
    syncWithPeer: (
      url: string,
      token: string,
      options?: { overwriteLocalFromPeer?: boolean },
    ) => Promise<SyncRunResult>;
    onRemoteSync?: (cb: () => void) => () => void;
  };
}

