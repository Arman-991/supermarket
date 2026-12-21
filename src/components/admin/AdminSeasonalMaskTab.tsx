import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Image as ImageIcon,
  Layers,
  Loader2,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  HOLIDAY_DEFAULT_PNG_PATHS,
  SEASONAL_MASK_PRESETS,
  SEASONAL_MASK_PRESET_ORDER,
  isSeasonalMaskDarkSurface,
  type SeasonalMaskConfig,
  type SeasonalMaskParticleType,
  type SeasonalMaskPresetId,
} from '../../config/seasonalMaskPresets';
import {
  saveSeasonalMaskConfigAdmin,
  uploadSeasonalMaskAssetToStorage,
  useSeasonalMask,
  type SeasonalMaskAssetSlot,
} from '../../context/SeasonalMaskContext';
import type { AdminActor } from '../../admin/services/adminFirestoreService';
import type { Language } from '../../types/grocery';
import {
  SeasonalMaskBackdrop,
  SeasonalMaskCardCornerPng,
  SeasonalMaskHeader,
} from '../seasonal/SeasonalMaskOverlay';
import { SeasonalSnowfall } from '../seasonal/SeasonalSnowfall';

interface AdminSeasonalMaskTabProps {
  actor: AdminActor;
  language?: Language;
}

interface AssetSlotMeta {
  key:
    | 'awningPngUrl'
    | 'leftGarlandPngUrl'
    | 'rightGarlandPngUrl'
    | 'cardCornerPngUrl'
    | 'backgroundImageUrl';
  slot: SeasonalMaskAssetSlot;
  titleEn: string;
  titleKu: string;
  hint: string;
  defaultPath: string;
}

const ASSET_SLOTS: AssetSlotMeta[] = [
  {
    key: 'awningPngUrl',
    slot: 'awning',
    titleEn: '1. Top Awning PNG',
    titleKu: 'وێنەی سەرەوەی وەرز (Awning)',
    hint: 'Transparent snow-dusted awning PNG (1200×240px)',
    defaultPath: HOLIDAY_DEFAULT_PNG_PATHS.awningPngUrl,
  },
  {
    key: 'leftGarlandPngUrl',
    slot: 'garland_left',
    titleEn: '2. Left Garland PNG',
    titleKu: 'گەڵای لای چەپ (Left Garland)',
    hint: 'Hanging left corner garland PNG (320×640px)',
    defaultPath: HOLIDAY_DEFAULT_PNG_PATHS.leftGarlandPngUrl,
  },
  {
    key: 'rightGarlandPngUrl',
    slot: 'garland_right',
    titleEn: '3. Right Garland PNG',
    titleKu: 'گەڵای لای ڕاست (Right Garland)',
    hint: 'Hanging right corner garland PNG (320×640px)',
    defaultPath: HOLIDAY_DEFAULT_PNG_PATHS.rightGarlandPngUrl,
  },
  {
    key: 'cardCornerPngUrl',
    slot: 'card_corner',
    titleEn: '4. Card Corner Bow / Flower PNG',
    titleKu: 'فیۆنکە / گوڵی سووچی کارت',
    hint: 'Transparent PNG (128×128px) at -top-2.5 -start-2.5',
    defaultPath: HOLIDAY_DEFAULT_PNG_PATHS.cardCornerPngUrl,
  },
  {
    key: 'backgroundImageUrl',
    slot: 'background',
    titleEn: '5. Optional Background Image',
    titleKu: 'وێنەی باکگراوند (ئارەزوومەندانە)',
    hint: 'Optional subtle texture image blended beneath wash',
    defaultPath: '',
  },
];

const QUICK_BG_SWATCHES = [
  {
    label: 'Holiday Emerald',
    value: 'linear-gradient(180deg, #12543C 0%, #0B3C2A 100%)',
    dot: '#0F4C36',
  },
  {
    label: 'Holiday Crimson',
    value: 'linear-gradient(180deg, #7A181F 0%, #520E14 100%)',
    dot: '#7A181F',
  },
  {
    label: 'Spring Newroz',
    value: 'linear-gradient(180deg, #88B84E 0%, #DCE8CE 45%, #FAF5E4 100%)',
    dot: '#88B84E',
  },
  {
    label: 'Ramadan Gold',
    value: 'linear-gradient(180deg, #0C3B2E 0%, #07261E 100%)',
    dot: '#0C3B2E',
  },
  {
    label: 'Clean Everyday',
    value: '#FAF6EC',
    dot: '#FAF6EC',
  },
] as const;

const PREVIEW_SAMPLE_PRODUCTS = [
  {
    id: 'preview-milk',
    nameKu: 'شیری تازەی مەراعی ١ لیتر',
    nameAr: 'حليب المراعي الطازج 1 لتر',
    nameEn: 'Almarai Fresh Milk 1L',
    priceText: '2,250 د.ع',
    oldPriceText: '2,500 د.ع',
    discount: '-10%',
  },
  {
    id: 'preview-dates',
    nameKu: 'خورمای مەجدوولی نایاب ٥٠٠ گرام',
    nameAr: 'تمر مجدول فاخر 500 غرام',
    nameEn: 'Premium Medjool Dates 500g',
    priceText: '4,500 د.ع',
    oldPriceText: '5,250 د.ع',
    discount: '-14%',
  },
] as const;

function AssetThumbnail({
  src,
  onStatusChange,
}: {
  src: string;
  onStatusChange?: (status: 'loaded' | 'missing') => void;
}) {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'missing'>(() =>
    src.trim() ? 'loading' : 'missing'
  );
  const onStatusRef = useRef(onStatusChange);
  onStatusRef.current = onStatusChange;
  const clean = src.trim();

  useEffect(() => {
    if (!clean) {
      setStatus('missing');
      onStatusRef.current?.('missing');
      return;
    }
    setStatus('loading');
  }, [clean]);

  if (!clean || status === 'missing') {
    return (
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-dashed border-amber-300 bg-amber-50/70 text-amber-500">
        <ImageIcon className="h-5 w-5" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-[repeating-conic-gradient(#f1f5f9_0%_25%,#ffffff_0%_50%)] bg-[length:10px_10px] p-1">
      <img
        src={clean}
        alt=""
        onLoad={() => {
          setStatus('loaded');
          onStatusRef.current?.('loaded');
        }}
        onError={() => {
          setStatus('missing');
          onStatusRef.current?.('missing');
        }}
        className="h-full w-full object-contain"
      />
    </div>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
  testId,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  testId: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
      <div className="min-w-0">
        <p className="text-xs font-extrabold text-slate-900 sm:text-sm">{label}</p>
        <p className="text-[11px] text-slate-500">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        data-testid={testId}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
          checked ? 'bg-[#156A47]' : 'bg-slate-300'
        }`}
      >
        <span
          className={`inline-block h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform ${
            checked
              ? 'translate-x-5.5 rtl:-translate-x-5.5'
              : 'translate-x-1 rtl:-translate-x-1'
          }`}
        />
      </button>
    </div>
  );
}

export default function AdminSeasonalMaskTab({
  actor,
  language = 'ku',
}: AdminSeasonalMaskTabProps) {
  const { mask: liveMask } = useSeasonalMask();
  const [draft, setDraft] = useState<SeasonalMaskConfig>(() => ({
    ...liveMask,
    bannerTitle: { ...liveMask.bannerTitle },
    bannerSubtitle: { ...liveMask.bannerSubtitle },
  }));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingSlot, setUploadingSlot] =
    useState<SeasonalMaskAssetSlot | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [previewLang, setPreviewLang] = useState<Language>(language);
  const [assetStatuses, setAssetStatuses] = useState<
    Record<string, 'loaded' | 'missing'>
  >({});
  const fileInputsRef = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    if (!dirty) {
      setDraft({
        ...liveMask,
        bannerTitle: { ...liveMask.bannerTitle },
        bannerSubtitle: { ...liveMask.bannerSubtitle },
      });
    }
  }, [liveMask, dirty]);

  const previewIsDark = useMemo(() => isSeasonalMaskDarkSurface(draft), [draft]);
  const previewIsActive = draft.enabled && draft.presetId !== 'everyday_off';
  const previewDir = previewLang === 'en' ? 'ltr' : 'rtl';

  const solidBgHex = useMemo(() => {
    const match = draft.backgroundColor.match(/#[0-9a-fA-F]{6}/);
    return match ? match[0] : '#0F4C36';
  }, [draft.backgroundColor]);

  const updateDraft = (patch: Partial<SeasonalMaskConfig>) => {
    setDirty(true);
    setStatusMessage(null);
    setDraft((prev) => ({
      ...prev,
      ...patch,
    }));
  };

  const handleSelectPreset = (presetId: SeasonalMaskPresetId) => {
    const base = SEASONAL_MASK_PRESETS[presetId].config;
    setDirty(true);
    setStatusMessage(null);
    setDraft({
      ...base,
      bannerTitle: { ...base.bannerTitle },
      bannerSubtitle: { ...base.bannerSubtitle },
    });
  };

  const handleResetPreset = () => {
    const base = SEASONAL_MASK_PRESETS[draft.presetId].config;
    setDirty(true);
    setStatusMessage(null);
    setDraft({
      ...base,
      bannerTitle: { ...base.bannerTitle },
      bannerSubtitle: { ...base.bannerSubtitle },
    });
  };

  const handleUploadAsset = async (file: File, meta: AssetSlotMeta) => {
    setUploadingSlot(meta.slot);
    setUploadProgress(0);
    setStatusMessage(null);
    try {
      const url = await uploadSeasonalMaskAssetToStorage(
        file,
        meta.slot,
        (pct) => setUploadProgress(pct)
      );
      updateDraft({ [meta.key]: url } as Partial<SeasonalMaskConfig>);
      setStatusMessage({
        type: 'success',
        text: `${meta.titleEn} uploaded. Click "Publish Mask Live" to update shoppers.`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Upload failed. Paste a direct PNG/WebP URL instead.',
      });
    } finally {
      setUploadingSlot(null);
      setUploadProgress(0);
    }
  };

  const handlePublishLive = async () => {
    setSaving(true);
    setStatusMessage(null);
    try {
      const saved = await saveSeasonalMaskConfigAdmin(actor, draft);
      setDraft({
        ...saved,
        bannerTitle: { ...saved.bannerTitle },
        bannerSubtitle: { ...saved.bannerSubtitle },
      });
      setDirty(false);
      setStatusMessage({
        type: 'success',
        text: 'Seasonal Mask published live to Firestore (settings/seasonalMask).',
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Failed to publish seasonal mask. Check owner permissions.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div data-testid="admin-seasonal-mask-tab" className="space-y-5 pb-10">
      {/* Top Header & Publish CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-[#156A47]">
            <Layers className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-base font-extrabold text-slate-900 sm:text-lg">
              Seasonal Mask • ڕازاندنەوەی وەرز
            </h2>
            <p className="text-xs text-slate-500">
              Non-invasive Holiday Feast mask for Supermarket only — real PNG artwork, zero cartoon SVGs, zero impact on Main Hub or Dark Restaurants.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleResetPreset}
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset Preset</span>
          </button>

          <button
            type="button"
            data-testid="publish-seasonal-mask-btn"
            disabled={saving}
            onClick={() => void handlePublishLive()}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl bg-[#156A47] px-4 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-[#0F5337] disabled:opacity-60 sm:text-sm"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Publish Mask Live • بڵاوکردنەوە</span>
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold ${
            statusMessage.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* 1. Master ON/OFF + 6 One-Tap Presets */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-extrabold tracking-wide text-slate-500 uppercase">
            1. Master Switch & One-Tap Presets • هەڵبژاردنی وەرز
          </p>
          <button
            type="button"
            role="switch"
            aria-checked={draft.enabled}
            data-testid="toggle-seasonal-mask-enabled"
            onClick={() =>
              updateDraft({
                enabled: !draft.enabled,
                presetId:
                  !draft.enabled && draft.presetId === 'everyday_off'
                    ? 'christmas_holiday_feast'
                    : draft.presetId,
              })
            }
            className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-extrabold transition-colors ${
              draft.enabled
                ? 'border-[#156A47] bg-[#156A47] text-white'
                : 'border-slate-300 bg-slate-100 text-slate-600'
            }`}
          >
            <span>{draft.enabled ? 'MASK ON • کارایە' : 'MASK OFF • کوژاوەتەوە'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {SEASONAL_MASK_PRESET_ORDER.map((presetId) => {
            const meta = SEASONAL_MASK_PRESETS[presetId];
            const isSelected = draft.presetId === presetId;
            return (
              <button
                key={presetId}
                type="button"
                data-testid={`seasonal-mask-preset-${presetId}`}
                onClick={() => handleSelectPreset(presetId)}
                className={`flex cursor-pointer flex-col items-start gap-1.5 rounded-xl border p-2.5 text-start transition-all ${
                  isSelected
                    ? 'border-[#156A47] bg-emerald-50/75 ring-2 ring-[#156A47]/20'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span
                    className="h-5 w-5 rounded-full border border-black/15 shadow-xs"
                    style={{ background: meta.swatch }}
                  />
                  {isSelected && (
                    <span className="rounded-full bg-[#156A47] px-1.5 py-0.5 text-[9px] font-black text-white">
                      ACTIVE
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-extrabold text-slate-900">
                    {meta.labelEn}
                  </p>
                  <p className="truncate text-[10.5px] font-semibold text-slate-500">
                    {meta.labelKu}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 2-Column Workspace: Controls (Left) + Live Mini Mobile Preview (Right) */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-5 xl:col-span-7">
          {/* 2. 4 Dedicated PNG Layer Upload Slots (+ Optional BG) */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-xs font-extrabold tracking-wide text-slate-500 uppercase">
              2. Transparent PNG Layer Assets • بارکردنی وێنە PNG ـەکان
            </p>
            <p className="text-[11px] text-slate-500">
              Upload transparent PNG/WebP files to Firebase Storage (`branding/mask/...`) or paste any URL. Missing files hide cleanly — zero cartoon SVGs.
            </p>

            <div className="space-y-2.5">
              {ASSET_SLOTS.map((meta) => {
                const currentValue = draft[meta.key] || '';
                const isUploading = uploadingSlot === meta.slot;
                const isLoaded = Boolean(
                  currentValue.trim() && assetStatuses[meta.key] === 'loaded'
                );

                return (
                  <div
                    key={meta.key}
                    className="flex flex-col gap-2 rounded-xl border border-slate-200/90 bg-slate-50/50 p-3 sm:flex-row sm:items-center"
                  >
                    <AssetThumbnail
                      src={currentValue}
                      onStatusChange={(nextStatus) =>
                        setAssetStatuses((prev) =>
                          prev[meta.key] === nextStatus
                            ? prev
                            : { ...prev, [meta.key]: nextStatus }
                        )
                      }
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-xs font-extrabold text-slate-900">
                            {meta.titleEn}{' '}
                            <span className="font-semibold text-slate-500">
                              • {meta.titleKu}
                            </span>
                          </p>
                          <span
                            data-testid={`mask-asset-status-${meta.slot}`}
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-extrabold leading-none ${
                              isLoaded
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {isLoaded ? 'PNG Loaded ✓' : 'Upload PNG'}
                          </span>
                        </div>
                        <span className="text-[10.5px] text-slate-500">
                          {meta.hint}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          type="text"
                          value={currentValue}
                          onChange={(e) =>
                            updateDraft({
                              [meta.key]: e.target.value,
                            } as Partial<SeasonalMaskConfig>)
                          }
                          placeholder={meta.defaultPath || 'https://...'}
                          className="h-9 min-w-[150px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-[11px] text-slate-800 focus:border-[#156A47] focus:outline-none"
                        />

                        <input
                          ref={(el) => {
                            fileInputsRef.current[meta.key] = el;
                          }}
                          type="file"
                          accept="image/png,image/webp,image/jpeg"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadAsset(f, meta);
                            e.target.value = '';
                          }}
                        />

                        <button
                          type="button"
                          disabled={isUploading}
                          onClick={() => fileInputsRef.current[meta.key]?.click()}
                          className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg bg-[#156A47] px-2.5 text-[11px] font-bold text-white hover:bg-[#0F5337] disabled:opacity-60"
                        >
                          {isUploading ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              <span>{uploadProgress}%</span>
                            </>
                          ) : (
                            <>
                              <Upload className="h-3.5 w-3.5" />
                              <span>Upload</span>
                            </>
                          )}
                        </button>

                        {meta.defaultPath && currentValue !== meta.defaultPath && (
                          <button
                            type="button"
                            onClick={() =>
                              updateDraft({
                                [meta.key]: meta.defaultPath,
                              } as Partial<SeasonalMaskConfig>)
                            }
                            aria-label={`Reset ${meta.titleEn}`}
                            title="Reset to default Holiday PNG"
                            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                        )}

                        {currentValue && (
                          <button
                            type="button"
                            onClick={() =>
                              updateDraft({
                                [meta.key]: '',
                              } as Partial<SeasonalMaskConfig>)
                            }
                            aria-label={`Clear ${meta.titleEn}`}
                            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. Colors, Plaque & Sticker Pickers + Toggles */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center gap-2">
              <Palette className="h-4 w-4 text-[#156A47]" aria-hidden="true" />
              <p className="text-xs font-extrabold tracking-wide text-slate-500 uppercase">
                3. Palette & Layer Toggles • ڕەنگ و کۆنترۆڵەکان
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {QUICK_BG_SWATCHES.map((sw) => (
                <button
                  key={sw.label}
                  type="button"
                  onClick={() => updateDraft({ backgroundColor: sw.value })}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                >
                  <span
                    className="h-3.5 w-3.5 rounded-full border border-black/15"
                    style={{ background: sw.dot }}
                  />
                  <span>{sw.label}</span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="flex items-center gap-2 sm:col-span-6">
                <input
                  type="color"
                  value={solidBgHex}
                  aria-label="Pick backdrop color"
                  onChange={(e) =>
                    updateDraft({ backgroundColor: e.target.value })
                  }
                  className="h-10 w-11 shrink-0 cursor-pointer rounded-lg border border-slate-200 bg-white p-1"
                />
                <input
                  type="text"
                  value={draft.backgroundColor}
                  onChange={(e) =>
                    updateDraft({ backgroundColor: e.target.value })
                  }
                  placeholder="linear-gradient(180deg, #12543C 0%, #0B3C2A 100%)"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 font-mono text-[11px] text-slate-800 focus:border-[#156A47] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2 sm:col-span-3">
                <input
                  type="color"
                  value={draft.plaqueBgColor || '#7A181F'}
                  aria-label="Pick banner plaque color"
                  onChange={(e) =>
                    updateDraft({ plaqueBgColor: e.target.value })
                  }
                  className="h-10 w-10 shrink-0 cursor-pointer rounded-lg border border-slate-200 bg-white p-1"
                />
                <div className="min-w-0">
                  <p className="text-[10px] font-extrabold text-slate-700">Plaque</p>
                  <p className="font-mono text-[10px] text-slate-500">
                    {draft.plaqueBgColor}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 sm:col-span-3">
                <input
                  type="color"
                  value={draft.priceStickerBgColor || '#F3D179'}
                  aria-label="Pick price sticker color"
                  onChange={(e) =>
                    updateDraft({ priceStickerBgColor: e.target.value })
                  }
                  className="h-10 w-10 shrink-0 cursor-pointer rounded-lg border border-slate-200 bg-white p-1"
                />
                <div className="min-w-0">
                  <p className="text-[10px] font-extrabold text-slate-700">Sticker</p>
                  <p className="font-mono text-[10px] text-slate-500">
                    {draft.priceStickerBgColor}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <ToggleRow
                label="Show Awning PNG"
                description="Full-width snow-dusted awning at top edge"
                checked={draft.showAwning}
                onChange={(v) => updateDraft({ showAwning: v })}
                testId="toggle-mask-awning"
              />
              <ToggleRow
                label="Show Side Garlands"
                description="Left & right hanging pine garlands below awning"
                checked={draft.showSideGarlands}
                onChange={(v) => updateDraft({ showSideGarlands: v })}
                testId="toggle-mask-garlands"
              />
              <ToggleRow
                label="Show Card Corner PNG"
                description="Red bow / flower PNG at -top-2.5 -start-2.5"
                checked={draft.showCardCorners}
                onChange={(v) => updateDraft({ showCardCorners: v })}
                testId="toggle-mask-card-corners"
              />
              <ToggleRow
                label="Show Falling Snow / Petals"
                description="Lightweight GPU snow (auto-off on reduced motion)"
                checked={draft.showParticles}
                onChange={(v) => updateDraft({ showParticles: v })}
                testId="toggle-mask-particles"
              />
            </div>

            {/* Particle Style */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2">
              <span className="text-xs font-extrabold text-slate-800">
                Particle Style
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'snow', label: 'Snow' },
                    { id: 'petals', label: 'Petals' },
                    { id: 'gold_dots', label: 'Gold Bokeh' },
                    { id: 'none', label: 'None' },
                  ] as Array<{ id: SeasonalMaskParticleType; label: string }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => updateDraft({ particleType: item.id })}
                    className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      draft.particleType === item.id
                        ? 'border-[#156A47] bg-[#156A47] text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 4. Localized Banner Plaque Title & Subtitle */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-xs font-extrabold tracking-wide text-slate-500 uppercase">
              4. Localized Banner Plaque Copy (ku / ar / en)
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {(['ku', 'ar', 'en'] as Language[]).map((lng) => (
                <div key={lng} className="space-y-2 rounded-xl border border-slate-100 bg-slate-50/60 p-2.5">
                  <p className="text-[11px] font-extrabold text-slate-700 uppercase">
                    {lng === 'ku' ? 'Kurdish (ku)' : lng === 'ar' ? 'Arabic (ar)' : 'English (en)'}
                  </p>
                  <input
                    type="text"
                    dir={lng === 'en' ? 'ltr' : 'rtl'}
                    value={draft.bannerTitle[lng]}
                    onChange={(e) =>
                      updateDraft({
                        bannerTitle: {
                          ...draft.bannerTitle,
                          [lng]: e.target.value,
                        },
                      })
                    }
                    placeholder="SUPPERMART • HOLIDAY FEAST"
                    className="h-8.5 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold text-slate-900 focus:border-[#156A47] focus:outline-none"
                  />
                  <input
                    type="text"
                    dir={lng === 'en' ? 'ltr' : 'rtl'}
                    value={draft.bannerSubtitle[lng]}
                    onChange={(e) =>
                      updateDraft({
                        bannerSubtitle: {
                          ...draft.bannerSubtitle,
                          [lng]: e.target.value,
                        },
                      })
                    }
                    placeholder="جەژنی لەدایکبوون و سەری ساڵ • هەولێر"
                    className="h-8.5 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700 focus:border-[#156A47] focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Sticky Live Mobile Preview */}
        <div className="xl:col-span-5">
          <div className="sticky top-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Eye className="h-4 w-4 text-[#156A47]" aria-hidden="true" />
                <p className="text-xs font-extrabold text-slate-900">
                  Live Mobile Preview • پێشبینینی ڕاستەوخۆ
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 text-[10px] font-bold">
                {(['ku', 'ar', 'en'] as Language[]).map((lng) => (
                  <button
                    key={lng}
                    type="button"
                    onClick={() => setPreviewLang(lng)}
                    className={`cursor-pointer rounded-md px-2 py-0.5 uppercase ${
                      previewLang === lng
                        ? 'bg-white text-[#156A47] shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    {lng}
                  </button>
                ))}
              </div>
            </div>

            <div
              dir={previewDir}
              data-testid="seasonal-mask-mini-preview"
              className="relative mx-auto w-full max-w-[340px] overflow-hidden rounded-[26px] border-4 border-slate-900 bg-[#FAF6EC] shadow-lg"
            >
              <SeasonalMaskBackdrop mask={draft} contained />

              <SeasonalSnowfall
                enabled={previewIsActive}
                showParticles={draft.showParticles}
                particleType={draft.particleType}
                contained
              />

              <div className="relative z-20 flex flex-col pb-4">
                <SeasonalMaskHeader
                  mask={draft}
                  language={previewLang}
                  contained
                />

                {/* Compact Search & Category Strip */}
                <div className="px-3 pt-2">
                  <div className="h-7 w-full rounded-full border border-white/60 bg-white/95 px-3 text-[10px] leading-7 text-slate-400 shadow-xs">
                    {previewLang === 'en'
                      ? 'Search milk, bread, rice...'
                      : previewLang === 'ar'
                        ? 'ابحث عن حليب، خبز، أرز...'
                        : 'گەڕان بۆ شیر، نان، برنج...'}
                  </div>
                </div>

                {/* 2 Sample Holiday Feast Product Cards */}
                <div className="mt-3 grid grid-cols-2 gap-2.5 px-3">
                  {PREVIEW_SAMPLE_PRODUCTS.map((item) => (
                    <div
                      key={item.id}
                      className={
                        previewIsActive
                          ? 'relative flex flex-col overflow-visible rounded-[18px] bg-white p-1.5 shadow-[0_8px_18px_rgba(0,0,0,0.22)]'
                          : 'relative flex flex-col overflow-visible rounded-[16px] border border-[#EAE2D2]/90 bg-white p-1.5 shadow-sm'
                      }
                    >
                      <SeasonalMaskCardCornerPng
                        src={draft.cardCornerPngUrl}
                        enabled={previewIsActive}
                        showCardCorners={draft.showCardCorners}
                        compact
                      />

                      <div
                        className={`relative aspect-[4/3.6] w-full overflow-hidden rounded-[12px] ${
                          previewIsActive ? 'bg-[#F7EEDB]' : 'bg-[#F8FAF8]'
                        }`}
                      >
                        <span className="absolute top-1.5 end-1.5 z-10 rounded-full bg-[#C81E3A] px-1.5 py-0.5 text-[8px] font-black text-white">
                          {item.discount}
                        </span>
                        <div className="flex h-full w-full items-center justify-center text-[9.5px] font-bold text-stone-400">
                          PRODUCT
                        </div>
                        {previewIsActive && (
                          <span
                            dir="ltr"
                            style={{
                              backgroundColor:
                                draft.priceStickerBgColor || '#F3D179',
                            }}
                            className="absolute bottom-1.5 end-1.5 z-10 -rotate-2 rounded border border-[#DFB958] px-1.5 py-0.5 text-[9px] font-black text-[#1C1C1C] shadow-xs tabular-nums"
                          >
                            {item.priceText}
                          </span>
                        )}
                      </div>

                      <div className="mt-1.5 px-0.5">
                        <p
                          className={`line-clamp-1 text-[10px] font-bold text-[#1C1C1C] ${
                            previewIsActive ? 'text-center' : ''
                          }`}
                        >
                          {previewLang === 'en'
                            ? item.nameEn
                            : previewLang === 'ar'
                              ? item.nameAr
                              : item.nameKu}
                        </p>
                        {previewIsActive ? (
                          <div className="mt-1.5 flex h-6.5 w-full items-center justify-center gap-0.5 rounded-full bg-[#156A47] text-[9.5px] font-extrabold text-white">
                            <Plus className="h-3 w-3" aria-hidden="true" />
                            <span>
                              {previewLang === 'en'
                                ? 'Add'
                                : previewLang === 'ar'
                                  ? 'إضافة'
                                  : 'زیادکردن'}
                            </span>
                          </div>
                        ) : (
                          <div className="mt-1 flex items-end justify-between gap-1">
                            <p className="text-[11px] font-black leading-none text-[#C81E3A] tabular-nums">
                              {item.priceText}
                            </p>
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0B875B] text-white">
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
              <span>
                Status:{' '}
                <strong className="text-slate-900">
                  {previewIsActive ? `Active (${draft.presetId})` : 'Off (Everyday)'}
                </strong>
              </span>
              <span>
                Text:{' '}
                <strong className="text-slate-900">
                  {previewIsDark ? 'White Headings' : 'Dark Headings'}
                </strong>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
