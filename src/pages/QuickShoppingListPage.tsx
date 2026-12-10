import { useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import {
  ArrowLeft,
  BookmarkPlus,
  Check,
  CheckCircle2,
  ClipboardList,
  Heart,
  ListChecks,
  Plus,
  ShoppingBasket,
  Trash2,
  X,
} from 'lucide-react';
import { ProductMediaImage } from '../components/ProductMediaImage';
import { RunningLowCard } from '../components/RunningLowCard';
import { useFlyToBasket } from '../context/FlyToBasketContext';
import { formatIqd, getNameByLang } from '../i18n/format';
import type { TranslationDictionary } from '../i18n/translations';
import type {
  Category,
  Language,
  OrderRecord,
  Product,
  SavedWeeklyList,
} from '../types/grocery';
import { resolveProductFallbackPhotoUrl } from '../utils/productFallbackMedia';
import { computeRunningLowSuggestions } from '../utils/rewardEngine';
import {
  ERBIL_QUICK_STAPLES,
  isQuickListItemFulfilledByCart,
  matchInStockProductsForListItem,
  normalizeSearchText,
  type QuickStaplePreset,
} from '../utils/supermarketLogic';

const QUICK_LIST_STORAGE_KEY = 'bazar_fresh_quick_list_v1';

interface QuickListEntry {
  id: string;
  label: string;
  presetId?: string;
  extraTerms?: string[];
}

function loadSavedQuickList(): QuickListEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(QUICK_LIST_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is QuickListEntry =>
        Boolean(entry) &&
        typeof entry.id === 'string' &&
        typeof entry.label === 'string' &&
        entry.label.trim().length > 0
    );
  } catch {
    return [];
  }
}

function saveQuickList(entries: QuickListEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      QUICK_LIST_STORAGE_KEY,
      JSON.stringify(entries.slice(0, 30))
    );
  } catch {
    // ignore storage errors
  }
}

function getStapleLabel(staple: QuickStaplePreset, lang: Language): string {
  if (lang === 'ku') return staple.labelKu;
  if (lang === 'ar') return staple.labelAr;
  return staple.labelEn;
}

const LISTS_PRO_COPY = {
  ku: {
    savedListsTitle: 'لیستە هەفتانە هەڵگیراوەکان',
    savedListsSub: 'پێداویستییەکانی هەفتەت هەڵبگرە و بە یەک کرتە هەمووی بخە سەبەتەوە',
    newListPlaceholder: 'ناوی لیستی نوێ (بۆ نموونە: خواردنی هەفتانە)',
    saveFromCartBtn: 'هەڵگرتنی سەبەتەی ئێستا',
    saveStarterBtn: 'دروستکردنی لیستی بنەڕەتی',
    addAllBtn: 'زیادکردنی هەمووی بۆ سەبەتە',
    addedAllToast: 'هەموو بەرهەمەکان زیادکران بۆ سەبەتە!',
    itemsUnit: 'بەرهەم',
    deleteListLabel: 'سڕینەوەی لیست',
  },
  ar: {
    savedListsTitle: 'القوائم الأسبوعية المحفوظة',
    savedListsSub: 'احفظ احتياجاتك الأسبوعية وأضفها كلها للسلة بضغطة واحدة',
    newListPlaceholder: 'اسم القائمة (مثال: مقاضي الأسبوع)',
    saveFromCartBtn: 'حفظ السلة الحالية',
    saveStarterBtn: 'إنشاء قائمة أساسية',
    addAllBtn: 'إضافة الكل للسلة',
    addedAllToast: 'تمت إضافة جميع المنتجات للسلة!',
    itemsUnit: 'منتجات',
    deleteListLabel: 'حذف القائمة',
  },
  en: {
    savedListsTitle: 'Saved Weekly Lists',
    savedListsSub: 'Save your family staples and add the entire list in 1 tap',
    newListPlaceholder: 'New list name (e.g. Weekly Family Essentials)',
    saveFromCartBtn: 'Save Current Basket',
    saveStarterBtn: 'Create Starter List',
    addAllBtn: 'Add All to Basket',
    addedAllToast: 'Added all items to your basket!',
    itemsUnit: 'items',
    deleteListLabel: 'Delete list',
  },
} as const;

interface QuickListProductMiniCardProps {
  product: Product;
  categories?: Category[];
  quantity: number;
  language: Language;
  t: TranslationDictionary;
  isFavorite?: boolean;
  onToggleFavorite?: (productId: string) => void;
  onIncrement: (product: Product) => void;
  onDecrement: (product: Product) => void;
  onOpenDetail: (product: Product) => void;
}

function QuickListProductMiniCard({
  product,
  categories,
  quantity,
  language,
  t,
  isFavorite = false,
  onToggleFavorite,
  onIncrement,
  onOpenDetail,
}: QuickListProductMiniCardProps) {
  const { triggerFly } = useFlyToBasket();
  const [popTick, setPopTick] = useState(0);
  const mediaBoxRef = useRef<HTMLDivElement | null>(null);
  const prevQtyRef = useRef(quantity);

  const flyImageUrl = useMemo(
    () =>
      product.imageUrl?.trim() ||
      resolveProductFallbackPhotoUrl(product, categories),
    [categories, product]
  );

  useEffect(() => {
    if (quantity > prevQtyRef.current) {
      setPopTick((tick) => tick + 1);
    }
    prevQtyRef.current = quantity;
  }, [quantity]);

  const name = getNameByLang(product, language);

  const handleAddTap = (event: MouseEvent<HTMLButtonElement>) => {
    onIncrement(product);
    triggerFly(mediaBoxRef.current ?? event.currentTarget, flyImageUrl);
  };

  return (
    <article
      data-testid={`quicklist-product-${product.id}`}
      className={`flex w-[150px] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-xl border bg-white p-2 transition-colors sm:w-[168px] ${
        quantity > 0
          ? 'border-[#16A34A] ring-1 ring-[#16A34A]/20'
          : 'border-[#E2E8F0]'
      }`}
    >
      <div className="flex flex-1 flex-col">
        <div
          ref={mediaBoxRef}
          className="relative aspect-square w-full overflow-hidden rounded-lg bg-[#F8FAFC]"
        >
          <button
            type="button"
            onClick={() => onOpenDetail(product)}
            aria-label={`${t.product.viewDetails}: ${name}`}
            className="block h-full w-full p-1.5 text-start"
          >
            <ProductMediaImage
              product={product}
              categories={categories}
              alt={name}
              className="relative h-full w-full overflow-hidden bg-[#F8FAFC]"
              imgClassName="h-full w-full object-contain object-center"
            />
          </button>

          {quantity > 0 && (
            <span
              key={popTick}
              data-testid={`quicklist-qty-badge-${product.id}`}
              aria-label={`${quantity}`}
              className={`pointer-events-none absolute end-1.5 top-1.5 z-10 flex h-7 min-w-[28px] items-center justify-center rounded-full border-2 border-white bg-green-600 px-1.5 text-xs font-extrabold text-white shadow-md tabular-nums ${
                popTick > 0 ? 'animate-corner-badge-pop' : ''
              }`}
            >
              {quantity}
            </span>
          )}

          {onToggleFavorite && (
            <button
              type="button"
              data-testid={`quicklist-fav-${product.id}`}
              aria-pressed={isFavorite}
              aria-label={
                isFavorite ? t.product.removeFavorite : t.product.addFavorite
              }
              onClick={(event) => {
                event.stopPropagation();
                onToggleFavorite(product.id);
              }}
              className={`absolute end-1.5 bottom-1.5 z-10 flex h-7 w-7 items-center justify-center rounded-full shadow-sm backdrop-blur-xs transition-all duration-150 active:scale-90 ${
                isFavorite
                  ? 'bg-rose-500 text-white'
                  : 'bg-white/90 text-gray-500 hover:bg-white hover:text-rose-500'
              }`}
            >
              <Heart
                className={`h-3.5 w-3.5 ${isFavorite ? 'fill-current' : ''}`}
                aria-hidden="true"
              />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => onOpenDetail(product)}
          className="flex flex-1 flex-col text-start"
        >
          <h4 className="mt-1.5 line-clamp-2 min-h-[2rem] font-display text-xs font-bold leading-snug text-[#0F172A]">
            {name}
          </h4>
          <span className="mt-0.5 text-[11px] font-medium text-[#64748B]">
            {product.size}
          </span>

          <span className="mt-1.5 font-display text-xs font-extrabold text-[#0F172A] tabular-nums sm:text-sm">
            {formatIqd(product.ourPrice, language)}
          </span>
        </button>
      </div>

      <div className="mt-2">
        <button
          type="button"
          data-testid={`quicklist-add-${product.id}`}
          onClick={handleAddTap}
          aria-label={`${t.product.add}: ${name}`}
          className="flex min-h-[40px] w-full items-center justify-center gap-1 rounded-lg bg-green-600 px-2 text-xs font-bold text-white transition-transform duration-100 hover:bg-green-700 active:scale-95"
        >
          <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t.product.add}</span>
        </button>
      </div>
    </article>
  );
}

interface QuickShoppingListPageProps {
  t: TranslationDictionary;
  language: Language;
  categories?: Category[];
  allProducts: Product[];
  orders?: OrderRecord[];
  savedLists?: SavedWeeklyList[];
  cartProducts?: Product[];
  onSaveLists?: (lists: SavedWeeklyList[]) => void;
  getQuantity: (productId: string) => number;
  isFavorite?: (productId: string) => boolean;
  onToggleFavorite?: (productId: string) => void;
  onBack: () => void;
  onIncrement: (product: Product) => void;
  onDecrement: (product: Product) => void;
  onOpenDetail: (product: Product) => void;
}

export function QuickShoppingListPage({
  t,
  language,
  categories,
  allProducts,
  orders = [],
  savedLists = [],
  cartProducts = [],
  onSaveLists,
  getQuantity,
  isFavorite,
  onToggleFavorite,
  onBack,
  onIncrement,
  onDecrement,
  onOpenDetail,
}: QuickShoppingListPageProps) {
  const { triggerFly } = useFlyToBasket();
  const [entries, setEntries] = useState<QuickListEntry[]>(() =>
    loadSavedQuickList()
  );
  const [inputValue, setInputValue] = useState('');
  const [newListName, setNewListName] = useState('');
  const [addedListId, setAddedListId] = useState<string | null>(null);

  const lc = LISTS_PRO_COPY[language] ?? LISTS_PRO_COPY.ku;

  useEffect(() => {
    saveQuickList(entries);
  }, [entries]);

  const productsById = useMemo(
    () => new Map(allProducts.map((p) => [p.id, p])),
    [allProducts]
  );

  const runningLowSuggestions = useMemo(
    () => computeRunningLowSuggestions(orders, allProducts),
    [allProducts, orders]
  );

  const activePresetIds = useMemo(
    () => new Set(entries.map((e) => e.presetId).filter(Boolean)),
    [entries]
  );

  const handleToggleStaple = (staple: QuickStaplePreset) => {
    setEntries((prev) => {
      const exists = prev.some((e) => e.presetId === staple.id);
      if (exists) {
        return prev.filter((e) => e.presetId !== staple.id);
      }
      return [
        {
          id: `staple_${staple.id}`,
          label: getStapleLabel(staple, language),
          presetId: staple.id,
          extraTerms: staple.searchTerms,
        },
        ...prev,
      ];
    });
  };

  const handleAddCustomItem = (event: FormEvent) => {
    event.preventDefault();
    const cleaned = inputValue.trim();
    if (!cleaned) return;

    const normalized = normalizeSearchText(cleaned);
    setEntries((prev) => {
      const duplicate = prev.some(
        (entry) => normalizeSearchText(entry.label) === normalized
      );
      if (duplicate) return prev;
      return [
        {
          id: `custom_${Date.now().toString(36)}`,
          label: cleaned,
        },
        ...prev,
      ];
    });
    setInputValue('');
  };

  const handleRemoveEntry = (id: string) => {
    setEntries((prev) => prev.filter((entry) => entry.id !== id));
  };

  const handleClearList = () => {
    setEntries([]);
  };

  const handleCreateWeeklyList = (e: FormEvent) => {
    e.preventDefault();
    if (!onSaveLists) return;
    const title =
      newListName.trim() ||
      (language === 'ku'
        ? 'پێداویستی هەفتانە'
        : language === 'ar'
          ? 'مقاضي الأسبوع'
          : 'Weekly Essentials');

    const sourceProductIds =
      cartProducts.length > 0
        ? cartProducts.map((p) => p.id)
        : allProducts
            .filter((p) => p.isActive && p.inStock)
            .slice(0, 5)
            .map((p) => p.id);

    if (sourceProductIds.length === 0) return;

    const nextList: SavedWeeklyList = {
      id: `wlist_${Date.now().toString(36)}`,
      name: title.slice(0, 60),
      productIds: Array.from(new Set(sourceProductIds)).slice(0, 20),
      updatedAtMs: Date.now(),
    };
    onSaveLists([nextList, ...savedLists].slice(0, 12));
    setNewListName('');
  };

  const handleDeleteWeeklyList = (id: string) => {
    if (!onSaveLists) return;
    onSaveLists(savedLists.filter((list) => list.id !== id));
  };

  const handleAddAllFromWeeklyList = (
    list: SavedWeeklyList,
    buttonEl: HTMLElement | null
  ) => {
    let addedFirstImg = '';
    for (const pid of list.productIds) {
      const product = productsById.get(pid);
      if (!product || !product.isActive || !product.inStock) continue;
      onIncrement(product);
      if (!addedFirstImg) {
        addedFirstImg =
          product.imageUrl?.trim() ||
          resolveProductFallbackPhotoUrl(product, categories);
      }
    }
    if (addedFirstImg) {
      triggerFly(buttonEl, addedFirstImg);
    }
    setAddedListId(list.id);
    window.setTimeout(() => {
      setAddedListId((prev) => (prev === list.id ? null : prev));
    }, 2200);
  };

  const resolvedEntries = useMemo(() => {
    return entries.map((entry) => {
      const preset = entry.presetId
        ? ERBIL_QUICK_STAPLES.find((s) => s.id === entry.presetId)
        : undefined;
      const displayLabel = preset ? getStapleLabel(preset, language) : entry.label;
      const matches = matchInStockProductsForListItem(
        displayLabel,
        allProducts,
        preset ? preset.searchTerms : entry.extraTerms
      ).slice(0, 10);

      return {
        ...entry,
        displayLabel,
        matches,
        fulfilled: isQuickListItemFulfilledByCart(matches, getQuantity),
      };
    });
  }, [allProducts, entries, getQuantity, language]);

  return (
    <main className="mx-auto w-full max-w-5xl space-y-4 pb-6">
      {/* Sticky Header Bar */}
      <div className="sticky top-14 z-20 -mx-3 border-b border-gray-200/80 bg-white/95 px-3 py-2.5 backdrop-blur-md sm:mx-0 sm:rounded-b-2xl sm:border-x sm:px-4 md:top-16">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              data-testid="quicklist-back"
              onClick={onBack}
              aria-label={t.quickList.backToMarket}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] hover:bg-[#F1F5F9] active:scale-95"
            >
              <ArrowLeft
                className="h-5 w-5 rtl:rotate-180"
                aria-hidden="true"
              />
            </button>
            <h1 className="truncate font-display text-base font-extrabold text-[#0F172A] sm:text-lg">
              {t.quickList.shortTitle}
            </h1>
          </div>

          {entries.length > 0 && (
            <button
              type="button"
              onClick={handleClearList}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl px-2.5 text-xs font-semibold text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#B42318]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.quickList.clearList}</span>
            </button>
          )}
        </div>
      </div>

      {/* Saved Weekly Lists with 1-Tap "Add All to Basket" */}
      {onSaveLists && (
        <section
          data-testid="saved-weekly-lists-section"
          className="space-y-3 rounded-2xl border border-emerald-200/80 bg-white p-4 shadow-2xs"
        >
          <div className="flex items-start gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <ListChecks className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-sm font-extrabold text-slate-900 sm:text-base">
                {lc.savedListsTitle}
              </h2>
              <p className="text-xs text-slate-500">{lc.savedListsSub}</p>
            </div>
          </div>

          <form onSubmit={handleCreateWeeklyList} className="flex flex-wrap gap-2">
            <input
              type="text"
              data-testid="weekly-list-name-input"
              value={newListName}
              onChange={(e) => setNewListName(e.target.value)}
              placeholder={lc.newListPlaceholder}
              className="min-h-[44px] min-w-[200px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              data-testid="save-weekly-list-btn"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-extrabold text-white shadow-2xs hover:bg-emerald-700 active:scale-95"
            >
              <BookmarkPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {cartProducts.length > 0 ? lc.saveFromCartBtn : lc.saveStarterBtn}
              </span>
            </button>
          </form>

          {savedLists.length > 0 && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {savedLists.map((list) => {
                const resolvedCount = list.productIds.filter((pid) =>
                  productsById.has(pid)
                ).length;
                const justAdded = addedListId === list.id;

                return (
                  <div
                    key={list.id}
                    data-testid={`saved-weekly-list-${list.id}`}
                    className="flex flex-col justify-between gap-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate font-display text-sm font-extrabold text-slate-900">
                          {list.name}
                        </h3>
                        <p className="mt-0.5 text-[11px] font-semibold text-slate-500 tabular-nums">
                          {resolvedCount} {lc.itemsUnit}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteWeeklyList(list.id)}
                        aria-label={`${lc.deleteListLabel}: ${list.name}`}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    <button
                      type="button"
                      data-testid={`add-all-weekly-list-${list.id}`}
                      onClick={(e) =>
                        handleAddAllFromWeeklyList(list, e.currentTarget)
                      }
                      className={`inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl px-3 text-xs font-extrabold transition-all active:scale-95 ${
                        justAdded
                          ? 'bg-emerald-700 text-white'
                          : 'bg-emerald-600 text-white hover:bg-emerald-700'
                      }`}
                    >
                      {justAdded ? (
                        <>
                          <Check className="h-4 w-4" aria-hidden="true" />
                          <span>{lc.addedAllToast}</span>
                        </>
                      ) : (
                        <>
                          <ShoppingBasket className="h-4 w-4" aria-hidden="true" />
                          <span>{lc.addAllBtn}</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Running Low 5-7 Day Restock Reminders */}
      <RunningLowCard
        language={language}
        suggestions={runningLowSuggestions}
        onQuickAdd={(product, sourceEl) => {
          onIncrement(product);
          const flyImg =
            product.imageUrl?.trim() ||
            resolveProductFallbackPhotoUrl(product, categories);
          triggerFly(sourceEl, flyImg);
        }}
      />

      {/* Top Section: Daily Erbil Staple Chips + Custom Item Input */}
      <section className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-4">
        <p className="text-xs leading-relaxed text-[#475569] sm:text-sm">
          {t.quickList.subtitle}
        </p>

        {/* Quick-Tap Staple Chips */}
        <div>
          <h2 className="text-xs font-bold text-[#334155]">
            {t.quickList.staplesHeading}
          </h2>
          <div
            data-testid="quicklist-staples"
            className="mt-2 flex flex-wrap gap-2"
          >
            {ERBIL_QUICK_STAPLES.map((staple) => {
              const selected = activePresetIds.has(staple.id);
              const label = getStapleLabel(staple, language);
              return (
                <button
                  key={staple.id}
                  type="button"
                  data-testid={`staple-chip-${staple.id}`}
                  aria-pressed={selected}
                  onClick={() => handleToggleStaple(staple)}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold transition-all active:scale-95 ${
                    selected
                      ? 'border-[#16A34A] bg-[#F0FDF4] text-[#15803D]'
                      : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:border-[#CBD5E1] hover:bg-white'
                  }`}
                >
                  {selected ? (
                    <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Plus className="h-3.5 w-3.5 shrink-0 text-[#64748B]" aria-hidden="true" />
                  )}
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Item Input Form */}
        <form onSubmit={handleAddCustomItem} className="flex gap-2">
          <input
            type="text"
            data-testid="quicklist-input"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder={t.quickList.inputPlaceholder}
            aria-label={t.quickList.inputPlaceholder}
            className="min-h-[48px] min-w-0 flex-1 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#16A34A] focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            data-testid="quicklist-add-btn"
            disabled={!inputValue.trim()}
            className="min-h-[48px] shrink-0 rounded-xl bg-[#16A34A] px-4 text-xs font-bold text-white transition-colors hover:bg-[#15803D] active:scale-[0.98] disabled:opacity-45 sm:px-5 sm:text-sm"
          >
            {t.quickList.addToList}
          </button>
        </form>
      </section>

      {/* Shopping List Entries & Auto-Matched In-Stock Product Rows */}
      <section className="space-y-4">
        {resolvedEntries.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-white px-5 py-10 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F0FDF4] text-[#16A34A]">
              <ClipboardList className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="mt-3 font-display text-base font-bold text-[#0F172A]">
              {t.quickList.emptyTitle}
            </p>
            <p className="mt-1 text-xs text-[#64748B] sm:text-sm">
              {t.quickList.emptyHint}
            </p>
          </div>
        ) : (
          resolvedEntries.map((entry) => (
            <div
              key={entry.id}
              data-testid={`quicklist-item-${entry.id}`}
              className={`rounded-2xl border p-3.5 transition-colors ${
                entry.fulfilled
                  ? 'border-[#86EFAC] bg-[#F0FDF4]/60'
                  : 'border-[#E2E8F0] bg-white'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  {entry.fulfilled ? (
                    <CheckCircle2
                      data-testid={`quicklist-check-${entry.id}`}
                      className="h-5 w-5 shrink-0 text-[#16A34A]"
                      aria-hidden="true"
                    />
                  ) : (
                    <span
                      className="h-4 w-4 shrink-0 rounded-full border-2 border-[#CBD5E1]"
                      aria-hidden="true"
                    />
                  )}
                  <h3 className="truncate font-display text-sm font-extrabold text-[#0F172A] sm:text-base">
                    {entry.displayLabel}
                  </h3>
                  {entry.fulfilled && (
                    <span className="shrink-0 rounded-md bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-bold text-[#15803D]">
                      {t.quickList.inCartBadge}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleRemoveEntry(entry.id)}
                  aria-label={`${t.quickList.removeItem}: ${entry.displayLabel}`}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {entry.matches.length === 0 ? (
                <p className="mt-2 text-xs text-[#64748B]">
                  {t.quickList.noMatches}
                </p>
              ) : (
                <div className="mt-3 flex snap-x gap-2.5 overflow-x-auto no-scrollbar pb-1">
                  {entry.matches.map((product) => (
                    <QuickListProductMiniCard
                      key={product.id}
                      product={product}
                      categories={categories}
                      quantity={getQuantity(product.id)}
                      language={language}
                      t={t}
                      isFavorite={isFavorite ? isFavorite(product.id) : false}
                      onToggleFavorite={onToggleFavorite}
                      onIncrement={onIncrement}
                      onDecrement={onDecrement}
                      onOpenDetail={onOpenDetail}
                    />
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </section>
    </main>
  );
}
