import type { Language } from './types';

export interface I18nDict {
  appName: string;
  nav: {
    dashboard: string;
    transactions: string;
    wallets: string;
    categories: string;
    budgets: string;
    recurring: string;
    receipts: string;
    importExport: string;
    settings: string;
    phoneSync: string;
  };
  common: {
    addQuick: string;
    add: string;
    save: string;
    autoSaving: string;
    autoSaved: string;
    cancel: string;
    delete: string;
    edit: string;
    duplicate: string;
    archive: string;
    restore: string;
    confirm: string;
    close: string;
    search: string;
    all: string;
    reset: string;
    loading: string;
    noData: string;
    actions: string;
    archived: string;
    showArchived: string;
    status: string;
    active: string;
    paused: string;
  };
  txTypes: {
    income: string;
    expense: string;
    transfer: string;
  };
  periods: {
    day: string;
    week: string;
    lastWeek: string;
    month: string;
    lastMonth: string;
    year: string;
    custom: string;
  };
  frequencies: {
    daily: string;
    weekly: string;
    monthly: string;
    yearly: string;
  };
  dashboard: {
    title: string;
    totalBalance: string;
    totalIncome: string;
    totalExpense: string;
    netCashflow: string;
    presetIncomeExpense: string;
    budgetVsAvailable: string;
    budgetLabel: string;
    availableBalanceLabel: string;
    selectWallets: string;
    selectAllWallets: string;
    noOverallBudget: string;
    setBudgetNow: string;
    spendingPaceTitle: string;
    savingsRate: string;
    avgDailySpend: string;
    projectedPeriodSpend: string;
    periodEnded: string;
    overProjectedBudget: string;
    categoryComparisonTitle: string;
    currentPeriod: string;
    previousPeriod: string;
    newInPeriod: string;
    topExpensesAndWallets: string;
    topExpenses: string;
    expenseByWallet: string;
    categoryBreakdown: string;
    incomeVsExpense: string;
    walletBalances: string;
    tagStats: string;
    recentTransactions: string;
    pendingRecurringBanner: string;
    pendingReceiptBanner: string;
    reviewNow: string;
    expenseView: string;
    incomeView: string;
  };
  transactions: {
    title: string;
    newTitle: string;
    editTitle: string;
    amount: string;
    amountHint: string;
    wallet: string;
    fromWallet: string;
    toWallet: string;
    destinationAmount: string;
    suggestedAmount: string;
    category: string;
    date: string;
    time: string;
    note: string;
    tags: string;
    tagsPlaceholder: string;
    searchPlaceholder: string;
    sortNewest: string;
    sortOldest: string;
    sortAmountDesc: string;
    sortAmountAsc: string;
    confirmDeleteTitle: string;
    confirmDeleteMsg: string;
    suggestionApplied: string;
    applySuggestion: string;
    mustSelectDifferentWallet: string;
    amountPositive: string;
    invalidDate: string;
    invalidTime: string;
    invalidDateRange: string;
    selectAtLeastOneCategory: string;
  };
  wallets: {
    title: string;
    newWallet: string;
    editWallet: string;
    name: string;
    type: string;
    currency: string;
    exchangeRate: string;
    exchangeRateHint: string;
    initialBalance: string;
    currentBalance: string;
    archiveReason: string;
    types: {
      cash: string;
      bank: string;
      ewallet: string;
      other: string;
    };
  };
  categories: {
    title: string;
    newCategory: string;
    editCategory: string;
    name: string;
    kind: string;
    color: string;
    icon: string;
    archiveReason: string;
  };
  budgets: {
    title: string;
    monthLabel: string;
    overallBudget: string;
    setOverallBudget: string;
    addCategoryBudget: string;
    limitAmount: string;
    spentAmount: string;
    remaining: string;
    statusOk: string;
    statusWarning: string;
    statusExceeded: string;
  };
  recurring: {
    title: string;
    pendingTitle: string;
    rulesTitle: string;
    newRule: string;
    editRule: string;
    frequency: string;
    nextDueDate: string;
    approve: string;
    skip: string;
    noPending: string;
    dueDate: string;
  };
  importExport: {
    title: string;
    exportSection: string;
    exportCsv: string;
    exportXlsx: string;
    downloadTemplateCsv: string;
    downloadTemplateXlsx: string;
    importSection: string;
    pickFile: string;
    columnMapping: string;
    previewTitle: string;
    commitImport: string;
    validRows: string;
    invalidRows: string;
    importSuccess: string;
    backupSection: string;
    exportBackupJson: string;
    importBackupJson: string;
    exportBackupDb: string;
    backupWarning: string;
  };
  settings: {
    title: string;
    language: string;
    primaryCurrency: string;
    theme: string;
    themeLight: string;
    themeDark: string;
    security: string;
    pinEnabled: string;
    enablePin: string;
    disablePin: string;
    enterPin: string;
    confirmPin: string;
    pinMismatch: string;
    pinFormat: string;
    recoveryCodeTitle: string;
    recoveryCodeWarning: string;
    iSavedRecoveryCode: string;
    shortcutsTitle: string;
    resetDataTitle: string;
    resetDataDesc: string;
    resetDataBtn: string;
    resetConfirmTitle: string;
    resetConfirmMsg: string;
    resetSuccess: string;
  };
  updater: {
    title: string;
    currentVersion: string;
    checkBtn: string;
    checking: string;
    upToDate: string;
    availableTitle: string;
    availableMsg: string;
    downloadBtn: string;
    laterBtn: string;
    downloading: string;
    downloadedTitle: string;
    downloadedMsg: string;
    restartInstallBtn: string;
    androidPermissionHint: string;
    notPackaged: string;
    errorPrefix: string;
  };
  phoneSync: {
    title: string;
    installTitle: string;
    installDesc: string;
    lanServerTitle: string;
    startServer: string;
    stopServer: string;
    serverRunning: string;
    serverStopped: string;
    pairTokenLabel: string;
    lanAddressLabel: string;
    scanOnPhoneHint: string;
    mobileSectionTitle: string;
    scanQrBtn: string;
    stopCameraBtn: string;
    peerUrlLabel: string;
    tokenInputLabel: string;
    syncNowBtn: string;
    syncing: string;
    syncSuccess: string;
    syncFailed: string;
    lastSynced: string;
    neverSynced: string;
    invalidQr: string;
    syncModeLabel: string;
    modeMerge: string;
    modeAdoptPhone: string;
    modePushPc: string;
    modeHint: string;
    overwritePhoneOption: string;
    dedupBtn: string;
    dedupDone: string;
  };
  receipts: {
    title: string;
    subtitle: string;
    uploadBtn: string;
    pasteHint: string;
    scanning: string;
    scanFailed: string;
    addedCount: string;
    duplicateSkipped: string;
    defaultWalletLabel: string;
    noneWalletOption: string;
    emptyTitle: string;
    emptyHint: string;
    approveBtn: string;
    discardBtn: string;
    missingAmount: string;
    sourceShare: string;
    sourceUpload: string;
    rawOcrToggle: string;
    refCodeLabel: string;
    approvedToast: string;
    discardedToast: string;
  };
  pinLock: {
    title: string;
    subtitle: string;
    unlock: string;
    wrongPin: string;
    forgotPin: string;
    recoveryTitle: string;
    recoveryCodeLabel: string;
    newPinLabel: string;
    resetPinBtn: string;
    wrongRecoveryCode: string;
    factoryResetBtn: string;
    factoryResetConfirm: string;
  };
}

export const DICTIONARIES: Record<Language, I18nDict> = {
  vi: {
    appName: 'MonkeManageMoney',
    nav: {
      dashboard: 'Tổng quan',
      transactions: 'Giao dịch',
      wallets: 'Ví tiền',
      categories: 'Danh mục',
      budgets: 'Ngân sách',
      recurring: 'Định kỳ',
      receipts: 'Biên lai chờ',
      importExport: 'Xuất / Nhập',
      settings: 'Cài đặt',
      phoneSync: 'Đồng bộ ĐT',
    },
    common: {
      addQuick: 'Thêm nhanh',
      add: 'Thêm',
      save: 'Lưu',
      autoSaving: 'Đang tự động lưu...',
      autoSaved: 'Đã tự động lưu',
      cancel: 'Hủy',
      delete: 'Xóa',
      edit: 'Sửa',
      duplicate: 'Nhân bản',
      archive: 'Lưu trữ',
      restore: 'Khôi phục',
      confirm: 'Xác nhận',
      close: 'Đóng',
      search: 'Tìm kiếm',
      all: 'Tất cả',
      reset: 'Đặt lại',
      loading: 'Đang tải...',
      noData: 'Chưa có dữ liệu',
      actions: 'Thao tác',
      archived: 'Đã lưu trữ',
      showArchived: 'Hiện mục đã lưu trữ',
      status: 'Trạng thái',
      active: 'Đang chạy',
      paused: 'Tạm dừng',
    },
    txTypes: {
      income: 'Thu nhập',
      expense: 'Chi tiêu',
      transfer: 'Chuyển khoản',
    },
    periods: {
      day: 'Hôm nay',
      week: 'Tuần này',
      lastWeek: 'Tuần trước',
      month: 'Tháng này',
      lastMonth: 'Tháng trước',
      year: 'Năm nay',
      custom: 'Tùy chọn',
    },
    frequencies: {
      daily: 'Hàng ngày',
      weekly: 'Hàng tuần',
      monthly: 'Hàng tháng',
      yearly: 'Hàng năm',
    },
    dashboard: {
      title: 'Tổng quan tài chính',
      totalBalance: 'Tổng số dư quy đổi',
      totalIncome: 'Tổng thu trong kỳ',
      totalExpense: 'Tổng chi trong kỳ',
      netCashflow: 'Chênh lệch Thu - Chi',
      presetIncomeExpense: 'Tổng Thu vs Chi trong kỳ',
      budgetVsAvailable: 'Chi tiêu vs Ngân sách tháng vs Số tiền hiện có',
      budgetLabel: 'Ngân sách tháng',
      availableBalanceLabel: 'Số tiền hiện có',
      selectWallets: 'Chọn ví tính số dư',
      selectAllWallets: 'Chọn tất cả',
      noOverallBudget: 'Chưa đặt ngân sách tổng tháng này',
      setBudgetNow: 'Đặt ngân sách',
      spendingPaceTitle: 'Tỉ lệ tiết kiệm & Nhịp độ chi tiêu',
      savingsRate: 'Tỉ lệ tiết kiệm',
      avgDailySpend: 'TB chi / ngày',
      projectedPeriodSpend: 'Dự báo hết kỳ',
      periodEnded: 'Đã kết thúc kỳ',
      overProjectedBudget: 'Có nguy cơ vượt ngân sách tháng',
      categoryComparisonTitle: 'Biến động danh mục so với kỳ trước',
      currentPeriod: 'Kỳ này',
      previousPeriod: 'Kỳ trước',
      newInPeriod: 'Mới',
      topExpensesAndWallets: 'Khoản chi lớn & Tỷ trọng theo Ví',
      topExpenses: 'Top 5 khoản chi lớn nhất',
      expenseByWallet: 'Chi tiêu theo Ví',
      categoryBreakdown: 'Cơ cấu theo danh mục',
      incomeVsExpense: 'Xu hướng Thu vs Chi',
      walletBalances: 'Số dư từng ví',
      tagStats: 'Thống kê theo Nhãn (Tag)',
      recentTransactions: 'Giao dịch gần đây',
      pendingRecurringBanner: 'Có giao dịch định kỳ đến hạn chờ bạn xác nhận',
      pendingReceiptBanner: 'Có biên lai ngân hàng đang chờ bạn kiểm tra & xác nhận',
      reviewNow: 'Kiểm tra ngay',
      expenseView: 'Chi tiêu',
      incomeView: 'Thu nhập',
    },
    transactions: {
      title: 'Lịch sử giao dịch',
      newTitle: 'Thêm giao dịch mới',
      editTitle: 'Chỉnh sửa giao dịch',
      amount: 'Số tiền',
      amountHint: 'Hỗ trợ phép tính nhanh, ví dụ: 50000+15000',
      wallet: 'Ví nguồn',
      fromWallet: 'Từ ví',
      toWallet: 'Đến ví',
      destinationAmount: 'Số tiền thực nhận ở ví đích',
      suggestedAmount: 'Gợi ý theo tỷ giá',
      category: 'Danh mục',
      date: 'Ngày',
      time: 'Giờ',
      note: 'Tên giao dịch',
      tags: 'Nhãn (Tag)',
      tagsPlaceholder: 'Ví dụ: an-trua, cong-viec (cách nhau dấu phẩy)',
      searchPlaceholder: 'Tìm tên giao dịch... (Ctrl+F)',
      sortNewest: 'Mới nhất trước',
      sortOldest: 'Cũ nhất trước',
      sortAmountDesc: 'Số tiền lớn -> nhỏ',
      sortAmountAsc: 'Số tiền nhỏ -> lớn',
      confirmDeleteTitle: 'Xác nhận xóa giao dịch',
      confirmDeleteMsg: 'Xóa giao dịch này sẽ hoàn lại số dư tương ứng cho ví. Bạn chắc chắn muốn xóa?',
      suggestionApplied: 'Đã tự gợi ý từ thói quen trước đó',
      applySuggestion: 'Áp dụng gợi ý',
      mustSelectDifferentWallet: 'Ví nguồn và ví đích phải khác nhau',
      amountPositive: 'Số tiền phải lớn hơn 0',
      invalidDate: 'Ngày không hợp lệ (dd/mm/yyyy)',
      invalidTime: 'Giờ không hợp lệ (HH:mm)',
      invalidDateRange: 'Từ ngày không được lớn hơn Đến ngày',
      selectAtLeastOneCategory: 'Chọn ít nhất 1 danh mục',
    },
    wallets: {
      title: 'Quản lý Ví & Nguồn tiền',
      newWallet: 'Thêm ví mới',
      editWallet: 'Sửa thông tin ví',
      name: 'Tên ví',
      type: 'Loại ví',
      currency: 'Tiền tệ',
      exchangeRate: 'Tỷ giá về tiền tệ chính',
      exchangeRateHint: '1 đơn vị tiền của ví bằng bao nhiêu đơn vị tiền tệ chính',
      initialBalance: 'Số dư ban đầu',
      currentBalance: 'Số dư hiện tại',
      archiveReason: 'Ví đã có giao dịch chỉ được Lưu trữ để giữ lịch sử, không thể xóa hẳn.',
      types: {
        cash: 'Tiền mặt',
        bank: 'Ngân hàng',
        ewallet: 'Ví điện tử',
        other: 'Khác',
      },
    },
    categories: {
      title: 'Quản lý Danh mục',
      newCategory: 'Thêm danh mục',
      editCategory: 'Sửa danh mục',
      name: 'Tên danh mục',
      kind: 'Loại',
      color: 'Màu sắc',
      icon: 'Biểu tượng',
      archiveReason: 'Danh mục đã có giao dịch chỉ được Lưu trữ để giữ lịch sử, không thể xóa hẳn.',
    },
    budgets: {
      title: 'Ngân sách & Hạn mức tháng',
      monthLabel: 'Tháng áp dụng',
      overallBudget: 'Ngân sách tổng tháng',
      setOverallBudget: 'Đặt hạn mức tổng tháng',
      addCategoryBudget: 'Đặt hạn mức danh mục',
      limitAmount: 'Hạn mức',
      spentAmount: 'Đã chi',
      remaining: 'Còn lại',
      statusOk: 'An toàn',
      statusWarning: 'Sắp vượt (≥ 80%)',
      statusExceeded: 'Vượt hạn mức (≥ 100%)',
    },
    recurring: {
      title: 'Giao dịch định kỳ',
      pendingTitle: 'Chờ xác nhận (Đến hạn)',
      rulesTitle: 'Danh sách lịch định kỳ',
      newRule: 'Tạo lịch định kỳ',
      editRule: 'Sửa lịch định kỳ',
      frequency: 'Chu kỳ',
      nextDueDate: 'Ngày đến hạn tiếp theo',
      approve: 'Duyệt & Ghi sổ',
      skip: 'Bỏ qua kỳ này',
      noPending: 'Không có giao dịch định kỳ nào đang chờ duyệt',
      dueDate: 'Ngày đến hạn',
    },
    importExport: {
      title: 'Xuất, Nhập & Sao lưu dữ liệu',
      exportSection: 'Xuất giao dịch (CSV / Excel)',
      exportCsv: 'Xuất file CSV',
      exportXlsx: 'Xuất file Excel (.xlsx)',
      downloadTemplateCsv: 'Tải file mẫu CSV',
      downloadTemplateXlsx: 'Tải file mẫu Excel',
      importSection: 'Nhập giao dịch từ CSV / Excel',
      pickFile: 'Chọn file CSV hoặc Excel (.xlsx)',
      columnMapping: 'Ghép cột dữ liệu',
      previewTitle: 'Xem trước dữ liệu trước khi lưu',
      commitImport: 'Lưu các dòng hợp lệ',
      validRows: 'Dòng hợp lệ',
      invalidRows: 'Dòng lỗi',
      importSuccess: 'Đã nhập thành công',
      backupSection: 'Sao lưu & Khôi phục toàn bộ ứng dụng',
      exportBackupJson: 'Xuất bản sao lưu (.json)',
      importBackupJson: 'Khôi phục từ file (.json)',
      exportBackupDb: 'Xuất file SQLite (.db)',
      backupWarning: 'Khôi phục từ file sao lưu sẽ thay thế toàn bộ dữ liệu hiện tại trên máy.',
    },
    settings: {
      title: 'Cài đặt ứng dụng',
      language: 'Ngôn ngữ hiển thị',
      primaryCurrency: 'Tiền tệ chính để thống kê',
      theme: 'Giao diện',
      themeLight: 'Sáng (Light)',
      themeDark: 'Tối (Dark)',
      security: 'Bảo mật mã PIN cục bộ',
      pinEnabled: 'Khóa mã PIN khi mở app',
      enablePin: 'Bật khóa mã PIN',
      disablePin: 'Tắt khóa mã PIN',
      enterPin: 'Nhập mã PIN (4-6 chữ số)',
      confirmPin: 'Nhập lại mã PIN',
      pinMismatch: 'Hai mã PIN không khớp',
      pinFormat: 'Mã PIN phải gồm 4 đến 6 chữ số',
      recoveryCodeTitle: 'Mã khôi phục (Recovery Code)',
      recoveryCodeWarning: 'Hãy lưu lại mã này ở nơi an toàn. Chỉ hiển thị 1 lần duy nhất để đặt lại PIN nếu bạn quên.',
      iSavedRecoveryCode: 'Tôi đã lưu mã khôi phục',
      shortcutsTitle: 'Phím tắt nhanh',
      resetDataTitle: 'Đặt lại dữ liệu ban đầu',
      resetDataDesc: 'Xóa toàn bộ ví, giao dịch, danh mục tùy chỉnh, ngân sách, lịch định kỳ và mã PIN để đưa ứng dụng về trạng thái mới hoàn toàn.',
      resetDataBtn: 'Xóa toàn bộ dữ liệu',
      resetConfirmTitle: 'Xác nhận xóa toàn bộ dữ liệu?',
      resetConfirmMsg: 'Thao tác này không thể hoàn tác. Toàn bộ dữ liệu hiện tại sẽ bị xóa và app quay về trạng thái mặc định ban đầu.',
      resetSuccess: 'Đã đưa ứng dụng về trạng thái ban đầu',
    },
    updater: {
      title: 'Phiên bản & Cập nhật',
      currentVersion: 'Phiên bản hiện tại',
      checkBtn: 'Kiểm tra cập nhật',
      checking: 'Đang kiểm tra...',
      upToDate: 'Bạn đang dùng phiên bản mới nhất',
      availableTitle: 'Có phiên bản mới',
      availableMsg: 'Đã có bản cập nhật mới trên GitHub Releases. Bạn có muốn tải về ngay không?',
      downloadBtn: 'Tải bản cập nhật',
      laterBtn: 'Để sau',
      downloading: 'Đang tải bản cập nhật...',
      downloadedTitle: 'Sẵn sàng cài đặt',
      downloadedMsg: 'Bản cập nhật đã tải xong. Khởi động lại ứng dụng để cài đặt (dữ liệu của bạn được giữ nguyên).',
      restartInstallBtn: 'Khởi động lại & Cài đặt',
      androidPermissionHint: 'Hãy bật "Cho phép cài đặt ứng dụng từ nguồn này" trong Cài đặt Android rồi quay lại bấm Cài đặt lần nữa.',
      notPackaged: 'Chỉ khả dụng trên bản cài đặt đã đóng gói (.exe / .apk)',
      errorPrefix: 'Lỗi kiểm tra cập nhật',
    },
    phoneSync: {
      title: 'Cài Đặt & Đồng Bộ Điện Thoại',
      installTitle: '1. Cài App Android qua mã QR',
      installDesc: 'Quét bằng camera Android để tải MonkeManageMoney.apk từ GitHub Releases',
      lanServerTitle: '2. Đồng bộ 2 chiều qua Wi-Fi nội bộ',
      startServer: 'Bật máy chủ đồng bộ Wi-Fi',
      stopServer: 'Tắt máy chủ',
      serverRunning: 'Đang mở kết nối Wi-Fi nội bộ',
      serverStopped: 'Máy chủ đồng bộ đang tắt',
      pairTokenLabel: 'Mã ghép đôi',
      lanAddressLabel: 'Địa chỉ LAN',
      scanOnPhoneHint: 'Mở app trên điện thoại -> Đồng bộ ĐT -> quét mã QR này để nhận dữ liệu & đồng bộ 2 chiều',
      mobileSectionTitle: 'Đồng bộ với Máy tính qua Wi-Fi',
      scanQrBtn: 'Quét mã QR trên Máy tính',
      stopCameraBtn: 'Tắt camera',
      peerUrlLabel: 'Địa chỉ máy tính',
      tokenInputLabel: 'Mã ghép đôi',
      syncNowBtn: 'Đồng bộ ngay',
      syncing: 'Đang đồng bộ...',
      syncSuccess: 'Đồng bộ hoàn tất',
      syncFailed: 'Không thể kết nối máy tính',
      lastSynced: 'Lần đồng bộ gần nhất',
      neverSynced: 'Chưa đồng bộ lần nào',
      invalidQr: 'Mã QR không hợp lệ',
      syncModeLabel: 'Chế độ nhận dữ liệu',
      modeMerge: 'Hợp nhất 2 chiều (Tự khử trùng)',
      modeAdoptPhone: 'Lấy ĐT làm chuẩn -> Ghi sang PC',
      modePushPc: 'Lấy PC làm chuẩn -> Đẩy sang ĐT',
      modeHint: 'Chọn trước khi quét QR trên điện thoại',
      overwritePhoneOption: 'Nhận nguyên bản từ Máy tính (ghi đè ĐT)',
      dedupBtn: 'Dọn dữ liệu trùng',
      dedupDone: 'Đã dọn dữ liệu trùng',
    },
    receipts: {
      title: 'Hàng đợi biên lai ngân hàng',
      subtitle: 'Chia sẻ ảnh biên lai từ Techcombank trên điện thoại hoặc chọn/dán ảnh (Ctrl+V) để OCR và duyệt trước khi ghi sổ.',
      uploadBtn: 'Chọn ảnh biên lai',
      pasteHint: 'Hỗ trợ kéo thả hoặc nhấn Ctrl+V để dán ảnh chụp màn hình',
      scanning: 'Đang đọc ảnh biên lai...',
      scanFailed: 'Không thể đọc ảnh biên lai này',
      addedCount: 'Đã thêm {count} biên lai vào hàng đợi chờ xác nhận',
      duplicateSkipped: 'Biên lai này đã tồn tại trong hàng đợi',
      defaultWalletLabel: 'Ví mặc định cho biên lai',
      noneWalletOption: 'Chưa gán mặc định (chọn khi duyệt)',
      emptyTitle: 'Chưa có biên lai nào chờ xác nhận',
      emptyHint: 'Chia sẻ ảnh chuyển khoản từ Techcombank vào app hoặc tải ảnh biên lai lên đây.',
      approveBtn: 'Sửa & Xác nhận',
      discardBtn: 'Bỏ qua',
      missingAmount: 'Cần nhập số tiền',
      sourceShare: 'Chia sẻ từ ĐT',
      sourceUpload: 'Ảnh tải lên',
      rawOcrToggle: 'Nội dung OCR gốc',
      refCodeLabel: 'Mã GD',
      approvedToast: 'Đã xác nhận và lưu giao dịch từ biên lai',
      discardedToast: 'Đã bỏ qua biên lai',
    },
    pinLock: {
      title: 'Ứng dụng đang được khóa',
      subtitle: 'Nhập mã PIN cá nhân để tiếp tục',
      unlock: 'Mở khóa',
      wrongPin: 'Mã PIN không đúng',
      forgotPin: 'Quên mã PIN?',
      recoveryTitle: 'Khôi phục bằng Recovery Code',
      recoveryCodeLabel: 'Mã khôi phục',
      newPinLabel: 'Mã PIN mới (4-6 chữ số)',
      resetPinBtn: 'Đặt lại mã PIN',
      wrongRecoveryCode: 'Mã khôi phục không hợp lệ',
      factoryResetBtn: 'Xóa toàn bộ dữ liệu để đặt lại app',
      factoryResetConfirm: 'Thao tác này xóa vĩnh viễn toàn bộ ví, giao dịch và ngân sách. Bạn chắc chắn chứ?',
    },
  },
  en: {
    appName: 'MonkeManageMoney',
    nav: {
      dashboard: 'Dashboard',
      transactions: 'Transactions',
      wallets: 'Wallets',
      categories: 'Categories',
      budgets: 'Budgets',
      recurring: 'Recurring',
      receipts: 'Receipt Inbox',
      importExport: 'Import / Export',
      settings: 'Settings',
      phoneSync: 'Phone Sync',
    },
    common: {
      addQuick: 'Quick Add',
      add: 'Add',
      save: 'Save',
      autoSaving: 'Auto-saving...',
      autoSaved: 'Auto-saved',
      cancel: 'Cancel',
      delete: 'Delete',
      edit: 'Edit',
      duplicate: 'Duplicate',
      archive: 'Archive',
      restore: 'Restore',
      confirm: 'Confirm',
      close: 'Close',
      search: 'Search',
      all: 'All',
      reset: 'Reset',
      loading: 'Loading...',
      noData: 'No data yet',
      actions: 'Actions',
      archived: 'Archived',
      showArchived: 'Show archived',
      status: 'Status',
      active: 'Active',
      paused: 'Paused',
    },
    txTypes: {
      income: 'Income',
      expense: 'Expense',
      transfer: 'Transfer',
    },
    periods: {
      day: 'Today',
      week: 'This week',
      lastWeek: 'Last week',
      month: 'This month',
      lastMonth: 'Last month',
      year: 'This year',
      custom: 'Custom',
    },
    frequencies: {
      daily: 'Daily',
      weekly: 'Weekly',
      monthly: 'Monthly',
      yearly: 'Yearly',
    },
    dashboard: {
      title: 'Financial Overview',
      totalBalance: 'Total Converted Balance',
      totalIncome: 'Total Income',
      totalExpense: 'Total Expense',
      netCashflow: 'Net Cashflow',
      presetIncomeExpense: 'Total Income vs Expense',
      budgetVsAvailable: 'Expense vs Monthly Budget vs Available Cash',
      budgetLabel: 'Monthly Budget',
      availableBalanceLabel: 'Available Cash',
      selectWallets: 'Select wallets',
      selectAllWallets: 'Select all',
      noOverallBudget: 'No overall budget set for this month',
      setBudgetNow: 'Set budget',
      spendingPaceTitle: 'Savings Rate & Spending Pace',
      savingsRate: 'Savings rate',
      avgDailySpend: 'Avg spend / day',
      projectedPeriodSpend: 'Projected spend',
      periodEnded: 'Period completed',
      overProjectedBudget: 'Pace exceeds monthly budget',
      categoryComparisonTitle: 'Category Change vs Previous Period',
      currentPeriod: 'Current',
      previousPeriod: 'Previous',
      newInPeriod: 'New',
      topExpensesAndWallets: 'Top Expenses & Spend by Wallet',
      topExpenses: 'Top 5 Largest Expenses',
      expenseByWallet: 'Spend by Wallet',
      categoryBreakdown: 'Category Breakdown',
      incomeVsExpense: 'Income vs Expense Trend',
      walletBalances: 'Wallet Balances',
      tagStats: 'Tag Statistics',
      recentTransactions: 'Recent Transactions',
      pendingRecurringBanner: 'Pending recurring transactions are waiting for your approval',
      pendingReceiptBanner: 'Pending bank receipts are waiting for your review & confirmation',
      reviewNow: 'Review now',
      expenseView: 'Expense',
      incomeView: 'Income',
    },
    transactions: {
      title: 'Transactions',
      newTitle: 'New Transaction',
      editTitle: 'Edit Transaction',
      amount: 'Amount',
      amountHint: 'Supports quick math expressions, e.g. 50000+15000',
      wallet: 'Wallet',
      fromWallet: 'From wallet',
      toWallet: 'To wallet',
      destinationAmount: 'Actual received amount',
      suggestedAmount: 'Suggested by rate',
      category: 'Category',
      date: 'Date',
      time: 'Time',
      note: 'Transaction name',
      tags: 'Tags',
      tagsPlaceholder: 'e.g. lunch, work (comma separated)',
      searchPlaceholder: 'Search transaction name... (Ctrl+F)',
      sortNewest: 'Newest first',
      sortOldest: 'Oldest first',
      sortAmountDesc: 'Highest amount',
      sortAmountAsc: 'Lowest amount',
      confirmDeleteTitle: 'Delete Transaction',
      confirmDeleteMsg: 'Deleting this transaction will revert its wallet balance effect. Continue?',
      suggestionApplied: 'Suggested from past habits',
      applySuggestion: 'Apply suggestion',
      mustSelectDifferentWallet: 'Source and destination wallets must differ',
      amountPositive: 'Amount must be greater than 0',
      invalidDate: 'Invalid date (dd/mm/yyyy)',
      invalidTime: 'Invalid time (HH:mm)',
      invalidDateRange: 'Start date cannot be after end date',
      selectAtLeastOneCategory: 'Select at least 1 category',
    },
    wallets: {
      title: 'Wallets & Accounts',
      newWallet: 'New Wallet',
      editWallet: 'Edit Wallet',
      name: 'Wallet name',
      type: 'Type',
      currency: 'Currency',
      exchangeRate: 'Rate to primary currency',
      exchangeRateHint: '1 unit of wallet currency equals how many units of primary currency',
      initialBalance: 'Initial balance',
      currentBalance: 'Current balance',
      archiveReason: 'Wallets with transactions can only be Archived to preserve history.',
      types: {
        cash: 'Cash',
        bank: 'Bank',
        ewallet: 'E-Wallet',
        other: 'Other',
      },
    },
    categories: {
      title: 'Categories',
      newCategory: 'New Category',
      editCategory: 'Edit Category',
      name: 'Category name',
      kind: 'Kind',
      color: 'Color',
      icon: 'Icon',
      archiveReason: 'Categories with transactions can only be Archived to preserve history.',
    },
    budgets: {
      title: 'Monthly Budgets',
      monthLabel: 'Target Month',
      overallBudget: 'Overall Monthly Budget',
      setOverallBudget: 'Set Overall Budget',
      addCategoryBudget: 'Add Category Budget',
      limitAmount: 'Limit',
      spentAmount: 'Spent',
      remaining: 'Remaining',
      statusOk: 'On track',
      statusWarning: 'Near limit (≥ 80%)',
      statusExceeded: 'Exceeded (≥ 100%)',
    },
    recurring: {
      title: 'Recurring Transactions',
      pendingTitle: 'Pending Approval (Due)',
      rulesTitle: 'Recurring Rules',
      newRule: 'New Recurring Rule',
      editRule: 'Edit Recurring Rule',
      frequency: 'Frequency',
      nextDueDate: 'Next due date',
      approve: 'Approve & Post',
      skip: 'Skip this cycle',
      noPending: 'No pending recurring transactions',
      dueDate: 'Due date',
    },
    importExport: {
      title: 'Import, Export & Backup',
      exportSection: 'Export Transactions (CSV / Excel)',
      exportCsv: 'Export CSV',
      exportXlsx: 'Export Excel (.xlsx)',
      downloadTemplateCsv: 'Download CSV Template',
      downloadTemplateXlsx: 'Download Excel Template',
      importSection: 'Import Transactions from CSV / Excel',
      pickFile: 'Choose CSV or Excel (.xlsx) file',
      columnMapping: 'Column Mapping',
      previewTitle: 'Preview before saving',
      commitImport: 'Import valid rows',
      validRows: 'Valid rows',
      invalidRows: 'Invalid rows',
      importSuccess: 'Imported successfully',
      backupSection: 'Full App Backup & Restore',
      exportBackupJson: 'Export Backup (.json)',
      importBackupJson: 'Restore Backup (.json)',
      exportBackupDb: 'Export SQLite (.db)',
      backupWarning: 'Restoring a backup replaces all current local data.',
    },
    settings: {
      title: 'Application Settings',
      language: 'Display Language',
      primaryCurrency: 'Primary Reporting Currency',
      theme: 'Appearance',
      themeLight: 'Light',
      themeDark: 'Dark',
      security: 'Local PIN Security',
      pinEnabled: 'Require PIN on startup',
      enablePin: 'Enable PIN Lock',
      disablePin: 'Disable PIN Lock',
      enterPin: 'Enter PIN (4-6 digits)',
      confirmPin: 'Confirm PIN',
      pinMismatch: 'PINs do not match',
      pinFormat: 'PIN must be 4 to 6 digits',
      recoveryCodeTitle: 'Recovery Code',
      recoveryCodeWarning: 'Save this code safely. It is shown once to reset your PIN if forgotten.',
      iSavedRecoveryCode: 'I saved the recovery code',
      shortcutsTitle: 'Keyboard Shortcuts',
      resetDataTitle: 'Reset Application Data',
      resetDataDesc: 'Erase all wallets, transactions, custom categories, budgets, recurring rules, and PIN to restore a fresh initial state.',
      resetDataBtn: 'Delete All Data',
      resetConfirmTitle: 'Confirm deleting all data?',
      resetConfirmMsg: 'This cannot be undone. All current data will be erased and the app will return to its initial default state.',
      resetSuccess: 'Application reset to initial state',
    },
    updater: {
      title: 'Version & Updates',
      currentVersion: 'Current version',
      checkBtn: 'Check for updates',
      checking: 'Checking...',
      upToDate: 'You are on the latest version',
      availableTitle: 'Update Available',
      availableMsg: 'A new version is available on GitHub Releases. Would you like to download it now?',
      downloadBtn: 'Download Update',
      laterBtn: 'Later',
      downloading: 'Downloading update...',
      downloadedTitle: 'Ready to Install',
      downloadedMsg: 'Update downloaded. Restart the app to install (your data is preserved).',
      restartInstallBtn: 'Restart & Install',
      androidPermissionHint: 'Please enable "Install unknown apps" for MonkeManageMoney in Android Settings, then tap Install again.',
      notPackaged: 'Only available in packaged builds (.exe / .apk)',
      errorPrefix: 'Update check failed',
    },
    phoneSync: {
      title: 'Android App & Wi-Fi Sync',
      installTitle: '1. Install Android App via QR',
      installDesc: 'Scan with Android camera to download MonkeManageMoney.apk from GitHub Releases',
      lanServerTitle: '2. 2-Way Wi-Fi LAN Sync',
      startServer: 'Start Wi-Fi Sync Server',
      stopServer: 'Stop Server',
      serverRunning: 'Listening on local Wi-Fi',
      serverStopped: 'Sync server is stopped',
      pairTokenLabel: 'Pairing code',
      lanAddressLabel: 'LAN address',
      scanOnPhoneHint: 'Open app on Android -> Phone Sync -> scan this QR to pair & sync 2-way',
      mobileSectionTitle: 'Sync with PC over Wi-Fi',
      scanQrBtn: 'Scan PC QR Code',
      stopCameraBtn: 'Stop Camera',
      peerUrlLabel: 'PC URL',
      tokenInputLabel: 'Pairing code',
      syncNowBtn: 'Sync Now',
      syncing: 'Syncing...',
      syncSuccess: 'Sync completed',
      syncFailed: 'Cannot reach PC',
      lastSynced: 'Last synced',
      neverSynced: 'Never synced',
      invalidQr: 'Invalid QR code',
      syncModeLabel: 'Sync direction',
      modeMerge: '2-Way Merge (Auto-dedup)',
      modeAdoptPhone: 'Phone as source -> Update PC',
      modePushPc: 'PC as source -> Overwrite Phone',
      modeHint: 'Choose before scanning QR on your phone',
      overwritePhoneOption: 'Overwrite Phone with PC data',
      dedupBtn: 'Clean Duplicates',
      dedupDone: 'Duplicates cleaned',
    },
    receipts: {
      title: 'Bank Receipt Review Queue',
      subtitle: 'Share Techcombank receipts from your phone or upload/paste (Ctrl+V) screenshots for offline OCR before booking.',
      uploadBtn: 'Upload receipt image',
      pasteHint: 'Drag & drop or press Ctrl+V to paste a receipt screenshot',
      scanning: 'Scanning receipt image...',
      scanFailed: 'Could not read text from this receipt image',
      addedCount: 'Added {count} receipt(s) to pending queue',
      duplicateSkipped: 'This receipt is already in the queue',
      defaultWalletLabel: 'Default wallet for receipts',
      noneWalletOption: 'Unassigned (pick during review)',
      emptyTitle: 'No pending receipts to review',
      emptyHint: 'Share a transfer receipt image from Techcombank Mobile or upload one here.',
      approveBtn: 'Edit & Confirm',
      discardBtn: 'Discard',
      missingAmount: 'Amount needed',
      sourceShare: 'Phone Share',
      sourceUpload: 'Image Upload',
      rawOcrToggle: 'Raw OCR text',
      refCodeLabel: 'Ref',
      approvedToast: 'Confirmed and saved transaction from receipt',
      discardedToast: 'Receipt discarded',
    },
    pinLock: {
      title: 'Application Locked',
      subtitle: 'Enter your local PIN to unlock',
      unlock: 'Unlock',
      wrongPin: 'Incorrect PIN',
      forgotPin: 'Forgot PIN?',
      recoveryTitle: 'Reset PIN with Recovery Code',
      recoveryCodeLabel: 'Recovery Code',
      newPinLabel: 'New PIN (4-6 digits)',
      resetPinBtn: 'Reset PIN',
      wrongRecoveryCode: 'Invalid recovery code',
      factoryResetBtn: 'Erase all data and reset app',
      factoryResetConfirm: 'This permanently deletes all wallets, transactions, and budgets. Continue?',
    },
  },
};

