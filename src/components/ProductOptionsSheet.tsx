import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Plus, X } from 'lucide-react';
import { formatIqd, getNameByLang } from '../i18n/format';
import type { Language, Product } from '../types/grocery';
import {
  buildSelectedOptionLabel,
  computeAddonsTotal,
  getProductMetaTag,
} from '../utils/productOptionsLogic';
import { ProductMediaImage } from './ProductMediaImage';

export interface ConfirmedProductOptions {
  selectedSize?: string;
  selectedColor?: string;
  selectedVariant?: string;
  selectedOptionLabel?: string;
  selectedAddonIds?: string[];
  kitchenNote?: string;
}

interface ProductOptionsSheetProps {
  product: Product | null;
  language: Language;
  onClose: () => void;
  onConfirm: (
    product: Product,
    selection: ConfirmedProductOptions,
    confirmButtonEl: HTMLElement | null
  ) => void;
}

const SHEET_COPY: Record<
  Language,
  {
    selectSize: string;
    selectColor: string;
    selectOption: string;
    addonsTitle: string;
    kitchenNoteLabel: string;
    kitchenNotePlaceholder: string;
    addToBasket: string;
    close: string;
  }
> = {
  ku: {
    selectSize: 'قەبارە هەڵبژێرە',
    selectColor: 'ڕەنگ هەڵبژێرە',
    selectOption: 'جۆر / بژاردە هەڵبژێرە',
    addonsTitle: 'زیادکراوەکان (ئارەزوومەندانە)',
    kitchenNoteLabel: 'تێبینی چێشتخانە (ئارەزوومەندانە)',
    kitchenNotePlaceholder: 'نموونە: بێ پیاز، کەمێک توون، سۆسی زیادە…',
    addToBasket: 'زیادکردن بۆ سەبەتە',
    close: 'داخستن',
  },
  ar: {
    selectSize: 'اختر المقاس',
    selectColor: 'اختر اللون',
    selectOption: 'اختر الخيار',
    addonsTitle: 'إضافات اختيارية',
    kitchenNoteLabel: 'ملاحظة للمطبخ (اختياري)',
    kitchenNotePlaceholder: 'مثال: بدون بصل، حار خفيف، صوص إضافي…',
    addToBasket: 'إضافة إلى السلة',
    close: 'إغلاق',
  },
  en: {
    selectSize: 'Choose Size',
    selectColor: 'Choose Color',
    selectOption: 'Choose Option',
    addonsTitle: 'Optional Add-ons',
    kitchenNoteLabel: 'Kitchen Note (Optional)',
    kitchenNotePlaceholder: 'e.g. No onions, extra spicy, sauce on the side…',
    addToBasket: 'Add to Basket',
    close: 'Close',
  },
};

export function ProductOptionsSheet({
  product,
  language,
  onClose,
  onConfirm,
}: ProductOptionsSheetProps) {
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [selectedVariant, setSelectedVariant] = useState('');
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [kitchenNote, setKitchenNote] = useState('');

  useEffect(() => {
    if (!product) return;
    setSelectedSize(product.sizes?.[0] ?? '');
    setSelectedColor(product.colors?.[0] ?? '');
    setSelectedVariant(product.variants?.[0] ?? '');
    setSelectedAddonIds([]);
    setKitchenNote('');
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, product]);

  const { selectedAddons, addonsUnitTotal } = useMemo(
    () =>
      product
        ? computeAddonsTotal(product, selectedAddonIds)
        : { selectedAddons: [], addonsUnitTotal: 0 },
    [product, selectedAddonIds]
  );

  if (!product) return null;

  const copy = SHEET_COPY[language];
  const name = getNameByLang(product, language);
  const metaTag = getProductMetaTag(product);
  const unitTotal = product.ourPrice + addonsUnitTotal;
  const isFood =
    product.departmentId === 'food-restaurants' ||
    Boolean(product.addons && product.addons.length > 0);

  const toggleAddon = (addonId: string) => {
    setSelectedAddonIds((prev) =>
      prev.includes(addonId)
        ? prev.filter((id) => id !== addonId)
        : [...prev, addonId]
    );
  };

  const handleConfirm = (confirmButtonEl: HTMLElement | null) => {
    const label = buildSelectedOptionLabel(
      {
        selectedSize: selectedSize || undefined,
        selectedColor: selectedColor || undefined,
        selectedVariant: selectedVariant || undefined,
        selectedAddons,
        kitchenNote: kitchenNote.trim() || undefined,
      },
      language
    );

    onConfirm(
      product,
      {
        ...(selectedSize ? { selectedSize } : {}),
        ...(selectedColor ? { selectedColor } : {}),
        ...(selectedVariant ? { selectedVariant } : {}),
        ...(label ? { selectedOptionLabel: label } : {}),
        ...(selectedAddonIds.length > 0 ? { selectedAddonIds } : {}),
        ...(kitchenNote.trim() ? { kitchenNote: kitchenNote.trim() } : {}),
      },
      confirmButtonEl
    );
  };

  const sheetNode = (
    <div
      data-testid="product-options-sheet"
      role="dialog"
      aria-modal="true"
      aria-label={name}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 md:items-center md:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[480px] overflow-hidden rounded-t-3xl bg-white shadow-2xl pb-[env(safe-area-inset-bottom)] md:max-w-[500px] md:rounded-3xl md:pb-0"
      >
        {/* Mobile Drag Handle */}
        <div className="flex justify-center pt-2.5 pb-1 md:hidden">
          <span
            className="h-1.5 w-10 rounded-full bg-slate-200"
            aria-hidden="true"
          />
        </div>

        {/* Product Header */}
        <div className="flex items-start gap-3 border-b border-gray-100 px-4 pt-1 pb-3.5">
          <ProductMediaImage
            product={product}
            alt={name}
            className="relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-gray-50"
            imgClassName="h-full w-full object-cover"
          />
          <div className="min-w-0 flex-1 text-start">
            {metaTag && (
              <p className="truncate text-[11px] font-semibold text-emerald-700">
                {metaTag}
              </p>
            )}
            <h3 className="line-clamp-2 font-display text-sm font-extrabold text-[#141A15]">
              {name}
            </h3>
            <p className="mt-0.5 font-display text-sm font-extrabold text-green-700 tabular-nums">
              {formatIqd(unitTotal, language)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.close}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-gray-500 hover:bg-gray-100 active:scale-95"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Picker Content */}
        <div className="max-h-[60dvh] space-y-4 overflow-y-auto px-4 py-4 text-start">
          {/* Sizes (Clothes) */}
          {product.sizes && product.sizes.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-bold text-[#141A15]">
                {copy.selectSize}
              </p>
              <div className="flex flex-wrap gap-2">
                {product.sizes.map((size) => {
                  const active = selectedSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      data-testid={`option-size-${size}`}
                      onClick={() => setSelectedSize(size)}
                      className={`min-h-[42px] min-w-[48px] rounded-xl border px-3.5 text-xs font-bold transition-colors active:scale-95 ${
                        active
                          ? 'border-green-600 bg-green-600 text-white shadow-xs'
                          : 'border-gray-200 bg-white text-[#141A15] hover:border-gray-300'
                      }`}
                    >
                      <bdi dir="ltr">{size}</bdi>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Colors (Clothes) */}
          {product.colors && product.colors.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-bold text-[#141A15]">
                {copy.selectColor}
              </p>
              <div className="flex flex-wrap gap-2">
                {product.colors.map((color) => {
                  const active = selectedColor === color;
                  return (
                    <button
                      key={color}
                      type="button"
                      data-testid={`option-color-${color}`}
                      onClick={() => setSelectedColor(color)}
                      className={`min-h-[42px] rounded-xl border px-3.5 text-xs font-bold transition-colors active:scale-95 ${
                        active
                          ? 'border-green-600 bg-emerald-50 text-emerald-800 ring-1 ring-green-600'
                          : 'border-gray-200 bg-white text-[#141A15] hover:border-gray-300'
                      }`}
                    >
                      {color}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Variants (Cosmetics / Electronics) */}
          {product.variants && product.variants.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-bold text-[#141A15]">
                {copy.selectOption}
              </p>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((variant) => {
                  const active = selectedVariant === variant;
                  return (
                    <button
                      key={variant}
                      type="button"
                      data-testid={`option-variant-${variant}`}
                      onClick={() => setSelectedVariant(variant)}
                      className={`min-h-[42px] rounded-xl border px-3.5 text-xs font-bold transition-colors active:scale-95 ${
                        active
                          ? 'border-green-600 bg-emerald-50 text-emerald-800 ring-1 ring-green-600'
                          : 'border-gray-200 bg-white text-[#141A15] hover:border-gray-300'
                      }`}
                    >
                      {variant}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Add-ons (Food & Restaurants) */}
          {product.addons && product.addons.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-bold text-[#141A15]">
                {copy.addonsTitle}
              </p>
              <div className="space-y-2">
                {product.addons.map((addon) => {
                  const checked = selectedAddonIds.includes(addon.id);
                  const addonName = getNameByLang(addon, language);
                  return (
                    <button
                      key={addon.id}
                      type="button"
                      data-testid={`option-addon-${addon.id}`}
                      onClick={() => toggleAddon(addon.id)}
                      className={`flex min-h-[46px] w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2 text-start transition-colors active:scale-[0.99] ${
                        checked
                          ? 'border-green-600 bg-emerald-50/70'
                          : 'border-gray-200 bg-white hover:border-gray-300'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                            checked
                              ? 'border-green-600 bg-green-600 text-white'
                              : 'border-gray-300 bg-white'
                          }`}
                        >
                          {checked && (
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </span>
                        <span className="text-xs font-semibold text-[#141A15]">
                          {addonName}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs font-bold text-green-700 tabular-nums">
                        +{formatIqd(addon.price, language)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Optional Kitchen Note (Food & Restaurants) */}
          {isFood && (
            <div>
              <label
                htmlFor="options-kitchen-note"
                className="mb-1.5 block text-xs font-bold text-[#141A15]"
              >
                {copy.kitchenNoteLabel}
              </label>
              <input
                id="options-kitchen-note"
                data-testid="options-kitchen-note-input"
                type="text"
                maxLength={160}
                value={kitchenNote}
                onChange={(e) => setKitchenNote(e.target.value)}
                placeholder={copy.kitchenNotePlaceholder}
                className="min-h-[44px] w-full rounded-xl border border-gray-200 bg-[#FAFBF9] px-3.5 text-xs text-[#141A15] focus:border-green-600 focus:bg-white focus:outline-none"
              />
            </div>
          )}
        </div>

        {/* Sticky Bottom CTA */}
        <div className="border-t border-gray-100 bg-white px-4 py-3.5">
          <button
            type="button"
            data-testid="options-sheet-confirm-btn"
            onClick={(event) => handleConfirm(event.currentTarget)}
            className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-green-600 px-5 text-sm font-extrabold text-white shadow-md transition-transform duration-100 hover:bg-green-700 active:scale-[0.98]"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{copy.addToBasket}</span>
            <span className="text-white/75">·</span>
            <span className="tabular-nums">{formatIqd(unitTotal, language)}</span>
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') {
    return sheetNode;
  }
  return createPortal(sheetNode, document.body);
}
