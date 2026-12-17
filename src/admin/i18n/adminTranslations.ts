import { APP_CONFIG } from '../../config/appConfig';
import type { AdminTabId, Language } from '../../types/grocery';

export interface AdminDictionary {
  panelTitle: string;
  ownerRole: string;
  staffRole: string;
  signOut: string;
  viewStore: string;
  openMenu: string;
  closeMenu: string;
  login: {
    title: string;
    subtitle: string;
    emailLabel: string;
    passwordLabel: string;
    signInEmail: string;
    signInGoogle: string;
    signingIn: string;
    invalidCreds: string;
  };
  accessDenied: {
    title: string;
    body: string;
    backToLogin: string;
    goToStore: string;
  };
  tabs: Record<AdminTabId, string>;
  common: {
    search: string;
    save: string;
    saving: string;
    saved: string;
    cancel: string;
    delete: string;
    edit: string;
    add: string;
    close: string;
    confirm: string;
    loading: string;
    empty: string;
    visible: string;
    hidden: string;
    available: string;
    outOfStock: string;
    uploadImage: string;
    imageUrlPlaceholder: string;
    moveUp: string;
    moveDown: string;
    seedCatalog: string;
    seedingCatalog: string;
  };
  orders: {
    title: string;
    subtitle: string;
    allStatuses: string;
    today: string;
    last7Days: string;
    allDates: string;
    customDate: string;
    searchPlaceholder: string;
    newOrderAlert: string;
    openMaps: string;
    callCustomer: string;
    whatsappCustomer: string;
    whatsappThankYou: string;
    customerSavings: string;
    customerLifetimeSavings: string;
    statusActions: string;
    confirmFakeTitle: string;
    confirmFakeBody: string;
    alsoBlockPhone: string;
    blockReasonPlaceholder: string;
    internalNotes: string;
    notePlaceholder: string;
    addNote: string;
    noNotes: string;
    pushSentToast: string;
    pushSkippedToast: string;
    pushFailedToast: string;
    arriveItemsBtn: string;
    webPushSentToast: string;
    webPushNotEnabledToast: string;
    webPushFailedToast: string;
    webPushReadyBadge: string;
    webPushOffBadge: string;
  };
  products: {
    title: string;
    subtitle: string;
    addProduct: string;
    editProduct: string;
    tableMode: string;
    bulkMode: string;
    downloadTemplate: string;
    exportCsv: string;
    importCsv: string;
    ourPrice: string;
    marketPrice: string;
    savingsPreview: string;
    priceWarning: string;
    marketPriceNote: string;
    marketPriceUpdated: string;
    flagsTitle: string;
    inStock: string;
    showInDeals: string;
    showInPopular: string;
    isNew: string;
    isActive: string;
    bulkPercentLabel: string;
    applyPercent: string;
    saveAllChanges: string;
    csvPreviewTitle: string;
    commitImport: string;
    newRows: string;
    updateRows: string;
    invalidRows: string;
    skippedRows: string;
    quickAddBtn: string;
    quickAddTitle: string;
    quickAddSubtitle: string;
    snapPhoto: string;
    chooseGallery: string;
    pasteImageUrl: string;
    removePhoto: string;
    compressingPhoto: string;
    nameKuLabel: string;
    nameArOptional: string;
    nameEnOptional: string;
    autoFillHint: string;
    sizeLabel: string;
    saveAndAddAnother: string;
    saveAndClose: string;
    quickAddSavedCount: string;
    quickAddOverMarketWarn: string;
    quickAddSavingsPill: string;
    importExcel: string;
    downloadExcelTemplate: string;
    weeklyBackupBtn: string;
    excelPreviewTitle: string;
    excelSheetDetected: string;
    keepExistingPhotosLabel: string;
    keepExistingPhotosHint: string;
    importingProgress: string;
    importSuccessToast: string;
    noValidRowsError: string;
    missingPhotoFilter: string;
    snapRowPhoto: string;
    photoSavedToast: string;
    autoCreateCategoriesNote: string;
    autoCreateCategoriesStaffNote: string;
    driveLinksConvertedNote: string;
    departmentLabel: string;
    allDepartments: string;
    generalCategoryOption: string;
    noCategoriesInDeptHint: string;
    restaurantNameLabel: string;
    prepTimeLabel: string;
  };
  backup: {
    reminderTitle: string;
    reminderNeverBody: string;
    reminderOverdueBody: string;
    downloadCta: string;
    downloading: string;
    backupSuccessToast: string;
    lastBackupLabel: string;
  };
  categories: {
    title: string;
    subtitle: string;
    addCategory: string;
    editCategory: string;
    subcategories: string;
    addSubcategory: string;
    iconLabel: string;
    imageLabel: string;
    imageHint: string;
    removeImage: string;
    loadDefaultsButton: string;
    loadingDefaults: string;
    defaultsAddedMsg: string;
    defaultsAlreadyPresentMsg: string;
    departmentLabel: string;
    allDepartments: string;
    departmentHint: string;
  };
  customers: {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    totalOrders: string;
    totalSpent: string;
    fakeCancelled: string;
    blockedBadge: string;
    blockNumber: string;
    unblockNumber: string;
    blockReasonLabel: string;
    orderHistory: string;
  };
  home: {
    title: string;
    subtitle: string;
    bannersTitle: string;
    addBanner: string;
    sectionsTitle: string;
    cmsTextTitle: string;
    contactLinksTitle: string;
    addContactLink: string;
    brandingTitle: string;
    primaryColorLabel: string;
    logoLabel: string;
    contrastPreview: string;
  };
  settings: {
    title: string;
    subtitle: string;
    storeStatusTitle: string;
    storeOpen: string;
    storeClosed: string;
    storeName: string;
    deliveryFee: string;
    minimumOrder: string;
    whatsappPhone: string;
    maxOrdersPerHour: string;
    maxOrdersPerHourHint: string;
    deliveryHoursKu: string;
    deliveryHoursAr: string;
    deliveryHoursEn: string;
    invalidPhoneError: string;
    lowBandwidthTitle: string;
    lowBandwidthDesc: string;
    lowBandwidthOn: string;
    lowBandwidthOff: string;
    mobilePushTitle: string;
    mobilePushSubtitle: string;
    oneSignalAppIdLabel: string;
    oneSignalApiKeyLabel: string;
    oneSignalAutoPushLabel: string;
    oneSignalAutoPushOn: string;
    oneSignalAutoPushOff: string;
    oneSignalSaveBtn: string;
    oneSignalSavedToast: string;
    oneSignalTestTitle: string;
    oneSignalTestPlaceholder: string;
    oneSignalTestHint: string;
    oneSignalTestBtn: string;
    oneSignalTestSending: string;
    oneSignalTestSent: string;
    oneSignalTestTargetError: string;
    oneSignalNotConfiguredError: string;
    oneSignalTestDepartmentLabel: string;
    oneSignalTestPreviewLabel: string;
    oneSignalTestLocalBtn: string;
    oneSignalTestLocalSent: string;
    oneSignalTestLocalDenied: string;
    oneSignalTestLocalUnsupported: string;
    testDeptGrocery: string;
    testDeptFood: string;
    testDeptClothes: string;
    testDeptCosmetics: string;
    testDeptHome: string;
    testDeptElectronics: string;
    testDeptMixed: string;
    showKey: string;
    hideKey: string;
    pushBackendChecking: string;
    pushBackendOnline: string;
    pushBackendOffline: string;
    pushBackendEnvReady: string;
  };
  reports: {
    title: string;
    subtitle: string;
    today: string;
    last7Days: string;
    last30Days: string;
    customRange: string;
    orderCount: string;
    totalRevenue: string;
    fakeCancelled: string;
    savingsDelivered: string;
    aov: string;
    dailyChartTitle: string;
    topProductsTitle: string;
    qtySold: string;
    revenueCol: string;
  };
  audit: {
    title: string;
    subtitle: string;
    filterAction: string;
    allActions: string;
  };
  admins: {
    title: string;
    subtitle: string;
    addAdmin: string;
    uidLabel: string;
    emailLabel: string;
    roleLabel: string;
    uidHint: string;
  };
}

export const ADMIN_TRANSLATIONS: Record<Language, AdminDictionary> = {
  en: {
    panelTitle: `${APP_CONFIG.brandName} Admin`,
    ownerRole: 'Owner',
    staffRole: 'Staff',
    signOut: 'Sign out',
    viewStore: 'View Store',
    openMenu: 'Open navigation',
    closeMenu: 'Close navigation',
    login: {
      title: 'Store Admin Sign-In',
      subtitle: 'Authorized store owners and staff only. Use your Firebase Email & Password account.',
      emailLabel: 'Admin email',
      passwordLabel: 'Password',
      signInEmail: 'Sign in with Email',
      signInGoogle: 'Owner Sign-In with Google',
      signingIn: 'Verifying admin access…',
      invalidCreds: 'Invalid credentials or sign-in method disabled in Firebase Console.',
    },
    accessDenied: {
      title: 'Access Denied',
      body: 'This account is not listed in admins/{uid}. You have been signed out of the admin area for security.',
      backToLogin: 'Try another account',
      goToStore: 'Return to storefront',
    },
    tabs: {
      ceo: 'CEO Command',
      orders: 'Orders',
      warehouse: 'Warehouse Staff',
      products: 'Products',
      investors: 'Investor Alerts & Payouts',
      flex: 'Flex 70/30 BNPL',
      growth: 'Promos & Growth',
      categories: 'Categories',
      media: 'Photos & Media',
      customers: 'Customers',
      drivers: 'Drivers',
      home: 'Home Editor',
      settings: 'Settings',
      security: 'Security',
      reports: 'Reports',
      audit: 'Audit Log',
      admins: 'Admin Users',
    },
    common: {
      search: 'Search…',
      save: 'Save',
      saving: 'Saving…',
      saved: 'Changes saved',
      cancel: 'Cancel',
      delete: 'Delete',
      edit: 'Edit',
      add: 'Add',
      close: 'Close',
      confirm: 'Confirm',
      loading: 'Loading…',
      empty: 'No records found.',
      visible: 'Visible',
      hidden: 'Hidden',
      available: 'In Stock',
      outOfStock: 'Out of Stock',
      uploadImage: 'Upload image (auto <45KB)',
      imageUrlPlaceholder: 'Paste image URL or upload file',
      moveUp: 'Up',
      moveDown: 'Down',
      seedCatalog: 'Seed Sample Erbil Catalog (60 items)',
      seedingCatalog: 'Seeding catalog…',
    },
    orders: {
      title: 'Live Orders Queue',
      subtitle: 'Real-time Cash on Delivery orders from Erbil customers.',
      allStatuses: 'All',
      today: 'Today',
      last7Days: 'Last 7 Days',
      allDates: 'All Dates',
      customDate: 'Custom Date',
      searchPlaceholder: 'Search by SM-XXXX or phone…',
      newOrderAlert: 'New order received',
      openMaps: 'Open Location on Google Maps',
      callCustomer: 'Call Customer',
      whatsappCustomer: 'WhatsApp Customer',
      whatsappThankYou: 'Send Thank-You & Savings on WhatsApp',
      customerSavings: 'Customer savings on this order',
      customerLifetimeSavings: 'Customer lifetime savings',
      statusActions: 'Order Status',
      confirmFakeTitle: 'Mark order as Fake?',
      confirmFakeBody: 'Customers see Fake orders politely as Cancelled. Confirm before continuing.',
      alsoBlockPhone: 'Also block this phone number from future orders',
      blockReasonPlaceholder: 'Reason for blocking (e.g. Unreachable / Fake order)',
      internalNotes: 'Internal Staff Notes (Admin-only)',
      notePlaceholder: 'Add an internal call or delivery note…',
      addNote: 'Add note',
      noNotes: 'No internal notes yet.',
      pushSentToast: 'Mobile push sent to customer ({orderNumber}).',
      pushSkippedToast: 'Status updated (Mobile push skipped — not configured or disabled).',
      pushFailedToast: 'Status updated, but mobile push failed: {reason}',
      arriveItemsBtn: 'Arrive Items & Send Push',
      webPushSentToast: 'Notification sent to customer ({orderNumber}).',
      webPushNotEnabledToast: 'Notification not sent: order.pushSubscription is missing (customer did not enable push notifications).',
      webPushFailedToast: 'Notification failed: {reason}',
      webPushReadyBadge: 'Push Enabled',
      webPushOffBadge: 'No Push Enabled',
    },
    products: {
      title: 'Products Management',
      subtitle: 'Manage pricing, market comparisons, stock status, bulk edits, and CSV sync.',
      addProduct: 'Add Product',
      editProduct: 'Edit Product',
      tableMode: 'Catalog Table',
      bulkMode: 'Bulk Price Editor',
      downloadTemplate: 'Download CSV Template',
      exportCsv: 'Export CSV',
      importCsv: 'Import CSV',
      ourPrice: 'Our Price (IQD)',
      marketPrice: 'Market Price (IQD)',
      savingsPreview: 'Customer savings',
      priceWarning: 'Warning: Our Price is higher than Market Price.',
      marketPriceNote: 'Reference price note',
      marketPriceUpdated: 'Last checked date',
      flagsTitle: 'Stock & Home Visibility',
      inStock: 'Available (In Stock)',
      showInDeals: "Show in Today's Deals",
      showInPopular: 'Show in Popular',
      isNew: 'Mark as New',
      isActive: 'Visible on Storefront',
      bulkPercentLabel: '% Adjust selected',
      applyPercent: 'Apply %',
      saveAllChanges: 'Save All Changes',
      csvPreviewTitle: 'CSV Import Preview',
      commitImport: 'Commit Valid Rows',
      newRows: 'New items',
      updateRows: 'Updates',
      invalidRows: 'Invalid rows',
      skippedRows: 'Skipped / Invalid',
      quickAddBtn: 'Quick Add',
      quickAddTitle: 'Quick Add Item',
      quickAddSubtitle: 'Snap a photo, type Kurdish name & price, and publish in seconds.',
      snapPhoto: 'Snap Photo',
      chooseGallery: 'Gallery',
      pasteImageUrl: 'Paste Image URL',
      removePhoto: 'Remove',
      compressingPhoto: 'Compressing photo…',
      nameKuLabel: 'Kurdish Sorani Name *',
      nameArOptional: 'Arabic Name (optional)',
      nameEnOptional: 'English Name (optional)',
      autoFillHint: 'Leave Arabic/English blank to auto-fill from Kurdish name.',
      sizeLabel: 'Size / Unit *',
      saveAndAddAnother: 'Save & Add Another',
      saveAndClose: 'Save & Close',
      quickAddSavedCount: 'Saved {count} item(s)! Ready for next product.',
      quickAddOverMarketWarn: 'Warning: Our Price is equal to or higher than Market Price.',
      quickAddSavingsPill: 'Customer saves: {amount} ({pct}%)',
      importExcel: 'Import Excel (.xlsx)',
      downloadExcelTemplate: 'Excel Template (.xlsx)',
      weeklyBackupBtn: 'Weekly Backup (.xlsx)',
      excelPreviewTitle: 'Excel / CSV Import Preview',
      excelSheetDetected: 'Sheet',
      keepExistingPhotosLabel: 'Keep existing product photos when imageUrl is blank in Excel',
      keepExistingPhotosHint: 'Prevents overwriting photos you already snapped on mobile.',
      importingProgress: 'Saving {done} of {total} products…',
      importSuccessToast: 'Imported {count} products ({created} new, {updated} updated).',
      noValidRowsError: 'No valid product rows found in this file.',
      missingPhotoFilter: 'Missing Photo',
      snapRowPhoto: 'Snap Photo',
      photoSavedToast: 'Photo saved for {name}!',
      autoCreateCategoriesNote: 'Will auto-create {count} missing categories',
      autoCreateCategoriesStaffNote: '{count} missing category ID(s) detected (sign in as Owner to auto-create them)',
      driveLinksConvertedNote: 'Auto-converted {count} Google Drive photo link(s) to direct images',
      departmentLabel: 'Main Section / Department *',
      allDepartments: 'All Sections',
      generalCategoryOption: 'General (No specific category yet)',
      noCategoriesInDeptHint: 'No categories in this section yet — you can save directly under General or create categories in the Categories tab.',
      restaurantNameLabel: 'Restaurant / Kitchen Name (optional)',
      prepTimeLabel: 'Prep Time (e.g. 20-30 min)',
    },
    backup: {
      reminderTitle: 'Weekly Excel Backup Recommended',
      reminderNeverBody: 'No Excel backup has been downloaded yet. Save a full copy of your products, last 7 days of orders, and categories.',
      reminderOverdueBody: 'Your last Excel backup was {days} days ago. Download a fresh backup to keep your store data safe.',
      downloadCta: 'Download Weekly Excel Backup (.xlsx)',
      downloading: 'Preparing Excel backup…',
      backupSuccessToast: 'Weekly Excel backup downloaded ({products} products, {orders} weekly orders).',
      lastBackupLabel: 'Last backup',
    },
    categories: {
      title: 'Categories Management',
      subtitle: 'Edit trilingual department names, category photos, fallback emojis, subcategories, and sort order.',
      addCategory: 'Add Category',
      editCategory: 'Edit Category',
      subcategories: 'Subcategories',
      addSubcategory: 'Add Subcategory',
      iconLabel: 'Fallback emoji or icon',
      imageLabel: 'Category tile image (400×400 auto-compressed, optional)',
      imageHint: 'Upload a square photo (auto-compressed <45KB, zero Cloud Storage cost) or paste an image URL. Leave blank to use studio grocery fallback.',
      removeImage: 'Remove image',
      loadDefaultsButton: 'Load Default 15 Supermarket Categories',
      loadingDefaults: 'Loading categories…',
      defaultsAddedMsg: 'Added {count} default supermarket categories.',
      defaultsAlreadyPresentMsg: 'All 15 default supermarket categories are already loaded.',
      departmentLabel: 'Main Section / Department *',
      allDepartments: 'All Sections',
      departmentHint: 'Choose which of the 6 storefront sections (Grocery, Food & Restaurants, Clothes, Cosmetics, Home, Electronics) this category belongs to.',
    },
    customers: {
      title: 'Customers & Blocklist',
      subtitle: 'Inspect registered Erbil shoppers, view order history, and block abusive numbers.',
      searchPlaceholder: 'Search customer name or phone…',
      totalOrders: 'Orders',
      totalSpent: 'Total Spent',
      fakeCancelled: 'Fake / Cancelled',
      blockedBadge: 'Blocked',
      blockNumber: 'Block This Number',
      unblockNumber: 'Unblock Number',
      blockReasonLabel: 'Required block reason',
      orderHistory: 'Customer Order History',
    },
    home: {
      title: 'Home Page & CMS Editor',
      subtitle: 'Edit storefront banners, home sections, trilingual texts, social buttons, and branding live.',
      bannersTitle: 'Banners Manager',
      addBanner: 'Add Banner',
      sectionsTitle: 'Home Sections Order & Visibility',
      cmsTextTitle: 'Trilingual Storefront Copy (cms/translations)',
      contactLinksTitle: 'Contact & Social Links (Profile Help)',
      addContactLink: 'Add Link',
      brandingTitle: 'Store Logo & Brand Color',
      primaryColorLabel: 'Primary Brand Color',
      logoLabel: 'Store Logo',
      contrastPreview: 'Button Contrast Preview',
    },
    settings: {
      title: 'Store Settings',
      subtitle: 'Control delivery fees, minimums, WhatsApp dispatch number, and live open/closed status.',
      storeStatusTitle: 'Store Availability',
      storeOpen: 'Store is OPEN (Accepting Orders)',
      storeClosed: 'Store is CLOSED (Checkout Paused)',
      storeName: 'Store Name',
      deliveryFee: 'Delivery Fee (IQD)',
      minimumOrder: 'Minimum Order (IQD)',
      whatsappPhone: 'Operations WhatsApp (9647XXXXXXXXX)',
      maxOrdersPerHour: 'Max Orders Per Hour (per phone)',
      maxOrdersPerHourHint: 'Set to 0 to disable the hourly order limit (unlimited for testing).',
      deliveryHoursKu: 'Delivery Hours (Kurdish Sorani)',
      deliveryHoursAr: 'Delivery Hours (Arabic)',
      deliveryHoursEn: 'Delivery Hours (English)',
      invalidPhoneError: 'Enter a valid Iraqi number normalized as 9647XXXXXXXXX (13 digits).',
      lowBandwidthTitle: 'Low-Bandwidth Mode (Show Instant SVGs Only for Categories)',
      lowBandwidthDesc: 'When ON, category buttons render instant 0ms inline SVG illustrations without downloading any category photos — ideal for slow mobile data.',
      lowBandwidthOn: 'ON (Instant SVGs Only)',
      lowBandwidthOff: 'OFF (SVGs + Fast Photos)',
      mobilePushTitle: 'Mobile Push (OneSignal · Median APK)',
      mobilePushSubtitle: 'Send real Android lock-screen notifications when an order is marked Confirmed or Delivered. Stored privately in adminConfig/onesignal.',
      oneSignalAppIdLabel: 'OneSignal App ID',
      oneSignalApiKeyLabel: 'OneSignal REST API Key',
      oneSignalAutoPushLabel: 'Auto-Push on "Confirmed" & "Delivered"',
      oneSignalAutoPushOn: 'ON (Auto-Push Active)',
      oneSignalAutoPushOff: 'OFF (Paused)',
      oneSignalSaveBtn: 'Save Mobile Push Settings',
      oneSignalSavedToast: 'Mobile Push settings saved securely.',
      oneSignalTestTitle: 'Test Delivered Notification',
      oneSignalTestPlaceholder: 'Customer phone (e.g. 0750 123 4567) or Firebase UID…',
      oneSignalTestHint: 'Pick any department to preview its Kurdish/Arabic/English wording on this device or send a real OneSignal push.',
      oneSignalTestBtn: 'Send Mobile Push',
      oneSignalTestSending: 'Sending…',
      oneSignalTestSent: 'Test Delivered notification sent successfully!',
      oneSignalTestTargetError: 'Enter a valid Firebase UID or registered customer phone number.',
      oneSignalNotConfiguredError: 'Please enter both OneSignal App ID and REST API Key first.',
      oneSignalTestDepartmentLabel: 'Department to Test',
      oneSignalTestPreviewLabel: 'Live Notification Preview',
      oneSignalTestLocalBtn: 'Preview on This Device',
      oneSignalTestLocalSent: 'Local device notification sent via Service Worker!',
      oneSignalTestLocalDenied: 'Notification permission is blocked in this browser. Enable notifications in browser settings to preview locally.',
      oneSignalTestLocalUnsupported: 'Browser notifications are not supported on this device.',
      testDeptGrocery: 'Grocery',
      testDeptFood: 'Food & Restaurants',
      testDeptClothes: 'Clothes',
      testDeptCosmetics: 'Cosmetics',
      testDeptHome: 'Home',
      testDeptElectronics: 'Electronics',
      testDeptMixed: 'Mixed (Multi-Department)',
      showKey: 'Show key',
      hideKey: 'Hide key',
      pushBackendChecking: 'Checking push server…',
      pushBackendOnline: 'Push Server: Online',
      pushBackendOffline: 'Push Server: Offline',
      pushBackendEnvReady: 'Server Secrets Ready',
    },
    reports: {
      title: 'Reports & Analytics',
      subtitle: 'Date-bounded Firestore analytics for sales, savings delivered, and fake order rate.',
      today: 'Today',
      last7Days: 'Last 7 Days',
      last30Days: 'Last 30 Days',
      customRange: 'Custom Range',
      orderCount: 'Period Orders',
      totalRevenue: 'Confirmed Sales Revenue',
      fakeCancelled: 'Fake & Cancelled',
      savingsDelivered: 'Customer Savings Delivered',
      aov: 'Average Order Value',
      dailyChartTitle: 'Daily Orders & Revenue',
      topProductsTitle: 'Top 10 Selling Products',
      qtySold: 'Qty Sold',
      revenueCol: 'Revenue',
    },
    audit: {
      title: 'Audit Log',
      subtitle: 'Immutable append-only history of every admin mutation.',
      filterAction: 'Filter by action',
      allActions: 'All actions',
    },
    admins: {
      title: 'Admin Users & Roles',
      subtitle: 'Manage Owner and Staff role assignments in admins/{uid}.',
      addAdmin: 'Add / Update Admin',
      uidLabel: 'Firebase Auth UID',
      emailLabel: 'Admin Email',
      roleLabel: 'Role',
      uidHint: 'Create the user in Firebase Console → Authentication first, then paste their UID here.',
    },
  },
  ku: {
    panelTitle: `پانێڵی بەڕێوەبردنی ${APP_CONFIG.brandName}`,
    ownerRole: 'خاوەن',
    staffRole: 'ستاف',
    signOut: 'چوونەدەرەوە',
    viewStore: 'بینینی فرۆشگا',
    openMenu: 'کردنەوەی مینیو',
    closeMenu: 'داخستنی مینیو',
    login: {
      title: 'چوونەژوورەوەی بەڕێوەبەر',
      subtitle: 'تەنها بۆ خاوەن و ستافی ڕێگەپێدراوی فرۆشگا. ئیمەیڵ و وشەی نهێنی Firebase بەکاربهێنە.',
      emailLabel: 'ئیمەیڵی بەڕێوەبەر',
      passwordLabel: 'وشەی نهێنی',
      signInEmail: 'چوونەژوورەوە بە ئیمەیڵ',
      signInGoogle: 'چوونەژوورەوەی خاوەن بە Google',
      signingIn: 'پشکنینی ڕێگەپێدانی ئەدمین…',
      invalidCreds: 'ئیمەیڵ یان وشەی نهێنی هەڵەیە، یان چوونەژوورەوەی ئیمەیڵ لە Firebase چالاک نەکراوە.',
    },
    accessDenied: {
      title: 'ڕێگەپێدان ڕەتکرایەوە',
      body: 'ئەم هەژمارە لە لیستی admins/{uid} تۆمار نەکراوە. بۆ پاراستن لە بەشی ئەدمین چوونەدەرەوە ئەنجام درا.',
      backToLogin: 'هەژمارێکی تر تاقی بکەرەوە',
      goToStore: 'گەڕانەوە بۆ فرۆشگا',
    },
    tabs: {
      ceo: 'سەرکردایەتی CEO',
      orders: 'داواکارییەکان',
      warehouse: 'ستافی کۆگا',
      products: 'بەرهەمەکان',
      investors: 'وەبەرهێنەران و ئاگاداری',
      flex: 'فلێکس 70/30',
      growth: 'کۆد و گەشەپێدان',
      categories: 'بەشەکان',
      media: 'وێنە و میدیا',
      customers: 'کڕیارەکان',
      drivers: 'شۆفێرەکان',
      home: 'دەستکاری پەڕەی سەرەکی',
      settings: 'ڕێکخستنەکان',
      security: 'ئاسایش',
      reports: 'ڕاپۆرتەکان',
      audit: 'تۆماری گۆڕانکاری',
      admins: 'بەڕێوەبەرەکان',
    },
    common: {
      search: 'گەڕان…',
      save: 'پاشەکەوتکردن',
      saving: 'پاشەکەوتکردن…',
      saved: 'گۆڕانکارییەکان پاشەکەوت کران',
      cancel: 'هەڵوەشاندنەوە',
      delete: 'سڕینەوە',
      edit: 'دەستکاری',
      add: 'زیادکردن',
      close: 'داخستن',
      confirm: 'دڵنیابوونەوە',
      loading: 'بارکردن…',
      empty: 'هیچ تۆمارێک نەدۆزرایەوە.',
      visible: 'پیشاندراو',
      hidden: 'شاراوە',
      available: 'بەردەستە',
      outOfStock: 'نەماوە',
      uploadImage: 'هەڵبژاردنی وێنە (<45KB)',
      imageUrlPlaceholder: 'بەستەری وێنە یان فایل هەڵبژێرە',
      moveUp: 'سەرەوە',
      moveDown: 'خوارەوە',
      seedCatalog: 'ناردنی ٦٠ بەرهەمی نموونەی هەولێر',
      seedingCatalog: 'ناردنی بەرهەمەکان…',
    },
    orders: {
      title: 'لیستی ڕاستەوخۆی داواکارییەکان',
      subtitle: 'بەڕێوەبردنی خێرای داواکارییەکانی کاش لە کاتی گەیشتندا.',
      allStatuses: 'هەمووی',
      today: 'ئەمڕۆ',
      last7Days: '٧ ڕۆژی ڕابردوو',
      allDates: 'هەموو کات',
      customDate: 'بەرواری تایبەت',
      searchPlaceholder: 'گەڕان بە SM-XXXX یان مۆبایل…',
      newOrderAlert: 'داواکاری نوێ گەیشت',
      openMaps: 'کردنەوەی شوێن لە Google Maps',
      callCustomer: 'پەیوەندی بە کڕیار',
      whatsappCustomer: 'واتساپ بۆ کڕیار',
      whatsappThankYou: 'ناردنی سوپاس و پاشەکەوت لە واتساپ',
      customerSavings: 'پاشەکەوتی کڕیار لەم داواکارییەدا',
      customerLifetimeSavings: 'کۆی پاشەکەوتی هەمیشەیی کڕیار',
      statusActions: 'دۆخی داواکاری',
      confirmFakeTitle: 'دیاریکردنی داواکاری وەک ساختە (Fake)؟',
      confirmFakeBody: 'کڕیار داواکاری ساختە وەک «هەڵوەشێنرایەوە» دەبینێت. دڵنیایت؟',
      alsoBlockPhone: 'هەروەها ئەم ژمارە مۆبایلە بلۆک بکرێت',
      blockReasonPlaceholder: 'هۆکاری بلۆککردن (وەک: وەڵامنەدانەوە / داواکاری ساختە)',
      internalNotes: 'تێبینی ناوخۆیی ستاف (کڕیار نایبینێت)',
      notePlaceholder: 'تێبینییەکی ناوخۆیی بنووسە…',
      addNote: 'زیادکردنی تێبینی',
      noNotes: 'هێشتا تێبینی ناوخۆیی نییە.',
      pushSentToast: 'ئاگادارکردنەوەی مۆبایل بۆ کڕیار نێردرا ({orderNumber}).',
      pushSkippedToast: 'دۆخ نوێکرایەوە (ئاگادارکردنەوەی مۆبایل ناچالاکە یان ڕێکنەخراوە).',
      pushFailedToast: 'دۆخ نوێکرایەوە، بەڵام ناردنی ئاگادارکردنەوە سەرکەوتوو نەبوو: {reason}',
      arriveItemsBtn: 'گەیشتنی کاڵاکان و ناردنی ئاگادارکردنەوە',
      webPushSentToast: 'داواکاری گەیشت و ئاگادارکردنەوەی پاشبنەما بۆ کڕیار نێردرا ({orderNumber}).',
      webPushNotEnabledToast: 'داواکاری وەک گەیشتوو تۆمارکرا — کڕیار ئاگادارکردنەوەی پوشی چالاک نەکردووە.',
      webPushFailedToast: 'داواکاری وەک گەیشتوو تۆمارکرا، بەڵام ناردنی ئاگادارکردنەوە سەرکەوتوو نەبوو: {reason}',
      webPushReadyBadge: 'پوش چالاکە',
      webPushOffBadge: 'پوشی چالاک نەکردووە',
    },
    products: {
      title: 'بەڕێوەبردنی بەرهەمەکان',
      subtitle: 'نرخەکان، نرخی بازاڕ، بەردەستبوون، دەستکاری بەکۆمەڵ و CSV.',
      addProduct: 'زیادکردنی بەرهەم',
      editProduct: 'دەستکاری بەرهەم',
      tableMode: 'خشتەی بەرهەمەکان',
      bulkMode: 'دەستکاری نرخی بەکۆمەڵ',
      downloadTemplate: 'داگرتنی قاڵبی CSV',
      exportCsv: 'هەناردەکردنی CSV',
      importCsv: 'هاوردەکردنی CSV',
      ourPrice: 'نرخی ئێمە (د.ع)',
      marketPrice: 'نرخی بازاڕ (د.ع)',
      savingsPreview: 'پاشەکەوتی کڕیار',
      priceWarning: 'ئاگاداری: نرخی ئێمە لە نرخی بازاڕ بەرزترە.',
      marketPriceNote: 'تێبینی سەرچاوەی نرخی بازاڕ',
      marketPriceUpdated: 'دوا بەرواری پشکنین',
      flagsTitle: 'کۆگا و پیشاندان لە پەڕەی سەرەکی',
      inStock: 'بەردەستە لە کۆگا',
      showInDeals: 'پیشاندان لە داشکاندنەکان',
      showInPopular: 'پیشاندان لە باوترینەکان',
      isNew: 'وەک بەرهەمی نوێ',
      isActive: 'پیشاندان لە فرۆشگا',
      bulkPercentLabel: 'گۆڕینی % بۆ دیاریکراوەکان',
      applyPercent: 'جێبەجێکردنی %',
      saveAllChanges: 'پاشەکەوتکردنی هەموو گۆڕانکارییەکان',
      csvPreviewTitle: 'پێشبینینی هاوردەکردنی CSV',
      commitImport: 'تۆمارکردنی ڕیزە دروستەکان',
      newRows: 'بەرهەمی نوێ',
      updateRows: 'نوێکردنەوە',
      invalidRows: 'ڕیزی هەڵە',
      skippedRows: 'تێپەڕێندراو / هەڵە',
      quickAddBtn: 'زیادکردنی خێرا',
      quickAddTitle: 'زیادکردنی خێرای بەرهەم',
      quickAddSubtitle: 'وێنەیەک بگرە، ناوی کوردی و نرخ بنووسە و لە چەند چرکەیەکدا بڵاوی بکەرەوە.',
      snapPhoto: 'وێنەگرتن بە کامێرا',
      chooseGallery: 'گەلەری',
      pasteImageUrl: 'بەستەری وێنە',
      removePhoto: 'لابردن',
      compressingPhoto: 'پەستێوکردنی وێنە…',
      nameKuLabel: 'ناوی کوردی (سۆرانی) *',
      nameArOptional: 'ناوی عەرەبی (ئارەزوومەندانە)',
      nameEnOptional: 'ناوی ئینگلیزی (ئارەزوومەندانە)',
      autoFillHint: 'ئەگەر عەرەبی یان ئینگلیزی بەتاڵ بن، خۆکار لە ناوی کوردی پڕدەکرێنەوە.',
      sizeLabel: 'قەبارە / یەکە *',
      saveAndAddAnother: 'پاشەکەوت و زیادکردنی تر',
      saveAndClose: 'پاشەکەوت و داخستن',
      quickAddSavedCount: '{count} بەرهەم پاشەکەوت کرا! ئامادەیە بۆ بەرهەمی دواتر.',
      quickAddOverMarketWarn: 'ئاگاداری: نرخی ئێمە یەکسانە یان بەرزترە لە نرخی بازاڕ.',
      quickAddSavingsPill: 'پاشەکەوتی کڕیار: {amount} ({pct}%)',
      importExcel: 'هاوردەکردنی Excel (.xlsx)',
      downloadExcelTemplate: 'قاڵبی Excel (.xlsx)',
      weeklyBackupBtn: 'باکاپی هەفتانە (.xlsx)',
      excelPreviewTitle: 'پێشبینینی هاوردەکردنی Excel / CSV',
      excelSheetDetected: 'شیت',
      keepExistingPhotosLabel: 'پاراستنی وێنەی ئێستای بەرهەمەکان کاتێک imageUrl لە Excel بەتاڵە',
      keepExistingPhotosHint: 'ڕێگری دەکات لە سڕینەوەی وێنەکان کە بە مۆبایل گرتووتن.',
      importingProgress: 'پاشەکەوتکردنی {done} لە {total} بەرهەم…',
      importSuccessToast: '{count} بەرهەم هاوردە کران ({created} نوێ، {updated} نوێکرایەوە).',
      noValidRowsError: 'هیچ ڕیزێکی دروستی بەرهەم لەم فایلەدا نەدۆزرایەوە.',
      missingPhotoFilter: 'بێ وێنە',
      snapRowPhoto: 'وێنەگرتن',
      photoSavedToast: 'وێنەی {name} پاشەکەوت کرا!',
      autoCreateCategoriesNote: '{count} پۆلی ونبوو بەخۆکارانە دروست دەکرێت',
      autoCreateCategoriesStaffNote: '{count} پۆلی نەناسراو دۆزرایەوە (بە هەژماری خاوەن بچۆ ژوورەوە بۆ دروستکردنی خۆکار)',
      driveLinksConvertedNote: '{count} بەستەری وێنەی Google Drive گۆڕدرا بۆ وێنەی ڕاستەوخۆ',
      departmentLabel: 'بەشی سەرەکی *',
      allDepartments: 'هەموو بەشەکان',
      generalCategoryOption: 'گشتی (بێ پۆلی دیاریکراو)',
      noCategoriesInDeptHint: 'هێشتا هیچ پۆلێک لەم بەشەدا نییە — دەتوانیت ڕاستەوخۆ بە «گشتی» پاشەکەوتی بکەیت یان پۆل لە تابی بەشەکان زیاد بکەیت.',
      restaurantNameLabel: 'ناوی چێشتخانە (ئارەزوومەندانە)',
      prepTimeLabel: 'کاتی ئامادەکردن (بۆ نموونە 20-30 خولەک)',
    },
    backup: {
      reminderTitle: 'باکاپی هەفتانەی Excel پێشنیار دەکرێت',
      reminderNeverBody: 'هێشتا هیچ باکاپێکی Excel دانەبەزێنراوە. کۆپییەکی تەواوی بەرهەمەکان و داواکارییەکانی ٧ ڕۆژی ڕابردوو هەڵبگرە.',
      reminderOverdueBody: 'دوایین باکاپی Excel پێش {days} ڕۆژ بوو. باکاپێکی نوێ دابەزێنە بۆ پاراستنی داتای فرۆشگا.',
      downloadCta: 'داگرتنی باکاپی هەفتانەی Excel (.xlsx)',
      downloading: 'ئامادەکردنی فایلی Excel…',
      backupSuccessToast: 'باکاپی هەفتانە دابەزێنرا ({products} بەرهەم، {orders} داواکاری هەفتە).',
      lastBackupLabel: 'دوایین باکاپ',
    },
    categories: {
      title: 'بەڕێوەبردنی بەشەکان',
      subtitle: 'ناوی سێ‌زمانە، وێنەی بەش، ئیمۆجی، ژێربەشەکان و ڕیزبەندی.',
      addCategory: 'زیادکردنی بەش',
      editCategory: 'دەستکاری بەش',
      subcategories: 'ژێربەشەکان',
      addSubcategory: 'زیادکردنی ژێربەش',
      iconLabel: 'ئیمۆجی یان ئایکۆنی جێگرەوە',
      imageLabel: 'وێنەی بەش (400×400 پەستێوراو، ئارەزوومەندانە)',
      imageHint: 'وێنەیەک باربکە (بەخۆکارانە بۆ خوار 45KB دەپەستێورێت) یان بەستەری وێنە دابنێ.',
      removeImage: 'لابردنی وێنە',
      loadDefaultsButton: 'بارکردنی ١٥ پۆلی سەرەکی سوپەرمارکێت',
      loadingDefaults: 'بارکردنی پۆلەکان…',
      defaultsAddedMsg: '{count} پۆلی سەرەکی سوپەرمارکێت زیادکران.',
      defaultsAlreadyPresentMsg: 'هەموو ١٥ پۆلی سەرەکی پێشتر بارکراون.',
      departmentLabel: 'بەشی سەرەکی *',
      allDepartments: 'هەموو بەشەکان',
      departmentHint: 'دیاری بکە ئەم پۆلە لە کام لە ٦ بەشە سەرەکییەکە دەربکەوێت (سوپەرمارکێت، چێشتخانە، جلوبەرگ، جوانکاری، ماڵ، ئەلیکترۆنیات).',
    },
    customers: {
      title: 'کڕیارەکان و لیستی بلۆک',
      subtitle: 'بینی مێژووی کڕینی کڕیارەکان و بلۆککردنی ژمارەی ساختە.',
      searchPlaceholder: 'گەڕان بە ناو یان مۆبایل…',
      totalOrders: 'داواکاری',
      totalSpent: 'کۆی خەرجی',
      fakeCancelled: 'ساختە / هەڵوەشاوە',
      blockedBadge: 'بلۆککراو',
      blockNumber: 'بلۆککردنی ئەم ژمارەیە',
      unblockNumber: 'لادانی بلۆک',
      blockReasonLabel: 'هۆکاری بلۆککردن (پێویستە)',
      orderHistory: 'مێژووی داواکارییەکانی کڕیار',
    },
    home: {
      title: 'دەستکاری پەڕەی سەرەکی و CMS',
      subtitle: 'بانەرەکان، ڕیزبەندی بەشەکان، دەقە سێ‌زمانەکان، پەیوەندی و ڕەنگی براند.',
      bannersTitle: 'بەڕێوەبردنی بانەرەکان',
      addBanner: 'زیادکردنی بانەر',
      sectionsTitle: 'ڕیزبەندی و پیشاندانی بەشەکانی سەرەکی',
      cmsTextTitle: 'دەستکاری دەقەکان (cms/translations)',
      contactLinksTitle: 'دوگمەکانی پەیوەندی و سۆشیاڵ میدیا',
      addContactLink: 'زیادکردنی بەستەر',
      brandingTitle: 'لۆگۆ و ڕەنگی سەرەکی فرۆشگا',
      primaryColorLabel: 'ڕەنگی سەرەکی',
      logoLabel: 'لۆگۆی فرۆشگا',
      contrastPreview: 'پێشبینینی ڕوونی دوگمە',
    },
    settings: {
      title: 'ڕێکخستنەکانی فرۆشگا',
      subtitle: 'کرێی گەیاندن، کەمترین داواکاری، واتساپ و کردنەوە/داخستنی فرۆشگا.',
      storeStatusTitle: 'دۆخی کردنەوەی فرۆشگا',
      storeOpen: 'فرۆشگا کراوەیە (داواکاری وەردەگرێت)',
      storeClosed: 'فرۆشگا داخراوە (داواکاری ڕاگیراوە)',
      storeName: 'ناوی فرۆشگا',
      deliveryFee: 'کرێی گەیاندن (د.ع)',
      minimumOrder: 'کەمترین بڕی داواکاری (د.ع)',
      whatsappPhone: 'ژمارەی واتساپی فرۆشگا (9647XXXXXXXXX)',
      maxOrdersPerHour: 'زۆرترین داواکاری لە کاتژمێرێکدا',
      maxOrdersPerHourHint: 'دابنێ بە 0 بۆ ناچالاککردنی سنوورەکە (بێسنوور بۆ تاقیکردنەوە).',
      deliveryHoursKu: 'کاتی گەیاندن (کوردی)',
      deliveryHoursAr: 'کاتی گەیاندن (عەرەبی)',
      deliveryHoursEn: 'کاتی گەیاندن (ئینگلیزی)',
      invalidPhoneError: 'تکایە ژمارەی عێراقی دروست بە شێوەی 9647XXXXXXXXX بنووسە.',
      lowBandwidthTitle: 'دۆخی ئینتەرنێتی خاو (تەنها SVGی خێرا بۆ پۆلەکان)',
      lowBandwidthDesc: 'کاتێک چالاکە، دوگمەی پۆلەکان تەنها وێنەی SVGی خێرا پیشان دەدەن بەبێ دابەزاندنی وێنەی دەرەکی — زۆر گونجاوە بۆ هێڵی لاواز.',
      lowBandwidthOn: 'چالاک (تەنها SVG)',
      lowBandwidthOff: 'ناچالاک (SVG + وێنەی خێرا)',
      mobilePushTitle: 'ئاگادارکردنەوەی مۆبایل (OneSignal · Median APK)',
      mobilePushSubtitle: 'ناردنی ئاگادارکردنەوەی ڕاستەقینەی شاشەی قفڵ بۆ کڕیارانی APK کاتێک داواکاری پەسەند دەکرێت یان دەگەیەندرێت.',
      oneSignalAppIdLabel: 'ناسنامەی OneSignal App ID',
      oneSignalApiKeyLabel: 'کلیلی OneSignal REST API Key',
      oneSignalAutoPushLabel: 'ناردنی خۆکار لەسەر «دڵنیاکرایەوە» و «گەیەندرا»',
      oneSignalAutoPushOn: 'چالاکە',
      oneSignalAutoPushOff: 'ڕاگیراوە',
      oneSignalSaveBtn: 'پاشەکەوتکردنی ڕێکخستنی OneSignal',
      oneSignalSavedToast: 'ڕێکخستنەکانی ئاگادارکردنەوەی مۆبایل پاشەکەوت کران.',
      oneSignalTestTitle: 'تاقیکردنەوەی ئاگادارکردنەوەی گەیاندن',
      oneSignalTestPlaceholder: 'ژمارەی مۆبایلی کڕیار (0750…) یان Firebase UID…',
      oneSignalTestHint: 'بەشێک هەڵبژێرە بۆ پێشبینینی دەقەکەی لەسەر ئەم ئامێرە یان ناردنی تاقیکاری بۆ کڕیارێک لە OneSignal.',
      oneSignalTestBtn: 'ناردنی ئاگادارکردنەوەی مۆبایل',
      oneSignalTestSending: 'ناردن…',
      oneSignalTestSent: 'ئاگادارکردنەوەی گەیاندنی تاقیکاری بە سەرکەوتوویی نێردرا!',
      oneSignalTestTargetError: 'تکایە Firebase UID یان ژمارە مۆبایلی کڕیارێکی تۆمارکراو بنووسە.',
      oneSignalNotConfiguredError: 'تکایە سەرەتا OneSignal App ID و REST API Key بنووسە.',
      oneSignalTestDepartmentLabel: 'بەشی تاقیکردنەوە',
      oneSignalTestPreviewLabel: 'پێشبینینی ڕاستەوخۆی نامەکە',
      oneSignalTestLocalBtn: 'تاقیکردنەوە لەسەر ئەم ئامێرە',
      oneSignalTestLocalSent: 'ئاگادارکردنەوەکە لە ڕێگەی Service Worker لەسەر ئەم ئامێرە نێردرا!',
      oneSignalTestLocalDenied: 'ڕێگەپێدانی ئاگادارکردنەوە لەم وێبگەڕەدا ڕاگیراوە. تکایە لە ڕێکخستنی وێبگەڕەکەدا چالاکی بکە.',
      oneSignalTestLocalUnsupported: 'ئەم ئامێرە پشتگیری ئاگادارکردنەوەی وێبگەڕ ناکات.',
      testDeptGrocery: 'سوپەرمارکێت',
      testDeptFood: 'چێشتخانە و خواردن',
      testDeptClothes: 'جلوبەرگ',
      testDeptCosmetics: 'جوانکاری',
      testDeptHome: 'کەلوپەلی ماڵ',
      testDeptElectronics: 'ئەلیکترۆنیات',
      testDeptMixed: 'تێکەڵ (چەند بەشێک)',
      showKey: 'پیشاندان',
      hideKey: 'شاردنەوە',
      pushBackendChecking: 'پشکنینی سێرڤەری ئاگادارکردنەوە…',
      pushBackendOnline: 'سێرڤەری ئاگادارکردنەوە: چالاکە',
      pushBackendOffline: 'سێرڤەری ئاگادارکردنەوە: وەستاوە',
      pushBackendEnvReady: 'کلیلەکانی سێرڤەر ئامادەن',
    },
    reports: {
      title: 'ڕاپۆرت و ئامارەکان',
      subtitle: 'فرۆش، پاشەکەوتی کڕیاران، ڕێژەی ساختە و پڕفرۆشترین بەرهەمەکان.',
      today: 'ئەمڕۆ',
      last7Days: '٧ ڕۆژی ڕابردوو',
      last30Days: '٣٠ ڕۆژی ڕابردوو',
      customRange: 'ماوەی تایبەت',
      orderCount: 'ژمارەی داواکاری',
      totalRevenue: 'کۆی داهاتی دڵنیاکراوە',
      fakeCancelled: 'ساختە و هەڵوەشاوە',
      savingsDelivered: 'کۆی پاشەکەوتی کڕیاران',
      aov: 'تێکڕای نرخی داواکاری',
      dailyChartTitle: 'داواکاری و فرۆشی ڕۆژانە',
      topProductsTitle: 'پڕفرۆشترین ١٠ بەرهەم',
      qtySold: 'بڕی فرۆشراو',
      revenueCol: 'داهات',
    },
    audit: {
      title: 'تۆماری گۆڕانکارییەکان',
      subtitle: 'مێژووی پارێزراوی هەموو گۆڕانکارییەکانی بەڕێوەبەران.',
      filterAction: 'فلتەر بەپێی کردار',
      allActions: 'هەموو کردارەکان',
    },
    admins: {
      title: 'بەڕێوەبەران و ڕۆڵەکان',
      subtitle: 'بەڕێوەبردنی خاوەن (Owner) و ستاف (Staff) لە admins/{uid}.',
      addAdmin: 'زیادکردن / نوێکردنەوەی ئەدمین',
      uidLabel: 'ناسنامەی Firebase UID',
      emailLabel: 'ئیمەیڵی ئەدمین',
      roleLabel: 'ڕۆڵ',
      uidHint: 'سەرەتا هەژمارەکە لە Firebase Authentication دروست بکە و پاشان UID لێرە دابنێ.',
    },
  },
  ar: {
    panelTitle: `لوحة تحكم ${APP_CONFIG.brandName}`,
    ownerRole: 'المالك',
    staffRole: 'موظف',
    signOut: 'تسجيل الخروج',
    viewStore: 'عرض المتجر',
    openMenu: 'فتح القائمة',
    closeMenu: 'إغلاق القائمة',
    login: {
      title: 'دخول إدارة المتجر',
      subtitle: 'مخصص لمالك وموظفي المتجر المصرح لهم فقط باستخدام البريد وكلمة المرور.',
      emailLabel: 'البريد الإلكتروني',
      passwordLabel: 'كلمة المرور',
      signInEmail: 'الدخول بالبريد وكلمة المرور',
      signInGoogle: 'دخول المالك عبر Google',
      signingIn: 'جاري التحقق من صلاحيات الإدارة…',
      invalidCreds: 'بيانات الدخول غير صحيحة أو مزود البريد غير مفعّل في Firebase Console.',
    },
    accessDenied: {
      title: 'تم رفض الوصول',
      body: 'هذا الحساب غير مسجل ضمن admins/{uid}. تم تسجيل خروجك من لوحة الإدارة حفاظاً على الأمان.',
      backToLogin: 'تجربة حساب آخر',
      goToStore: 'العودة إلى المتجر',
    },
    tabs: {
      ceo: 'مركز القيادة',
      orders: 'الطلبات',
      warehouse: 'طاقم المخزن',
      products: 'المنتجات',
      investors: 'المستثمرون والتنبيهات',
      flex: 'فليكس 70/30',
      growth: 'الأكواد والنمو',
      categories: 'الأقسام',
      media: 'الصور والوسائط',
      customers: 'العملاء',
      drivers: 'السائقون',
      home: 'محرر الرئيسية',
      settings: 'الإعدادات',
      security: 'الأمان',
      reports: 'التقارير',
      audit: 'سجل التدقيق',
      admins: 'المدراء',
    },
    common: {
      search: 'بحث…',
      save: 'حفظ',
      saving: 'جاري الحفظ…',
      saved: 'تم حفظ التغييرات',
      cancel: 'إلغاء',
      delete: 'حذف',
      edit: 'تعديل',
      add: 'إضافة',
      close: 'إغلاق',
      confirm: 'تأكيد',
      loading: 'جاري التحميل…',
      empty: 'لا توجد سجلات.',
      visible: 'ظاهر',
      hidden: 'مخفي',
      available: 'متوفر',
      outOfStock: 'نفد المخزون',
      uploadImage: 'رفع صورة (<45KB)',
      imageUrlPlaceholder: 'رابط صورة أو اختر ملفاً',
      moveUp: 'أعلى',
      moveDown: 'أسفل',
      seedCatalog: 'إضافة 60 منتجاً نموذجياً لأربيل',
      seedingCatalog: 'جاري الإضافة…',
    },
    orders: {
      title: 'قائمة الطلبات المباشرة',
      subtitle: 'متابعة فورية لطلبات الدفع عند الاستلام في أربيل.',
      allStatuses: 'الكل',
      today: 'اليوم',
      last7Days: 'آخر 7 أيام',
      allDates: 'كل التواريخ',
      customDate: 'تاريخ محدد',
      searchPlaceholder: 'ابحث برقم SM-XXXX أو الهاتف…',
      newOrderAlert: 'وصل طلب جديد',
      openMaps: 'فتح الموقع على خرائط Google',
      callCustomer: 'اتصال بالعميل',
      whatsappCustomer: 'واتساب للعميل',
      whatsappThankYou: 'إرسال الشكر والتوفير عبر واتساب',
      customerSavings: 'توفير العميل في هذا الطلب',
      customerLifetimeSavings: 'إجمالي توفير العميل معنا',
      statusActions: 'حالة الطلب',
      confirmFakeTitle: 'تأكيد تحديد الطلب كـ وهمي (Fake)؟',
      confirmFakeBody: 'يرى العميل الطلب الوهمي كـ «ملغي» بأسلوب لائق. هل تريد المتابعة؟',
      alsoBlockPhone: 'حظر هذا الرقم أيضاً من الطلب مستقبلاً',
      blockReasonPlaceholder: 'سبب الحظر (مثال: رقم لا يرد / طلب وهمي)',
      internalNotes: 'ملاحظات الموظفين الداخلية (لا يراها العميل)',
      notePlaceholder: 'أضف ملاحظة داخلية للمكالمة أو التوصيل…',
      addNote: 'إضافة ملاحظة',
      noNotes: 'لا توجد ملاحظات داخلية بعد.',
      pushSentToast: 'تم إرسال إشعار الموبايل للعميل ({orderNumber}).',
      pushSkippedToast: 'تم تحديث الحالة (تم تخطي إشعار الموبايل — غير مفعّل أو غير مضبوط).',
      pushFailedToast: 'تم تحديث الحالة، لكن تعذر إرسال الإشعار: {reason}',
      arriveItemsBtn: 'توصيل الطلب وإرسال إشعار',
      webPushSentToast: 'تم توصيل الطلب وإرسال إشعار الخلفية للعميل ({orderNumber}).',
      webPushNotEnabledToast: 'تم تحديث حالة الطلب إلى تم التوصيل — العميل لم يفعّل إشعارات الدفع.',
      webPushFailedToast: 'تم توصيل الطلب، لكن تعذر إرسال إشعار الخلفية: {reason}',
      webPushReadyBadge: 'الإشعارات مفعّلة',
      webPushOffBadge: 'بدون اشتراك إشعارات',
    },
    products: {
      title: 'إدارة المنتجات',
      subtitle: 'الأسعار، مقارنة السوق، المخزون، التعديل الجماعي، واستيراد/تصدير CSV.',
      addProduct: 'إضافة منتج',
      editProduct: 'تعديل منتج',
      tableMode: 'جدول المنتجات',
      bulkMode: 'محرر الأسعار الجماعي',
      downloadTemplate: 'تحميل قالب CSV',
      exportCsv: 'تصدير CSV',
      importCsv: 'استيراد CSV',
      ourPrice: 'سعرنا (د.ع)',
      marketPrice: 'سعر السوق (د.ع)',
      savingsPreview: 'توفير العميل',
      priceWarning: 'تنبيه: سعرنا أعلى من سعر السوق.',
      marketPriceNote: 'ملاحظة مرجع سعر السوق',
      marketPriceUpdated: 'تاريخ آخر تحقق',
      flagsTitle: 'المخزون والظهور في الرئيسية',
      inStock: 'متوفر في المخزون',
      showInDeals: 'إظهار في العروض',
      showInPopular: 'إظهار في الأكثر طلباً',
      isNew: 'تمييز كـ جديد',
      isActive: 'ظاهر في المتجر',
      bulkPercentLabel: 'تعديل % للمحدد',
      applyPercent: 'تطبيق %',
      saveAllChanges: 'حفظ جميع التغييرات',
      csvPreviewTitle: 'معاينة استيراد CSV',
      commitImport: 'حفظ الصفوف الصحيحة',
      newRows: 'منتجات جديدة',
      updateRows: 'تحديثات',
      invalidRows: 'صفوف غير صالحة',
      skippedRows: 'تم تخطيها / غير صالحة',
      quickAddBtn: 'إضافة سريعة',
      quickAddTitle: 'إضافة منتج سريعة',
      quickAddSubtitle: 'التقط صورة، اكتب الاسم الكردي والسعر، وانشر خلال ثوانٍ.',
      snapPhoto: 'التقاط صورة',
      chooseGallery: 'المعرض',
      pasteImageUrl: 'لصق رابط صورة',
      removePhoto: 'حذف',
      compressingPhoto: 'جاري ضغط الصورة…',
      nameKuLabel: 'الاسم الكردي (سوراني) *',
      nameArOptional: 'الاسم العربي (اختياري)',
      nameEnOptional: 'الاسم الإنجليزي (اختياري)',
      autoFillHint: 'اترك العربي أو الإنجليزي فارغاً ليُملأ تلقائياً من الاسم الكردي.',
      sizeLabel: 'الحجم / الوحدة *',
      saveAndAddAnother: 'حفظ وإضافة آخر',
      saveAndClose: 'حفظ وإغلاق',
      quickAddSavedCount: 'تم حفظ {count} منتج! جاهز للمنتج التالي.',
      quickAddOverMarketWarn: 'تنبيه: سعرنا مساوٍ أو أعلى من سعر السوق.',
      quickAddSavingsPill: 'توفير العميل: {amount} ({pct}%)',
      importExcel: 'استيراد Excel (.xlsx)',
      downloadExcelTemplate: 'قالب Excel (.xlsx)',
      weeklyBackupBtn: 'نسخة احتياطية (.xlsx)',
      excelPreviewTitle: 'معاينة استيراد Excel / CSV',
      excelSheetDetected: 'الورقة',
      keepExistingPhotosLabel: 'الاحتفاظ بصور المنتجات الحالية عندما يكون imageUrl فارغاً في Excel',
      keepExistingPhotosHint: 'يمنع مسح الصور التي التقطتها مسبقاً عبر الهاتف.',
      importingProgress: 'جاري حفظ {done} من {total} منتج…',
      importSuccessToast: 'تم استيراد {count} منتج ({created} جديد، {updated} محدث).',
      noValidRowsError: 'لم يتم العثور على صفوف منتجات صالحة في هذا الملف.',
      missingPhotoFilter: 'بدون صورة',
      snapRowPhoto: 'التقاط صورة',
      photoSavedToast: 'تم حفظ صورة {name}!',
      autoCreateCategoriesNote: 'سيتم إنشاء {count} أقسام مفقودة تلقائياً',
      autoCreateCategoriesStaffNote: 'تم اكتشاف {count} أقسام غير موجودة (سجّل كمالك لإنشائها تلقائياً)',
      driveLinksConvertedNote: 'تم تحويل {count} رابط صورة من Google Drive تلقائياً',
      departmentLabel: 'القسم الرئيسي *',
      allDepartments: 'كل الأقسام',
      generalCategoryOption: 'عام (بدون فئة محددة بعد)',
      noCategoriesInDeptHint: 'لا توجد فئات في هذا القسم بعد — يمكنك الحفظ مباشرة تحت «عام» أو إضافة فئات من تبويب الأقسام.',
      restaurantNameLabel: 'اسم المطعم (اختياري)',
      prepTimeLabel: 'وقت التحضير (مثلاً 20-30 دقيقة)',
    },
    backup: {
      reminderTitle: 'يُوصى بأخذ نسخة Excel الاحتياطية الأسبوعية',
      reminderNeverBody: 'لم يتم تنزيل نسخة احتياطية بعد. احتفظ بنسخة كاملة للمنتجات وطلبات آخر 7 أيام والأقسام.',
      reminderOverdueBody: 'آخر نسخة Excel احتياطية كانت قبل {days} يوماً. نزّل نسخة جديدة لحماية بيانات متجرك.',
      downloadCta: 'تحميل النسخة الاحتياطية الأسبوعية (.xlsx)',
      downloading: 'جاري تجهيز ملف Excel…',
      backupSuccessToast: 'تم تحميل النسخة الأسبوعية ({products} منتج، {orders} طلب أسبوعي).',
      lastBackupLabel: 'آخر نسخة احتياطية',
    },
    categories: {
      title: 'إدارة الأقسام',
      subtitle: 'الأسماء الثلاثية وصور الأقسام والإيموجي والأقسام الفرعية والترتيب.',
      addCategory: 'إضافة قسم',
      editCategory: 'تعديل قسم',
      subcategories: 'الأقسام الفرعية',
      addSubcategory: 'إضافة قسم فرعي',
      iconLabel: 'إيموجي أو أيقونة بديلة',
      imageLabel: 'صورة القسم (مضغوطة تلقائياً 400×400، اختياري)',
      imageHint: 'ارفع صورة مربعة (تُضغط تلقائياً لأقل من 45KB بدون تكلفة Storage) أو الصق رابط صورة.',
      removeImage: 'إزالة الصورة',
      loadDefaultsButton: 'تحميل 15 قسماً افتراضياً للسوبرماركت',
      loadingDefaults: 'جاري تحميل الأقسام…',
      defaultsAddedMsg: 'تمت إضافة {count} قسماً افتراضياً بنجاح.',
      defaultsAlreadyPresentMsg: 'جميع الأقسام الافتراضية الـ 15 محمّلة بالفعل.',
      departmentLabel: 'القسم الرئيسي *',
      allDepartments: 'كل الأقسام',
      departmentHint: 'اختر أي قسم من الأقسام الـ 6 الرئيسية (سوبرماركت، مطاعم، ملابس، تجميل، المنزل، إلكترونيات) تنتمي إليه هذه الفئة.',
    },
    customers: {
      title: 'العملاء وقائمة الحظر',
      subtitle: 'عرض سجل طلبات العملاء وحظر أو إلغاء حظر الأرقام.',
      searchPlaceholder: 'ابحث باسم العميل أو الهاتف…',
      totalOrders: 'الطلبات',
      totalSpent: 'إجمالي الإنفاق',
      fakeCancelled: 'وهمي / ملغي',
      blockedBadge: 'محظور',
      blockNumber: 'حظر هذا الرقم',
      unblockNumber: 'إلغاء الحظر',
      blockReasonLabel: 'سبب الحظر (مطلوب)',
      orderHistory: 'سجل طلبات العميل',
    },
    home: {
      title: 'محرر الصفحة الرئيسية وCMS',
      subtitle: 'تعديل البانرات وترتيب الأقسام والنصوص الثلاثية وروابط التواصل والهوية.',
      bannersTitle: 'إدارة البانرات',
      addBanner: 'إضافة بانر',
      sectionsTitle: 'ترتيب وإظهار أقسام الرئيسية',
      cmsTextTitle: 'محرر النصوص الثلاثية (cms/translations)',
      contactLinksTitle: 'روابط التواصل والشبكات الاجتماعية',
      addContactLink: 'إضافة رابط',
      brandingTitle: 'شعار المتجر واللون الرئيسي',
      primaryColorLabel: 'اللون الرئيسي للعلامة',
      logoLabel: 'شعار المتجر',
      contrastPreview: 'معاينة تباين الزر',
    },
    settings: {
      title: 'إعدادات المتجر',
      subtitle: 'رسوم التوصيل والحد الأدنى ورقم واتساب وحالة فتح/إغلاق المتجر.',
      storeStatusTitle: 'حالة المتجر',
      storeOpen: 'المتجر مفتوح (يستقبل الطلبات)',
      storeClosed: 'المتجر مغلق (إرسال الطلبات متوقف)',
      storeName: 'اسم المتجر',
      deliveryFee: 'رسوم التوصيل (د.ع)',
      minimumOrder: 'الحد الأدنى للطلب (د.ع)',
      whatsappPhone: 'رقم واتساب العمليات (9647XXXXXXXXX)',
      maxOrdersPerHour: 'الحد الأقصى للطلبات في الساعة',
      maxOrdersPerHourHint: 'اضبطه على 0 لتعطيل الحد الساعي بالكامل (غير محدود للاختبار).',
      deliveryHoursKu: 'ساعات التوصيل (كردي)',
      deliveryHoursAr: 'ساعات التوصيل (عربي)',
      deliveryHoursEn: 'ساعات التوصيل (إنجليزي)',
      invalidPhoneError: 'يرجى إدخال رقم عراقي بصيغة 9647XXXXXXXXX (13 رقماً).',
      lowBandwidthTitle: 'وضع الإنترنت الضعيف (عرض رسومات SVG الفورية للأقسام فقط)',
      lowBandwidthDesc: 'عند التفعيل، تعرض أزرار الأقسام رسومات SVG فورية خلال 0ms دون تحميل صور الأقسام — مثالي لشبكات الموبايل البطيئة.',
      lowBandwidthOn: 'مفعّل (SVG فوري فقط)',
      lowBandwidthOff: 'متوقف (SVG + صور سريعة)',
      mobilePushTitle: 'إشعارات الموبايل (OneSignal · Median APK)',
      mobilePushSubtitle: 'أرسل إشعارات حقيقية لشاشة قفل أندرويد عند تأكيد الطلب أو توصيله. تُحفظ البيانات بأمان في adminConfig/onesignal.',
      oneSignalAppIdLabel: 'معرّف OneSignal App ID',
      oneSignalApiKeyLabel: 'مفتاح OneSignal REST API Key',
      oneSignalAutoPushLabel: 'الإرسال التلقائي عند «مؤكد» و«تم التوصيل»',
      oneSignalAutoPushOn: 'مفعّل',
      oneSignalAutoPushOff: 'متوقف',
      oneSignalSaveBtn: 'حفظ إعدادات OneSignal',
      oneSignalSavedToast: 'تم حفظ إعدادات إشعارات الموبايل بأمان.',
      oneSignalTestTitle: 'اختبار إشعار التوصيل',
      oneSignalTestPlaceholder: 'رقم هاتف العميل (0750…) أو Firebase UID…',
      oneSignalTestHint: 'اختر أي قسم لمعاينة صياغة الإشعار على هذا الجهاز أو إرسال إشعار تجريبي حقيقي عبر OneSignal.',
      oneSignalTestBtn: 'إرسال إشعار الموبايل',
      oneSignalTestSending: 'جاري الإرسال…',
      oneSignalTestSent: 'تم إرسال إشعار التوصيل التجريبي بنجاح!',
      oneSignalTestTargetError: 'أدخل Firebase UID صحيحاً أو رقم هاتف عميل مسجّل.',
      oneSignalNotConfiguredError: 'يرجى إدخال OneSignal App ID و REST API Key أولاً.',
      oneSignalTestDepartmentLabel: 'القسم المطلوب اختباره',
      oneSignalTestPreviewLabel: 'معاينة فورية للإشعار',
      oneSignalTestLocalBtn: 'معاينة على هذا الجهاز',
      oneSignalTestLocalSent: 'تم إرسال إشعار المعاينة على هذا الجهاز عبر Service Worker!',
      oneSignalTestLocalDenied: 'إذن الإشعارات محظور في هذا المتصفح. يرجى تفعيله من إعدادات المتصفح.',
      oneSignalTestLocalUnsupported: 'إشعارات المتصفح غير مدعومة على هذا الجهاز.',
      testDeptGrocery: 'سوبرماركت',
      testDeptFood: 'مطاعم وأطعمة',
      testDeptClothes: 'ملابس',
      testDeptCosmetics: 'تجميل',
      testDeptHome: 'المنزل',
      testDeptElectronics: 'إلكترونيات',
      testDeptMixed: 'متنوع (عدة أقسام)',
      showKey: 'إظهار',
      hideKey: 'إخفاء',
      pushBackendChecking: 'جاري فحص خادم الإشعارات…',
      pushBackendOnline: 'خادم الإشعارات: متصل',
      pushBackendOffline: 'خادم الإشعارات: غير متصل',
      pushBackendEnvReady: 'مفاتيح الخادم جاهزة',
    },
    reports: {
      title: 'التقارير والتحليلات',
      subtitle: 'إحصائيات المبيعات والتوفير والطلبات الوهمية ضمن الفترة المحددة.',
      today: 'اليوم',
      last7Days: 'آخر 7 أيام',
      last30Days: 'آخر 30 يوماً',
      customRange: 'فترة مخصصة',
      orderCount: 'عدد الطلبات',
      totalRevenue: 'إجمالي المبيعات المؤكدة',
      fakeCancelled: 'الوهمية والملغاة',
      savingsDelivered: 'إجمالي توفير العملاء',
      aov: 'متوسط قيمة الطلب',
      dailyChartTitle: 'الطلبات والمبيعات اليومية',
      topProductsTitle: 'أكثر 10 منتجات مبيعاً',
      qtySold: 'الكمية المباعة',
      revenueCol: 'الإيراد',
    },
    audit: {
      title: 'سجل التدقيق',
      subtitle: 'سجل دائم غير قابل للتعديل لكل عمليات الإدارة.',
      filterAction: 'تصفية حسب العملية',
      allActions: 'كل العمليات',
    },
    admins: {
      title: 'حسابات الإدارة والصلاحيات',
      subtitle: 'إدارة حسابات المالك (Owner) والموظفين (Staff) في admins/{uid}.',
      addAdmin: 'إضافة / تحديث مدير',
      uidLabel: 'معرّف Firebase UID',
      emailLabel: 'البريد الإلكتروني',
      roleLabel: 'الصلاحية',
      uidHint: 'أنشئ الحساب أولاً في Firebase Authentication ثم الصق UID هنا.',
    },
  },
};
