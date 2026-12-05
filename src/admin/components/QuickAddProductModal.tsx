import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Image as ImageIcon,
  Link2,
  Loader2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { formatIqd, getNameByLang } from '../../i18n/format';
import type { Category, DepartmentId, Language, Product } from '../../types/grocery';
import {
  DEFAULT_DEPARTMENTS_META,
  getDepartmentLabel,
  resolveDepartmentId,
} from '../../utils/departmentsLogic';
import {
  computeQuickAddSavings,
  normalizeExcelImageUrl,
  parseExcelPrice,
} from '../../utils/excelProducts';
import { compressSquareProductPhoto } from '../../utils/imageCompress';
import { normalizeDigits } from '../../utils/supermarketLogic';
import type { AdminDictionary } from '../i18n/adminTranslations';
import { saveProductAdmin, type AdminActor } from '../services/adminFirestoreService';

interface QuickAddProductModalProps {
  isOpen: boolean;
  t: AdminDictionary;
  language: Language;
  actor: AdminActor;
  categories: Category[];
  defaultDepartmentId?: DepartmentId;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

const SIZE_PRESETS = ['1 kg', '500 g', '1 L', '6 pcs', '1 pc'];

function makeNewProductId(): string {
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function QuickAddProductModal({
  isOpen,
  t,
  language,
  actor,
  categories,
  defaultDepartmentId = 'grocery',
  onClose,
  onSaved,
}: QuickAddProductModalProps) {
  const [departmentId, setDepartmentId] = useState<DepartmentId>(defaultDepartmentId);

  const departmentCategories = useMemo(
    () =>
      categories.filter(
        (c) => resolveDepartmentId(c.departmentId) === departmentId
      ),
    [categories, departmentId]
  );

  const firstDeptCat = departmentCategories[0];

  const [categoryId, setCategoryId] = useState(
    firstDeptCat?.id ?? `${defaultDepartmentId}-general`
  );
  const [subcategoryId, setSubcategoryId] = useState(
    firstDeptCat?.subcategories[0]?.id ?? 'general'
  );
  const [nameKu, setNameKu] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [restaurantName, setRestaurantName] = useState('');
  const [prepTime, setPrepTime] = useState('');
  const [size, setSize] = useState('1 kg');
  const [ourPriceInput, setOurPriceInput] = useState('');
  const [marketPriceInput, setMarketPriceInput] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [compressedKb, setCompressedKb] = useState<number | null>(null);
  const [showUrlInput, setShowUrlInput] = useState(false);

  const [inStock, setInStock] = useState(true);
  const [showInDeals, setShowInDeals] = useState(false);
  const [showInPopular, setShowInPopular] = useState(false);
  const [isNew, setIsNew] = useState(true);

  const [compressing, setCompressing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sessionSavedCount, setSessionSavedCount] = useState(0);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const nameKuInputRef = useRef<HTMLInputElement | null>(null);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const prevIsOpenRef = useRef(false);

  useEffect(() => {
    const justOpened = isOpen && !prevIsOpenRef.current;
    prevIsOpenRef.current = isOpen;
    if (!justOpened) return;
    setErrorMsg(null);
    const nextDept = resolveDepartmentId(defaultDepartmentId);
    setDepartmentId(nextDept);
    const matching = categories.filter(
      (c) => resolveDepartmentId(c.departmentId) === nextDept
    );
    setCategoryId(matching[0]?.id ?? `${nextDept}-general`);
    setSubcategoryId(matching[0]?.subcategories[0]?.id ?? 'general');
    if (nextDept === 'food-restaurants') {
      setSize('1 meal');
    } else if (nextDept !== 'grocery') {
      setSize('1 pc');
    } else {
      setSize('1 kg');
    }
  }, [categories, defaultDepartmentId, isOpen]);

  const activeCategory = useMemo(
    () => departmentCategories.find((c) => c.id === categoryId) ?? null,
    [departmentCategories, categoryId]
  );

  const parsedOurPrice = parseExcelPrice(ourPriceInput);
  const parsedMarketPrice = parseExcelPrice(marketPriceInput);
  const safeOurPrice = Number.isFinite(parsedOurPrice) ? Math.max(0, parsedOurPrice) : 0;
  const safeMarketPrice = Number.isFinite(parsedMarketPrice)
    ? Math.max(0, parsedMarketPrice)
    : 0;

  const savingsSummary = useMemo(
    () => computeQuickAddSavings(safeOurPrice, safeMarketPrice),
    [safeOurPrice, safeMarketPrice]
  );

  if (!isOpen) return null;

  const resetItemFieldsKeepCategory = () => {
    setNameKu('');
    setNameAr('');
    setNameEn('');
    setSize(
      departmentId === 'food-restaurants'
        ? '1 meal'
        : departmentId === 'grocery'
          ? '1 kg'
          : '1 pc'
    );
    setOurPriceInput('');
    setMarketPriceInput('');
    setImageUrl('');
    setCompressedKb(null);
    setShowUrlInput(false);
    setInStock(true);
    setShowInDeals(false);
    setShowInPopular(false);
    setIsNew(true);
    setErrorMsg(null);
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
    window.setTimeout(() => nameKuInputRef.current?.focus(), 120);
  };

  const handlePhotoSelect = async (file: File | null) => {
    if (!file) return;
    setCompressing(true);
    setErrorMsg(null);
    try {
      const { dataUrl, approxKb } = await compressSquareProductPhoto(file);
      setImageUrl(dataUrl);
      setCompressedKb(approxKb);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not compress photo. Try another image.'
      );
    } finally {
      setCompressing(false);
      if (cameraInputRef.current) cameraInputRef.current.value = '';
      if (galleryInputRef.current) galleryInputRef.current.value = '';
    }
  };

  const handleSave = async (addAnother: boolean) => {
    const cleanKu = nameKu.trim();
    const cleanSize = size.trim() || '1 pc';
    if (!cleanKu) {
      setErrorMsg(t.products.nameKuLabel);
      nameKuInputRef.current?.focus();
      return;
    }
    if (!categoryId) {
      setErrorMsg('Please choose a category.');
      return;
    }
    if (!Number.isFinite(parsedOurPrice) || parsedOurPrice <= 0) {
      setErrorMsg(`${t.products.ourPrice} (> 0)`);
      return;
    }

    const finalAr = (nameAr.trim() || cleanKu).slice(0, 120);
    const finalEn = (nameEn.trim() || cleanKu).slice(0, 120);
    const resolvedDept = resolveDepartmentId(departmentId);
    const safeCategoryId = categoryId.trim() || `${resolvedDept}-general`;

    const newProduct: Product = {
      id: makeNewProductId(),
      departmentId: resolvedDept,
      categoryId: safeCategoryId,
      subcategoryId: subcategoryId.trim() || 'general',
      nameKu: cleanKu.slice(0, 120),
      nameAr: finalAr,
      nameEn: finalEn,
      size: cleanSize.slice(0, 40),
      ourPrice: Math.round(parsedOurPrice),
      marketPrice: safeMarketPrice,
      marketPriceNote: '',
      marketPriceUpdatedAt: new Date().toISOString().slice(0, 10),
      imageUrl: normalizeExcelImageUrl(imageUrl).slice(0, 90000),
      section: showInDeals
        ? 'deals'
        : isNew
          ? 'new'
          : showInPopular
            ? 'popular'
            : 'recommended',
      inStock,
      showInDeals,
      showInPopular,
      isNew,
      isActive: true,
      ...(resolvedDept === 'food-restaurants' && restaurantName.trim()
        ? { restaurantName: restaurantName.trim().slice(0, 100) }
        : {}),
      ...(resolvedDept === 'food-restaurants' && prepTime.trim()
        ? { prepTime: prepTime.trim().slice(0, 30) }
        : {}),
    };

    setSaving(true);
    setErrorMsg(null);
    try {
      await saveProductAdmin(actor, newProduct, true);
      await onSaved();
      if (addAnother) {
        setSessionSavedCount((c) => c + 1);
        resetItemFieldsKeepCategory();
      } else {
        setSessionSavedCount(0);
        resetItemFieldsKeepCategory();
        onClose();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save product.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      data-testid="quick-add-product-modal"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t.products.quickAddTitle}
    >
      <div className="flex max-h-[95dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl">
        {/* Sticky Top Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#E5E7E4] px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-extrabold text-[#141A15]">
              {t.products.quickAddTitle}
            </h2>
            <p className="truncate text-xs text-[#566058]">
              {t.products.quickAddSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F3F5F2] text-[#3C463E] hover:bg-[#E7EBE6] active:scale-95"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Single-Column Mobile Form Body */}
        <div
          ref={scrollBodyRef}
          className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5"
        >
          {sessionSavedCount > 0 && (
            <div
              role="status"
              data-testid="quick-add-saved-banner"
              className="flex items-center gap-2 rounded-xl border border-[#BCE0CA] bg-[#EFF6F2] px-3.5 py-2.5 text-xs font-bold text-[#115532]"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {t.products.quickAddSavedCount.replace(
                  '{count}',
                  String(sessionSavedCount)
                )}
              </span>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-[#F0C9C4] bg-[#FDF2F0] px-3.5 py-2.5 text-xs font-semibold text-[#9A2E20]"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 1. Direct Phone Camera + Gallery + URL Photo Capture */}
          <div className="rounded-2xl border border-[#E5E7E4] bg-[#FAFBF9] p-3.5">
            <div className="flex items-center gap-3.5">
              <div className="relative flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[#D4DAD2] bg-white">
                {compressing ? (
                  <Loader2 className="h-6 w-6 animate-spin text-[#15663C]" />
                ) : imageUrl ? (
                  <>
                    <img
                      src={imageUrl}
                      alt="Product preview"
                      className="h-full w-full object-cover"
                    />
                    {compressedKb !== null && (
                      <span className="absolute bottom-1 end-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                        {compressedKb} KB
                      </span>
                    )}
                  </>
                ) : (
                  <Camera className="h-7 w-7 text-[#9AA59C]" aria-hidden="true" />
                )}
              </div>

              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <button
                  type="button"
                  data-testid="quick-add-camera-btn"
                  disabled={compressing}
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#15663C] px-3.5 text-sm font-bold text-white shadow-xs transition-transform active:scale-95 disabled:opacity-60"
                >
                  <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {compressing ? t.products.compressingPhoto : t.products.snapPhoto}
                  </span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={compressing}
                    onClick={() => galleryInputRef.current?.click()}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#D4DAD2] bg-white px-2.5 text-xs font-semibold text-[#141A15] hover:bg-[#F3F5F2] active:scale-95"
                  >
                    <ImageIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{t.products.chooseGallery}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowUrlInput((prev) => !prev)}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#D4DAD2] bg-white px-2.5 text-xs font-semibold text-[#141A15] hover:bg-[#F3F5F2] active:scale-95"
                  >
                    <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{t.products.pasteImageUrl}</span>
                  </button>
                </div>

                {imageUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setImageUrl('');
                      setCompressedKb(null);
                    }}
                    className="inline-flex items-center gap-1 self-start text-xs font-semibold text-[#B42318]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.products.removePhoto}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Hidden real phone camera input (`capture="environment"`) & gallery picker */}
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => void handlePhotoSelect(e.target.files?.[0] ?? null)}
            />
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void handlePhotoSelect(e.target.files?.[0] ?? null)}
            />

            {showUrlInput && (
              <input
                type="url"
                dir="ltr"
                value={imageUrl.startsWith('data:') ? '' : imageUrl}
                onChange={(e) => {
                  setImageUrl(normalizeExcelImageUrl(e.target.value));
                  setCompressedKb(null);
                }}
                placeholder="https://..."
                className="mt-3 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3.5 text-xs text-[#141A15] focus:border-[#15663C] focus:outline-none"
              />
            )}
          </div>

          {/* 2. Main Section / Department Selector */}
          <div className="rounded-2xl border border-[#CBE7D5] bg-[#F2FBF5] p-3.5">
            <label
              htmlFor="quick-add-department"
              className="block text-xs font-bold text-[#115532]"
            >
              {t.products.departmentLabel}
            </label>
            <select
              id="quick-add-department"
              data-testid="quick-add-department-select"
              value={departmentId}
              onChange={(e) => {
                const nextDept = resolveDepartmentId(e.target.value);
                setDepartmentId(nextDept);
                const matching = categories.filter(
                  (c) => resolveDepartmentId(c.departmentId) === nextDept
                );
                setCategoryId(matching[0]?.id ?? `${nextDept}-general`);
                setSubcategoryId(matching[0]?.subcategories[0]?.id ?? 'general');
                if (nextDept === 'food-restaurants') {
                  setSize('1 meal');
                } else if (nextDept !== 'grocery') {
                  setSize('1 pc');
                } else {
                  setSize('1 kg');
                }
              }}
              className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#BCE0CA] bg-white px-3.5 text-sm font-bold text-[#141A15] focus:border-[#15663C] focus:outline-none"
            >
              {DEFAULT_DEPARTMENTS_META.map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {getDepartmentLabel(dept, language)}
                </option>
              ))}
            </select>
            {departmentCategories.length === 0 && (
              <p className="mt-1.5 text-[11px] leading-relaxed text-[#3F634C]">
                {t.products.noCategoriesInDeptHint}
              </p>
            )}
          </div>

          {/* 2B. Category & Subcategory */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="quick-add-category"
                className="block text-xs font-bold text-[#3F4841]"
              >
                {t.tabs.categories} *
              </label>
              <select
                id="quick-add-category"
                value={categoryId}
                onChange={(e) => {
                  const nextCat = departmentCategories.find(
                    (c) => c.id === e.target.value
                  );
                  setCategoryId(e.target.value);
                  setSubcategoryId(nextCat?.subcategories[0]?.id ?? 'general');
                }}
                className="mt-1 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3.5 text-sm font-semibold text-[#141A15] focus:border-[#15663C] focus:outline-none"
              >
                {departmentCategories.length === 0 && (
                  <option value={`${departmentId}-general`}>
                    {t.products.generalCategoryOption}
                  </option>
                )}
                {departmentCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {getNameByLang(cat, language)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="quick-add-subcategory"
                className="block text-xs font-bold text-[#3F4841]"
              >
                {t.categories.subcategories}
              </label>
              <select
                id="quick-add-subcategory"
                value={subcategoryId}
                onChange={(e) => setSubcategoryId(e.target.value)}
                className="mt-1 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3.5 text-sm text-[#141A15] focus:border-[#15663C] focus:outline-none"
              >
                <option value="general">General</option>
                {activeCategory?.subcategories.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {getNameByLang(sub, language)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Optional Restaurant Fields */}
          {departmentId === 'food-restaurants' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="quick-add-restaurant"
                  className="block text-xs font-semibold text-[#566058]"
                >
                  {t.products.restaurantNameLabel}
                </label>
                <input
                  id="quick-add-restaurant"
                  type="text"
                  value={restaurantName}
                  onChange={(e) => setRestaurantName(e.target.value)}
                  placeholder="Erbil Grill / Kebab House"
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3.5 text-sm text-[#141A15] focus:border-[#15663C] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="quick-add-preptime"
                  className="block text-xs font-semibold text-[#566058]"
                >
                  {t.products.prepTimeLabel}
                </label>
                <input
                  id="quick-add-preptime"
                  type="text"
                  value={prepTime}
                  onChange={(e) => setPrepTime(e.target.value)}
                  placeholder="20-30 min"
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3.5 text-sm text-[#141A15] focus:border-[#15663C] focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* 3. Names (Kurdish Sorani primary, Arabic & English optional auto-fill) */}
          <div className="space-y-3">
            <div>
              <label
                htmlFor="quick-add-name-ku"
                className="block text-xs font-bold text-[#3F4841]"
              >
                {t.products.nameKuLabel}
              </label>
              <input
                ref={nameKuInputRef}
                id="quick-add-name-ku"
                type="text"
                value={nameKu}
                onChange={(e) => setNameKu(e.target.value)}
                placeholder="بۆ نموونە: تەماتەی هەولێر"
                className="mt-1 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3.5 text-base font-medium text-[#141A15] focus:border-[#15663C] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="quick-add-name-ar"
                  className="block text-xs font-semibold text-[#566058]"
                >
                  {t.products.nameArOptional}
                </label>
                <input
                  id="quick-add-name-ar"
                  type="text"
                  value={nameAr}
                  onChange={(e) => setNameAr(e.target.value)}
                  placeholder={nameKu || 'طماطم أربيل'}
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3.5 text-sm text-[#141A15] focus:border-[#15663C] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="quick-add-name-en"
                  className="block text-xs font-semibold text-[#566058]"
                >
                  {t.products.nameEnOptional}
                </label>
                <input
                  id="quick-add-name-en"
                  type="text"
                  dir="ltr"
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  placeholder={nameKu || 'Erbil Tomatoes'}
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3.5 text-sm text-[#141A15] focus:border-[#15663C] focus:outline-none"
                />
              </div>
            </div>
            <p className="text-[11px] text-[#6B756D]">{t.products.autoFillHint}</p>
          </div>

          {/* 4. Size + Quick Presets */}
          <div>
            <label
              htmlFor="quick-add-size"
              className="block text-xs font-bold text-[#3F4841]"
            >
              {t.products.sizeLabel}
            </label>
            <input
              id="quick-add-size"
              type="text"
              dir="ltr"
              value={size}
              onChange={(e) => setSize(e.target.value)}
              placeholder="1 kg"
              className="mt-1 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3.5 text-sm font-medium text-[#141A15] focus:border-[#15663C] focus:outline-none"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SIZE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setSize(preset)}
                  className={`min-h-[34px] rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                    size === preset
                      ? 'bg-[#15663C] text-white'
                      : 'border border-[#D4DAD2] bg-[#FAFBF9] text-[#3F4841] hover:bg-[#ECEFEA]'
                  }`}
                >
                  <bdi dir="ltr">{preset}</bdi>
                </button>
              ))}
            </div>
          </div>

          {/* 5. Prices (IQD numeric keypad) + Live Savings Preview Pill */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="quick-add-our-price"
                className="block text-xs font-bold text-[#3F4841]"
              >
                {t.products.ourPrice} *
              </label>
              <input
                id="quick-add-our-price"
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={ourPriceInput}
                onChange={(e) => setOurPriceInput(normalizeDigits(e.target.value))}
                placeholder="1500"
                className="mt-1 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3.5 text-base font-bold text-[#141A15] tabular-nums focus:border-[#15663C] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="quick-add-market-price"
                className="block text-xs font-bold text-[#3F4841]"
              >
                {t.products.marketPrice}
              </label>
              <input
                id="quick-add-market-price"
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={marketPriceInput}
                onChange={(e) => setMarketPriceInput(normalizeDigits(e.target.value))}
                placeholder="2000"
                className="mt-1 min-h-[48px] w-full rounded-xl border border-[#D4DAD2] bg-white px-3.5 text-base font-semibold text-[#141A15] tabular-nums focus:border-[#15663C] focus:outline-none"
              />
            </div>
          </div>

          {/* Live Savings Preview Pill */}
          {savingsSummary.isOverOrEqualMarket ? (
            <div
              data-testid="quick-add-savings-warning"
              className="flex items-center gap-2 rounded-xl border border-[#F0C9C4] bg-[#FDF2F0] px-3.5 py-2.5 text-xs font-bold text-[#B42318]"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t.products.quickAddOverMarketWarn}</span>
            </div>
          ) : (
            <div
              data-testid="quick-add-savings-pill"
              className="rounded-xl border border-[#BCE0CA] bg-[#EFF6F2] px-3.5 py-2.5 text-xs font-bold text-[#115532] tabular-nums"
            >
              {t.products.quickAddSavingsPill
                .replace('{amount}', formatIqd(savingsSummary.savingsIqd, language))
                .replace('{pct}', String(savingsSummary.discountPct))}
            </div>
          )}

          {/* 6. Quick Pill Toggles */}
          <div>
            <p className="mb-2 text-xs font-bold text-[#3F4841]">
              {t.products.flagsTitle}
            </p>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['inStock', t.products.inStock, inStock, setInStock],
                  ['deals', t.products.showInDeals, showInDeals, setShowInDeals],
                  ['popular', t.products.showInPopular, showInPopular, setShowInPopular],
                  ['isNew', t.products.isNew, isNew, setIsNew],
                ] as const
              ).map(([key, label, active, setter]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setter(!active)}
                  className={`min-h-[44px] rounded-xl border px-3.5 text-xs font-bold transition-colors active:scale-95 ${
                    active
                      ? 'border-[#15663C] bg-[#15663C] text-white'
                      : 'border-[#D4DAD2] bg-white text-[#4E5750] hover:bg-[#F3F5F2]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Sticky Bottom Action Bar */}
        <div className="flex flex-col gap-2 border-t border-[#E5E7E4] bg-[#FAFBF9] px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:flex-row sm:px-5">
          <button
            type="button"
            data-testid="quick-add-save-another-btn"
            disabled={saving || compressing}
            onClick={() => void handleSave(true)}
            className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#15663C] px-4 text-sm font-bold text-white shadow-sm hover:bg-[#105230] active:scale-95 disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Plus className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{t.products.saveAndAddAnother}</span>
          </button>

          <button
            type="button"
            data-testid="quick-add-save-close-btn"
            disabled={saving || compressing}
            onClick={() => void handleSave(false)}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#15663C] bg-white px-4 text-sm font-bold text-[#15663C] hover:bg-[#EFF6F2] active:scale-95 disabled:opacity-50 sm:w-44"
          >
            <span>{saving ? t.common.saving : t.products.saveAndClose}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
