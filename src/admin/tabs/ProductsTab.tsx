import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Database,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Loader2,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  HoldToDeleteButton,
  TactileDownloadButton,
} from '../../components/ui/TactileControls';
import { formatIqd, getNameByLang } from '../../i18n/format';
import { DEFAULT_ERBIL_RESTAURANT_DISHES } from '../../data/restaurantSeedData';
import type {
  Category,
  DepartmentId,
  Language,
  PartnerRecord,
  Product,
  ProductOwnerType,
  RestaurantCravingCategory,
} from '../../types/grocery';
import {
  applyBulkPricePercent,
  generateProductsCsv,
  isProductInStock,
  matchesProductSectionFlag,
  type BulkEditRowDraft,
} from '../../utils/adminLogic';
import {
  DEFAULT_DEPARTMENTS_META,
  getDepartmentLabel,
  resolveDepartmentId,
} from '../../utils/departmentsLogic';
import {
  buildExcelCommitPayload,
  buildProductsExcelTemplateWorkbook,
  downloadExcelBytes,
  normalizeExcelImageUrl,
  parseExcelOrCsvProducts,
  type ExcelImportPreview,
} from '../../utils/excelProducts';
import {
  compressImageFileToDataUrl,
  compressSquareProductPhoto,
} from '../../utils/imageCompress';
import { isProductMissingPhoto } from '../../utils/productFallbackMedia';
import { matchesProductSearch } from '../../utils/supermarketLogic';
import { ProductMediaImage } from '../../components/ProductMediaImage';
import { QuickAddProductModal } from '../components/QuickAddProductModal';
import type { AdminDictionary } from '../i18n/adminTranslations';
import {
  DEFAULT_CITIES,
  DEFAULT_ZONES,
  validateProductQualityAdmin,
} from '../../utils/rewardEngine';
import {
  autoCreateCategoriesBatchAdmin,
  bulkCommitProductsAdmin,
  deleteProductAdmin,
  saveProductAdmin,
  type AdminActor,
} from '../services/adminFirestoreService';

interface ProductsTabProps {
  t: AdminDictionary;
  language: Language;
  actor: AdminActor;
  products: Product[];
  categories: Category[];
  partners?: PartnerRecord[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onSeedCatalog?: () => Promise<void>;
  seeding?: boolean;
  onDownloadWeeklyBackup?: () => Promise<void>;
  downloadingBackup?: boolean;
}

function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function getDefaultSizeForDepartment(departmentId: DepartmentId): string {
  if (departmentId === 'food-restaurants') return '1 meal';
  if (departmentId === 'grocery') return '1 kg';
  return '1 pc';
}

function createEmptyProduct(
  categories: Category[],
  departmentId: DepartmentId = 'grocery'
): Product {
  const deptCategories = categories.filter(
    (c) => resolveDepartmentId(c.departmentId) === departmentId
  );
  const firstCat = deptCategories[0];
  const seqCode = `SM-${String(Math.floor(100 + Math.random() * 899))}`;
  return {
    id: `p-${Date.now().toString(36)}`,
    itemCode: seqCode,
    departmentId,
    categoryId: firstCat?.id ?? `${departmentId}-general`,
    subcategoryId: firstCat?.subcategories[0]?.id ?? 'general',
    nameKu: '',
    nameAr: '',
    nameEn: '',
    size: getDefaultSizeForDepartment(departmentId),
    ourPrice: 1000,
    marketPrice: 1500,
    marketPriceNote: '',
    marketPriceUpdatedAt: new Date().toISOString().slice(0, 10),
    imageUrl: '',
    section: 'popular',
    inStock: true,
    showInDeals: false,
    showInPopular: true,
    isNew: false,
    isActive: true,
    restaurantName: '',
    prepTime: '',
    ownerType: 'suppermart',
    partnerId: null,
    isPerishable: false,
    bnplEligible: true,
  };
}

export function ProductsTab({
  t,
  language,
  actor,
  products,
  categories,
  partners = [],
  loading,
  onRefresh,
  onSeedCatalog,
  seeding,
  onDownloadWeeklyBackup,
  downloadingBackup,
}: ProductsTabProps) {
  const [mode, setMode] = useState<'table' | 'bulk'>('table');
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState<'all' | DepartmentId>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'in' | 'out'>('all');
  const [missingPhotoOnly, setMissingPhotoOnly] = useState(false);

  // Mobile-First Quick Add Modal
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  // One-tap row mobile camera upload state
  const rowCameraInputRef = useRef<HTMLInputElement | null>(null);
  const rowCameraTargetRef = useRef<Product | null>(null);
  const [uploadingRowPhotoId, setUploadingRowPhotoId] = useState<string | null>(null);

  // Add/Edit Product Modal
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [savingForm, setSavingForm] = useState(false);
  const [compressingImg, setCompressingImg] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Bulk Price Editor state
  const [bulkDrafts, setBulkDrafts] = useState<Record<string, BulkEditRowDraft>>({});
  const [selectedBulkIds, setSelectedBulkIds] = useState<Set<string>>(new Set());
  const [percentInput, setPercentInput] = useState('5');
  const [percentTarget, setPercentTarget] = useState<'ourPrice' | 'marketPrice'>('ourPrice');
  const [savingBulk, setSavingBulk] = useState(false);

  // Excel (.xlsx) & CSV Import Preview Modal
  const excelFileRef = useRef<HTMLInputElement | null>(null);
  const [excelPreview, setExcelPreview] = useState<ExcelImportPreview | null>(null);
  const [keepExistingPhotos, setKeepExistingPhotos] = useState(true);
  const [committingImport, setCommittingImport] = useState(false);
  const [importProgress, setImportProgress] = useState<{ done: number; total: number } | null>(
    null
  );
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [seedingRestaurantDishes, setSeedingRestaurantDishes] = useState(false);

  const handleSeedErbilRestaurantDishes = async () => {
    setSeedingRestaurantDishes(true);
    setStatusNotice(null);
    try {
      let seeded = 0;
      for (const dish of DEFAULT_ERBIL_RESTAURANT_DISHES) {
        const exists = products.some((p) => p.id === dish.id);
        await saveProductAdmin(actor, dish, !exists);
        seeded += 1;
      }
      await onRefresh();
      setStatusNotice(`Seeded ${seeded} Erbil restaurant dishes into Firestore!`);
    } catch (err) {
      setStatusNotice(
        err instanceof Error ? err.message : 'Failed to seed restaurant dishes.'
      );
    } finally {
      setSeedingRestaurantDishes(false);
    }
  };

  const departmentProductCounts = useMemo(() => {
    const counts: Record<DepartmentId, number> = {
      grocery: 0,
      pharmacy: 0,
      'flowers-gifts': 0,
      cosmetics: 0,
      home: 0,
      'food-restaurants': 0,
      'sweets-nuts': 0,
      clothes: 0,
      'baby-toys': 0,
      'pet-shop': 0,
      electronics: 0,
      'mobile-cards': 0,
    };
    for (const prod of products) {
      counts[resolveDepartmentId(prod.departmentId)] += 1;
    }
    return counts;
  }, [products]);

  const filterDropdownCategories = useMemo(() => {
    if (departmentFilter === 'all') return categories;
    return categories.filter(
      (c) => resolveDepartmentId(c.departmentId) === departmentFilter
    );
  }, [categories, departmentFilter]);

  const missingPhotoCount = useMemo(
    () => products.filter((p) => isProductMissingPhoto(p)).length,
    [products]
  );

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (
        departmentFilter !== 'all' &&
        resolveDepartmentId(p.departmentId) !== departmentFilter
      ) {
        return false;
      }
      if (categoryFilter !== 'all' && p.categoryId !== categoryFilter) return false;
      if (stockFilter === 'in' && !isProductInStock(p)) return false;
      if (stockFilter === 'out' && isProductInStock(p)) return false;
      if (missingPhotoOnly && !isProductMissingPhoto(p)) return false;
      if (search.trim() && !matchesProductSearch(p, search)) return false;
      return true;
    });
  }, [categoryFilter, departmentFilter, missingPhotoOnly, products, search, stockFilter]);

  const editingDepartmentId: DepartmentId = resolveDepartmentId(
    editingProduct?.departmentId
  );

  const editingDepartmentCategories = useMemo(
    () =>
      categories.filter(
        (c) => resolveDepartmentId(c.departmentId) === editingDepartmentId
      ),
    [categories, editingDepartmentId]
  );

  const activeCategoryObj = useMemo(
    () => categories.find((c) => c.id === editingProduct?.categoryId) ?? null,
    [categories, editingProduct?.categoryId]
  );

  const getDeptLabelById = (deptId?: DepartmentId) => {
    const resolved = resolveDepartmentId(deptId);
    const meta =
      DEFAULT_DEPARTMENTS_META.find((d) => d.id === resolved) ??
      DEFAULT_DEPARTMENTS_META[0];
    return getDepartmentLabel(meta, language);
  };

  const handleTriggerRowCamera = (product: Product) => {
    if (uploadingRowPhotoId) return;
    rowCameraTargetRef.current = product;
    if (rowCameraInputRef.current) {
      rowCameraInputRef.current.value = '';
      rowCameraInputRef.current.click();
    }
  };

  const handleRowCameraFileChange = async (file: File | null) => {
    const target = rowCameraTargetRef.current;
    rowCameraTargetRef.current = null;
    if (!file || !target) return;

    setUploadingRowPhotoId(target.id);
    try {
      const { dataUrl } = await compressSquareProductPhoto(file);
      await saveProductAdmin(
        actor,
        {
          ...target,
          imageUrl: dataUrl,
        },
        false
      );
      setStatusNotice(
        t.products.photoSavedToast.replace(
          '{name}',
          getNameByLang(target, language) || target.nameEn || target.id
        )
      );
      await onRefresh();
    } catch (err) {
      setStatusNotice(
        err instanceof Error ? err.message : 'Failed to compress or save product photo.'
      );
    } finally {
      setUploadingRowPhotoId(null);
      if (rowCameraInputRef.current) rowCameraInputRef.current.value = '';
    }
  };

  const handleImageFileChange = async (file: File | null) => {
    if (!file || !editingProduct) return;
    setCompressingImg(true);
    setFormError(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 500, 35_000);
      setEditingProduct({ ...editingProduct, imageUrl: dataUrl });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Image compression failed');
    } finally {
      setCompressingImg(false);
    }
  };

  const handleSaveProduct = async () => {
    if (!editingProduct) return;
    const primaryName =
      editingProduct.nameKu.trim() ||
      editingProduct.nameEn.trim() ||
      editingProduct.nameAr.trim();
    if (!primaryName || !editingProduct.size.trim() || editingProduct.ourPrice <= 0) {
      setFormError('Fill at least one product name, pack size, and valid price > 0.');
      return;
    }

    const isPerishable = Boolean(editingProduct.isPerishable);
    const resolvedOwnerType: ProductOwnerType = isPerishable
      ? 'suppermart'
      : editingProduct.ownerType === 'fba_merchant' ||
          editingProduct.ownerType === 'investor_lot'
        ? editingProduct.ownerType
        : 'suppermart';
    if (resolvedOwnerType !== 'suppermart' && !editingProduct.partnerId?.trim()) {
      setFormError(
        language === 'ku'
          ? 'تکایە هاوبەشێک هەڵبژێرە بۆ کاڵای FBA یان وەبەرهێنەر.'
          : language === 'ar'
            ? 'يرجى اختيار شريك لمنتجات FBA أو دفعات المستثمرين.'
            : 'Please select a partner for FBA Merchant or Investor Lot items.'
      );
      return;
    }

    const deptId = resolveDepartmentId(editingProduct.departmentId);
    const safeCategoryId =
      editingProduct.categoryId.trim() || `${deptId}-general`;
    const normalizedProduct: Product = {
      ...editingProduct,
      itemCode:
        (editingProduct.itemCode || editingProduct.sku || '').trim().toUpperCase().slice(0, 40) ||
        undefined,
      departmentId: deptId,
      categoryId: safeCategoryId,
      nameKu: (editingProduct.nameKu.trim() || primaryName).slice(0, 120),
      nameAr: (editingProduct.nameAr.trim() || primaryName).slice(0, 120),
      nameEn: (editingProduct.nameEn.trim() || primaryName).slice(0, 120),
      imageUrl: normalizeExcelImageUrl(editingProduct.imageUrl),
      isPerishable,
      ownerType: resolvedOwnerType,
      partnerId:
        resolvedOwnerType === 'suppermart'
          ? null
          : editingProduct.partnerId?.trim() || null,
      sellingPrice:
        resolvedOwnerType !== 'suppermart'
          ? editingProduct.sellingPrice ?? editingProduct.ourPrice
          : editingProduct.sellingPrice,
      bnplEligible: editingProduct.bnplEligible !== false,
      vipWholesaleBundle: Boolean(editingProduct.vipWholesaleBundle),
      highMargin: editingProduct.highMargin ? true : undefined,
      isDaily250Deal: Boolean(editingProduct.isDaily250Deal),
    };

    const qualityCheck = validateProductQualityAdmin(normalizedProduct, products);
    if (!qualityCheck.valid) {
      setFormError(qualityCheck.blockingErrors.join(' '));
      return;
    }

    setSavingForm(true);
    setFormError(null);
    try {
      await saveProductAdmin(actor, normalizedProduct, isCreating);
      setEditingProduct(null);
      setStatusNotice(
        qualityCheck.warnings.length > 0
          ? `${t.common.saved} — ${qualityCheck.warnings.join(' ')}`
          : t.common.saved
      );
      await onRefresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSavingForm(false);
    }
  };

  const handleToggleVisible = async (product: Product) => {
    await saveProductAdmin(actor, { ...product, isActive: !product.isActive }, false);
    await onRefresh();
  };

  const handleDeleteProduct = async (product: Product) => {
    await deleteProductAdmin(actor, product);
    await onRefresh();
  };

  const handleApplyPercent = () => {
    const pct = Number(percentInput);
    if (!Number.isFinite(pct) || selectedBulkIds.size === 0) return;
    setBulkDrafts((prev) =>
      applyBulkPricePercent(products, selectedBulkIds, percentTarget, pct, prev)
    );
  };

  const handleSaveBulkChanges = async () => {
    const entries = Object.entries(bulkDrafts);
    if (entries.length === 0) return;
    setSavingBulk(true);
    try {
      const payload: Array<{ product: Product; isNew: boolean }> = [];
      for (const [id, draft] of entries) {
        const base = products.find((p) => p.id === id);
        if (!base) continue;
        payload.push({
          product: {
            ...base,
            ourPrice: Math.max(250, Math.round(draft.ourPrice)),
            marketPrice: Math.max(0, Math.round(draft.marketPrice)),
            inStock: draft.inStock,
            marketPriceUpdatedAt: new Date().toISOString().slice(0, 10),
          },
          isNew: false,
        });
      }

      const count = await bulkCommitProductsAdmin(actor, payload, 'BULK_PRICE_UPDATE');
      setBulkDrafts({});
      setSelectedBulkIds(new Set());
      setStatusNotice(`${t.common.saved} (${count})`);
      await onRefresh();
    } finally {
      setSavingBulk(false);
    }
  };

  const handlePickExcelOrCsvFile = async (file: File | null) => {
    if (!file) return;
    try {
      const lower = file.name.toLowerCase();
      const preview = lower.endsWith('.csv')
        ? parseExcelOrCsvProducts(await file.text(), file.name, categories, products)
        : parseExcelOrCsvProducts(
            await file.arrayBuffer(),
            file.name,
            categories,
            products
          );
      setKeepExistingPhotos(true);
      setImportProgress(null);
      setExcelPreview(preview);
    } catch (err) {
      setStatusNotice(
        err instanceof Error ? err.message : 'Failed to parse Excel/CSV file.'
      );
    } finally {
      if (excelFileRef.current) excelFileRef.current.value = '';
    }
  };

  const handleDownloadExcelTemplate = () => {
    const bytes = buildProductsExcelTemplateWorkbook(categories);
    downloadExcelBytes('Suppermart_Products_Template.xlsx', bytes);
  };

  const handleCommitExcelImport = async () => {
    if (!excelPreview) return;
    const payload = buildExcelCommitPayload(excelPreview, keepExistingPhotos);
    if (payload.length === 0) return;

    const isCsv = excelPreview.fileName.toLowerCase().endsWith('.csv');
    setCommittingImport(true);
    setImportProgress({ done: 0, total: payload.length });
    try {
      // Auto-create any missing categories in Firestore first (Owner role)
      let createdCategoriesCount = 0;
      if (
        excelPreview.categoriesToAutoCreate.length > 0 &&
        actor.role === 'owner'
      ) {
        createdCategoriesCount = await autoCreateCategoriesBatchAdmin(
          actor,
          excelPreview.categoriesToAutoCreate,
          categories
        );
      }

      const count = await bulkCommitProductsAdmin(
        actor,
        payload,
        isCsv ? 'CSV_IMPORT_PRODUCTS' : 'EXCEL_IMPORT_PRODUCTS',
        {
          skippedCount: excelPreview.skippedCount,
          onProgress: (done, total) => setImportProgress({ done, total }),
        }
      );
      const baseToast = t.products.importSuccessToast
        .replace('{count}', String(count))
        .replace('{created}', String(excelPreview.newCount))
        .replace('{updated}', String(excelPreview.updateCount));
      setStatusNotice(
        createdCategoriesCount > 0
          ? `${baseToast} (+${createdCategoriesCount} categories)`
          : baseToast
      );
      setExcelPreview(null);
      setImportProgress(null);
      await onRefresh();
    } catch (err) {
      setStatusNotice(
        err instanceof Error ? err.message : 'Excel import failed.'
      );
    } finally {
      setCommittingImport(false);
    }
  };

  const dirtyBulkCount = Object.keys(bulkDrafts).length;

  return (
    <div className="space-y-5">
      {/* Header & Top Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#141A15]">
            {t.products.title}
          </h1>
          <p className="text-sm text-[#566058]">{t.products.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {actor.role === 'owner' && products.length === 0 && onSeedCatalog && (
            <button
              type="button"
              disabled={seeding}
              onClick={() => void onSeedCatalog()}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-[#15663C] bg-[#EFF6F2] px-4 text-xs font-semibold text-[#15663C] hover:bg-[#DFEDE5]"
            >
              <Database className="h-4 w-4" aria-hidden="true" />
              <span>{seeding ? t.common.seedingCatalog : t.common.seedCatalog}</span>
            </button>
          )}

          {departmentFilter === 'food-restaurants' &&
            departmentProductCounts['food-restaurants'] < 6 && (
              <button
                type="button"
                data-testid="admin-seed-erbil-restaurants-btn"
                disabled={seedingRestaurantDishes}
                onClick={() => void handleSeedErbilRestaurantDishes()}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-amber-500 px-4 text-xs font-black text-slate-950 shadow-xs hover:bg-amber-400 disabled:opacity-60"
              >
                {seedingRestaurantDishes ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Database className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {seedingRestaurantDishes
                    ? 'Seeding Erbil Dishes...'
                    : 'Seed 12 Erbil Restaurant Dishes'}
                </span>
              </button>
            )}

          <button
            type="button"
            data-testid="admin-quick-add-top-btn"
            onClick={() => setQuickAddOpen(true)}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#15663C] px-4 text-xs font-bold text-white shadow-xs hover:bg-[#105230] active:scale-95"
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            <span>+ {t.products.quickAddBtn}</span>
          </button>

          <button
            type="button"
            data-testid="admin-add-product-btn"
            onClick={() => {
              setIsCreating(true);
              setFormError(null);
              const defaultDept: DepartmentId =
                departmentFilter === 'all' ? 'grocery' : departmentFilter;
              setEditingProduct(createEmptyProduct(categories, defaultDept));
            }}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-[#15663C] bg-white px-4 text-xs font-semibold text-[#15663C] hover:bg-[#EFF6F2]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{t.products.addProduct}</span>
          </button>
        </div>
      </div>

      {statusNotice && (
        <div
          role="status"
          className="flex items-center justify-between rounded-xl border border-[#BCE0CA] bg-[#EFF6F2] px-4 py-2.5 text-xs font-semibold text-[#115532]"
        >
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            aria-label={t.common.close}
            className="flex h-10 w-10 items-center justify-center rounded-lg"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Mode Switch + CSV Tools */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E7E4] bg-white p-3.5">
        <div className="inline-flex rounded-xl bg-[#F3F5F2] p-1">
          <button
            type="button"
            onClick={() => setMode('table')}
            className={`min-h-[48px] rounded-lg px-4 text-xs font-semibold ${
              mode === 'table'
                ? 'bg-white text-[#141A15] shadow-xs'
                : 'text-[#566058]'
            }`}
          >
            {t.products.tableMode} ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setMode('bulk')}
            className={`min-h-[48px] rounded-lg px-4 text-xs font-semibold ${
              mode === 'bulk'
                ? 'bg-white text-[#141A15] shadow-xs'
                : 'text-[#566058]'
            }`}
          >
            {t.products.bulkMode}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="admin-import-excel-btn"
            onClick={() => excelFileRef.current?.click()}
            className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl bg-[#15663C] px-3.5 text-xs font-bold text-white hover:bg-[#105230] active:scale-95"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>{t.products.importExcel}</span>
          </button>
          <TactileDownloadButton
            data-testid="admin-download-excel-template-btn"
            variant="surface"
            label={t.products.downloadExcelTemplate}
            onDownload={handleDownloadExcelTemplate}
          />
          {onDownloadWeeklyBackup && (
            <TactileDownloadButton
              data-testid="admin-products-weekly-backup-btn"
              variant="surface"
              disabled={downloadingBackup}
              label={t.products.weeklyBackupBtn}
              onDownload={onDownloadWeeklyBackup}
            />
          )}
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                `suppermart-products-${new Date().toISOString().slice(0, 10)}.csv`,
                generateProductsCsv(products)
              )
            }
            className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border border-[#D4DAD2] bg-white px-3.5 text-xs font-semibold text-[#566058] hover:bg-[#F5F7F4]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>{t.products.exportCsv}</span>
          </button>
          <input
            ref={excelFileRef}
            type="file"
            accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
            className="hidden"
            onChange={(e) =>
              void handlePickExcelOrCsvFile(e.target.files?.[0] ?? null)
            }
          />
        </div>
      </div>

      {/* Main Section / Department Filter Bar */}
      <div
        data-testid="products-department-filter-bar"
        className="flex flex-wrap items-center gap-2"
      >
        <button
          type="button"
          onClick={() => {
            setDepartmentFilter('all');
            setCategoryFilter('all');
          }}
          className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition-colors ${
            departmentFilter === 'all'
              ? 'border-[#15663C] bg-[#15663C] text-white'
              : 'border-[#D4DAD2] bg-white text-[#3F4841] hover:bg-[#F3F5F2]'
          }`}
        >
          <span>{t.products.allDepartments}</span>
          <span
            className={`rounded-md px-1.5 py-0.5 text-[11px] tabular-nums ${
              departmentFilter === 'all'
                ? 'bg-white/20 text-white'
                : 'bg-[#EEF1ED] text-[#566058]'
            }`}
          >
            {products.length}
          </span>
        </button>
        {DEFAULT_DEPARTMENTS_META.map((dept) => {
          const active = departmentFilter === dept.id;
          return (
            <button
              key={dept.id}
              type="button"
              data-testid={`prod-dept-filter-${dept.id}`}
              onClick={() => {
                setDepartmentFilter(dept.id);
                setCategoryFilter('all');
              }}
              className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition-colors ${
                active
                  ? 'border-[#15663C] bg-[#15663C] text-white'
                  : 'border-[#D4DAD2] bg-white text-[#3F4841] hover:bg-[#F3F5F2]'
              }`}
            >
              <span>{getDepartmentLabel(dept, language)}</span>
              <span
                className={`rounded-md px-1.5 py-0.5 text-[11px] tabular-nums ${
                  active ? 'bg-white/20 text-white' : 'bg-[#EEF1ED] text-[#566058]'
                }`}
              >
                {departmentProductCounts[dept.id]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Filters Row + Quick "Missing Photo" Chip */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search
              className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B756D]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.common.search}
              className="min-h-[48px] w-full rounded-xl border border-[#D4DAD2] bg-white ps-10 pe-4 text-sm text-[#141A15]"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="min-h-[48px] rounded-xl border border-[#D4DAD2] bg-white px-3.5 text-sm text-[#141A15]"
          >
            <option value="all">All Categories</option>
            {filterDropdownCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {getNameByLang(c, language)}
              </option>
            ))}
          </select>

          <select
            value={stockFilter}
            onChange={(e) => setStockFilter(e.target.value as 'all' | 'in' | 'out')}
            className="min-h-[48px] rounded-xl border border-[#D4DAD2] bg-white px-3.5 text-sm text-[#141A15]"
          >
            <option value="all">All Stock States</option>
            <option value="in">{t.common.available}</option>
            <option value="out">{t.common.outOfStock}</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="admin-filter-missing-photo"
            aria-pressed={missingPhotoOnly}
            onClick={() => setMissingPhotoOnly((prev) => !prev)}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 text-xs font-bold transition-colors active:scale-95 ${
              missingPhotoOnly
                ? 'border-[#15663C] bg-[#15663C] text-white shadow-xs'
                : missingPhotoCount > 0
                  ? 'border-[#F5C27B] bg-[#FFFBEB] text-[#92400E] hover:bg-[#FEF3C7]'
                  : 'border-[#D4DAD2] bg-white text-[#566058] hover:bg-[#F5F7F4]'
            }`}
          >
            <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.products.missingPhotoFilter}</span>
            <span
              className={`rounded-md px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums ${
                missingPhotoOnly
                  ? 'bg-white/20 text-white'
                  : missingPhotoCount > 0
                    ? 'bg-[#FDE68A] text-[#78350F]'
                    : 'bg-[#EEF1ED] text-[#566058]'
              }`}
            >
              {missingPhotoCount}
            </span>
          </button>
        </div>

        {/* Hidden shared camera input for one-tap row photo capture */}
        <input
          ref={rowCameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => void handleRowCameraFileChange(e.target.files?.[0] ?? null)}
        />
      </div>

      {/* Bulk Price Adjustment Toolbar */}
      {mode === 'bulk' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#C6E4D1] bg-[#EFF6F2] p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-[#115532]">
              {t.products.bulkPercentLabel} ({selectedBulkIds.size})
            </span>
            <select
              value={percentTarget}
              onChange={(e) =>
                setPercentTarget(e.target.value as 'ourPrice' | 'marketPrice')
              }
              className="min-h-[48px] rounded-xl border border-[#BCE0CA] bg-white px-3 text-xs font-semibold text-[#141A15]"
            >
              <option value="ourPrice">{t.products.ourPrice}</option>
              <option value="marketPrice">{t.products.marketPrice}</option>
            </select>
            <input
              type="number"
              value={percentInput}
              onChange={(e) => setPercentInput(e.target.value)}
              className="min-h-[48px] w-24 rounded-xl border border-[#BCE0CA] bg-white px-3 text-xs font-semibold tabular-nums"
              placeholder="+5 or -10"
            />
            <button
              type="button"
              disabled={selectedBulkIds.size === 0}
              onClick={handleApplyPercent}
              className="min-h-[48px] rounded-xl bg-[#141A15] px-4 text-xs font-semibold text-white disabled:opacity-40"
            >
              {t.products.applyPercent}
            </button>
          </div>

          <button
            type="button"
            disabled={dirtyBulkCount === 0 || savingBulk}
            onClick={() => void handleSaveBulkChanges()}
            className="min-h-[48px] rounded-xl bg-[#15663C] px-5 text-xs font-bold text-white hover:bg-[#105230] disabled:opacity-40"
          >
            {savingBulk
              ? t.common.saving
              : `${t.products.saveAllChanges} (${dirtyBulkCount})`}
          </button>
        </div>
      )}

      {/* Table / Bulk Spreadsheet */}
      <div className="overflow-x-auto rounded-xl border border-[#E5E7E4] bg-white">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#616B63]">
            {t.common.loading}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#616B63]">
            {t.common.empty}
          </div>
        ) : mode === 'table' ? (
          <table className="w-full min-w-[780px] border-collapse text-start text-sm">
            <thead>
              <tr className="border-b border-[#E5E7E4] bg-[#FAFBF9] text-xs font-semibold text-[#566058]">
                <th className="px-4 py-3 text-start">Product</th>
                <th className="px-4 py-3 text-start">Size</th>
                <th className="px-4 py-3 text-end">{t.products.ourPrice}</th>
                <th className="px-4 py-3 text-end">{t.products.marketPrice}</th>
                <th className="px-4 py-3 text-start">Stock</th>
                <th className="px-4 py-3 text-start">Flags</th>
                <th className="px-4 py-3 text-end">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEFEA]">
              {filteredProducts.map((p) => {
                const stock = isProductInStock(p);
                const overMarket = p.marketPrice > 0 && p.ourPrice > p.marketPrice;
                const missingPhoto = isProductMissingPhoto(p);
                const isUploadingPhoto = uploadingRowPhotoId === p.id;
                return (
                  <tr key={p.id} className="hover:bg-[#FAFBF9]">
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-3">
                        <div className="relative h-11 w-11 shrink-0">
                          <ProductMediaImage
                            product={p}
                            categories={categories}
                            alt={getNameByLang(p, language)}
                            className="relative h-11 w-11 overflow-hidden rounded-lg border border-[#E5E7E4] bg-[#F3F5F2]"
                          />
                          {missingPhoto && (
                            <span
                              title={t.products.missingPhotoFilter}
                              className="absolute -end-1 -top-1 z-10 h-3 w-3 rounded-full border-2 border-white bg-[#F59E0B]"
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate font-semibold text-[#141A15]">
                              {getNameByLang(p, language)}
                            </p>
                            <span className="shrink-0 rounded bg-[#EBF7F0] px-1.5 py-0.5 text-[10px] font-bold text-[#15663C]">
                              {getDeptLabelById(p.departmentId)}
                            </span>
                            {p.ownerType === 'fba_merchant' && (
                              <span className="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                FBA{p.shelfSlot ? ` · ${p.shelfSlot}` : ''}
                              </span>
                            )}
                            {p.ownerType === 'investor_lot' && (
                              <span className="shrink-0 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-[#15803D]">
                                Investor{p.shelfSlot ? ` · ${p.shelfSlot}` : ''}
                              </span>
                            )}
                            {p.vipWholesaleBundle && (
                              <span className="shrink-0 rounded border border-amber-400/70 bg-slate-900 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-300">
                                VIP Bundle
                              </span>
                            )}
                            {p.highMargin && (
                              <span className="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                High-Margin
                              </span>
                            )}
                            {p.isDaily250Deal && (
                              <span className="shrink-0 rounded border border-amber-400 bg-amber-50 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-900">
                                250 IQD Deal
                              </span>
                            )}
                          </div>
                          <p className="truncate text-xs text-[#6B756D]">
                            {p.nameEn} · <span className="font-mono">{p.id}</span>
                            {typeof p.qtyOnShelf === 'number' && p.ownerType && p.ownerType !== 'suppermart' && (
                              <span className="ms-1.5 font-semibold text-[#15803D] tabular-nums">
                                · Shelf: {p.qtyOnShelf}
                                {typeof p.qtyInitial === 'number' && p.qtyInitial > 0
                                  ? `/${p.qtyInitial}`
                                  : ''}
                              </span>
                            )}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-[#4E5750]">
                      <bdi dir="ltr">{p.size}</bdi>
                    </td>
                    <td
                      className={`px-4 py-2.5 text-end font-semibold tabular-nums ${
                        overMarket ? 'text-[#B42318]' : 'text-[#141A15]'
                      }`}
                    >
                      {formatIqd(p.ourPrice, language)}
                    </td>
                    <td className="px-4 py-2.5 text-end text-xs text-[#616B63] tabular-nums">
                      {formatIqd(p.marketPrice, language)}
                    </td>
                    <td className="px-4 py-2.5 text-xs font-semibold">
                      <span
                        className={stock ? 'text-[#15663C]' : 'text-[#B42318]'}
                      >
                        {stock ? t.common.available : t.common.outOfStock}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-[#566058]">
                      {[
                        matchesProductSectionFlag(p, 'deals') && 'Deals',
                        matchesProductSectionFlag(p, 'popular') && 'Popular',
                        matchesProductSectionFlag(p, 'new') && 'New',
                        !p.isActive && 'Hidden',
                      ]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          data-testid={`admin-row-camera-${p.id}`}
                          disabled={Boolean(uploadingRowPhotoId)}
                          onClick={() => handleTriggerRowCamera(p)}
                          title={t.products.snapRowPhoto}
                          aria-label={`${t.products.snapRowPhoto} ${p.nameEn}`}
                          className={`flex h-12 w-12 items-center justify-center rounded-xl transition-transform duration-100 active:scale-95 disabled:opacity-50 ${
                            missingPhoto
                              ? 'border border-[#15663C] bg-[#EFF6F2] text-[#15663C] hover:bg-[#DCFCE7]'
                              : 'text-[#4E5750] hover:bg-[#ECEFEA]'
                          }`}
                        >
                          {isUploadingPhoto ? (
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          ) : (
                            <Camera className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsCreating(false);
                            setFormError(null);
                            setEditingProduct({
                              ...p,
                              departmentId: resolveDepartmentId(p.departmentId),
                              inStock: isProductInStock(p),
                              showInDeals: matchesProductSectionFlag(p, 'deals'),
                              showInPopular: matchesProductSectionFlag(p, 'popular'),
                              isNew: matchesProductSectionFlag(p, 'new'),
                            });
                          }}
                          aria-label={`${t.common.edit} ${p.nameEn}`}
                          className="flex h-12 w-12 items-center justify-center rounded-xl text-[#4E5750] hover:bg-[#ECEFEA]"
                        >
                          <Edit3 className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleVisible(p)}
                          aria-label={p.isActive ? t.common.hidden : t.common.visible}
                          className="flex h-12 w-12 items-center justify-center rounded-xl text-[#4E5750] hover:bg-[#ECEFEA]"
                        >
                          {p.isActive ? (
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <EyeOff className="h-4 w-4 text-[#B42318]" aria-hidden="true" />
                          )}
                        </button>
                        <HoldToDeleteButton
                          data-testid={`product-hold-delete-${p.id}`}
                          label={t.common.delete}
                          ariaLabel={`${t.common.delete} ${p.nameEn}`}
                          onConfirmDelete={() => void handleDeleteProduct(p)}
                          className="min-h-[38px] px-2.5 text-[11px]"
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          /* Bulk Spreadsheet View */
          <table className="w-full min-w-[740px] border-collapse text-start text-sm">
            <thead>
              <tr className="border-b border-[#E5E7E4] bg-[#FAFBF9] text-xs font-semibold text-[#566058]">
                <th className="w-12 px-4 py-3">
                  <input
                    type="checkbox"
                    aria-label="Select all visible products"
                    checked={
                      filteredProducts.length > 0 &&
                      filteredProducts.every((p) => selectedBulkIds.has(p.id))
                    }
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedBulkIds(new Set(filteredProducts.map((p) => p.id)));
                      } else {
                        setSelectedBulkIds(new Set());
                      }
                    }}
                    className="h-4 w-4 accent-[#15663C]"
                  />
                </th>
                <th className="px-4 py-3 text-start">Product</th>
                <th className="px-4 py-3 text-start">{t.products.ourPrice}</th>
                <th className="px-4 py-3 text-start">{t.products.marketPrice}</th>
                <th className="px-4 py-3 text-start">Savings</th>
                <th className="px-4 py-3 text-start">{t.products.inStock}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEFEA]">
              {filteredProducts.map((p) => {
                const draft = bulkDrafts[p.id] ?? {
                  ourPrice: p.ourPrice,
                  marketPrice: p.marketPrice,
                  inStock: isProductInStock(p),
                };
                const isDirty = Boolean(bulkDrafts[p.id]);
                const diff = draft.marketPrice - draft.ourPrice;
                return (
                  <tr
                    key={p.id}
                    className={isDirty ? 'bg-[#F3FAF5]' : 'hover:bg-[#FAFBF9]'}
                  >
                    <td className="px-4 py-2">
                      <input
                        type="checkbox"
                        checked={selectedBulkIds.has(p.id)}
                        onChange={(e) => {
                          setSelectedBulkIds((prev) => {
                            const next = new Set(prev);
                            if (e.target.checked) next.add(p.id);
                            else next.delete(p.id);
                            return next;
                          });
                        }}
                        className="h-4 w-4 accent-[#15663C]"
                      />
                    </td>
                    <td className="px-4 py-2">
                      <p className="font-semibold text-[#141A15]">
                        {getNameByLang(p, language)}
                      </p>
                      <p className="text-xs text-[#6B756D]">{p.size}</p>
                    </td>
                    <td className="px-4 py-2">
                      <input
                        type="number"
                        min={250}
                        step={250}
                        value={draft.ourPrice}
                        onChange={(e) =>
                          setBulkDrafts((prev) => ({
                            ...prev,
                            [p.id]: { ...draft, ourPrice: Number(e.target.value) },
                          }))
                        }
                        className="min-h-[48px] w-32 rounded-lg border border-[#D4DAD2] bg-white px-3 text-sm font-semibold tabular-nums"
                      />
                    </td>
                    <td className="px-4 py-2">
                      <input
                        type="number"
                        min={0}
                        step={250}
                        value={draft.marketPrice}
                        onChange={(e) =>
                          setBulkDrafts((prev) => ({
                            ...prev,
                            [p.id]: { ...draft, marketPrice: Number(e.target.value) },
                          }))
                        }
                        className="min-h-[48px] w-32 rounded-lg border border-[#D4DAD2] bg-white px-3 text-sm tabular-nums"
                      />
                    </td>
                    <td
                      className={`px-4 py-2 text-xs font-semibold tabular-nums ${
                        diff < 0 ? 'text-[#B42318]' : 'text-[#15663C]'
                      }`}
                    >
                      {formatIqd(diff, language)}
                    </td>
                    <td className="px-4 py-2">
                      <label className="inline-flex min-h-[48px] cursor-pointer items-center gap-2 text-xs font-semibold">
                        <input
                          type="checkbox"
                          checked={draft.inStock}
                          onChange={(e) =>
                            setBulkDrafts((prev) => ({
                              ...prev,
                              [p.id]: { ...draft, inStock: e.target.checked },
                            }))
                          }
                          className="h-4 w-4 accent-[#15663C]"
                        />
                        <span>
                          {draft.inStock ? t.common.available : t.common.outOfStock}
                        </span>
                      </label>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Add / Edit Product Modal */}
      {editingProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E5E7E4] bg-white p-5 sm:p-6">
            <div className="flex items-center justify-between border-b border-[#E5E7E4] pb-3">
              <h2 className="font-display text-lg font-bold text-[#141A15]">
                {isCreating ? t.products.addProduct : t.products.editProduct}
              </h2>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                aria-label={t.common.close}
                className="flex h-12 w-12 items-center justify-center rounded-xl text-[#4E5750] hover:bg-[#F3F5F2]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {formError && (
              <div className="mt-4 rounded-xl border border-[#F0C9C4] bg-[#FDF2F0] px-4 py-3 text-xs font-semibold text-[#9A2E20]">
                {formError}
              </div>
            )}

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Main Section / Department Selector */}
              <div className="rounded-xl border border-[#CBE7D5] bg-[#F2FBF5] p-3.5 sm:col-span-2">
                <label
                  htmlFor="product-department-select"
                  className="block text-xs font-bold text-[#115532]"
                >
                  {t.products.departmentLabel}
                </label>
                <select
                  id="product-department-select"
                  data-testid="product-department-select"
                  value={editingDepartmentId}
                  onChange={(e) => {
                    const nextDept = resolveDepartmentId(e.target.value);
                    const matchingCats = categories.filter(
                      (c) => resolveDepartmentId(c.departmentId) === nextDept
                    );
                    const nextCat = matchingCats[0];
                    setEditingProduct({
                      ...editingProduct,
                      departmentId: nextDept,
                      categoryId: nextCat?.id ?? `${nextDept}-general`,
                      subcategoryId: nextCat?.subcategories[0]?.id ?? 'general',
                    });
                  }}
                  className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#BCE0CA] bg-white px-3.5 text-sm font-bold text-[#141A15] focus:border-[#15663C] focus:outline-none"
                >
                  {DEFAULT_DEPARTMENTS_META.map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {getDepartmentLabel(dept, language)}
                    </option>
                  ))}
                </select>
                {editingDepartmentCategories.length === 0 && (
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[#3F634C]">
                    {t.products.noCategoriesInDeptHint}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3F4841]">
                  Name (Kurdish Sorani) *
                </label>
                <input
                  type="text"
                  value={editingProduct.nameKu}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, nameKu: e.target.value })
                  }
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] px-3.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3F4841]">
                  Name (Arabic)
                </label>
                <input
                  type="text"
                  value={editingProduct.nameAr}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, nameAr: e.target.value })
                  }
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] px-3.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3F4841]">
                  Name (English)
                </label>
                <input
                  type="text"
                  value={editingProduct.nameEn}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, nameEn: e.target.value })
                  }
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] px-3.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3F4841]">
                  Unit / Size (e.g. 1 kg, 500 ml, Size M, 1 meal) *
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={editingProduct.size}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, size: e.target.value })
                  }
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] px-3.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3F4841]">
                  Item Code / SKU (shown on Warehouse Picker /warehouse)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  data-testid="product-item-code-input"
                  value={editingProduct.itemCode ?? editingProduct.sku ?? ''}
                  onChange={(e) =>
                    setEditingProduct({
                      ...editingProduct,
                      itemCode: e.target.value.toUpperCase(),
                    })
                  }
                  placeholder="e.g. SM-104"
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] px-3.5 font-mono text-sm font-bold uppercase"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3F4841]">
                  Category *
                </label>
                <select
                  value={editingProduct.categoryId}
                  onChange={(e) => {
                    const cat = categories.find((c) => c.id === e.target.value);
                    setEditingProduct({
                      ...editingProduct,
                      categoryId: e.target.value,
                      subcategoryId: cat?.subcategories[0]?.id ?? 'general',
                    });
                  }}
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3.5 text-sm"
                >
                  {(editingDepartmentCategories.length === 0 ||
                    !editingDepartmentCategories.some(
                      (c) => c.id === editingProduct.categoryId
                    )) && (
                    <option
                      value={
                        editingProduct.categoryId || `${editingDepartmentId}-general`
                      }
                    >
                      {t.products.generalCategoryOption}
                    </option>
                  )}
                  {editingDepartmentCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {getNameByLang(c, language)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3F4841]">
                  Subcategory
                </label>
                <select
                  value={editingProduct.subcategoryId}
                  onChange={(e) =>
                    setEditingProduct({
                      ...editingProduct,
                      subcategoryId: e.target.value,
                    })
                  }
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3.5 text-sm"
                >
                  <option value="general">General</option>
                  {activeCategoryObj?.subcategories.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {getNameByLang(sub, language)}
                    </option>
                  ))}
                </select>
              </div>

              {/* Optional Restaurant Details when Food & Restaurants is selected */}
              {editingDepartmentId === 'food-restaurants' && (
                <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-3.5 sm:col-span-2">
                  <p className="text-xs font-extrabold text-emerald-900">
                    Restaurant Dish Settings (Dark Culinary Feed)
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#3F4841]">
                        {t.products.restaurantNameLabel}
                      </label>
                      <input
                        type="text"
                        value={editingProduct.restaurantName ?? ''}
                        onChange={(e) =>
                          setEditingProduct({
                            ...editingProduct,
                            restaurantName: e.target.value,
                          })
                        }
                        placeholder="e.g. Erbil Royal Grill"
                        className="mt-1 min-h-[44px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#3F4841]">
                        Craving Category
                      </label>
                      <select
                        value={editingProduct.cravingCategory ?? 'kebab'}
                        onChange={(e) =>
                          setEditingProduct({
                            ...editingProduct,
                            cravingCategory: e.target.value as RestaurantCravingCategory,
                          })
                        }
                        className="mt-1 min-h-[44px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-sm"
                      >
                        <option value="kebab">Kebab &amp; Grills</option>
                        <option value="burger">Burgers</option>
                        <option value="pizza">Pizza</option>
                        <option value="shawarma">Shawarma</option>
                        <option value="kurdish">Kurdish Dishes</option>
                        <option value="crispy">Crispy Chicken</option>
                        <option value="sweets">Sweets &amp; Cafe</option>
                        <option value="breakfast">Breakfast</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#3F4841]">
                        Prep Time (mins) &amp; Label
                      </label>
                      <div className="mt-1 flex gap-1.5">
                        <input
                          type="number"
                          min={5}
                          max={120}
                          value={editingProduct.prepTimeMinutes ?? 20}
                          onChange={(e) => {
                            const mins = Math.max(5, Math.min(120, Number(e.target.value) || 20));
                            setEditingProduct({
                              ...editingProduct,
                              prepTimeMinutes: mins,
                              prepTime: `${mins} min`,
                            });
                          }}
                          className="min-h-[44px] w-20 rounded-xl border border-[#D4DAD2] bg-white px-2.5 text-sm font-bold tabular-nums"
                        />
                        <input
                          type="text"
                          value={editingProduct.prepTime ?? ''}
                          onChange={(e) =>
                            setEditingProduct({
                              ...editingProduct,
                              prepTime: e.target.value,
                            })
                          }
                          placeholder="18-25 min"
                          className="min-h-[44px] flex-1 rounded-xl border border-[#D4DAD2] bg-white px-3 text-sm"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Sizes & Size Price Deltas */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#3F4841]">
                        Large Size Extra (+IQD)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={250}
                        value={editingProduct.sizePriceDeltas?.Large ?? 0}
                        onChange={(e) => {
                          const large = Math.max(0, Number(e.target.value) || 0);
                          const family = editingProduct.sizePriceDeltas?.Family ?? 0;
                          setEditingProduct({
                            ...editingProduct,
                            sizes: ['Regular', 'Large', 'Family'],
                            sizePriceDeltas: { Regular: 0, Large: large, Family: family },
                          });
                        }}
                        className="mt-1 min-h-[40px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-xs font-bold tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#3F4841]">
                        Family Size Extra (+IQD)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={250}
                        value={editingProduct.sizePriceDeltas?.Family ?? 0}
                        onChange={(e) => {
                          const family = Math.max(0, Number(e.target.value) || 0);
                          const large = editingProduct.sizePriceDeltas?.Large ?? 0;
                          setEditingProduct({
                            ...editingProduct,
                            sizes: ['Regular', 'Large', 'Family'],
                            sizePriceDeltas: { Regular: 0, Large: large, Family: family },
                          });
                        }}
                        className="mt-1 min-h-[40px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-xs font-bold tabular-nums"
                      />
                    </div>
                    <div className="flex items-end">
                      <label className="inline-flex min-h-[40px] w-full cursor-pointer items-center gap-2 rounded-xl border border-[#D4DAD2] bg-white px-3 text-xs font-bold text-[#141A15]">
                        <input
                          type="checkbox"
                          checked={Boolean(editingProduct.isFamilyBox)}
                          onChange={(e) =>
                            setEditingProduct({
                              ...editingProduct,
                              isFamilyBox: e.target.checked,
                            })
                          }
                          className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                        />
                        <span>Family Box Meal</span>
                      </label>
                    </div>
                  </div>

                  {/* Trilingual Dish Descriptions */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input
                      type="text"
                      dir="rtl"
                      value={editingProduct.descriptionKu ?? ''}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          descriptionKu: e.target.value,
                        })
                      }
                      placeholder="وەسفی خواردن (کوردی)"
                      className="min-h-[40px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-xs"
                    />
                    <input
                      type="text"
                      dir="rtl"
                      value={editingProduct.descriptionAr ?? ''}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          descriptionAr: e.target.value,
                        })
                      }
                      placeholder="وصف الطبق (عربي)"
                      className="min-h-[40px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-xs"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      value={editingProduct.descriptionEn ?? ''}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          descriptionEn: e.target.value,
                        })
                      }
                      placeholder="Dish description (English)"
                      className="min-h-[40px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-xs"
                    />
                  </div>

                  {/* Quick Add-ons Editor */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-[#3F4841]">
                        Optional Add-ons ({(editingProduct.addons ?? []).length})
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const nextAddons = [
                            ...(editingProduct.addons ?? []),
                            {
                              id: `addon-${Date.now().toString(36)}`,
                              nameEn: 'Extra Cheese',
                              nameKu: 'پەنیری زیادە',
                              nameAr: 'جبنة إضافية',
                              price: 1000,
                            },
                          ];
                          setEditingProduct({ ...editingProduct, addons: nextAddons });
                        }}
                        className="rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-800"
                      >
                        + Add Extra
                      </button>
                    </div>
                    {(editingProduct.addons ?? []).map((addon, idx) => (
                      <div key={addon.id || idx} className="grid grid-cols-12 gap-1.5">
                        <input
                          type="text"
                          value={addon.nameEn}
                          onChange={(e) => {
                            const list = [...(editingProduct.addons ?? [])];
                            list[idx] = { ...list[idx], nameEn: e.target.value };
                            setEditingProduct({ ...editingProduct, addons: list });
                          }}
                          placeholder="Name EN"
                          className="col-span-4 min-h-[36px] rounded-lg border border-[#D4DAD2] bg-white px-2 text-xs"
                        />
                        <input
                          type="text"
                          dir="rtl"
                          value={addon.nameKu}
                          onChange={(e) => {
                            const list = [...(editingProduct.addons ?? [])];
                            list[idx] = { ...list[idx], nameKu: e.target.value };
                            setEditingProduct({ ...editingProduct, addons: list });
                          }}
                          placeholder="ناو کوردی"
                          className="col-span-4 min-h-[36px] rounded-lg border border-[#D4DAD2] bg-white px-2 text-xs"
                        />
                        <input
                          type="number"
                          min={0}
                          step={250}
                          value={addon.price}
                          onChange={(e) => {
                            const list = [...(editingProduct.addons ?? [])];
                            list[idx] = {
                              ...list[idx],
                              price: Math.max(0, Number(e.target.value) || 0),
                            };
                            setEditingProduct({ ...editingProduct, addons: list });
                          }}
                          className="col-span-3 min-h-[36px] rounded-lg border border-[#D4DAD2] bg-white px-2 text-xs font-bold tabular-nums"
                        />
                        <button
                          type="button"
                          aria-label="Remove add-on"
                          onClick={() => {
                            const list = (editingProduct.addons ?? []).filter(
                              (_, i) => i !== idx
                            );
                            setEditingProduct({ ...editingProduct, addons: list });
                          }}
                          className="col-span-1 flex items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#3F4841]">
                  {t.products.ourPrice} *
                </label>
                <input
                  type="number"
                  min={250}
                  step={250}
                  value={editingProduct.ourPrice}
                  onChange={(e) =>
                    setEditingProduct({
                      ...editingProduct,
                      ourPrice: Number(e.target.value),
                    })
                  }
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] px-3.5 text-sm font-semibold tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3F4841]">
                  {t.products.marketPrice}
                </label>
                <input
                  type="number"
                  min={0}
                  step={250}
                  value={editingProduct.marketPrice}
                  onChange={(e) =>
                    setEditingProduct({
                      ...editingProduct,
                      marketPrice: Number(e.target.value),
                    })
                  }
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] px-3.5 text-sm tabular-nums"
                />
              </div>

              {/* Live Savings Preview / Warning */}
              <div className="sm:col-span-2">
                {editingProduct.marketPrice > 0 &&
                editingProduct.ourPrice > editingProduct.marketPrice ? (
                  <div className="flex items-center gap-2 rounded-xl border border-[#F0C9C4] bg-[#FDF2F0] px-3.5 py-2.5 text-xs font-semibold text-[#9A2E20]">
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t.products.priceWarning}</span>
                  </div>
                ) : (
                  <div className="rounded-xl border border-[#BCE0CA] bg-[#EFF6F2] px-3.5 py-2.5 text-xs font-semibold text-[#115532] tabular-nums">
                    {t.products.savingsPreview}:{' '}
                    {formatIqd(
                      Math.max(0, editingProduct.marketPrice - editingProduct.ourPrice),
                      language
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3F4841]">
                  {t.products.marketPriceNote}
                </label>
                <input
                  type="text"
                  value={editingProduct.marketPriceNote ?? ''}
                  onChange={(e) =>
                    setEditingProduct({
                      ...editingProduct,
                      marketPriceNote: e.target.value,
                    })
                  }
                  placeholder="e.g. Majidi Mall / Erbil Central Market"
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] px-3.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3F4841]">
                  {t.products.marketPriceUpdated}
                </label>
                <input
                  type="date"
                  value={editingProduct.marketPriceUpdatedAt ?? ''}
                  onChange={(e) =>
                    setEditingProduct({
                      ...editingProduct,
                      marketPriceUpdatedAt: e.target.value,
                    })
                  }
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] px-3.5 text-sm"
                />
              </div>

              {/* Margin, Verified Reference Price, Honest Stock & Cash Bank Boost */}
              <div>
                <label className="block text-xs font-semibold text-[#3F4841]">
                  Stock Count (optional; 1–5 shows honest low-stock)
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={editingProduct.stock ?? ''}
                  placeholder="Unlimited"
                  onChange={(e) => {
                    const val = e.target.value.trim();
                    setEditingProduct({
                      ...editingProduct,
                      stock: val === '' ? undefined : Math.max(0, Math.floor(Number(val))),
                      inStock: val === '' ? editingProduct.inStock : Number(val) > 0,
                    });
                  }}
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] px-3.5 text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3F4841]">
                  Cost Price (IQD, for 25% margin guardrail)
                </label>
                <input
                  type="number"
                  min={0}
                  step={50}
                  value={editingProduct.costPrice ?? ''}
                  placeholder="Optional"
                  onChange={(e) => {
                    const val = e.target.value.trim();
                    setEditingProduct({
                      ...editingProduct,
                      costPrice: val === '' ? undefined : Math.max(0, Math.round(Number(val))),
                    });
                  }}
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] px-3.5 text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3F4841]">
                  Verified Reference Price (IQD)
                </label>
                <input
                  type="number"
                  min={0}
                  step={250}
                  value={editingProduct.referencePrice ?? ''}
                  placeholder="Only if verified"
                  onChange={(e) => {
                    const val = e.target.value.trim();
                    setEditingProduct({
                      ...editingProduct,
                      referencePrice: val === '' ? undefined : Math.max(0, Math.round(Number(val))),
                    });
                  }}
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] px-3.5 text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3F4841]">
                  Other Shop Price (IQD) — optional strikethrough
                </label>
                <input
                  type="number"
                  min={0}
                  step={250}
                  data-testid="admin-product-other-shop-price"
                  value={editingProduct.otherShopPrice ?? ''}
                  placeholder="e.g. 2500"
                  onChange={(e) => {
                    const val = e.target.value.trim();
                    setEditingProduct({
                      ...editingProduct,
                      otherShopPrice: val === '' ? undefined : Math.max(0, Math.round(Number(val))),
                    });
                  }}
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] px-3.5 text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3F4841]">
                  Verified Date (required if Reference &gt; Our Price)
                </label>
                <input
                  type="date"
                  value={editingProduct.verifiedAt ?? ''}
                  onChange={(e) =>
                    setEditingProduct({
                      ...editingProduct,
                      verifiedAt: e.target.value || undefined,
                    })
                  }
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] px-3.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3F4841]">
                  Cash Bank Boost (IQD extra per unit)
                </label>
                <input
                  type="number"
                  min={0}
                  step={50}
                  value={editingProduct.cashbackBoostIqd ?? ''}
                  placeholder="0"
                  onChange={(e) => {
                    const val = e.target.value.trim();
                    setEditingProduct({
                      ...editingProduct,
                      cashbackBoostIqd: val === '' ? undefined : Math.max(0, Math.round(Number(val))),
                    });
                  }}
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] px-3.5 text-sm tabular-nums"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-[#3F4841]">
                    City
                  </label>
                  <select
                    value={editingProduct.cityId ?? 'erbil'}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        cityId: e.target.value,
                      })
                    }
                    className="mt-1 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] bg-white px-2.5 text-xs"
                  >
                    {DEFAULT_CITIES.map((city) => (
                      <option key={city.id} value={city.id}>
                        {getNameByLang(city, language)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#3F4841]">
                    Zone (optional)
                  </label>
                  <select
                    value={editingProduct.zoneId ?? ''}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        zoneId: e.target.value || undefined,
                      })
                    }
                    className="mt-1 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] bg-white px-2.5 text-xs"
                  >
                    <option value="">All Zones</option>
                    {DEFAULT_ZONES.map((z) => (
                      <option key={z.id} value={z.id}>
                        {getNameByLang(z, language)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Ownership & Shelf Tracking (FBA Merchant / Managed Investor Lot) */}
              <div className="space-y-3 rounded-xl border border-[#CBE7D5] bg-[#F8FAFC] p-4 sm:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[#15803D]">
                      {language === 'ku'
                        ? 'خاوەندارێتی کاڵا و ڕەفە (FBA / وەبەرهێنەر)'
                        : language === 'ar'
                          ? 'ملكية المنتج وتتبع الرف (FBA / مستثمر)'
                          : 'Inventory Ownership & Shelf Tracking (FBA / Investor)'}
                    </p>
                    <p className="text-[11px] text-[#566058]">
                      {language === 'ku'
                        ? 'دیاریکردنی خاوەندارێتی ڕەفە، تێچووی کۆمەڵ و بەشی قازانج.'
                        : language === 'ar'
                          ? 'تحديد ملكية الرف وتكلفة الجملة والعمولة أو حصة الأرباح.'
                          : 'Tag partner-owned inventory for isolated portal tracking & automated shelf decrements.'}
                    </p>
                  </div>
                  <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-[#D4DAD2] bg-white px-3 text-xs font-semibold text-[#141A15]">
                    <input
                      type="checkbox"
                      data-testid="product-perishable-checkbox"
                      checked={Boolean(editingProduct.isPerishable)}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setEditingProduct({
                          ...editingProduct,
                          isPerishable: checked,
                          ...(checked
                            ? { ownerType: 'suppermart', partnerId: null }
                            : {}),
                        });
                      }}
                      className="h-4 w-4 accent-[#15803D]"
                    />
                    <span>
                      {language === 'ku'
                        ? 'خۆراکی تازە / خێرا تێکدەچێت'
                        : language === 'ar'
                          ? 'منتج طازج / سريع التلف'
                          : 'Fresh Perishable'}
                    </span>
                  </label>
                </div>

                {editingProduct.isPerishable && (
                  <div
                    data-testid="perishable-ownership-lock-note"
                    className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900"
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0 text-[#F59E0B]" aria-hidden="true" />
                    <span>
                      {language === 'ku'
                        ? 'خۆراکە تازەکان هەمیشە موڵکی SupperMart دەمێننەوە'
                        : language === 'ar'
                          ? 'المنتجات الطازجة تبقى مملوكة لـ SupperMart فقط'
                          : 'Fresh perishables remain SupperMart-owned'}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="product-owner-type-select"
                      className="block text-xs font-semibold text-[#3F4841]"
                    >
                      {language === 'ku'
                        ? 'جۆری خاوەندارێتی'
                        : language === 'ar'
                          ? 'نوع الملكية'
                          : 'Owner Type'}
                    </label>
                    <select
                      id="product-owner-type-select"
                      data-testid="product-owner-type-select"
                      value={
                        editingProduct.isPerishable
                          ? 'suppermart'
                          : editingProduct.ownerType ?? 'suppermart'
                      }
                      onChange={(e) => {
                        const nextType = e.target.value as ProductOwnerType;
                        if (editingProduct.isPerishable && nextType !== 'suppermart') {
                          return;
                        }
                        setEditingProduct({
                          ...editingProduct,
                          ownerType: nextType,
                          partnerId:
                            nextType === 'suppermart' ? null : editingProduct.partnerId ?? null,
                          shelfRentMonthlyUsd:
                            nextType === 'fba_merchant'
                              ? editingProduct.shelfRentMonthlyUsd ?? 45
                              : nextType === 'investor_lot'
                                ? editingProduct.shelfRentMonthlyUsd ?? 0
                                : editingProduct.shelfRentMonthlyUsd,
                          commissionPct:
                            nextType === 'fba_merchant'
                              ? editingProduct.commissionPct ?? 15
                              : editingProduct.commissionPct,
                          profitSharePct:
                            nextType === 'investor_lot'
                              ? editingProduct.profitSharePct ?? 50
                              : editingProduct.profitSharePct,
                          sellingPrice: editingProduct.sellingPrice ?? editingProduct.ourPrice,
                          receivedDate:
                            editingProduct.receivedDate ||
                            new Date().toISOString().slice(0, 10),
                        });
                      }}
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-xs font-semibold text-[#141A15]"
                    >
                      <option value="suppermart">
                        {language === 'ku'
                          ? 'خاوەندارێتی SupperMart'
                          : language === 'ar'
                            ? 'مملوك لـ SupperMart'
                            : 'SupperMart Owned'}
                      </option>
                      <option
                        value="fba_merchant"
                        disabled={Boolean(editingProduct.isPerishable)}
                      >
                        {language === 'ku'
                          ? 'بازرگانی FBA'
                          : language === 'ar'
                            ? 'تاجر FBA'
                            : 'FBA Merchant'}
                      </option>
                      <option
                        value="investor_lot"
                        disabled={Boolean(editingProduct.isPerishable)}
                      >
                        {language === 'ku'
                          ? 'وەبەرهێنەر (بەشی قازانج)'
                          : language === 'ar'
                            ? 'دفعة مستثمر (شراكة أرباح)'
                            : 'Managed Investor Lot'}
                      </option>
                    </select>
                  </div>

                  {!editingProduct.isPerishable &&
                    editingProduct.ownerType &&
                    editingProduct.ownerType !== 'suppermart' && (
                      <div>
                        <label
                          htmlFor="product-partner-select"
                          className="block text-xs font-semibold text-[#3F4841]"
                        >
                          {language === 'ku'
                            ? 'هاوبەش / وەبەرهێنەر'
                            : language === 'ar'
                              ? 'الشريك / المستثمر'
                              : 'Assigned Partner'}
                        </label>
                        <select
                          id="product-partner-select"
                          data-testid="product-partner-select"
                          value={editingProduct.partnerId ?? ''}
                          onChange={(e) =>
                            setEditingProduct({
                              ...editingProduct,
                              partnerId: e.target.value || null,
                            })
                          }
                          className="mt-1 min-h-[44px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-xs font-semibold text-[#141A15]"
                        >
                          <option value="">
                            {language === 'ku'
                              ? 'هاوبەش هەڵبژێرە...'
                              : language === 'ar'
                                ? 'اختر الشريك...'
                                : 'Select partner...'}
                          </option>
                          {partners.map((partner) => (
                            <option key={partner.id} value={partner.id}>
                              {partner.name} ({partner.partnerType === 'fba_merchant' ? 'FBA' : 'Investor'})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                </div>

                {!editingProduct.isPerishable &&
                  editingProduct.ownerType &&
                  editingProduct.ownerType !== 'suppermart' && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#3F4841]">
                          Shelf Slot (e.g. A2-S3)
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          value={editingProduct.shelfSlot ?? ''}
                          placeholder="A2-S3"
                          onChange={(e) =>
                            setEditingProduct({
                              ...editingProduct,
                              shelfSlot: e.target.value.toUpperCase().slice(0, 40),
                            })
                          }
                          className="mt-1 min-h-[44px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-xs font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#3F4841]">
                          Qty on Shelf
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={1}
                          value={editingProduct.qtyOnShelf ?? ''}
                          placeholder="0"
                          onChange={(e) => {
                            const val = e.target.value.trim();
                            const n = val === '' ? undefined : Math.max(0, Math.floor(Number(val)));
                            setEditingProduct({
                              ...editingProduct,
                              qtyOnShelf: n,
                              qtyInitial:
                                editingProduct.qtyInitial === undefined && n !== undefined
                                  ? n
                                  : editingProduct.qtyInitial,
                              inStock: n === undefined ? editingProduct.inStock : n > 0,
                            });
                          }}
                          className="mt-1 min-h-[44px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-xs tabular-nums"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#3F4841]">
                          Initial Qty
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={1}
                          value={editingProduct.qtyInitial ?? ''}
                          placeholder="0"
                          onChange={(e) => {
                            const val = e.target.value.trim();
                            setEditingProduct({
                              ...editingProduct,
                              qtyInitial:
                                val === '' ? undefined : Math.max(0, Math.floor(Number(val))),
                            });
                          }}
                          className="mt-1 min-h-[44px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-xs tabular-nums"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#3F4841]">
                          Wholesale Cost (IQD)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={50}
                          value={editingProduct.wholesaleCost ?? ''}
                          placeholder="0"
                          onChange={(e) => {
                            const val = e.target.value.trim();
                            setEditingProduct({
                              ...editingProduct,
                              wholesaleCost:
                                val === '' ? undefined : Math.max(0, Math.round(Number(val))),
                            });
                          }}
                          className="mt-1 min-h-[44px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-xs tabular-nums"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#3F4841]">
                          Selling Price (IQD)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={50}
                          value={editingProduct.sellingPrice ?? editingProduct.ourPrice}
                          onChange={(e) => {
                            const val = e.target.value.trim();
                            setEditingProduct({
                              ...editingProduct,
                              sellingPrice:
                                val === '' ? undefined : Math.max(0, Math.round(Number(val))),
                            });
                          }}
                          className="mt-1 min-h-[44px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-xs tabular-nums"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#3F4841]">
                          Shelf Rent (USD / mo)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={5}
                          value={editingProduct.shelfRentMonthlyUsd ?? ''}
                          placeholder={editingProduct.ownerType === 'fba_merchant' ? '45' : '0'}
                          onChange={(e) => {
                            const val = e.target.value.trim();
                            setEditingProduct({
                              ...editingProduct,
                              shelfRentMonthlyUsd:
                                val === '' ? undefined : Math.max(0, Number(val)),
                            });
                          }}
                          className="mt-1 min-h-[44px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-xs tabular-nums"
                        />
                      </div>

                      {editingProduct.ownerType === 'fba_merchant' ? (
                        <div>
                          <label className="block text-xs font-semibold text-[#3F4841]">
                            Commission (%)
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step={1}
                            value={editingProduct.commissionPct ?? 15}
                            onChange={(e) =>
                              setEditingProduct({
                                ...editingProduct,
                                commissionPct: Math.max(
                                  0,
                                  Math.min(100, Number(e.target.value) || 0)
                                ),
                              })
                            }
                            className="mt-1 min-h-[44px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-xs tabular-nums"
                          />
                        </div>
                      ) : (
                        <div>
                          <label className="block text-xs font-semibold text-[#3F4841]">
                            Investor Profit Share (%)
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step={1}
                            value={editingProduct.profitSharePct ?? 50}
                            onChange={(e) =>
                              setEditingProduct({
                                ...editingProduct,
                                profitSharePct: Math.max(
                                  0,
                                  Math.min(100, Number(e.target.value) || 0)
                                ),
                              })
                            }
                            className="mt-1 min-h-[44px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-xs tabular-nums"
                          />
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-semibold text-[#3F4841]">
                          Received Date
                        </label>
                        <input
                          type="date"
                          value={(editingProduct.receivedDate || '').slice(0, 10)}
                          onChange={(e) =>
                            setEditingProduct({
                              ...editingProduct,
                              receivedDate: e.target.value || undefined,
                            })
                          }
                          className="mt-1 min-h-[44px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-xs"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#3F4841]">
                          Expiry Date (optional)
                        </label>
                        <input
                          type="date"
                          value={(editingProduct.expiryDate || '').slice(0, 10)}
                          onChange={(e) =>
                            setEditingProduct({
                              ...editingProduct,
                              expiryDate: e.target.value ? e.target.value : null,
                            })
                          }
                          className="mt-1 min-h-[44px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3 text-xs"
                        />
                      </div>
                    </div>
                  )}
              </div>

              {/* Live Quality Guardrail Feedback */}
              {(() => {
                const liveQuality = validateProductQualityAdmin(
                  {
                    ...editingProduct,
                    imageUrl: normalizeExcelImageUrl(editingProduct.imageUrl),
                  },
                  products
                );
                if (liveQuality.blockingErrors.length === 0 && liveQuality.warnings.length === 0) {
                  return null;
                }
                return (
                  <div className="space-y-1.5 sm:col-span-2">
                    {liveQuality.blockingErrors.map((errMsg, idx) => (
                      <div
                        key={`err-${idx}`}
                        className="flex items-start gap-2 rounded-xl border border-[#F0C9C4] bg-[#FDF2F0] px-3.5 py-2 text-xs font-semibold text-[#9A2E20]"
                      >
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{errMsg}</span>
                      </div>
                    ))}
                    {liveQuality.warnings.map((warnMsg, idx) => (
                      <div
                        key={`warn-${idx}`}
                        className="flex items-start gap-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2 text-xs font-semibold text-[#92400E]"
                      >
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{warnMsg}</span>
                      </div>
                    ))}
                  </div>
                );
              })()}

              {/* Image URL + Client-Side Canvas Compressor */}
              <div className="space-y-2 sm:col-span-2">
                <label className="block text-xs font-semibold text-[#3F4841]">
                  Product Image (URL or local compressed upload &lt;45 KB)
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    dir="ltr"
                    value={editingProduct.imageUrl}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        imageUrl: e.target.value,
                      })
                    }
                    onBlur={(e) => {
                      const converted = normalizeExcelImageUrl(e.target.value);
                      if (converted !== editingProduct.imageUrl) {
                        setEditingProduct({
                          ...editingProduct,
                          imageUrl: converted,
                        });
                      }
                    }}
                    placeholder={t.common.imageUrlPlaceholder}
                    className="min-h-[48px] flex-1 rounded-xl border border-[#D4DAD2] px-3.5 text-xs"
                  />
                  <label className="inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#15663C] bg-[#EFF6F2] px-4 text-xs font-semibold text-[#15663C] hover:bg-[#DFEDE5]">
                    <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{compressingImg ? t.common.loading : t.common.uploadImage}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        void handleImageFileChange(e.target.files?.[0] ?? null)
                      }
                    />
                  </label>
                </div>
                <ProductMediaImage
                  product={{
                    categoryId: editingProduct.categoryId,
                    imageUrl: normalizeExcelImageUrl(editingProduct.imageUrl),
                  }}
                  categories={categories}
                  alt="Preview"
                  className="relative h-24 w-24 overflow-hidden rounded-xl border border-[#E5E7E4] bg-[#F5F7F5]"
                />
              </div>

              {/* Stock & Visibility Flags */}
              <div className="space-y-2 rounded-xl border border-[#E5E7E4] bg-[#FAFBF9] p-4 sm:col-span-2">
                <p className="text-xs font-bold text-[#3F4841]">
                  {t.products.flagsTitle}
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {(
                    [
                      ['inStock', t.products.inStock],
                      ['isActive', t.products.isActive],
                      ['showInDeals', t.products.showInDeals],
                      ['showInPopular', t.products.showInPopular],
                      ['isNew', t.products.isNew],
                    ] as const
                  ).map(([field, label]) => (
                    <label
                      key={field}
                      className="flex min-h-[48px] cursor-pointer items-center gap-2.5 text-xs font-semibold text-[#141A15]"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(editingProduct[field])}
                        onChange={(e) =>
                          setEditingProduct({
                            ...editingProduct,
                            [field]: e.target.checked,
                          })
                        }
                        className="h-4 w-4 accent-[#15663C]"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>

                {/* SupperMart Flex 70/30 BNPL Eligibility Toggle */}
                <div className="mt-2 border-t border-[#E5E7E4] pt-3">
                  <label className="flex min-h-[44px] cursor-pointer items-start gap-2.5 text-xs font-bold text-[#141A15]">
                    <input
                      type="checkbox"
                      data-testid="product-bnpl-eligible-toggle"
                      checked={editingProduct.bnplEligible !== false}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          bnplEligible: e.target.checked,
                        })
                      }
                      className="mt-0.5 h-4 w-4 accent-[#15803D]"
                    />
                    <span>
                      {language === 'ku'
                        ? 'شیاوە بۆ سوپەرمارت فلێکس 70/30 (ئێستا بیکڕە، دواتر بیدە)'
                        : language === 'ar'
                          ? 'مؤهل لـ سوبرمارت فليكس 70/30 (اشتر الآن وادفع لاحقاً)'
                          : 'Eligible for SupperMart Flex 70/30 (BNPL)'}
                      <span className="mt-0.5 block text-[11px] font-medium text-[#566058]">
                        {language === 'ku'
                          ? 'بۆ کارتی مۆبایل، جگەرە، و شیری منداڵ بە کۆمەڵ نیشانەکە لاببە تا ١٠٠٪ بە نەقد حساب بکرێت.'
                          : language === 'ar'
                            ? 'أزل التحديد لبطاقات الشحن والسجائر وحليب الأطفال بالجملة ليتم تحصيلها 100% مقدماً.'
                            : 'Uncheck for phone top-up cards, cigarettes, or wholesale baby formula to require 100% upfront cash.'}
                      </span>
                    </span>
                  </label>
                </div>

                {/* SupperMart Club VIP Wholesale Bundle & High-Margin Overrides */}
                <div className="mt-2 space-y-2.5 border-t border-[#E5E7E4] pt-3">
                  <label className="flex min-h-[40px] cursor-pointer items-start gap-2.5 text-xs font-bold text-[#141A15]">
                    <input
                      type="checkbox"
                      data-testid="product-vip-wholesale-toggle"
                      checked={Boolean(editingProduct.vipWholesaleBundle)}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          vipWholesaleBundle: e.target.checked,
                        })
                      }
                      className="mt-0.5 h-4 w-4 accent-[#064E3B]"
                    />
                    <span>
                      {language === 'ku'
                        ? 'پاکێجی کۆمەڵی تایبەتی Platinum VIP'
                        : language === 'ar'
                          ? 'باقة جملة حصرية لأعضاء Platinum VIP'
                          : 'Platinum VIP Wholesale Bundle'}
                      <span className="mt-0.5 block text-[11px] font-medium text-[#566058]">
                        {language === 'ku'
                          ? 'تەنها ئەندامانی Platinum دەتوانن ئەم کاڵایە زیادبکەنە سەبەتە.'
                          : language === 'ar'
                            ? 'يظهر بشارة Platinum VIP ويُتاح للشراء لأعضاء بلاتينيوم فقط.'
                            : 'Displays a Platinum VIP badge and restricts wholesale bundle access to Platinum members.'}
                      </span>
                    </span>
                  </label>

                  {/* Daily 250 IQD Loss-Leader Deal (Max 3 Active Staples) */}
                  {(() => {
                    const otherActive250Count = products.filter(
                      (item) => item.id !== editingProduct.id && item.isDaily250Deal === true
                    ).length;
                    const capReached =
                      otherActive250Count >= 3 && !editingProduct.isDaily250Deal;
                    return (
                      <label className="flex min-h-[44px] cursor-pointer items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/60 p-2.5 text-xs font-bold text-[#141A15]">
                        <input
                          type="checkbox"
                          data-testid="product-daily-250-deal-toggle"
                          disabled={capReached}
                          checked={Boolean(editingProduct.isDaily250Deal)}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setEditingProduct({
                              ...editingProduct,
                              isDaily250Deal: checked,
                              ...(checked
                                ? {
                                    marketPrice:
                                      editingProduct.marketPrice > 250
                                        ? editingProduct.marketPrice
                                        : Math.max(editingProduct.ourPrice, 1000),
                                    ourPrice: 250,
                                  }
                                : {}),
                            });
                          }}
                          className="mt-0.5 h-4 w-4 accent-[#F59E0B]"
                        />
                        <span>
                          {language === 'ku'
                            ? `ئۆفەری ڕۆژانەی ٢٥٠ دینار (${otherActive250Count + (editingProduct.isDaily250Deal ? 1 : 0)}/٣ چالاک)`
                            : language === 'ar'
                              ? `عرض السلة اليومي 250 د.ع (${otherActive250Count + (editingProduct.isDaily250Deal ? 1 : 0)}/3 نشط)`
                              : `Pin as Today's 250 IQD Basket Deal (${otherActive250Count + (editingProduct.isDaily250Deal ? 1 : 0)}/3 active)`}
                          <span className="mt-0.5 block text-[11px] font-medium text-[#566058]">
                            {capReached
                              ? language === 'ku'
                                ? 'زۆرترین سنووری ٣ بەرهەمی ٢٥٠ دیناری پڕبووەتەوە — سەرەتا یەکێک لاببە.'
                                : language === 'ar'
                                  ? 'تم بلوغ الحد الأقصى (3 منتجات بـ 250 د.ع) — قم بإزالة أحدها أولاً.'
                                  : 'Maximum of 3 active 250 IQD deals reached — unpin an existing staple first.'
                              : language === 'ku'
                                ? 'نرخ بەخۆکار دەبێتە ٢٥٠ د.ع و تەنها کاتێک سەبەتە دەگاتە ١٥٬٠٠٠ د.ع دەکرێتەوە (١ دانە/داواکاری).'
                                : language === 'ar'
                                  ? 'يضبط السعر تلقائياً إلى 250 د.ع ويُفتح عند سلة 15,000 د.ع (حد 1 لكل طلب).'
                                  : 'Sets price to 250 IQD and unlocks only when non-deal cart items reach 15,000 IQD (limit 1/order).'}
                          </span>
                        </span>
                      </label>
                    );
                  })()}

                  <label className="flex min-h-[40px] cursor-pointer items-start gap-2.5 text-xs font-bold text-[#141A15]">
                    <input
                      type="checkbox"
                      data-testid="product-high-margin-toggle"
                      checked={Boolean(editingProduct.highMargin)}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          highMargin: e.target.checked,
                        })
                      }
                      className="mt-0.5 h-4 w-4 accent-[#F59E0B]"
                    />
                    <span>
                      {language === 'ku'
                        ? 'داشکاندنی قازانجی بەرزی یانە (5% Gold / 8% Platinum)'
                        : language === 'ar'
                          ? 'خصم النادي عالي الهامش (5% Gold / 8% Platinum)'
                          : 'High-Margin Club Discount Override (Gold 5% / Platinum 8%)'}
                    </span>
                  </label>
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="min-h-[48px] rounded-xl border border-[#D4DAD2] bg-white px-5 text-xs font-semibold text-[#141A15]"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                disabled={savingForm || compressingImg}
                onClick={() => void handleSaveProduct()}
                className="min-h-[48px] rounded-xl bg-[#15663C] px-6 text-xs font-bold text-white hover:bg-[#105230] disabled:opacity-50"
              >
                {savingForm ? t.common.saving : t.common.save}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Excel (.xlsx) / CSV Import Preview Modal */}
      {excelPreview && (
        <div
          data-testid="excel-import-preview-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90dvh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[#E5E7E4] bg-white p-5 sm:p-6">
            <div className="flex items-center justify-between border-b border-[#E5E7E4] pb-3">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-bold text-[#141A15]">
                  {t.products.excelPreviewTitle}
                </h2>
                <p className="mt-0.5 truncate text-xs text-[#566058]">
                  <span className="font-mono">{excelPreview.fileName}</span>
                  {excelPreview.sheetName && (
                    <>
                      {' · '}
                      {t.products.excelSheetDetected}:{' '}
                      <strong className="text-[#141A15]">
                        {excelPreview.sheetName}
                      </strong>
                    </>
                  )}
                </p>
              </div>
              <button
                type="button"
                disabled={committingImport}
                onClick={() => setExcelPreview(null)}
                aria-label={t.common.close}
                className="flex h-12 w-12 items-center justify-center rounded-xl text-[#4E5750] hover:bg-[#F3F5F2] disabled:opacity-40"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 flex flex-wrap gap-2.5 text-xs font-bold tabular-nums">
              <span className="rounded-lg bg-[#DCFCE7] px-3 py-1.5 text-[#166534]">
                {t.products.newRows}: {excelPreview.newCount}
              </span>
              <span className="rounded-lg bg-[#DBEAFE] px-3 py-1.5 text-[#1E40AF]">
                {t.products.updateRows}: {excelPreview.updateCount}
              </span>
              <span className="rounded-lg bg-[#FEF3C7] px-3 py-1.5 text-[#92400E]">
                {t.products.skippedRows}: {excelPreview.skippedCount}
              </span>
            </div>

            {/* Auto-Create Missing Categories Banner */}
            {excelPreview.categoriesToAutoCreate.length > 0 && (
              <div
                data-testid="excel-auto-create-cats-note"
                className="mt-3 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-3.5 text-xs text-[#1E3A8A]"
              >
                <p className="font-bold">
                  {(actor.role === 'owner'
                    ? t.products.autoCreateCategoriesNote
                    : t.products.autoCreateCategoriesStaffNote
                  ).replace(
                    '{count}',
                    String(excelPreview.categoriesToAutoCreate.length)
                  )}
                </p>
                <p className="mt-1 text-[11px] text-[#1D4ED8]">
                  {excelPreview.categoriesToAutoCreate
                    .map((c) => `${getNameByLang(c, language)} (${c.id})`)
                    .join(' · ')}
                </p>
              </div>
            )}

            {/* Google Drive Photo Link Auto-Conversion Notice */}
            {excelPreview.convertedDriveLinksCount > 0 && (
              <div
                data-testid="excel-drive-links-note"
                className="mt-3 rounded-xl border border-[#CBE7D5] bg-[#F2FBF5] px-3.5 py-2.5 text-xs font-semibold text-[#115532]"
              >
                {t.products.driveLinksConvertedNote.replace(
                  '{count}',
                  String(excelPreview.convertedDriveLinksCount)
                )}
              </div>
            )}

            {/* Keep Existing Photos Protection Checkbox (checked by default) */}
            <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-[#CBE7D5] bg-[#F2FBF5] p-3.5">
              <input
                type="checkbox"
                data-testid="excel-keep-photos-checkbox"
                checked={keepExistingPhotos}
                disabled={committingImport}
                onChange={(e) => setKeepExistingPhotos(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-[#15663C]"
              />
              <span className="min-w-0">
                <span className="block text-xs font-bold text-[#115532]">
                  {t.products.keepExistingPhotosLabel}
                </span>
                <span className="mt-0.5 block text-[11px] text-[#3F634C]">
                  {t.products.keepExistingPhotosHint}
                </span>
              </span>
            </label>

            {/* Chunked WriteBatch Progress Bar */}
            {committingImport && importProgress && (
              <div className="mt-4 space-y-1.5 rounded-xl border border-[#D4DAD2] bg-[#FAFBF9] p-3.5">
                <div className="flex items-center justify-between text-xs font-bold text-[#141A15] tabular-nums">
                  <span>
                    {t.products.importingProgress
                      .replace('{done}', String(importProgress.done))
                      .replace('{total}', String(importProgress.total))}
                  </span>
                  <span>
                    {importProgress.total > 0
                      ? Math.round((importProgress.done / importProgress.total) * 100)
                      : 0}
                    %
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E4E7E2]">
                  <div
                    className="h-full rounded-full bg-[#15663C] transition-all duration-200"
                    style={{
                      width: `${
                        importProgress.total > 0
                          ? Math.min(
                              100,
                              Math.round(
                                (importProgress.done / importProgress.total) * 100
                              )
                            )
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>
            )}

            {excelPreview.rows.length === 0 ? (
              <div className="mt-4 rounded-xl border border-[#F0C9C4] bg-[#FDF2F0] p-4 text-center text-xs font-semibold text-[#9A2E20]">
                {t.products.noValidRowsError}
              </div>
            ) : (
              <div className="mt-4 max-h-80 overflow-auto rounded-xl border border-[#E5E7E4]">
                <table className="w-full border-collapse text-start text-xs">
                  <thead className="sticky top-0 bg-[#FAFBF9] font-semibold text-[#566058]">
                    <tr>
                      <th className="px-3 py-2 text-start">Row</th>
                      <th className="px-3 py-2 text-start">ID</th>
                      <th className="px-3 py-2 text-start">Product</th>
                      <th className="px-3 py-2 text-start">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEFEA]">
                    {excelPreview.rows.map((r) => (
                      <tr
                        key={`${r.rowNumber}-${r.rawId}`}
                        className={r.status === 'skipped' ? 'bg-[#FFFBEB]' : ''}
                      >
                        <td className="px-3 py-2 tabular-nums">#{r.rowNumber}</td>
                        <td className="px-3 py-2 font-mono">{r.rawId || '—'}</td>
                        <td className="px-3 py-2">
                          <span className="block font-medium text-[#141A15]">
                            {r.rawNameKu || r.rawNameEn || '—'}
                          </span>
                          {r.rawNameEn && r.rawNameEn !== r.rawNameKu && (
                            <span className="block text-[11px] text-[#6B756D]">
                              {r.rawNameEn}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 font-semibold">
                          {r.status === 'skipped' ? (
                            <span className="text-[#B45309]">
                              {r.reason || 'Skipped'}
                            </span>
                          ) : r.status === 'new' ? (
                            <span className="text-[#15663C]">NEW</span>
                          ) : (
                            <span className="text-[#1D4ED8]">UPDATE</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={committingImport}
                onClick={() => setExcelPreview(null)}
                className="min-h-[48px] rounded-xl border border-[#D4DAD2] px-4 text-xs font-semibold disabled:opacity-40"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                data-testid="excel-commit-import-btn"
                disabled={
                  committingImport ||
                  excelPreview.newCount + excelPreview.updateCount === 0
                }
                onClick={() => void handleCommitExcelImport()}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#15663C] px-5 text-xs font-bold text-white hover:bg-[#105230] disabled:opacity-40"
              >
                {committingImport && (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                )}
                <span>
                  {committingImport
                    ? t.common.saving
                    : `${t.products.commitImport} (${
                        excelPreview.newCount + excelPreview.updateCount
                      })`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Floating "+ Quick Add" Button (thumb-friendly bottom corner on mobile) */}
      <button
        type="button"
        data-testid="admin-quick-add-fab"
        onClick={() => setQuickAddOpen(true)}
        className="fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom))] end-4 z-40 inline-flex min-h-[54px] items-center gap-2 rounded-full bg-[#15663C] px-5 text-sm font-extrabold text-white shadow-[0_10px_28px_rgba(21,102,60,0.42)] transition-transform duration-150 hover:bg-[#105230] active:scale-95 lg:hidden"
      >
        <Plus className="h-5 w-5" aria-hidden="true" />
        <span>{t.products.quickAddBtn}</span>
      </button>

      {/* Mobile-First Quick Add Item Sheet */}
      <QuickAddProductModal
        isOpen={quickAddOpen}
        t={t}
        language={language}
        actor={actor}
        categories={categories}
        defaultDepartmentId={
          departmentFilter === 'all' ? 'grocery' : departmentFilter
        }
        onClose={() => setQuickAddOpen(false)}
        onSaved={onRefresh}
      />
    </div>
  );
}
