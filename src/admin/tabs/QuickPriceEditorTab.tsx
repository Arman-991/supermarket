import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Flame,
  Loader2,
  Percent,
  Save,
  Search,
  Tag,
} from 'lucide-react';
import { DEFAULT_DEPARTMENTS_META } from '../../utils/departmentsLogic';
import {
  bulkUpdateProductsQuickPricesAdmin,
  type QuickProductPriceUpdate,
} from '../../services/storeConfigService';
import type { Category, Language, Product } from '../../types/grocery';
import {
  applyBulkPriceAdjustment,
  computeDiscountPercent,
  roundTo250Iqd,
} from '../../utils/storeConfigEngine';
import type { AdminActor } from '../services/adminFirestoreService';

interface QuickPriceEditorTabProps {
  language: Language;
  actor: AdminActor;
  products: Product[];
  categories: Category[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onToast?: (msg: string) => void;
}

interface RowDraft {
  nameLocalized: string;
  ourPrice: number;
  otherShopPrice: number;
  inStock: boolean;
  showInDeals: boolean;
}

function getLocalizedProductName(product: Product, language: Language): string {
  if (language === 'ku') return product.nameKu || product.nameEn;
  if (language === 'ar') return product.nameAr || product.nameEn;
  return product.nameEn || product.nameKu;
}

export function QuickPriceEditorTab({
  language,
  actor,
  products,
  categories,
  loading,
  onRefresh,
  onToast,
}: QuickPriceEditorTabProps) {
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [changedOnly, setChangedOnly] = useState(false);

  // Bulk category adjuster state
  const [bulkMode, setBulkMode] = useState<'percent' | 'fixed'>('percent');
  const [bulkTarget, setBulkTarget] = useState<
    'ourPrice' | 'otherShopPrice' | 'both'
  >('ourPrice');
  const [bulkValue, setBulkValue] = useState<string>('');

  // In-place edited rows keyed by product.id
  const [drafts, setDrafts] = useState<Record<string, RowDraft>>({});
  const [savingRowId, setSavingRowId] = useState<string | null>(null);
  const [savingAll, setSavingAll] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const productsById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const getRow = (product: Product): RowDraft => {
    const existing = drafts[product.id];
    if (existing) return existing;
    return {
      nameLocalized: getLocalizedProductName(product, language),
      ourPrice: Number(product.ourPrice) || 0,
      otherShopPrice:
        Number(product.otherShopPrice ?? product.marketPrice) ||
        Number(product.ourPrice) ||
        0,
      inStock: product.inStock !== false,
      showInDeals: Boolean(product.showInDeals || product.section === 'deals'),
    };
  };

  const isRowDirty = (product: Product): boolean => {
    const d = drafts[product.id];
    if (!d) return false;
    const baseName = getLocalizedProductName(product, language);
    const baseOur = Number(product.ourPrice) || 0;
    const baseOther =
      Number(product.otherShopPrice ?? product.marketPrice) || baseOur;
    const baseInStock = product.inStock !== false;
    const baseDeals = Boolean(product.showInDeals || product.section === 'deals');
    return (
      d.nameLocalized.trim() !== baseName.trim() ||
      d.ourPrice !== baseOur ||
      d.otherShopPrice !== baseOther ||
      d.inStock !== baseInStock ||
      d.showInDeals !== baseDeals
    );
  };

  const dirtyIds = useMemo(
    () => products.filter((p) => isRowDirty(p)).map((p) => p.id),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [drafts, products, language]
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (
        departmentFilter !== 'all' &&
        (p.departmentId || 'grocery') !== departmentFilter
      ) {
        return false;
      }
      if (categoryFilter !== 'all' && p.categoryId !== categoryFilter) {
        return false;
      }
      if (changedOnly && !isRowDirty(p)) {
        return false;
      }
      if (q) {
        const hay = `${p.nameKu} ${p.nameAr} ${p.nameEn} ${p.sku || ''} ${p.id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, search, departmentFilter, categoryFilter, changedOnly, drafts]);

  const patchRow = (product: Product, patch: Partial<RowDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [product.id]: {
        ...getRow(product),
        ...patch,
      },
    }));
  };

  const buildUpdatePayload = (productId: string): QuickProductPriceUpdate | null => {
    const prod = productsById.get(productId);
    if (!prod) return null;
    const row = getRow(prod);
    const payload: QuickProductPriceUpdate = {
      id: prod.id,
      ourPrice: Math.max(250, roundTo250Iqd(row.ourPrice)),
      otherShopPrice: Math.max(
        roundTo250Iqd(row.ourPrice),
        roundTo250Iqd(row.otherShopPrice)
      ),
      inStock: row.inStock,
      showInDeals: row.showInDeals,
    };
    const trimmedName = row.nameLocalized.trim();
    if (trimmedName) {
      if (language === 'ku') payload.nameKu = trimmedName;
      else if (language === 'ar') payload.nameAr = trimmedName;
      else payload.nameEn = trimmedName;
    }
    return payload;
  };

  const handleSaveSingleRow = async (product: Product) => {
    const payload = buildUpdatePayload(product.id);
    if (!payload) return;
    setSavingRowId(product.id);
    setErrorMsg(null);
    try {
      await bulkUpdateProductsQuickPricesAdmin(actor, [payload]);
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[product.id];
        return next;
      });
      await onRefresh();
      const msg =
        language === 'ku'
          ? 'نرخی کاڵا پاشەکەوت کرا!'
          : language === 'ar'
            ? 'تم حفظ سعر المنتج!'
            : 'Product price saved!';
      setNotice(msg);
      onToast?.(msg);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSavingRowId(null);
    }
  };

  const handleSaveAllChanged = async () => {
    if (dirtyIds.length === 0) return;
    setSavingAll(true);
    setErrorMsg(null);
    try {
      const updates = dirtyIds
        .map((id) => buildUpdatePayload(id))
        .filter((u): u is QuickProductPriceUpdate => u !== null);
      const count = await bulkUpdateProductsQuickPricesAdmin(actor, updates);
      setDrafts({});
      await onRefresh();
      const msg =
        language === 'ku'
          ? `${count} کاڵا بە سەرکەوتوویی نوێکرانەوە!`
          : language === 'ar'
            ? `تم تحديث أسعار ${count} منتج بنجاح!`
            : `Updated ${count} product prices live!`;
      setNotice(msg);
      onToast?.(msg);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Bulk save failed');
    } finally {
      setSavingAll(false);
    }
  };

  const handleApplyCategoryBulkAdjustment = () => {
    const numericVal = Number(bulkValue);
    if (!Number.isFinite(numericVal) || numericVal === 0) return;

    const patches = applyBulkPriceAdjustment(filteredProducts, {
      mode: bulkMode,
      value: numericVal,
      targetField: bulkTarget,
      departmentId: departmentFilter,
      categoryId: categoryFilter,
    });

    if (patches.length === 0) return;

    setDrafts((prev) => {
      const next = { ...prev };
      for (const patch of patches) {
        const prod = productsById.get(patch.id);
        if (!prod) continue;
        const base = next[patch.id] ?? getRow(prod);
        next[patch.id] = {
          ...base,
          ourPrice: patch.ourPrice,
          otherShopPrice: patch.otherShopPrice,
        };
      }
      return next;
    });
    setNotice(
      language === 'ku'
        ? `گۆڕانکاری بۆ ${patches.length} کاڵا ئامادەکرا — کرتە لە «پاشەکەوتکردنی هەموو» بکە.`
        : language === 'ar'
          ? `تم تجهيز التعديل لـ ${patches.length} منتج — اضغط "حفظ جميع التغييرات" للتأكيد.`
          : `Staged price adjustment for ${patches.length} products — click "Save All Changed Prices" to publish.`
    );
  };

  return (
    <div data-testid="admin-quick-price-editor" className="space-y-4 pb-10">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <Tag className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-lg font-extrabold text-slate-900">
              {language === 'ku'
                ? 'دەستکاریکردنی خێرای نرخەکان (بە کۆمەڵ)'
                : language === 'ar'
                  ? 'محرر الأسعار السريع والمخزون (بالجملة)'
                  : 'Quick Inline Bulk Price & Stock Editor'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              {language === 'ku'
                ? 'هەموو نرخی سوپەرمارت، نرخی بازاڕ، بەردەستبوون و ئۆفەرەکان ڕاستەوخۆ لە خشتەکەدا بگۆڕە بێ کردنەوەی پەنجەرە.'
                : language === 'ar'
                  ? 'عدّل أسعار سوبرمارت وأسعار السوق والتوفر والعروض مباشرة في الجدول بدون نوافذ منبثقة.'
                  : 'Edit Suppermart prices, Other Shop prices, live % discounts, stock, and Flash Deal flags directly in-place.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          data-testid="quick-price-save-all-btn"
          disabled={dirtyIds.length === 0 || savingAll}
          onClick={() => void handleSaveAllChanged()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#15803D] px-5 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#166534] disabled:bg-slate-300 disabled:text-slate-500"
        >
          {savingAll ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="h-4 w-4" aria-hidden="true" />
          )}
          <span>
            {language === 'ku'
              ? `پاشەکەوتکردنی هەموو گۆڕانکارییەکان (${dirtyIds.length})`
              : language === 'ar'
                ? `حفظ جميع الأسعار المعدلة (${dirtyIds.length})`
                : `Save All Changed Prices (${dirtyIds.length})`}
          </span>
        </button>
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-700"
        >
          {errorMsg}
        </div>
      )}

      {/* Search, Filters & Category Bulk Adjustment Bar */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Search
              className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                language === 'ku'
                  ? 'گەڕان بەدوای کاڵا…'
                  : language === 'ar'
                    ? 'بحث عن منتج…'
                    : 'Search product name or SKU…'
              }
              className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-slate-50 pe-3 ps-9 text-xs font-medium text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>

          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 md:col-span-3"
          >
            <option value="all">All Departments ({products.length})</option>
            {DEFAULT_DEPARTMENTS_META.map((d) => (
              <option key={d.id} value={d.id}>
                {language === 'ku' ? d.nameKu : language === 'ar' ? d.nameAr : d.nameEn}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 md:col-span-3"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {language === 'ku'
                  ? c.nameKu
                  : language === 'ar'
                    ? c.nameAr
                    : c.nameEn}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setChangedOnly((v) => !v)}
            className={`min-h-[40px] rounded-xl border px-3 text-xs font-extrabold transition md:col-span-2 ${
              changedOnly
                ? 'border-amber-400 bg-amber-50 text-amber-800'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {changedOnly ? `Edited (${dirtyIds.length})` : `All (${filteredProducts.length})`}
          </button>
        </div>

        {/* Category Bulk % / Fixed IQD Adjuster */}
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-900">
            <Percent className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            <span>
              {language === 'ku'
                ? 'گۆڕینی نرخ بە کۆمەڵ (بۆ ئەنجامە فلتەرکراوەکان):'
                : language === 'ar'
                  ? 'تعديل جماعي للنتائج المفلترة:'
                  : 'Bulk Adjust Filtered Rows:'}
            </span>
          </div>

          <select
            value={bulkTarget}
            onChange={(e) =>
              setBulkTarget(
                e.target.value as 'ourPrice' | 'otherShopPrice' | 'both'
              )
            }
            className="min-h-[36px] rounded-lg border border-emerald-300 bg-white px-2.5 text-xs font-bold"
          >
            <option value="ourPrice">Suppermart Price</option>
            <option value="otherShopPrice">Other Shop Price</option>
            <option value="both">Both Prices</option>
          </select>

          <select
            value={bulkMode}
            onChange={(e) =>
              setBulkMode(e.target.value as 'percent' | 'fixed')
            }
            className="min-h-[36px] rounded-lg border border-emerald-300 bg-white px-2.5 text-xs font-bold"
          >
            <option value="percent">% Percent (e.g. -5 or +10)</option>
            <option value="fixed">Fixed IQD (e.g. -500 or +250)</option>
          </select>

          <input
            type="number"
            dir="ltr"
            value={bulkValue}
            onChange={(e) => setBulkValue(e.target.value)}
            placeholder={bulkMode === 'percent' ? '-5 or +10' : '-500 or +250'}
            className="min-h-[36px] w-28 rounded-lg border border-emerald-300 bg-white px-2.5 text-xs font-bold tabular-nums"
          />

          <button
            type="button"
            onClick={handleApplyCategoryBulkAdjustment}
            className="min-h-[36px] rounded-lg bg-emerald-700 px-3.5 text-xs font-extrabold text-white hover:bg-emerald-800"
          >
            Apply to {filteredProducts.length} items
          </button>
        </div>
      </div>

      {/* Inline Spreadsheet Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-2xs">
        {loading && products.length === 0 ? (
          <div className="flex items-center justify-center p-12 text-xs font-bold text-slate-500">
            <Loader2 className="me-2 h-4 w-4 animate-spin" />
            Loading catalog…
          </div>
        ) : (
          <table className="w-full min-w-[820px] border-collapse text-start">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                <th className="px-3 py-3 text-start">Product</th>
                <th className="px-3 py-3 text-start">Suppermart (IQD)</th>
                <th className="px-3 py-3 text-start">Other Shop (IQD)</th>
                <th className="px-3 py-3 text-center">Discount</th>
                <th className="px-3 py-3 text-center">Stock</th>
                <th className="px-3 py-3 text-center">Flash Deal</th>
                <th className="px-3 py-3 text-end">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredProducts.slice(0, 150).map((product) => {
                const row = getRow(product);
                const dirty = isRowDirty(product);
                const discountPct = computeDiscountPercent(
                  row.ourPrice,
                  row.otherShopPrice
                );
                const isSaving = savingRowId === product.id;

                return (
                  <tr
                    key={product.id}
                    data-testid={`quick-price-row-${product.id}`}
                    className={dirty ? 'bg-amber-50/60' : 'hover:bg-slate-50/70'}
                  >
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2.5">
                        <img
                          src={product.imageUrl || '/logo-icon.png'}
                          alt={product.nameEn}
                          className="h-10 w-10 shrink-0 rounded-lg border border-slate-200 object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <input
                            type="text"
                            value={row.nameLocalized}
                            onChange={(e) =>
                              patchRow(product, { nameLocalized: e.target.value })
                            }
                            className="min-h-[34px] w-full rounded-lg border border-transparent bg-transparent px-2 text-xs font-bold text-slate-900 hover:border-slate-300 focus:border-emerald-500 focus:bg-white focus:outline-none"
                          />
                          <p className="px-2 text-[10px] text-slate-400">
                            {product.size} · {product.categoryId}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-3 py-2">
                      <input
                        type="number"
                        step={250}
                        min={250}
                        dir="ltr"
                        aria-label={`${product.nameEn} Suppermart Price`}
                        value={row.ourPrice}
                        onChange={(e) =>
                          patchRow(product, {
                            ourPrice: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="min-h-[36px] w-28 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-black tabular-nums text-red-600 focus:border-emerald-600 focus:outline-none"
                      />
                    </td>

                    <td className="px-3 py-2">
                      <input
                        type="number"
                        step={250}
                        min={0}
                        dir="ltr"
                        aria-label={`${product.nameEn} Other Shop Price`}
                        value={row.otherShopPrice}
                        onChange={(e) =>
                          patchRow(product, {
                            otherShopPrice: Math.max(
                              0,
                              Number(e.target.value) || 0
                            ),
                          })
                        }
                        className="min-h-[36px] w-28 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold tabular-nums text-slate-600 focus:border-emerald-600 focus:outline-none"
                      />
                    </td>

                    <td className="px-3 py-2 text-center">
                      {discountPct > 0 ? (
                        <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-black tabular-nums text-emerald-800">
                          -{discountPct}%
                        </span>
                      ) : (
                        <span className="text-[11px] font-semibold text-slate-400">
                          0%
                        </span>
                      )}
                    </td>

                    <td className="px-3 py-2 text-center">
                      <button
                        type="button"
                        onClick={() =>
                          patchRow(product, { inStock: !row.inStock })
                        }
                        className={`min-h-[32px] rounded-lg px-2.5 text-[11px] font-extrabold transition ${
                          row.inStock
                            ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                            : 'bg-red-100 text-red-700 hover:bg-red-200'
                        }`}
                      >
                        {row.inStock ? 'In Stock' : 'Out'}
                      </button>
                    </td>

                    <td className="px-3 py-2 text-center">
                      <button
                        type="button"
                        onClick={() =>
                          patchRow(product, { showInDeals: !row.showInDeals })
                        }
                        className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 text-[11px] font-extrabold transition ${
                          row.showInDeals
                            ? 'bg-amber-500 text-white'
                            : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                        }`}
                      >
                        <Flame className="h-3 w-3" aria-hidden="true" />
                        <span>{row.showInDeals ? 'Deal' : 'No'}</span>
                      </button>
                    </td>

                    <td className="px-3 py-2 text-end">
                      <button
                        type="button"
                        disabled={!dirty || isSaving}
                        onClick={() => void handleSaveSingleRow(product)}
                        className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg px-3 text-[11px] font-extrabold transition ${
                          dirty
                            ? 'bg-[#15803D] text-white hover:bg-[#166534]'
                            : 'bg-slate-100 text-slate-400'
                        }`}
                      >
                        {isSaving ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Save className="h-3 w-3" />
                        )}
                        <span>Save Row</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
