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
import { UpdateModal } from '../../src/renderer/components/UpdateModal';
import type { MonkeApi } from '../../src/shared/types';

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
  });
});
