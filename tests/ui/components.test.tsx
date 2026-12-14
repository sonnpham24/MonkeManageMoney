import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QuickAmountInput } from '../../src/renderer/components/QuickAmountInput';
import { AppProvider } from '../../src/renderer/context/AppContext';
import { TransactionModal } from '../../src/renderer/components/TransactionModal';
import { PinLockScreen } from '../../src/renderer/components/PinLockScreen';
import { TransactionsPage } from '../../src/renderer/pages/TransactionsPage';
import { ImportExportPage } from '../../src/renderer/pages/ImportExportPage';
import { Sidebar } from '../../src/renderer/components/Sidebar';
import { WalletsPage } from '../../src/renderer/pages/WalletsPage';
import { DashboardPage } from '../../src/renderer/pages/DashboardPage';
import { SettingsPage } from '../../src/renderer/pages/SettingsPage';
import { ReceiptQueuePage } from '../../src/renderer/pages/ReceiptQueuePage';
import { UpdateModal } from '../../src/renderer/components/UpdateModal';
import { PhoneSyncPage } from '../../src/renderer/pages/PhoneSyncPage';
import type { MonkeApi } from '../../src/shared/types';

vi.mock('qrcode', () => ({
  default: {
    toDataURL: vi.fn().mockResolvedValue('data:image/png;base64,MOCK_QR'),
  },
}));

vi.mock('html5-qrcode', () => ({
  Html5Qrcode: vi.fn().mockImplementation(() => ({
    start: vi.fn().mockResolvedValue(undefined),
    stop: vi.fn().mockResolvedValue(undefined),
    clear: vi.fn(),
  })),
}));

function createMockApi(overrides?: Partial<MonkeApi>): MonkeApi {
  return {
    settings: {
      get: vi.fn().mockResolvedValue({
        language: 'vi',
        primaryCurrency: 'VND',
        theme: 'light',
        pinEnabled: false,
      }),
      update: vi.fn().mockResolvedValue({
        language: 'vi',
        primaryCurrency: 'VND',
        theme: 'light',
        pinEnabled: false,
      }),
    },
    pin: {
      isLocked: vi.fn().mockResolvedValue(false),
      verify: vi.fn().mockResolvedValue(true),
      enable: vi.fn().mockResolvedValue({ recoveryCode: 'ABCD-EFGH-2345' }),
      disable: vi.fn().mockResolvedValue(true),
      resetWithRecovery: vi.fn().mockResolvedValue(true),
      factoryReset: vi.fn().mockResolvedValue(undefined),
    },
    wallets: {
      list: vi.fn().mockResolvedValue([
        {
          id: 1,
          name: 'Tiền mặt',
          type: 'cash',
          currency: 'VND',
          exchangeRate: 1,
          initialBalance: 0,
          currentBalance: 1000000,
          isArchived: false,
          transactionCount: 0,
          createdAt: '2026-12-01T00:00',
        },
        {
          id: 2,
          name: 'USD Bank',
          type: 'bank',
          currency: 'USD',
          exchangeRate: 25000,
          initialBalance: 0,
          currentBalance: 100,
          isArchived: false,
          transactionCount: 0,
          createdAt: '2026-12-01T00:00',
        },
      ]),
      create: vi.fn(),
      update: vi.fn(),
      archive: vi.fn(),
      remove: vi.fn(),
    },
    categories: {
      list: vi.fn().mockResolvedValue([
        {
          id: 1,
          name: 'Ăn uống',
          kind: 'expense',
          icon: 'Utensils',
          color: '#f97316',
          isDefault: true,
          isArchived: false,
          transactionCount: 0,
        },
      ]),
      create: vi.fn(),
      update: vi.fn(),
      archive: vi.fn(),
      remove: vi.fn(),
    },
    transactions: {
      list: vi.fn().mockResolvedValue([]),
      listTags: vi.fn().mockResolvedValue(['an-trua']),
      create: vi.fn().mockResolvedValue({}),
      update: vi.fn(),
      duplicate: vi.fn(),
      remove: vi.fn(),
      suggest: vi.fn().mockResolvedValue({ categoryId: null, tags: [] }),
    },
    budgets: {
      listStatuses: vi.fn().mockResolvedValue([]),
      upsert: vi.fn(),
      remove: vi.fn(),
    },
    recurring: {
      listRules: vi.fn().mockResolvedValue([]),
      createRule: vi.fn(),
      updateRule: vi.fn(),
      removeRule: vi.fn(),
      syncDue: vi.fn().mockResolvedValue([]),
      listPending: vi.fn().mockResolvedValue([]),
      approvePending: vi.fn(),
      skipPending: vi.fn(),
    },
    receipts: {
      listPending: vi.fn().mockResolvedValue([]),
      ocrImageDataUrl: vi.fn().mockResolvedValue({
        rawText: 'TECHCOMBANK\nVND 95,000\n08/12/2026 09:30\nLời nhắn: Banh mi',
        parsed: {
          type: 'expense',
          amount: 95000,
          occurredAt: '2026-12-08T09:30',
          note: 'Banh mi',
          referenceCode: '',
          fingerprint: 'tx:expense:95000:2026-12-08T09:30:banh mi',
          bankHint: 'Techcombank',
        },
      }),
      createFromOcr: vi.fn(),
      approve: vi.fn(),
      discard: vi.fn(),
    },
    dashboard: {
      getSummary: vi.fn().mockResolvedValue({
        dateFrom: '2026-12-01T00:00',
        dateTo: '2026-12-31T23:59',
        totalBalancePrimary: 3500000,
        totalIncomePrimary: 0,
        totalExpensePrimary: 0,
        netPrimary: 0,
        wallets: [],
        categoryBreakdown: [],
        trend: [],
        tagStats: [],
        recentTransactions: [],
      }),
    },
    importExport: {
      exportTransactions: vi.fn(),
      downloadTemplate: vi.fn(),
      pickAndParseSpreadsheet: vi.fn(),
      previewImport: vi.fn(),
      commitImport: vi.fn(),
    },
    backup: {
      exportJson: vi.fn(),
      importJson: vi.fn(),
      exportDb: vi.fn(),
    },
    updater: {
      getState: vi.fn().mockResolvedValue({
        status: 'idle',
        currentVersion: '1.0.0',
        availableVersion: null,
        releaseNotes: null,
        downloadPercent: 0,
        errorMessage: null,
      }),
      checkForUpdates: vi.fn().mockResolvedValue({
        status: 'not-available',
        currentVersion: '1.0.0',
        availableVersion: null,
        releaseNotes: null,
        downloadPercent: 0,
        errorMessage: null,
      }),
      downloadUpdate: vi.fn().mockResolvedValue(undefined),
      installUpdate: vi.fn().mockResolvedValue(undefined),
      onStateChange: vi.fn().mockReturnValue(() => {}),
    },
    sync: {
      getServerStatus: vi.fn().mockResolvedValue({
        running: false,
        urls: [],
        port: null,
        token: null,
        mode: 'merge',
        apkUrl: 'https://github.com/sonnpham24/MonkeManageMoney/releases/latest/download/MonkeManageMoney.apk',
        lanApkUrl: null,
      }),
      startServer: vi.fn().mockResolvedValue({
        running: true,
        urls: ['http://192.168.1.10:51234'],
        port: 51234,
        token: 'ABC123',
        mode: 'merge',
        apkUrl: 'https://github.com/sonnpham24/MonkeManageMoney/releases/latest/download/MonkeManageMoney.apk',
        lanApkUrl: null,
      }),
      stopServer: vi.fn().mockResolvedValue({
        running: false,
        urls: [],
        port: null,
        token: null,
        mode: 'merge',
        apkUrl: 'https://github.com/sonnpham24/MonkeManageMoney/releases/latest/download/MonkeManageMoney.apk',
        lanApkUrl: null,
      }),
      setServerMode: vi.fn().mockResolvedValue({
        running: false,
        urls: [],
        port: null,
        token: null,
        mode: 'adopt_phone',
        apkUrl: 'https://github.com/sonnpham24/MonkeManageMoney/releases/latest/download/MonkeManageMoney.apk',
        lanApkUrl: null,
      }),
      deduplicateLocal: vi.fn().mockResolvedValue({
        removedCategories: 0,
        removedWallets: 0,
        removedTransactions: 0,
        removedBudgets: 0,
        removedRecurring: 0,
      }),
      getSyncConfig: vi.fn().mockResolvedValue({
        pairedUrl: null,
        token: null,
        lastSyncedAt: null,
      }),
      saveSyncConfig: vi.fn().mockResolvedValue({
        pairedUrl: null,
        token: null,
        lastSyncedAt: null,
      }),
      syncWithPeer: vi.fn().mockResolvedValue({
        ok: true,
        syncedAt: '2026-12-03T10:00:00.000Z',
        pushed: 1,
        pulled: 2,
      }),
      onRemoteSync: vi.fn().mockReturnValue(() => {}),
    },
    ...overrides,
  };
}

describe('UI Components', () => {
  beforeEach(() => {
    window.api = createMockApi();
  });

  it('QuickAmountInput formats live thousand dots and evaluates math expressions on Enter', () => {
    const onChange = vi.fn();
    render(
      <QuickAmountInput
        value={null}
        onChange={onChange}
        currency="VND"
        language="vi"
      />,
    );

    const input = screen.getByRole('textbox') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '100000' } });
    expect(input.value).toBe('100.000');
    expect(onChange).toHaveBeenLastCalledWith(100000);

    fireEvent.change(input, { target: { value: '50000+15000' } });
    expect(input.value).toBe('50.000+15.000');
    expect(screen.getByText(/65\.000/)).toBeInTheDocument();

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(input.value).toBe('65.000');
    expect(onChange).toHaveBeenLastCalledWith(65000);
  });

  it('PinLockScreen verifies PIN and displays error on wrong PIN', async () => {
    window.api = createMockApi({
      pin: {
        isLocked: vi.fn().mockResolvedValue(true),
        verify: vi.fn().mockResolvedValue(false),
        enable: vi.fn(),
        disable: vi.fn(),
        resetWithRecovery: vi.fn().mockResolvedValue(true),
        factoryReset: vi.fn(),
      },
    });

    render(
      <AppProvider>
        <PinLockScreen />
      </AppProvider>,
    );

    const input = await screen.findByPlaceholderText('••••');
    fireEvent.change(input, { target: { value: '9999' } });
    fireEvent.click(screen.getByRole('button', { name: 'Mở khóa' }));

    expect(await screen.findByText('Mã PIN không đúng')).toBeInTheDocument();
  });

  it('TransactionModal submits cross-currency transfer with suggested amount and manual override', async () => {
    const createSpy = vi.fn().mockResolvedValue({});
    window.api = createMockApi({
      transactions: {
        list: vi.fn().mockResolvedValue([]),
        listTags: vi.fn().mockResolvedValue([]),
        create: createSpy,
        update: vi.fn(),
        duplicate: vi.fn(),
        remove: vi.fn(),
        suggest: vi.fn().mockResolvedValue({ categoryId: null, tags: [] }),
      },
    });

    function Wrapper() {
      const [open, setOpen] = React.useState(false);
      return (
        <AppProvider>
          <TestLauncher onReady={(fn) => (!open ? (setOpen(true), fn()) : undefined)} />
          <TransactionModal />
        </AppProvider>
      );
    }

    const { useApp } = await import('../../src/renderer/context/AppContext');
    function TestLauncher({ onReady }: { onReady: (fn: () => void) => void }) {
      const { openNewTxModal, wallets, isLoading } = useApp();
      React.useEffect(() => {
        if (!isLoading && wallets.length > 0) {
          onReady(openNewTxModal);
        }
      }, [isLoading, wallets.length, onReady, openNewTxModal]);
      return null;
    }

    render(<Wrapper />);

    const transferTab = await screen.findByRole('button', { name: 'Chuyển khoản' });
    fireEvent.click(transferTab);

    const inputs = screen.getAllByRole('textbox') as HTMLInputElement[];
    // inputs[0] is source amount
    fireEvent.change(inputs[0], { target: { value: '2500000' } });

    await waitFor(() => {
      expect(screen.getByText(/Gợi ý theo tỷ giá: \$100\.00|Gợi ý theo tỷ giá: 100/)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Thêm' }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'transfer',
          amount: 2500000,
          walletId: 1,
          destinationWalletId: 2,
          destinationAmount: 100,
        }),
      );
    });
  });

  it('TransactionsPage filters by search and confirms before deleting', async () => {
    const removeSpy = vi.fn().mockResolvedValue(undefined);
    const listSpy = vi.fn().mockResolvedValue([
      {
        id: 77,
        type: 'expense',
        amount: 45000,
        walletId: 1,
        destinationWalletId: null,
        destinationAmount: null,
        categoryId: 1,
        categoryIds: [1],
        occurredAt: '2026-12-03T09:00',
        note: 'Banh mi',
        tags: ['sang'],
        recurringId: null,
        createdAt: '2026-12-03T09:00',
        updatedAt: '2026-12-03T09:00',
        walletName: 'Tiền mặt',
        walletCurrency: 'VND',
        walletExchangeRate: 1,
        destinationWalletName: null,
        destinationWalletCurrency: null,
        categoryName: 'Ăn uống',
        categoryColor: '#f97316',
        categoryIcon: 'Utensils',
        categories: [{ id: 1, name: 'Ăn uống', color: '#f97316', icon: 'Utensils' }],
        primaryAmount: 45000,
      },
    ]);

    window.api = createMockApi({
      transactions: {
        list: listSpy,
        listTags: vi.fn().mockResolvedValue(['sang']),
        create: vi.fn(),
        update: vi.fn(),
        duplicate: vi.fn(),
        remove: removeSpy,
        suggest: vi.fn().mockResolvedValue({ categoryId: null, tags: [] }),
      },
    });

    const ref = React.createRef<HTMLInputElement>();
    render(
      <AppProvider>
        <TransactionsPage searchInputRef={ref} />
      </AppProvider>,
    );

    expect(await screen.findByText('Banh mi')).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText(/Tìm tên giao dịch/);
    fireEvent.change(searchInput, { target: { value: 'Banh' } });

    await waitFor(() => {
      expect(listSpy).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'Banh' }));
    });

    fireEvent.click(screen.getByTitle('Xóa'));
    expect(await screen.findByText('Xác nhận xóa giao dịch')).toBeInTheDocument();
    const deleteButtons = screen.getAllByRole('button', { name: 'Xóa' });
    fireEvent.click(deleteButtons[deleteButtons.length - 1]);

    await waitFor(() => {
      expect(removeSpy).toHaveBeenCalledWith(77);
    });
  });

  it('ImportExportPage runs column mapping, preview, and commit flow', async () => {
    const commitSpy = vi.fn().mockResolvedValue({ importedCount: 1, skippedCount: 0 });
    window.api = createMockApi({
      importExport: {
        exportTransactions: vi.fn(),
        downloadTemplate: vi.fn(),
        pickAndParseSpreadsheet: vi.fn().mockResolvedValue({
          canceled: false,
          fileName: 'expenses.csv',
          data: {
            headers: ['date', 'type', 'amount', 'wallet', 'category', 'note'],
            rows: [
              {
                date: '2026-12-03',
                type: 'expense',
                amount: '50000',
                wallet: 'Tiền mặt',
                category: 'Ăn uống',
                note: 'Pho',
              },
            ],
          },
        }),
        previewImport: vi.fn().mockResolvedValue([
          {
            rowNumber: 1,
            valid: true,
            error: null,
            parsed: {
              occurredAt: '2026-12-03T09:00',
              type: 'expense',
              amount: 50000,
              walletName: 'Tiền mặt',
              destinationWalletName: null,
              destinationAmount: null,
              categoryName: 'Ăn uống',
              note: 'Pho',
              tags: [],
            },
          },
        ]),
        commitImport: commitSpy,
      },
    });

    render(
      <AppProvider>
        <ImportExportPage />
      </AppProvider>,
    );

    const pickBtn = await screen.findByRole('button', { name: 'Chọn file CSV hoặc Excel (.xlsx)' });
    fireEvent.click(pickBtn);

    const previewBtn = await screen.findByRole('button', { name: 'Xem trước dữ liệu trước khi lưu' });
    fireEvent.click(previewBtn);

    const commitBtn = await screen.findByRole('button', { name: /Lưu các dòng hợp lệ \(1\)/ });
    fireEvent.click(commitBtn);

    await waitFor(() => {
      expect(commitSpy).toHaveBeenCalledTimes(1);
    });
  });

  it('Sidebar renders MonkeManageMoney brand without MMM letters', async () => {
    render(
      <AppProvider>
        <Sidebar />
      </AppProvider>,
    );

    expect(await screen.findByText('MonkeManageMoney')).toBeInTheDocument();
    expect(screen.queryByText('MMM')).not.toBeInTheDocument();
    expect(screen.getByAltText('MonkeManageMoney')).toBeInTheDocument();
  });

  it('WalletsPage allows editing currentBalance with auto-save and no Save button', async () => {
    const updateSpy = vi.fn().mockResolvedValue({});
    window.api = createMockApi({
      wallets: {
        list: vi.fn().mockResolvedValue([
          {
            id: 1,
            name: 'Tiền mặt',
            type: 'cash',
            currency: 'VND',
            exchangeRate: 1,
            initialBalance: 0,
            currentBalance: 1000000,
            isArchived: false,
            transactionCount: 1,
            createdAt: '2026-12-01T00:00',
          },
        ]),
        create: vi.fn(),
        update: updateSpy,
        archive: vi.fn(),
        remove: vi.fn(),
      },
    });

    render(
      <AppProvider>
        <WalletsPage />
      </AppProvider>,
    );

    const editBtn = await screen.findByTitle('Sửa');
    fireEvent.click(editBtn);

    expect(await screen.findByText('Sửa thông tin ví')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Lưu' })).not.toBeInTheDocument();

    const textboxes = screen.getAllByRole('textbox') as HTMLInputElement[];
    const balanceBox = textboxes[1];
    expect(balanceBox.value).toBe('1.000.000');

    fireEvent.change(balanceBox, { target: { value: '2500000' } });
    expect(balanceBox.value).toBe('2.500.000');

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 1,
          currentBalance: 2500000,
        }),
      );
    });
  });

  it('DashboardPage displays huge balance in full without truncate class', async () => {
    window.api = createMockApi({
      dashboard: {
        getSummary: vi.fn().mockResolvedValue({
          dateFrom: '2026-12-01T00:00',
          dateTo: '2026-12-31T23:59',
          totalBalancePrimary: 100000000000,
          totalIncomePrimary: 50000000000,
          totalExpensePrimary: 25000000000,
          netPrimary: 25000000000,
          wallets: [],
          categoryBreakdown: [],
          trend: [],
          tagStats: [],
          recentTransactions: [],
        }),
      },
    });

    render(
      <AppProvider>
        <DashboardPage />
      </AppProvider>,
    );

    const fullNumberEl = await screen.findByText(/100\.000\.000\.000/);
    expect(fullNumberEl).not.toHaveClass('truncate');
  });

  it('TransactionModal uses Tên giao dịch and auto-saves when editing without Save button', async () => {
    const updateSpy = vi.fn().mockResolvedValue({});
    window.api = createMockApi({
      transactions: {
        list: vi.fn().mockResolvedValue([]),
        listTags: vi.fn().mockResolvedValue([]),
        create: vi.fn(),
        update: updateSpy,
        duplicate: vi.fn(),
        remove: vi.fn(),
        suggest: vi.fn().mockResolvedValue({ categoryId: null, tags: [] }),
      },
    });

    const { useApp } = await import('../../src/renderer/context/AppContext');
    function EditLauncher() {
      const { openEditTxModal, isLoading } = useApp();
      const launched = React.useRef(false);
      React.useEffect(() => {
        if (!isLoading && !launched.current) {
          launched.current = true;
          openEditTxModal({
            id: 55,
            type: 'expense',
            amount: 50000,
            walletId: 1,
            destinationWalletId: null,
            destinationAmount: null,
            categoryId: 1,
            categoryIds: [1],
            occurredAt: '2026-12-03T09:00',
            note: 'Cà phê',
            tags: [],
            recurringId: null,
            createdAt: '2026-12-03T09:00',
            updatedAt: '2026-12-03T09:00',
            walletName: 'Tiền mặt',
            walletCurrency: 'VND',
            walletExchangeRate: 1,
            destinationWalletName: null,
            destinationWalletCurrency: null,
            categoryName: 'Ăn uống',
            categoryColor: '#f97316',
            categoryIcon: 'Utensils',
            categories: [{ id: 1, name: 'Ăn uống', color: '#f97316', icon: 'Utensils' }],
            primaryAmount: 50000,
          });
        }
      }, [isLoading, openEditTxModal]);
      return null;
    }

    render(
      <AppProvider>
        <EditLauncher />
        <TransactionModal />
      </AppProvider>,
    );

    expect(await screen.findByText('Tên giao dịch')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Lưu' })).not.toBeInTheDocument();

    const inputs = screen.getAllByRole('textbox') as HTMLInputElement[];
    await waitFor(() => {
      expect(inputs[0].value).toBe('50.000');
    });
    expect(updateSpy).not.toHaveBeenCalled();

    fireEvent.change(inputs[0], { target: { value: '75000' } });

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 55,
          amount: 75000,
        }),
      );
    });
  });

  it('SettingsPage resets all data back to initial defaults after confirmation', async () => {
    const resetSpy = vi.fn().mockResolvedValue(undefined);
    window.api = createMockApi({
      pin: {
        isLocked: vi.fn().mockResolvedValue(false),
        verify: vi.fn().mockResolvedValue(true),
        enable: vi.fn(),
        disable: vi.fn(),
        resetWithRecovery: vi.fn(),
        factoryReset: resetSpy,
      },
    });

    render(
      <AppProvider>
        <SettingsPage />
      </AppProvider>,
    );

    const resetBtn = await screen.findByRole('button', { name: 'Xóa toàn bộ dữ liệu' });
    fireEvent.click(resetBtn);

    expect(await screen.findByText('Xác nhận xóa toàn bộ dữ liệu?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));

    await waitFor(() => {
      expect(resetSpy).toHaveBeenCalledTimes(1);
    });
  });

  it('SettingsPage checks updates and UpdateModal prompts user before downloading and installing', async () => {
    const checkSpy = vi.fn().mockResolvedValue({
      status: 'available',
      currentVersion: '1.0.0',
      availableVersion: '1.0.1',
      releaseNotes: 'Fix bugs',
      downloadPercent: 0,
      errorMessage: null,
    });
    const downloadSpy = vi.fn().mockResolvedValue(undefined);
    const installSpy = vi.fn().mockResolvedValue(undefined);
    let listener: ((s: any) => void) | null = null;

    window.api = createMockApi({
      updater: {
        getState: vi.fn().mockResolvedValue({
          status: 'idle',
          currentVersion: '1.0.0',
          availableVersion: null,
          releaseNotes: null,
          downloadPercent: 0,
          errorMessage: null,
        }),
        checkForUpdates: checkSpy,
        downloadUpdate: downloadSpy,
        installUpdate: installSpy,
        onStateChange: vi.fn((cb) => {
          listener = cb;
          return () => {};
        }),
      },
    });

    render(
      <AppProvider>
        <SettingsPage />
        <UpdateModal />
      </AppProvider>,
    );

    const checkBtn = await screen.findByRole('button', { name: 'Kiểm tra cập nhật' });
    fireEvent.click(checkBtn);
    await waitFor(() => expect(checkSpy).toHaveBeenCalledTimes(1));

    // Simulate main process emitting available -> modal asks confirmation
    act(() => {
      listener?.({
        status: 'available',
        currentVersion: '1.0.0',
        availableVersion: '1.0.1',
        releaseNotes: 'Fix bugs',
        downloadPercent: 0,
        errorMessage: null,
      });
    });

    const downloadBtns = await screen.findAllByRole('button', { name: 'Tải bản cập nhật' });
    fireEvent.click(downloadBtns[downloadBtns.length - 1]);
    await waitFor(() => expect(downloadSpy).toHaveBeenCalledTimes(1));

    // Simulate downloaded -> modal asks confirmation to restart & install
    act(() => {
      listener?.({
        status: 'downloaded',
        currentVersion: '1.0.0',
        availableVersion: '1.0.1',
        releaseNotes: 'Fix bugs',
        downloadPercent: 100,
        errorMessage: null,
      });
    });

    const installBtns = await screen.findAllByRole('button', { name: 'Khởi động lại & Cài đặt' });
    fireEvent.click(installBtns[installBtns.length - 1]);
    await waitFor(() => expect(installSpy).toHaveBeenCalledTimes(1));

    // When Android requires unknown-sources permission, keep downloaded state & show clear hint
    act(() => {
      listener?.({
        status: 'downloaded',
        currentVersion: '1.0.0',
        availableVersion: '1.0.1',
        releaseNotes: 'Fix bugs',
        downloadPercent: 100,
        errorMessage: 'INSTALL_PERMISSION_REQUIRED',
      });
    });
    expect(
      (await screen.findAllByText(/Cho phép cài đặt ứng dụng từ nguồn này/)).length,
    ).toBeGreaterThan(0);
  });

  it('PhoneSyncPage toggles Desktop LAN sync server, changes sync mode, deduplicates, and displays QR + pair token', async () => {
    const startServerSpy = vi.fn().mockResolvedValue({
      running: true,
      urls: ['http://192.168.1.55:54321'],
      port: 54321,
      token: 'MONK99',
      mode: 'merge',
      apkUrl: 'https://github.com/sonnpham24/MonkeManageMoney/releases/latest/download/MonkeManageMoney.apk',
      lanApkUrl: null,
    });
    const setModeSpy = vi.fn().mockResolvedValue({
      running: false,
      urls: [],
      port: null,
      token: null,
      mode: 'adopt_phone',
      apkUrl: 'https://github.com/sonnpham24/MonkeManageMoney/releases/latest/download/MonkeManageMoney.apk',
      lanApkUrl: null,
    });
    const dedupSpy = vi.fn().mockResolvedValue({
      removedCategories: 12,
      removedWallets: 1,
      removedTransactions: 0,
      removedBudgets: 0,
      removedRecurring: 0,
    });
    const base = createMockApi();
    window.api = createMockApi({
      sync: {
        ...base.sync,
        startServer: startServerSpy,
        setServerMode: setModeSpy,
        deduplicateLocal: dedupSpy,
      },
    });

    render(
      <AppProvider>
        <PhoneSyncPage />
      </AppProvider>,
    );

    const apkImg = await screen.findByAltText('APK Download QR');
    expect(apkImg).toHaveAttribute('src', 'data:image/png;base64,MOCK_QR');

    const modeSelect = screen.getByLabelText('Chế độ nhận dữ liệu');
    fireEvent.change(modeSelect, { target: { value: 'adopt_phone' } });
    await waitFor(() => expect(setModeSpy).toHaveBeenCalledWith('adopt_phone'));

    const dedupBtn = screen.getByRole('button', { name: 'Dọn dữ liệu trùng' });
    fireEvent.click(dedupBtn);
    await waitFor(() => expect(dedupSpy).toHaveBeenCalledTimes(1));

    const startBtn = await screen.findByRole('button', { name: 'Bật máy chủ đồng bộ Wi-Fi' });
    fireEvent.click(startBtn);
    await waitFor(() => expect(startServerSpy).toHaveBeenCalledTimes(1));

    expect(await screen.findByText('MONK99')).toBeInTheDocument();
    expect(await screen.findByAltText('LAN Pair QR')).toHaveAttribute(
      'src',
      'data:image/png;base64,MOCK_QR',
    );
  });

  it('PhoneSyncPage triggers manual 2-way sync in mobile mode', async () => {
    const syncSpy = vi.fn().mockResolvedValue({
      ok: true,
      syncedAt: '2026-12-03T12:00:00.000Z',
      pushed: 2,
      pulled: 5,
    });
    const base = createMockApi();
    window.api = Object.assign(
      createMockApi({
        sync: {
          ...base.sync,
          syncWithPeer: syncSpy,
        },
      }),
      { __isMobile: true },
    );

    render(
      <AppProvider>
        <PhoneSyncPage />
      </AppProvider>,
    );

    const urlInput = await screen.findByPlaceholderText('http://192.168.1.10:51234');
    const tokenInput = screen.getByPlaceholderText('ABC123');
    fireEvent.change(urlInput, { target: { value: 'http://192.168.1.22:50000' } });
    fireEvent.change(tokenInput, { target: { value: 'xyz789' } });

    const syncBtn = screen.getByRole('button', { name: 'Đồng bộ ngay' });
    fireEvent.click(syncBtn);

    await waitFor(() =>
      expect(syncSpy).toHaveBeenCalledWith('http://192.168.1.22:50000', 'XYZ789'),
    );
  });

  it('TransactionsPage renders occurredAt in dd/mm/yyyy HH:mm format', async () => {
    window.api = createMockApi({
      transactions: {
        list: vi.fn().mockResolvedValue([
          {
            id: 99,
            type: 'expense',
            amount: 55000,
            walletId: 1,
            destinationWalletId: null,
            destinationAmount: null,
            categoryId: 1,
            categoryIds: [1],
            occurredAt: '2026-12-03T14:25',
            note: 'Bún bò',
            tags: [],
            recurringId: null,
            createdAt: '2026-12-03T14:25',
            updatedAt: '2026-12-03T14:25',
            walletName: 'Tiền mặt',
            walletCurrency: 'VND',
            walletExchangeRate: 1,
            destinationWalletName: null,
            destinationWalletCurrency: null,
            categoryName: 'Ăn uống',
            categoryColor: '#f97316',
            categoryIcon: 'Utensils',
            categories: [{ id: 1, name: 'Ăn uống', color: '#f97316', icon: 'Utensils' }],
            primaryAmount: 55000,
          },
        ]),
        listTags: vi.fn().mockResolvedValue([]),
        create: vi.fn(),
        update: vi.fn(),
        duplicate: vi.fn(),
        remove: vi.fn(),
        suggest: vi.fn().mockResolvedValue({ categoryId: null, tags: [] }),
      },
    });

    const inputRef = React.createRef<HTMLInputElement>();
    render(
      <AppProvider>
        <TransactionsPage searchInputRef={inputRef} />
      </AppProvider>,
    );

    expect(await screen.findByText('03/12/2026 14:25')).toBeInTheDocument();
  });

  it('TransactionModal uses dd/mm/yyyy input and blocks saving impossible calendar dates', async () => {
    const createSpy = vi.fn();
    window.api = createMockApi({
      transactions: {
        list: vi.fn().mockResolvedValue([]),
        listTags: vi.fn().mockResolvedValue([]),
        create: createSpy,
        update: vi.fn(),
        duplicate: vi.fn(),
        remove: vi.fn(),
        suggest: vi.fn().mockResolvedValue({ categoryId: null, tags: [] }),
      },
    });

    const { useApp } = await import('../../src/renderer/context/AppContext');
    function NewLauncher() {
      const { openNewTxModal, isLoading } = useApp();
      const launched = React.useRef(false);
      React.useEffect(() => {
        if (!isLoading && !launched.current) {
          launched.current = true;
          openNewTxModal();
        }
      }, [isLoading, openNewTxModal]);
      return null;
    }

    render(
      <AppProvider>
        <NewLauncher />
        <TransactionModal />
      </AppProvider>,
    );

    const dateInput = (await screen.findByLabelText('Ngày')) as HTMLInputElement;
    expect(dateInput.value).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);

    const inputs = screen.getAllByRole('textbox') as HTMLInputElement[];
    fireEvent.change(inputs[0], { target: { value: '50000' } });

    // Type impossible date 31/02/2026
    fireEvent.change(dateInput, { target: { value: '31/02/2026' } });
    expect(await screen.findByText('Ngày không hợp lệ (dd/mm/yyyy)')).toBeInTheDocument();

    const submitBtn = screen.getByRole('button', { name: 'Thêm' });
    fireEvent.click(submitBtn);
    expect(createSpy).not.toHaveBeenCalled();

    // Fix date to valid dd/mm/yyyy -> succeeds
    fireEvent.change(dateInput, { target: { value: '03/12/2026' } });
    fireEvent.click(submitBtn);
    await waitFor(() =>
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          occurredAt: expect.stringMatching(/^2026-12-03T\d{2}:\d{2}$/),
        }),
      ),
    );
  });

  it('DashboardPage custom range rejects inverted dates (Từ ngày > Đến ngày)', async () => {
    const summarySpy = vi.fn().mockResolvedValue({
      dateFrom: '2026-12-01T00:00',
      dateTo: '2026-12-31T23:59',
      totalBalancePrimary: 100000,
      totalIncomePrimary: 0,
      totalExpensePrimary: 0,
      netPrimary: 0,
      wallets: [],
      categoryBreakdown: [],
      trend: [],
      tagStats: [],
      recentTransactions: [],
    });
    window.api = createMockApi({
      dashboard: { getSummary: summarySpy },
    });

    render(
      <AppProvider>
        <DashboardPage />
      </AppProvider>,
    );

    const customBtn = await screen.findByRole('button', { name: 'Tùy chọn' });
    fireEvent.click(customBtn);

    const dateInputs = screen.getAllByPlaceholderText('dd/mm/yyyy') as HTMLInputElement[];
    const callsBeforeInvalid = summarySpy.mock.calls.length;

    // Set end date earlier than start date (01/12/2026 when start is today or later; set start first to 10/12/2026 then end to 05/12/2026)
    fireEvent.change(dateInputs[0], { target: { value: '10/12/2026' } });
    fireEvent.change(dateInputs[1], { target: { value: '05/12/2026' } });

    expect(
      await screen.findByText('Từ ngày không được lớn hơn Đến ngày'),
    ).toBeInTheDocument();
    // Should NOT query summary with inverted range 2026-12-10 -> 2026-12-05
    expect(summarySpy).not.toHaveBeenCalledWith(
      expect.objectContaining({
        dateFrom: '2026-12-10',
        dateTo: '2026-12-05',
      }),
    );
    expect(summarySpy.mock.calls.length).toBeGreaterThanOrEqual(callsBeforeInvalid);
  });

  it('TransactionModal allows selecting multiple categories and requires at least one category', async () => {
    const createSpy = vi.fn().mockResolvedValue({});
    window.api = createMockApi({
      categories: {
        list: vi.fn().mockResolvedValue([
          {
            id: 1,
            name: 'Ăn uống',
            kind: 'expense',
            icon: 'Utensils',
            color: '#f97316',
            isDefault: true,
            isArchived: false,
            transactionCount: 0,
          },
          {
            id: 2,
            name: 'Người yêu',
            kind: 'expense',
            icon: 'Heart',
            color: '#e11d48',
            isDefault: false,
            isArchived: false,
            transactionCount: 0,
          },
        ]),
        create: vi.fn(),
        update: vi.fn(),
        archive: vi.fn(),
        remove: vi.fn(),
      },
      transactions: {
        list: vi.fn().mockResolvedValue([]),
        listTags: vi.fn().mockResolvedValue([]),
        create: createSpy,
        update: vi.fn(),
        duplicate: vi.fn(),
        remove: vi.fn(),
        suggest: vi.fn().mockResolvedValue({ categoryId: null, categoryIds: [], tags: [] }),
      },
    });

    const { useApp } = await import('../../src/renderer/context/AppContext');
    function NewLauncher() {
      const { openNewTxModal, isLoading } = useApp();
      const launched = React.useRef(false);
      React.useEffect(() => {
        if (!isLoading && !launched.current) {
          launched.current = true;
          openNewTxModal();
        }
      }, [isLoading, openNewTxModal]);
      return null;
    }

    render(
      <AppProvider>
        <NewLauncher />
        <TransactionModal />
      </AppProvider>,
    );

    const foodChip = await screen.findByRole('button', { name: 'Ăn uống' });
    const loveChip = await screen.findByRole('button', { name: 'Người yêu' });
    expect(foodChip).toHaveAttribute('aria-pressed', 'true');
    expect(loveChip).toHaveAttribute('aria-pressed', 'false');

    const inputs = screen.getAllByRole('textbox') as HTMLInputElement[];
    fireEvent.change(inputs[0], { target: { value: '120000' } });

    // Uncheck default category -> shows validation & blocks submit
    fireEvent.click(foodChip);
    expect(await screen.findByText('Chọn ít nhất 1 danh mục')).toBeInTheDocument();
    const submitBtn = screen.getByRole('button', { name: 'Thêm' });
    fireEvent.click(submitBtn);
    expect(createSpy).not.toHaveBeenCalled();

    // Select BOTH Ăn uống and Người yêu -> submits both categoryIds
    fireEvent.click(foodChip);
    fireEvent.click(loveChip);
    fireEvent.click(submitBtn);

    await waitFor(() =>
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          amount: 120000,
          categoryId: 1,
          categoryIds: [1, 2],
        }),
      ),
    );
  });

  it('DashboardPage supports lastWeek/lastMonth presets, wallet filtering for Available Cash, and renders insight cards', async () => {
    window.localStorage.removeItem('monke_excluded_available_wallet_ids');
    const summarySpy = vi.fn().mockResolvedValue({
      dateFrom: '2026-12-01T00:00',
      dateTo: '2026-12-31T23:59',
      totalBalancePrimary: 6000000,
      totalIncomePrimary: 10000000,
      totalExpensePrimary: 2500000,
      netPrimary: 7500000,
      overallBudgetPrimary: 4000000,
      overallBudgetMonth: '2026-12',
      spendingPace: {
        savingsRatePercent: 75,
        daysElapsed: 7,
        totalDays: 31,
        avgDailyExpensePrimary: 357143,
        projectedExpensePrimary: 11071433,
        isPeriodCompleted: false,
      },
      categoryComparison: [
        {
          categoryId: 1,
          categoryName: 'Ăn uống',
          color: '#f97316',
          currentPrimary: 1800000,
          previousPrimary: 1200000,
          deltaPrimary: 600000,
          deltaPercent: 50,
        },
      ],
      expenseByWallet: [
        {
          walletId: 1,
          walletName: 'Ví tiêu dùng',
          currency: 'VND',
          totalPrimary: 2500000,
          percentage: 100,
        },
      ],
      topExpenses: [
        {
          id: 99,
          note: 'Đặt tiệc',
          categoryName: 'Ăn uống',
          categoryColor: '#f97316',
          walletName: 'Ví tiêu dùng',
          occurredAt: '2026-12-05T19:00',
          primaryAmount: 1500000,
        },
      ],
      wallets: [
        {
          id: 1,
          name: 'Ví tiêu dùng',
          type: 'cash',
          currency: 'VND',
          exchangeRate: 1,
          initialBalance: 0,
          currentBalance: 1000000,
          isArchived: false,
          createdAt: '2026-12-01T00:00',
        },
        {
          id: 2,
          name: 'Ví tiết kiệm',
          type: 'bank',
          currency: 'VND',
          exchangeRate: 1,
          initialBalance: 0,
          currentBalance: 5000000,
          isArchived: false,
          createdAt: '2026-12-01T00:00',
        },
      ],
      categoryBreakdown: [],
      trend: [],
      tagStats: [],
      recentTransactions: [],
    });

    window.api = createMockApi({
      dashboard: { getSummary: summarySpy },
    });

    const { unmount } = render(
      <AppProvider>
        <DashboardPage />
      </AppProvider>,
    );

    // Preset buttons include Tuần trước and Tháng trước
    const lastWeekBtn = await screen.findByRole('button', { name: 'Tuần trước' });
    const lastMonthBtn = screen.getByRole('button', { name: 'Tháng trước' });
    fireEvent.click(lastWeekBtn);
    await waitFor(() =>
      expect(summarySpy).toHaveBeenCalledWith(expect.objectContaining({ preset: 'lastWeek' })),
    );
    fireEvent.click(lastMonthBtn);
    await waitFor(() =>
      expect(summarySpy).toHaveBeenCalledWith(expect.objectContaining({ preset: 'lastMonth' })),
    );

    // Insight sections render cleanly
    const walletBalancesHeading = screen.getByText('Số dư từng ví');
    const presetChartHeading = screen.getByText('Tổng Thu vs Chi trong kỳ');
    expect(
      walletBalancesHeading.compareDocumentPosition(presetChartHeading) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.getByText(/7\/31 ngày/)).toBeInTheDocument();
    expect(screen.getByText('Chi tiêu vs Ngân sách tháng vs Số tiền hiện có')).toBeInTheDocument();
    expect(screen.getByText('Tỉ lệ tiết kiệm & Nhịp độ chi tiêu')).toBeInTheDocument();
    expect(screen.getByText('Biến động danh mục so với kỳ trước')).toBeInTheDocument();
    expect(screen.getByText('Khoản chi lớn & Tỷ trọng theo Ví')).toBeInTheDocument();
    expect(screen.getByText('Đặt tiệc')).toBeInTheDocument();
    expect(screen.getByText('75%')).toBeInTheDocument();

    // Available balance starts at 6.000.000 ₫ (both wallets)
    expect(screen.getByTestId('available-balance-value')).toHaveTextContent(/6\.000\.000/);

    // Uncheck "Ví tiết kiệm" -> immediately drops Available balance to 1.000.000 ₫
    fireEvent.click(screen.getByRole('button', { name: /Chọn ví tính số dư/ }));
    const savingsCheckbox = screen.getByLabelText(/Ví tiết kiệm/);
    fireEvent.click(savingsCheckbox);

    await waitFor(() =>
      expect(screen.getByTestId('available-balance-value')).toHaveTextContent(/1\.000\.000/),
    );

    // Selection persists after unmount & remount
    unmount();
    render(
      <AppProvider>
        <DashboardPage />
      </AppProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('available-balance-value')).toHaveTextContent(/1\.000\.000/),
    );
  });

  it('TransactionsPage period filter includes Tuần trước and Tháng trước options', async () => {
    window.api = createMockApi();
    render(
      <AppProvider>
        <TransactionsPage />
      </AppProvider>,
    );
    expect(await screen.findByRole('option', { name: 'Tuần trước' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Tháng trước' })).toBeInTheDocument();
  });

  it('index.css defines high-contrast Recharts tooltip label and background rules for light and dark themes', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const css = fs.readFileSync(
      path.resolve(process.cwd(), 'src/renderer/index.css'),
      'utf8',
    );
    expect(css).toContain('.recharts-default-tooltip');
    expect(css).toContain('.recharts-tooltip-label');
    expect(css).toContain('.dark .recharts-default-tooltip');
    expect(css).toContain('.dark .recharts-tooltip-label');
  });

  it('ReceiptQueuePage uploads receipt image, approves via TransactionModal, and discards items', async () => {
    const pendingItem = {
      id: 77,
      status: 'pending' as const,
      source: 'android_share' as const,
      type: 'expense' as const,
      amount: 165000,
      walletId: 1,
      walletName: 'Tiền mặt',
      categoryIds: [1],
      categoryNames: ['Ăn uống'],
      occurredAt: '2026-12-08T12:15',
      note: 'Com trua Techcombank',
      tags: [],
      referenceCode: 'FT26342999000',
      fingerprint: 'ref:FT26342999000',
      rawText: 'TECHCOMBANK\nVND 165,000',
      createdAt: '2026-12-08T12:16:00.000Z',
    };
    const approveSpy = vi.fn().mockResolvedValue({ id: 500 });
    const discardSpy = vi.fn().mockResolvedValue(undefined);
    const createFromOcrSpy = vi.fn().mockResolvedValue({ receipt: pendingItem, deduplicated: false });
    const ocrSpy = vi.fn().mockResolvedValue({
      rawText: pendingItem.rawText,
      parsed: {
        type: 'expense' as const,
        amount: 165000,
        occurredAt: '2026-12-08T12:15',
        note: 'Com trua Techcombank',
        referenceCode: 'FT26342999000',
        fingerprint: 'ref:FT26342999000',
        bankHint: 'Techcombank',
      },
    });

    window.api = createMockApi({
      receipts: {
        listPending: vi.fn().mockResolvedValue([pendingItem]),
        ocrImageDataUrl: ocrSpy,
        createFromOcr: createFromOcrSpy,
        approve: approveSpy,
        discard: discardSpy,
      },
    });

    const { container } = render(
      <AppProvider>
        <ReceiptQueuePage />
        <TransactionModal />
      </AppProvider>,
    );

    expect(await screen.findByText('Com trua Techcombank')).toBeInTheDocument();
    expect(screen.getByText(/FT26342999000/)).toBeInTheDocument();

    // Upload image triggers OCR + createFromOcr
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const fakeFile = new File(['fake-png-bytes'], 'receipt.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [fakeFile] } });
    await waitFor(() => expect(ocrSpy).toHaveBeenCalled());
    await waitFor(() => expect(createFromOcrSpy).toHaveBeenCalled());

    // Approve opens prefilled TransactionModal -> submit calls receipts.approve
    fireEvent.click(screen.getByRole('button', { name: 'Sửa & Xác nhận' }));
    const submitBtn = await screen.findByRole('button', { name: 'Thêm' });
    fireEvent.click(submitBtn);
    await waitFor(() =>
      expect(approveSpy).toHaveBeenCalledWith(
        77,
        expect.objectContaining({
          type: 'expense',
          amount: 165000,
          walletId: 1,
          note: 'Com trua Techcombank',
        }),
      ),
    );

    // Discard calls receipts.discard
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ qua' }));
    await waitFor(() => expect(discardSpy).toHaveBeenCalledWith(77));
  });
});
