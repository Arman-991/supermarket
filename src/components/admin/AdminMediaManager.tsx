import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { StoreHubSvg } from '../icons/BrandIcons';
import { APP_CONFIG } from '../../config/appConfig';
import {
  ALL_19_CATEGORIES,
  DEFAULT_HERO_BANNERS,
} from '../../data/categories';
import type {
  AppSplashConfig,
  Banner,
  BrandingSettings,
  Category,
  Language,
} from '../../types/grocery';
import { compressMediaToWebpDataUrl } from '../../utils/imageCompress';
import { mergeBrandingSettings } from '../../utils/storefrontCatalogLogic';
import {
  DEFAULT_SPLASH_VIDEO_PATH,
  resolveSplashPlaybackUrl,
} from '../../utils/storeConfigEngine';
import {
  fetchAppSplashConfig,
  readCachedAppSplashConfig,
  saveAppSplashConfigAdmin,
  uploadSplashVideoToStorage,
} from '../../services/storeConfigService';
import {
  deleteBannerAdmin,
  reorderBannersAdmin,
  saveBannerAdmin,
  saveBrandingSettingsAdmin,
  saveCategoryAdmin,
  type AdminActor,
} from '../../admin/services/adminFirestoreService';

interface AdminMediaManagerProps {
  language: Language;
  actor: AdminActor;
  branding: BrandingSettings;
  banners: Banner[];
  categories: Category[];
  onRefresh: () => Promise<void>;
}

const COPY: Record<
  Language,
  {
    pageTitle: string;
    pageSubtitle: string;
    brandingSection: string;
    brandingDesc: string;
    logoTextLabel: string;
    logoIconLabel: string;
    splashVideoLabel: string;
    installVideoLabel: string;
    uploadPhoto: string;
    resetDefaults: string;
    saveBranding: string;
    bannersSection: string;
    bannersDesc: string;
    addBanner: string;
    titleKu: string;
    titleAr: string;
    titleEn: string;
    linkCategory: string;
    uploadBanner168: string;
    saveBanner: string;
    deleteBanner: string;
    categoriesSection: string;
    categoriesDesc: string;
    changePhoto: string;
    saveCategory: string;
    active: string;
    hidden: string;
    saving: string;
    savedOk: string;
    urlPlaceholder: string;
    allDealsLink: string;
  }
> = {
  ku: {
    pageTitle: 'بەڕێوەبردنی وێنە و میدیا',
    pageSubtitle: 'هەموو لۆگۆکان، ڤیدیۆی دەستپێک، پانێڵە سەرەکییەکان، و هەر ١٩ وێنەی بەشەکان ڕاستەوخۆ لێرە بگۆڕە.',
    brandingSection: '١. لۆگۆکان و ڤیدیۆکان',
    brandingDesc: 'وێنەی WebP باربکە یان بەستەری ڤیدیۆ بنووسە. لە هەموو شاشەکان یەکسەر نوێ دەبێتەوە.',
    logoTextLabel: 'لۆگۆی نووسراوی سەرەوە (Header Wordmark)',
    logoIconLabel: 'ئایکۆنی ئەپ و نەخشە (App Icon)',
    splashVideoLabel: 'بەستەری ڤیدیۆی سەرەتای ئەپ (Splash Video URL)',
    installVideoLabel: 'بەستەری ڤیدیۆی فێرکاری دامەزراندن (Install Guide URL)',
    uploadPhoto: 'بارکردنی وێنە',
    resetDefaults: 'گەڕاندنەوە بۆ بنەڕەت',
    saveBranding: 'پاشەکەوتکردنی براندینگ',
    bannersSection: '٢. پانێڵە سەرەکییەکان (١٦:٨)',
    bannersDesc: 'زیادکردن، ڕیزبەندی و بارکردنی وێنەی پانێڵەکان بۆ پەڕەی سەرەکی.',
    addBanner: 'پانێڵی نوێ',
    titleKu: 'ناونیشان (کوردی)',
    titleAr: 'ناونیشان (عەرەبی)',
    titleEn: 'ناونیشان (ئینگلیزی)',
    linkCategory: 'بەستنەوە بە بەشێک',
    uploadBanner168: 'بارکردنی وێنەی پانێڵ (١٦:٨)',
    saveBanner: 'پاشەکەوت',
    deleteBanner: 'سڕینەوە',
    categoriesSection: '٣. وێنە و ناوی هەر ١٩ بەشەکە',
    categoriesDesc: 'بە یەک کرتە وێنەی هەر بەشێک بە کوالیتی WebP بگۆڕە و ناوی کوردی/عەرەبی/ئینگلیزی ڕێکبخە.',
    changePhoto: 'گۆڕینی وێنە',
    saveCategory: 'پاشەکەوت',
    active: 'چالاک',
    hidden: 'شاراوە',
    saving: 'پاشەکەوتکردن…',
    savedOk: 'بە سەرکەوتوویی پاشەکەوت کرا!',
    urlPlaceholder: 'بەستەری وێنە یان /assets/...',
    allDealsLink: 'هەموو داشکاندنەکان (Deals)',
  },
  ar: {
    pageTitle: 'إدارة الصور والوسائط',
    pageSubtitle: 'حدّث الشعارات وفيديو البداية واللافتات الرئيسية وجميع صور الأقسام الـ 19 مباشرة دون تعديل الكود.',
    brandingSection: '١. الشعارات والفيديوهات',
    brandingDesc: 'ارفع صور WebP مضغوطة أو الصق رابط الفيديو للتحديث الفوري في التطبيق.',
    logoTextLabel: 'شعار النص العلوي (Header Wordmark)',
    logoIconLabel: 'أيقونة التطبيق والخريطة (App Icon)',
    splashVideoLabel: 'رابط فيديو شاشة البداية (Splash Video)',
    installVideoLabel: 'رابط فيديو شرح التثبيت (Install Guide)',
    uploadPhoto: 'رفع صورة',
    resetDefaults: 'استعادة الافتراضي',
    saveBranding: 'حفظ العلامة التجارية',
    bannersSection: '٢. لافتات العرض الرئيسية (١٦:٨)',
    bannersDesc: 'أضف ورتّب وارفع صور اللافتات الترويجية للشاشة الرئيسية.',
    addBanner: 'إضافة لافتة',
    titleKu: 'العنوان (كردي)',
    titleAr: 'العنوان (عربي)',
    titleEn: 'العنوان (إنجليزي)',
    linkCategory: 'القسم المرتبط',
    uploadBanner168: 'رفع صورة ١٦:٨',
    saveBanner: 'حفظ',
    deleteBanner: 'حذف',
    categoriesSection: '٣. صور وأسماء الأقسام الـ ١٩',
    categoriesDesc: 'غيّر صورة أي قسم بضغطة واحدة (ضغط تلقائي WebP) مع تعديل الأسماء وإظهار/إخفاء القسم.',
    changePhoto: 'تغيير الصورة',
    saveCategory: 'حفظ',
    active: 'ظاهر',
    hidden: 'مخفي',
    saving: 'جاري الحفظ…',
    savedOk: 'تم الحفظ بنجاح!',
    urlPlaceholder: 'رابط الصورة أو /assets/...',
    allDealsLink: 'جميع العروض (Deals)',
  },
  en: {
    pageTitle: 'Photos & Media Manager',
    pageSubtitle: 'Upload or replace logos, splash/install videos, hero slideshow banners, and all 19 category illustrations live.',
    brandingSection: '1. Logos & Videos',
    brandingDesc: 'Upload compressed WebP logos or paste video URLs. Changes propagate immediately to the storefront.',
    logoTextLabel: 'Top Header Text Logo',
    logoIconLabel: 'App Icon & Map Pin Logo',
    splashVideoLabel: 'Splash Screen Video URL',
    installVideoLabel: 'Install Guide Video URL (YouTube / MP4)',
    uploadPhoto: 'Upload Photo',
    resetDefaults: 'Reset to Default',
    saveBranding: 'Save Branding',
    bannersSection: '2. Hero Slideshow Banners (16:8)',
    bannersDesc: 'Add, reorder, toggle, or upload 16:8 WebP promotional banners for the main storefront slideshow.',
    addBanner: 'Add Banner Slide',
    titleKu: 'Title (Kurdish)',
    titleAr: 'Title (Arabic)',
    titleEn: 'Title (English)',
    linkCategory: 'Link to Category',
    uploadBanner168: 'Upload 16:8 Photo',
    saveBanner: 'Save Slide',
    deleteBanner: 'Delete',
    categoriesSection: '3. All 19 Category Photos & Names',
    categoriesDesc: 'Click Change Photo to auto-compress a 256×256 WebP illustration, or edit trilingual names inline.',
    changePhoto: 'Change Photo',
    saveCategory: 'Save',
    active: 'Active',
    hidden: 'Hidden',
    saving: 'Saving…',
    savedOk: 'Saved successfully!',
    urlPlaceholder: 'https://... or /categories/...',
    allDealsLink: 'All Flash Deals',
  },
};

function mergeCategoriesForMediaEditor(liveCategories: Category[]): Category[] {
  const byId = new Map<string, Category>();
  for (const cat of liveCategories) {
    byId.set(cat.id, cat);
  }
  return ALL_19_CATEGORIES.map((canon) => {
    const direct = byId.get(canon.id);
    if (direct) {
      return {
        ...canon,
        ...direct,
        imageUrl: direct.imageUrl?.trim() || canon.imageUrl,
        icon: direct.icon?.trim() || canon.icon,
        bgColor: direct.bgColor?.trim() || canon.bgColor,
        subcategories:
          direct.subcategories && direct.subcategories.length > 0
            ? direct.subcategories
            : canon.subcategories,
      };
    }
    return { ...canon };
  });
}

export function AdminMediaManager({
  language,
  actor,
  branding,
  banners,
  categories,
  onRefresh,
}: AdminMediaManagerProps) {
  const copy = COPY[language] ?? COPY.en;

  // Section 0: Dedicated Splash Screen Video Manager (`settings/appConfig`)
  const [splashDraft, setSplashDraft] = useState<AppSplashConfig>(() =>
    readCachedAppSplashConfig()
  );
  const [savingSplash, setSavingSplash] = useState(false);
  const [uploadingSplash, setUploadingSplash] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const splashFileRef = useRef<HTMLInputElement | null>(null);

  // Section 1: Branding state
  const [brandingDraft, setBrandingDraft] = useState<BrandingSettings>(() =>
    mergeBrandingSettings(branding)
  );
  const [savingBranding, setSavingBranding] = useState(false);

  // Section 2: Banners state
  const initialBannerList = useMemo(
    () => (banners.length > 0 ? banners : DEFAULT_HERO_BANNERS),
    [banners]
  );
  const [bannerDrafts, setBannerDrafts] = useState<Banner[]>(initialBannerList);
  const [busyBannerId, setBusyBannerId] = useState<string | null>(null);

  // Section 3: 19 Categories state
  const [categoryDrafts, setCategoryDrafts] = useState<Category[]>(() =>
    mergeCategoriesForMediaEditor(categories)
  );
  const [busyCategoryId, setBusyCategoryId] = useState<string | null>(null);

  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const logoTextFileRef = useRef<HTMLInputElement | null>(null);
  const logoIconFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    void fetchAppSplashConfig().then((cfg) => {
      if (active) setSplashDraft(cfg);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setBrandingDraft(mergeBrandingSettings(branding));
  }, [branding]);

  useEffect(() => {
    setBannerDrafts(banners.length > 0 ? banners : DEFAULT_HERO_BANNERS);
  }, [banners]);

  useEffect(() => {
    setCategoryDrafts(mergeCategoriesForMediaEditor(categories));
  }, [categories]);

  const showToast = (msg: string) => {
    setErrorMsg(null);
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  // --- Section 0 Handlers (Splash Screen Video) ---
  const handleUploadSplashVideoFile = async (file: File | null) => {
    if (!file) return;
    if (file.size > 40 * 1024 * 1024) {
      setErrorMsg(
        language === 'ku'
          ? 'قەبارەی ڤیدیۆ دەبێت کەمتر بێت لە ٤٠ مێگابایت.'
          : language === 'ar'
            ? 'يجب أن يكون حجم الفيديو أقل من ٤٠ ميغابايت.'
            : 'Video file must be smaller than 40 MB.'
      );
      return;
    }
    setUploadingSplash(true);
    setUploadProgress(5);
    setErrorMsg(null);
    try {
      const downloadUrl = await uploadSplashVideoToStorage(file, (pct) => {
        setUploadProgress(pct);
      });
      const saved = await saveAppSplashConfigAdmin(actor, {
        ...splashDraft,
        splashVideoUrl: downloadUrl,
      });
      setSplashDraft(saved);
      setBrandingDraft((prev) => ({ ...prev, splashVideoUrl: downloadUrl }));
      showToast(copy.savedOk);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Storage upload failed. Paste a direct .mp4 URL below instead.'
      );
    } finally {
      setUploadingSplash(false);
      setUploadProgress(0);
    }
  };

  const handleSaveSplashConfig = async () => {
    setSavingSplash(true);
    setErrorMsg(null);
    try {
      const saved = await saveAppSplashConfigAdmin(actor, splashDraft);
      setSplashDraft(saved);
      setBrandingDraft((prev) => ({
        ...prev,
        splashVideoUrl: saved.splashVideoUrl,
      }));
      showToast(copy.savedOk);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to save splash video settings'
      );
    } finally {
      setSavingSplash(false);
    }
  };

  const handleResetSplashToDefault = async () => {
    setSavingSplash(true);
    setErrorMsg(null);
    try {
      const saved = await saveAppSplashConfigAdmin(actor, {
        splashVideoUrl: DEFAULT_SPLASH_VIDEO_PATH,
        splashEnabled: true,
        splashMaxDurationSec: 12,
      });
      setSplashDraft(saved);
      setBrandingDraft((prev) => ({
        ...prev,
        splashVideoUrl: DEFAULT_SPLASH_VIDEO_PATH,
      }));
      showToast(copy.savedOk);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to reset splash video'
      );
    } finally {
      setSavingSplash(false);
    }
  };

  // --- Section 1 Handlers ---
  const handleUploadBrandingImage = async (
    field: 'logoTextUrl' | 'logoIconUrl',
    file: File | null
  ) => {
    if (!file) return;
    setErrorMsg(null);
    try {
      const { dataUrl } = await compressMediaToWebpDataUrl(file, {
        maxWidth: field === 'logoTextUrl' ? 600 : 512,
        maxHeight: field === 'logoTextUrl' ? 240 : 512,
        maxBytes: 42_000,
        preserveTransparency: true,
      });
      setBrandingDraft((prev) => ({ ...prev, [field]: dataUrl }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Image upload failed');
    }
  };

  const handleSaveBranding = async () => {
    setSavingBranding(true);
    setErrorMsg(null);
    try {
      const saved = await saveBrandingSettingsAdmin(actor, brandingDraft);
      setBrandingDraft(saved);
      await onRefresh();
      showToast(copy.savedOk);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save branding');
    } finally {
      setSavingBranding(false);
    }
  };

  const handleResetBrandingDefaults = () => {
    setBrandingDraft({
      logoTextUrl: APP_CONFIG.logoTextUrl,
      logoIconUrl: APP_CONFIG.logoUrl,
      splashVideoUrl: APP_CONFIG.splashVideoUrl,
      installVideoUrl: APP_CONFIG.installVideoUrl,
    });
  };

  // --- Section 2 Handlers ---
  const handleAddBanner = () => {
    const nextOrder = bannerDrafts.length + 1;
    const newSlide: Banner = {
      id: `banner-${Date.now()}`,
      titleKu: 'ئۆفەری نوێی سوپەرمارت',
      titleAr: 'عرض جديد من سوبرمارت',
      titleEn: 'New Suppermart Promo',
      imageUrl: '/banners/banner-deals.png',
      linkCategoryId: 'deals',
      sortOrder: nextOrder,
      isActive: true,
    };
    setBannerDrafts((prev) => [...prev, newSlide]);
  };

  const handleUploadBannerImage = async (bannerId: string, file: File | null) => {
    if (!file) return;
    setBusyBannerId(bannerId);
    setErrorMsg(null);
    try {
      const { dataUrl } = await compressMediaToWebpDataUrl(file, {
        maxWidth: 960,
        maxHeight: 480,
        maxBytes: 48_000,
        cropToRatio: true,
      });
      setBannerDrafts((prev) =>
        prev.map((b) => (b.id === bannerId ? { ...b, imageUrl: dataUrl } : b))
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Banner compression failed');
    } finally {
      setBusyBannerId(null);
    }
  };

  const handleSaveBanner = async (banner: Banner) => {
    setBusyBannerId(banner.id);
    setErrorMsg(null);
    try {
      const isNew = !banners.some((b) => b.id === banner.id);
      await saveBannerAdmin(
        actor,
        {
          ...banner,
          titleKu: banner.titleKu.trim() || banner.titleEn.trim() || 'ئۆفەر',
          titleAr: banner.titleAr.trim() || banner.titleEn.trim() || 'عرض',
          titleEn: banner.titleEn.trim() || banner.titleKu.trim() || 'Offer',
        },
        isNew
      );
      await onRefresh();
      showToast(copy.savedOk);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save banner');
    } finally {
      setBusyBannerId(null);
    }
  };

  const handleMoveBanner = async (idx: number, delta: -1 | 1) => {
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= bannerDrafts.length) return;
    const reordered = [...bannerDrafts];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);
    const normalized = reordered.map((b, i) => ({ ...b, sortOrder: i + 1 }));
    setBannerDrafts(normalized);
    setBusyBannerId(moved.id);
    try {
      await reorderBannersAdmin(actor, normalized);
      await onRefresh();
      showToast(copy.savedOk);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to reorder banners');
    } finally {
      setBusyBannerId(null);
    }
  };

  const handleDeleteBanner = async (banner: Banner) => {
    setBusyBannerId(banner.id);
    setErrorMsg(null);
    try {
      const existsInFirestore = banners.some((b) => b.id === banner.id);
      if (existsInFirestore) {
        await deleteBannerAdmin(actor, banner);
        await onRefresh();
      } else {
        setBannerDrafts((prev) => prev.filter((b) => b.id !== banner.id));
      }
      showToast(copy.savedOk);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete banner');
    } finally {
      setBusyBannerId(null);
    }
  };

  // --- Section 3 Handlers (All 19 Categories) ---
  const handleUploadCategoryPhoto = async (categoryId: string, file: File | null) => {
    if (!file) return;
    setBusyCategoryId(categoryId);
    setErrorMsg(null);
    try {
      const { dataUrl } = await compressMediaToWebpDataUrl(file, {
        maxWidth: 256,
        maxHeight: 256,
        maxBytes: 34_000,
        preserveTransparency: true,
      });
      const current = categoryDrafts.find((c) => c.id === categoryId);
      setCategoryDrafts((prev) =>
        prev.map((c) =>
          c.id === categoryId ? { ...c, imageUrl: dataUrl, icon: dataUrl } : c
        )
      );
      if (current) {
        const isNew = !categories.some((c) => c.id === categoryId);
        await saveCategoryAdmin(
          actor,
          { ...current, imageUrl: dataUrl, icon: dataUrl },
          isNew
        );
        await onRefresh();
        showToast(copy.savedOk);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Category photo upload failed');
    } finally {
      setBusyCategoryId(null);
    }
  };

  const handleSaveCategory = async (cat: Category) => {
    setBusyCategoryId(cat.id);
    setErrorMsg(null);
    try {
      const isNew = !categories.some((c) => c.id === cat.id);
      await saveCategoryAdmin(actor, cat, isNew);
      await onRefresh();
      showToast(copy.savedOk);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save category');
    } finally {
      setBusyCategoryId(null);
    }
  };

  return (
    <div data-testid="admin-media-manager" className="space-y-6 pb-8">
      {/* Header Banner */}
      <div className="rounded-2xl border border-[#DCE5DF] bg-white p-5 shadow-2xs">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#059669]">
            <StoreHubSvg className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-lg font-extrabold text-[#141A15]">
              {copy.pageTitle}
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[#5B665D]">
              {copy.pageSubtitle}
            </p>
          </div>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          data-testid="media-manager-toast"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-700"
        >
          {errorMsg}
        </div>
      )}

      {/* SECTION 0: DEDICATED SPLASH SCREEN VIDEO MANAGER */}
      <section
        data-testid="media-section-splash-video"
        className="space-y-4 rounded-2xl border border-emerald-200 bg-white p-5 shadow-2xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-display text-base font-extrabold text-[#141A15]">
              <Film className="h-4 w-4 text-[#059669]" aria-hidden="true" />
              <span>
                {language === 'ku'
                  ? 'ڤیدیۆی سەرەتای ئەپ (Splash Screen Video)'
                  : language === 'ar'
                    ? 'فيديو شاشة البداية (Splash Screen Video)'
                    : 'Splash Screen Video Manager'}
              </span>
            </h3>
            <p className="mt-0.5 text-xs text-[#5B665D]">
              {language === 'ku'
                ? 'فایلی MP4/WebM باربکە یان بەستەری ڤیدیۆ بنووسە. بە خۆکاری گەڕانەوە بۆ /splash.mp4 لە کاتی هەڵەدا.'
                : language === 'ar'
                  ? 'ارفع ملف MP4/WebM إلى Firebase Storage أو الصق رابط الفيديو المباشر مع رجوع تلقائي إلى /splash.mp4.'
                  : 'Upload a new .mp4 / .webm video to Firebase Storage or paste a direct video URL. Automatically falls back to /splash.mp4.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="splash-reset-default-btn"
              disabled={savingSplash || uploadingSplash}
              onClick={() => void handleResetSplashToDefault()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {language === 'ku'
                  ? 'گەڕاندنەوە بۆ /splash.mp4'
                  : language === 'ar'
                    ? 'استعادة /splash.mp4'
                    : 'Reset to Default /splash.mp4'}
              </span>
            </button>
            <button
              type="button"
              data-testid="splash-save-btn"
              disabled={savingSplash || uploadingSplash}
              onClick={() => void handleSaveSplashConfig()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-extrabold text-white hover:bg-[#047857] disabled:opacity-60"
            >
              {savingSplash ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {savingSplash
                  ? copy.saving
                  : language === 'ku'
                    ? 'پاشەکەوتکردنی ڤیدیۆ'
                    : language === 'ar'
                      ? 'حفظ إعدادات الفيديو'
                      : 'Save Splash Video'}
              </span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Controls */}
          <div className="space-y-3 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <input
                ref={splashFileRef}
                type="file"
                accept="video/mp4,video/webm,.mp4,.webm"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  e.target.value = '';
                  void handleUploadSplashVideoFile(file);
                }}
              />
              <button
                type="button"
                data-testid="splash-upload-file-btn"
                disabled={uploadingSplash}
                onClick={() => splashFileRef.current?.click()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 text-xs font-extrabold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
              >
                {uploadingSplash ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {uploadingSplash
                    ? `${uploadProgress}%`
                    : language === 'ku'
                      ? 'بارکردنی ڤیدیۆ (.mp4 / .webm)'
                      : language === 'ar'
                        ? 'رفع ملف فيديو (.mp4 / .webm)'
                        : 'Upload .mp4 / .webm Video'}
                </span>
              </button>

              <button
                type="button"
                data-testid="splash-toggle-enabled-btn"
                onClick={() =>
                  setSplashDraft((prev) => ({
                    ...prev,
                    splashEnabled: !prev.splashEnabled,
                  }))
                }
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-extrabold transition-colors ${
                  splashDraft.splashEnabled
                    ? 'border-emerald-300 bg-emerald-600 text-white'
                    : 'border-slate-300 bg-slate-200 text-slate-700'
                }`}
              >
                {splashDraft.splashEnabled ? (
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {splashDraft.splashEnabled
                    ? language === 'ku'
                      ? 'ڤیدیۆی سەرەتا: چالاک'
                      : language === 'ar'
                        ? 'فيديو البداية: مفعل'
                        : 'Splash Video: ON'
                    : language === 'ku'
                      ? 'ڤیدیۆی سەرەتا: ناچالاک'
                      : language === 'ar'
                        ? 'فيديو البداية: متوقف'
                        : 'Splash Video: OFF'}
                </span>
              </button>
            </div>

            {uploadingSplash && (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-bold text-emerald-800">
                  <span>Uploading to Firebase Storage…</span>
                  <span className="tabular-nums">{uploadProgress}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-emerald-100">
                  <div
                    className="h-full rounded-full bg-emerald-600 transition-all"
                    style={{ width: `${Math.max(4, uploadProgress)}%` }}
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="splash-config-url-input"
                className="block text-xs font-bold text-slate-800"
              >
                {language === 'ku'
                  ? 'یان بەستەری ڕاستەوخۆی ڤیدیۆ بنووسە (.mp4 URL)'
                  : language === 'ar'
                    ? 'أو الصق رابط الفيديو المباشر (.mp4 URL)'
                    : 'Direct Video URL (.mp4 / .webm)'}
              </label>
              <input
                id="splash-config-url-input"
                data-testid="splash-url-input"
                type="text"
                dir="ltr"
                value={splashDraft.splashVideoUrl}
                onChange={(e) =>
                  setSplashDraft((prev) => ({
                    ...prev,
                    splashVideoUrl: e.target.value,
                  }))
                }
                placeholder="/splash.mp4 or https://..."
                className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label
                  htmlFor="splash-max-duration-input"
                  className="block text-xs font-bold text-slate-700"
                >
                  {language === 'ku'
                    ? 'زۆرترین ماوەی چاوەڕوانی (چرکە)'
                    : language === 'ar'
                      ? 'الحد الأقصى للمدة (ثانية)'
                      : 'Max Fallback Duration (seconds)'}
                </label>
                <input
                  id="splash-max-duration-input"
                  type="number"
                  min={3}
                  max={30}
                  dir="ltr"
                  value={splashDraft.splashMaxDurationSec}
                  onChange={(e) =>
                    setSplashDraft((prev) => ({
                      ...prev,
                      splashMaxDurationSec: Math.max(
                        3,
                        Math.min(30, Number(e.target.value) || 12)
                      ),
                    }))
                  }
                  className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold tabular-nums text-slate-900"
                />
              </div>
              <div className="flex flex-col justify-end rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Cache Version
                </span>
                <span className="font-mono text-xs font-bold tabular-nums text-slate-800">
                  ?v={splashDraft.splashVideoVersion}
                </span>
              </div>
            </div>
          </div>

          {/* Live Preview */}
          <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-slate-950 p-3 lg:col-span-5">
            <div className="relative aspect-[9/16] max-h-[260px] w-full max-w-[160px] overflow-hidden rounded-xl bg-black ring-1 ring-white/15">
              <video
                key={resolveSplashPlaybackUrl(splashDraft)}
                src={resolveSplashPlaybackUrl(splashDraft)}
                controls
                muted
                playsInline
                preload="metadata"
                className="h-full w-full object-cover"
              />
            </div>
            <p className="mt-2 text-center text-[11px] font-medium text-slate-300">
              {language === 'ku'
                ? 'پێشبینینی ڕاستەوخۆی ڤیدیۆی سەرەتا'
                : language === 'ar'
                  ? 'معاينة مباشرة لفيديو البداية'
                  : 'Live Splash Video Preview'}
            </p>
          </div>
        </div>
      </section>

      {/* SECTION 1: LOGOS & VIDEOS */}
      <section
        data-testid="media-section-branding"
        className="space-y-4 rounded-2xl border border-[#E4E7E2] bg-white p-5 shadow-2xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-display text-base font-extrabold text-[#141A15]">
              <Film className="h-4 w-4 text-[#059669]" aria-hidden="true" />
              <span>{copy.brandingSection}</span>
            </h3>
            <p className="mt-0.5 text-xs text-[#5B665D]">{copy.brandingDesc}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResetBrandingDefaults}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{copy.resetDefaults}</span>
            </button>
            <button
              type="button"
              data-testid="media-save-branding-btn"
              disabled={savingBranding}
              onClick={() => void handleSaveBranding()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-extrabold text-white hover:bg-[#047857] disabled:opacity-60"
            >
              {savingBranding ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{savingBranding ? copy.saving : copy.saveBranding}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Header Wordmark Text Logo */}
          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <label className="block text-xs font-bold text-slate-800">
              {copy.logoTextLabel}
            </label>
            <div className="flex items-center gap-3">
              <div className="flex h-14 w-36 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#059669] p-2">
                <img
                  src={brandingDraft.logoTextUrl || APP_CONFIG.logoTextUrl}
                  alt="Header Wordmark Preview"
                  className="max-h-full max-w-full object-contain"
                />
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <input
                  type="text"
                  dir="ltr"
                  value={brandingDraft.logoTextUrl}
                  onChange={(e) =>
                    setBrandingDraft((prev) => ({
                      ...prev,
                      logoTextUrl: e.target.value,
                    }))
                  }
                  placeholder={copy.urlPlaceholder}
                  className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                />
                <input
                  ref={logoTextFileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) =>
                    void handleUploadBrandingImage(
                      'logoTextUrl',
                      e.target.files?.[0] ?? null
                    )
                  }
                />
                <button
                  type="button"
                  onClick={() => logoTextFileRef.current?.click()}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{copy.uploadPhoto}</span>
                </button>
              </div>
            </div>
          </div>

          {/* App Icon & Map Pin Logo */}
          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <label className="block text-xs font-bold text-slate-800">
              {copy.logoIconLabel}
            </label>
            <div className="flex items-center gap-3">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-white p-1">
                <img
                  src={brandingDraft.logoIconUrl || APP_CONFIG.logoUrl}
                  alt="App Icon Preview"
                  className="h-full w-full rounded-xl object-cover"
                />
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <input
                  type="text"
                  dir="ltr"
                  value={brandingDraft.logoIconUrl}
                  onChange={(e) =>
                    setBrandingDraft((prev) => ({
                      ...prev,
                      logoIconUrl: e.target.value,
                    }))
                  }
                  placeholder={copy.urlPlaceholder}
                  className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                />
                <input
                  ref={logoIconFileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) =>
                    void handleUploadBrandingImage(
                      'logoIconUrl',
                      e.target.files?.[0] ?? null
                    )
                  }
                />
                <button
                  type="button"
                  onClick={() => logoIconFileRef.current?.click()}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{copy.uploadPhoto}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Splash Video URL */}
          <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <label
              htmlFor="media-splash-video-url"
              className="block text-xs font-bold text-slate-800"
            >
              {copy.splashVideoLabel}
            </label>
            <input
              id="media-splash-video-url"
              type="text"
              dir="ltr"
              value={brandingDraft.splashVideoUrl}
              onChange={(e) =>
                setBrandingDraft((prev) => ({
                  ...prev,
                  splashVideoUrl: e.target.value,
                }))
              }
              placeholder="/splash-video.mp4"
              className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900"
            />
          </div>

          {/* Install Guide Video URL */}
          <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <label
              htmlFor="media-install-video-url"
              className="block text-xs font-bold text-slate-800"
            >
              {copy.installVideoLabel}
            </label>
            <input
              id="media-install-video-url"
              type="text"
              dir="ltr"
              value={brandingDraft.installVideoUrl}
              onChange={(e) =>
                setBrandingDraft((prev) => ({
                  ...prev,
                  installVideoUrl: e.target.value,
                }))
              }
              placeholder="https://youtube.com/... or /install-guide.mp4"
              className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900"
            />
          </div>
        </div>
      </section>

      {/* SECTION 2: HERO SLIDESHOW BANNERS */}
      <section
        data-testid="media-section-banners"
        className="space-y-4 rounded-2xl border border-[#E4E7E2] bg-white p-5 shadow-2xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-display text-base font-extrabold text-[#141A15]">
              <ImageIcon className="h-4 w-4 text-[#059669]" aria-hidden="true" />
              <span>{copy.bannersSection}</span>
            </h3>
            <p className="mt-0.5 text-xs text-[#5B665D]">{copy.bannersDesc}</p>
          </div>
          <button
            type="button"
            data-testid="media-add-banner-btn"
            onClick={handleAddBanner}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-extrabold text-white hover:bg-[#047857]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{copy.addBanner}</span>
          </button>
        </div>

        <div className="space-y-3">
          {bannerDrafts.map((banner, idx) => {
            const isBusy = busyBannerId === banner.id;
            return (
              <div
                key={banner.id}
                className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 lg:grid-cols-12"
              >
                {/* 16:8 Preview + Upload */}
                <div className="space-y-2 lg:col-span-5">
                  <div className="relative aspect-[16/8] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
                    <img
                      src={banner.imageUrl || '/banners/banner-deals.png'}
                      alt={banner.titleEn || banner.titleKu}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-emerald-800 hover:bg-emerald-100">
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{copy.uploadBanner168}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) =>
                          void handleUploadBannerImage(
                            banner.id,
                            e.target.files?.[0] ?? null
                          )
                        }
                      />
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={banner.imageUrl}
                      onChange={(e) =>
                        setBannerDrafts((prev) =>
                          prev.map((b) =>
                            b.id === banner.id
                              ? { ...b, imageUrl: e.target.value }
                              : b
                          )
                        )
                      }
                      placeholder={copy.urlPlaceholder}
                      className="min-h-[36px] min-w-[140px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                    />
                  </div>
                </div>

                {/* Trilingual Fields & Controls */}
                <div className="space-y-2.5 lg:col-span-7">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-600">
                        {copy.titleKu}
                      </label>
                      <input
                        type="text"
                        dir="rtl"
                        value={banner.titleKu}
                        onChange={(e) =>
                          setBannerDrafts((prev) =>
                            prev.map((b) =>
                              b.id === banner.id
                                ? { ...b, titleKu: e.target.value }
                                : b
                            )
                          )
                        }
                        className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-600">
                        {copy.titleAr}
                      </label>
                      <input
                        type="text"
                        dir="rtl"
                        value={banner.titleAr}
                        onChange={(e) =>
                          setBannerDrafts((prev) =>
                            prev.map((b) =>
                              b.id === banner.id
                                ? { ...b, titleAr: e.target.value }
                                : b
                            )
                          )
                        }
                        className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-600">
                        {copy.titleEn}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={banner.titleEn}
                        onChange={(e) =>
                          setBannerDrafts((prev) =>
                            prev.map((b) =>
                              b.id === banner.id
                                ? { ...b, titleEn: e.target.value }
                                : b
                            )
                          )
                        }
                        className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <select
                      aria-label={copy.linkCategory}
                      value={banner.linkCategoryId}
                      onChange={(e) =>
                        setBannerDrafts((prev) =>
                          prev.map((b) =>
                            b.id === banner.id
                              ? { ...b, linkCategoryId: e.target.value }
                              : b
                          )
                        )
                      }
                      className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800"
                    >
                      <option value="deals">{copy.allDealsLink}</option>
                      {ALL_19_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {language === 'ku'
                            ? c.nameKu
                            : language === 'ar'
                              ? c.nameAr
                              : c.nameEn}
                        </option>
                      ))}
                    </select>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={idx === 0 || isBusy}
                        onClick={() => void handleMoveBanner(idx, -1)}
                        aria-label="Move banner up"
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                      >
                        <ArrowUp className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === bannerDrafts.length - 1 || isBusy}
                        onClick={() => void handleMoveBanner(idx, 1)}
                        aria-label="Move banner down"
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                      >
                        <ArrowDown className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setBannerDrafts((prev) =>
                            prev.map((b) =>
                              b.id === banner.id
                                ? { ...b, isActive: !b.isActive }
                                : b
                            )
                          )
                        }
                        className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 text-xs font-bold ${
                          banner.isActive
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {banner.isActive ? (
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>{banner.isActive ? copy.active : copy.hidden}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSaveBanner(banner)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#059669] px-3 text-xs font-extrabold text-white hover:bg-[#047857] disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Save className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>{copy.saveBanner}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDeleteBanner(banner)}
                        aria-label={copy.deleteBanner}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 disabled:opacity-40"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION 3: ALL 19 CATEGORY PHOTOS & NAMES */}
      <section
        data-testid="media-section-categories"
        className="space-y-4 rounded-2xl border border-[#E4E7E2] bg-white p-5 shadow-2xs"
      >
        <div>
          <h3 className="font-display text-base font-extrabold text-[#141A15]">
            {copy.categoriesSection}
          </h3>
          <p className="mt-0.5 text-xs text-[#5B665D]">{copy.categoriesDesc}</p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {categoryDrafts.map((cat) => {
            const isBusy = busyCategoryId === cat.id;
            const previewSrc =
              cat.imageUrl?.trim() || cat.icon?.trim() || '/categories/staples.png';
            const bgClass = cat.bgColor?.trim() || 'bg-[#F8FAFC]';

            return (
              <div
                key={cat.id}
                data-testid={`media-category-card-${cat.id}`}
                className="flex flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-black/[0.05] p-1.5 ${bgClass}`}
                  >
                    <img
                      src={previewSrc}
                      alt={cat.nameEn}
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="truncate font-mono text-[10px] font-semibold text-slate-400">
                      {cat.id}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100">
                        <Upload className="h-3 w-3" aria-hidden="true" />
                        <span>{copy.changePhoto}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) =>
                            void handleUploadCategoryPhoto(
                              cat.id,
                              e.target.files?.[0] ?? null
                            )
                          }
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setCategoryDrafts((prev) =>
                            prev.map((c) =>
                              c.id === cat.id
                                ? { ...c, isActive: !c.isActive }
                                : c
                            )
                          )
                        }
                        className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2 text-[11px] font-bold ${
                          cat.isActive
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {cat.isActive ? (
                          <Eye className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <EyeOff className="h-3 w-3" aria-hidden="true" />
                        )}
                        <span>{cat.isActive ? copy.active : copy.hidden}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Inline Trilingual Names */}
                <div className="grid grid-cols-1 gap-1.5">
                  <input
                    type="text"
                    dir="rtl"
                    aria-label={`${cat.id} Kurdish name`}
                    value={cat.nameKu}
                    onChange={(e) =>
                      setCategoryDrafts((prev) =>
                        prev.map((c) =>
                          c.id === cat.id ? { ...c, nameKu: e.target.value } : c
                        )
                      )
                    }
                    placeholder="کوردی"
                    className="min-h-[34px] w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                  />
                  <input
                    type="text"
                    dir="rtl"
                    aria-label={`${cat.id} Arabic name`}
                    value={cat.nameAr}
                    onChange={(e) =>
                      setCategoryDrafts((prev) =>
                        prev.map((c) =>
                          c.id === cat.id ? { ...c, nameAr: e.target.value } : c
                        )
                      )
                    }
                    placeholder="العربية"
                    className="min-h-[34px] w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    aria-label={`${cat.id} English name`}
                    value={cat.nameEn}
                    onChange={(e) =>
                      setCategoryDrafts((prev) =>
                        prev.map((c) =>
                          c.id === cat.id ? { ...c, nameEn: e.target.value } : c
                        )
                      )
                    }
                    placeholder="English"
                    className="min-h-[34px] w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleSaveCategory(cat)}
                  className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-3 text-xs font-extrabold text-white transition-colors hover:bg-[#047857] disabled:opacity-60"
                >
                  {isBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{isBusy ? copy.saving : copy.saveCategory}</span>
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
