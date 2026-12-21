import type { DepartmentId, Language } from '../types/grocery';

export type DepartmentThemeAlias =
  | DepartmentId
  | 'food'
  | 'sweets'
  | 'flowers'
  | 'baby'
  | 'pets';

export type DepartmentCardVariant =
  | 'frosted-fresh'
  | 'warm-craft'
  | 'dark-culinary'
  | 'clinical'
  | 'floral-editorial'
  | 'matte-editorial'
  | 'structured-catalog'
  | 'technical-sharp'
  | 'editorial-apparel'
  | 'soft-nursery'
  | 'sage-natural';

export type DepartmentGridMode = 'masonry' | 'structured' | 'gallery' | 'technical';

export interface DepartmentThemeTokens {
  id: DepartmentId;
  personalityName: string;
  isDark: boolean;
  /** Lightweight (<25 KB) pre-blurred photographic WebP ambient backdrop */
  ambientBackdropImage: string;
  /** Page canvas hex color that the top photographic wash fades seamlessly into */
  pageBgHex: string;
  pageBgClass: string;
  textPrimaryClass: string;
  /** Ambient top wash opacity & tint mask */
  ambientOpacityClass: string;
  ambientOverlayGradient: string;
  /** Optional subtle forest-green & cream awning stripe trim (Sweets & Bakery) */
  hasAwningTrim?: boolean;
  /** Frosted top search header surface (STRICTLY NO green top header bar) */
  headerSurfaceClass: string;
  headerSearchInputClass: string;
  headerBadgeClass: string;
  headerActivePillClass: string;
  headerInactivePillClass: string;
  /** Anti-cookie-cutter card surface, radius, border, and media framing */
  cardVariant: DepartmentCardVariant;
  cardClass: string;
  mediaContainerClass: string;
  mediaPaddingClass: string;
  mediaImgFitClass: string;
  /** Price styling — Pomegranate #B3203F default, Wheat #E9C46A dark-ink pill for Sweets */
  pricePresentation: 'pomegranate' | 'wheat-pill' | 'technical';
  priceClass: string;
  /** Optional Fresh micro-tag (Grocery) or Local Bake / Fresh Daily SVG stamp (Sweets) */
  showFreshMicroTag?: boolean;
  showCraftStamp?: boolean;
  /** Grid rhythm varies intentionally per department */
  gridMode: DepartmentGridMode;
  gridClass: string;
  /** Hero banner styling tokens */
  heroCardClass: string;
  heroOverlayGradient: string;
  heroAccentColorHex: string;
  /** Sponsored showcase card matching department surface */
  sponsoredAdClass: string;
  /** Primary action accent */
  primaryAccentBgClass: string;
  primaryAccentTextClass: string;
  focusOutlineClass: string;
}

export const DEPARTMENT_CRAFT_STAMPS: Record<
  Language,
  { localBake: string; freshDaily: string; freshTag: string }
> = {
  ku: {
    localBake: 'فڕنی ناوخۆ',
    freshDaily: 'تازەی ڕۆژانە',
    freshTag: 'تازە',
  },
  ar: {
    localBake: 'مخبوز محلي',
    freshDaily: 'طازج يومياً',
    freshTag: 'طازج',
  },
  en: {
    localBake: 'Local Bake',
    freshDaily: 'Fresh Daily',
    freshTag: 'Fresh',
  },
};

export const DEPARTMENT_THEMES: Readonly<Record<DepartmentId, DepartmentThemeTokens>> = {
  grocery: {
    id: 'grocery',
    personalityName: 'Light Frosted Fresh Market',
    isDark: false,
    ambientBackdropImage: '/backgrounds/ambient-grocery.webp',
    pageBgHex: '#F7FAF8',
    pageBgClass: 'bg-[#F7FAF8]',
    textPrimaryClass: 'text-[#1C1C1C]',
    ambientOpacityClass: 'opacity-35',
    ambientOverlayGradient:
      'linear-gradient(180deg, rgba(247,250,248,0.18) 0%, rgba(247,250,248,0.72) 62%, #F7FAF8 100%)',
    headerSurfaceClass:
      'border-b border-[#2E6F40]/10 bg-[#F7FAF8]/82 backdrop-blur-xl',
    headerSearchInputClass:
      'border-[#2E6F40]/15 bg-white/85 text-[#1C1C1C] placeholder:text-[#66726A] focus:border-[#2E6F40] focus:bg-white focus:ring-[#2E6F40]/20',
    headerBadgeClass: 'bg-[#2E6F40]/10 text-[#2E6F40]',
    headerActivePillClass: 'bg-[#2E6F40] text-white shadow-xs',
    headerInactivePillClass:
      'border border-[#2E6F40]/15 bg-white/85 text-[#1C1C1C] hover:border-[#2E6F40]/40 hover:text-[#2E6F40]',
    cardVariant: 'frosted-fresh',
    cardClass:
      'rounded-2xl border border-white/90 bg-white/80 backdrop-blur-md shadow-[0_6px_20px_rgba(28,28,28,0.05)] hover:shadow-[0_10px_24px_rgba(46,111,64,0.09)]',
    mediaContainerClass: 'rounded-2xl bg-[#F2F7F4]/85',
    mediaPaddingClass: 'p-2',
    mediaImgFitClass: 'object-contain',
    pricePresentation: 'pomegranate',
    priceClass: 'text-[#B3203F]',
    showFreshMicroTag: true,
    gridMode: 'masonry',
    gridClass: 'columns-2 gap-3 sm:columns-3 lg:columns-4',
    heroCardClass: 'rounded-3xl border border-white/85 shadow-[0_8px_24px_rgba(46,111,64,0.12)]',
    heroOverlayGradient: 'from-[#1C4A2B]/85 via-[#2E6F40]/70 to-[#2E6F40]/45',
    heroAccentColorHex: '#2E6F40',
    sponsoredAdClass:
      'rounded-2xl border border-white/90 bg-white/78 backdrop-blur-md shadow-[0_8px_24px_rgba(46,111,64,0.08)]',
    primaryAccentBgClass: 'bg-[#2E6F40] hover:bg-[#245A33]',
    primaryAccentTextClass: 'text-[#2E6F40]',
    focusOutlineClass: 'focus-visible:outline-[#2E6F40]',
  },

  'sweets-nuts': {
    id: 'sweets-nuts',
    personalityName: 'Warm Craft Market',
    isDark: false,
    ambientBackdropImage: '/backgrounds/ambient-sweets-nuts.webp',
    pageBgHex: '#FAF5E8',
    pageBgClass: 'bg-[#FAF5E8]',
    textPrimaryClass: 'text-[#1C1C1C]',
    ambientOpacityClass: 'opacity-40',
    ambientOverlayGradient:
      'linear-gradient(180deg, rgba(250,245,232,0.15) 0%, rgba(250,245,232,0.72) 64%, #FAF5E8 100%)',
    hasAwningTrim: true,
    headerSurfaceClass:
      'border-b border-[#E6DAC3] bg-[#FAF5E8]/88 backdrop-blur-xl',
    headerSearchInputClass:
      'border-[#DFCFAF] bg-[#FFFDF8] text-[#1C1C1C] placeholder:text-[#786A54] focus:border-[#2E6F40] focus:bg-white focus:ring-[#E9C46A]/35',
    headerBadgeClass: 'bg-[#E9C46A]/45 text-[#1C1C1C]',
    headerActivePillClass: 'bg-[#2E6F40] text-white shadow-xs',
    headerInactivePillClass:
      'border border-[#E6DAC3] bg-[#FFFDF8] text-[#1C1C1C] hover:border-[#2E6F40]',
    cardVariant: 'warm-craft',
    cardClass:
      'rounded-[18px] border border-[#E6DAC3] bg-[#FFFDF8] shadow-[0_4px_14px_rgba(120,86,32,0.06)] hover:shadow-[0_8px_20px_rgba(120,86,32,0.1)]',
    mediaContainerClass: 'rounded-[14px] bg-[#F8F0DC]/80 overflow-hidden',
    mediaPaddingClass: 'p-1.5',
    mediaImgFitClass: 'object-cover rounded-[11px]',
    pricePresentation: 'wheat-pill',
    priceClass: 'text-[#1C1C1C]',
    showCraftStamp: true,
    gridMode: 'structured',
    gridClass: 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4',
    heroCardClass: 'rounded-[22px] border border-[#E6DAC3] shadow-[0_6px_20px_rgba(120,86,32,0.1)]',
    heroOverlayGradient: 'from-[#4A3211]/85 via-[#6E4A1B]/72 to-[#8C6126]/48',
    heroAccentColorHex: '#8C6126',
    sponsoredAdClass:
      'rounded-[18px] border border-[#E6DAC3] bg-[#FFFDF8]/92 backdrop-blur-md shadow-[0_6px_18px_rgba(120,86,32,0.08)]',
    primaryAccentBgClass: 'bg-[#2E6F40] hover:bg-[#245A33]',
    primaryAccentTextClass: 'text-[#2E6F40]',
    focusOutlineClass: 'focus-visible:outline-[#2E6F40]',
  },

  'food-restaurants': {
    id: 'food-restaurants',
    personalityName: 'Dark Culinary Night Market',
    isDark: true,
    ambientBackdropImage: '/backgrounds/ambient-food.webp',
    pageBgHex: '#0E1311',
    pageBgClass: 'bg-[#0E1311]',
    textPrimaryClass: 'text-[#F8FAFC]',
    ambientOpacityClass: 'opacity-30',
    ambientOverlayGradient:
      'linear-gradient(180deg, rgba(14,19,17,0.22) 0%, rgba(14,19,17,0.78) 60%, #0E1311 100%)',
    headerSurfaceClass:
      'border-b border-white/10 bg-[#0E1311]/85 backdrop-blur-xl',
    headerSearchInputClass:
      'border-white/12 bg-[#161E1B] text-[#F8FAFC] placeholder:text-[#94A39B] focus:border-[#2E6F40] focus:ring-[#2E6F40]/30',
    headerBadgeClass: 'bg-[#2E6F40]/25 text-[#A7E6BE]',
    headerActivePillClass: 'bg-[#2E6F40] text-white',
    headerInactivePillClass:
      'border border-white/12 bg-[#161E1B] text-[#E2E8F0] hover:border-white/25',
    cardVariant: 'dark-culinary',
    cardClass:
      'rounded-[20px] border border-white/10 bg-[#151B19] shadow-[0_8px_24px_rgba(0,0,0,0.45)]',
    mediaContainerClass: 'rounded-[18px] bg-[#1C2421]',
    mediaPaddingClass: 'p-0',
    mediaImgFitClass: 'object-cover',
    pricePresentation: 'pomegranate',
    priceClass: 'text-[#FB7185]',
    gridMode: 'structured',
    gridClass: 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4',
    heroCardClass: 'rounded-[22px] border border-white/10',
    heroOverlayGradient: 'from-[#0E1311]/90 via-[#1E140E]/70 to-[#0E1311]/45',
    heroAccentColorHex: '#2E6F40',
    sponsoredAdClass:
      'rounded-[20px] border border-white/10 bg-[#151B19]/92 backdrop-blur-md',
    primaryAccentBgClass: 'bg-[#2E6F40] hover:bg-[#245A33]',
    primaryAccentTextClass: 'text-[#86EFAC]',
    focusOutlineClass: 'focus-visible:outline-white',
  },

  pharmacy: {
    id: 'pharmacy',
    personalityName: 'Cool Clinical Apothecary',
    isDark: false,
    ambientBackdropImage: '/backgrounds/ambient-pharmacy.webp',
    pageBgHex: '#F2F8F9',
    pageBgClass: 'bg-[#F2F8F9]',
    textPrimaryClass: 'text-[#142327]',
    ambientOpacityClass: 'opacity-40',
    ambientOverlayGradient:
      'linear-gradient(180deg, rgba(242,248,249,0.16) 0%, rgba(242,248,249,0.74) 64%, #F2F8F9 100%)',
    headerSurfaceClass:
      'border-b border-[#D6E6EA] bg-[#F2F8F9]/88 backdrop-blur-xl',
    headerSearchInputClass:
      'border-[#CCE0E5] bg-white/95 text-[#142327] placeholder:text-[#5B747B] focus:border-[#0F766E] focus:bg-white focus:ring-[#0F766E]/20',
    headerBadgeClass: 'bg-[#0F766E]/12 text-[#0F766E]',
    headerActivePillClass: 'bg-[#0F766E] text-white shadow-xs',
    headerInactivePillClass:
      'border border-[#D6E6EA] bg-white text-[#142327] hover:border-[#0F766E]/45',
    cardVariant: 'clinical',
    cardClass:
      'rounded-2xl border border-[#D6E6EA] bg-white shadow-[0_3px_12px_rgba(14,82,94,0.05)] hover:shadow-[0_8px_20px_rgba(14,82,94,0.09)]',
    mediaContainerClass: 'rounded-xl bg-[#F4FAFB]',
    mediaPaddingClass: 'p-2.5',
    mediaImgFitClass: 'object-contain',
    pricePresentation: 'pomegranate',
    priceClass: 'text-[#B3203F]',
    gridMode: 'structured',
    gridClass: 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4',
    heroCardClass: 'rounded-2xl border border-[#D6E6EA] shadow-[0_6px_18px_rgba(15,118,110,0.1)]',
    heroOverlayGradient: 'from-[#0D4F4B]/88 via-[#0F766E]/72 to-[#148A81]/48',
    heroAccentColorHex: '#0F766E',
    sponsoredAdClass:
      'rounded-2xl border border-[#D6E6EA] bg-white/90 backdrop-blur-md shadow-xs',
    primaryAccentBgClass: 'bg-[#0F766E] hover:bg-[#115E59]',
    primaryAccentTextClass: 'text-[#0F766E]',
    focusOutlineClass: 'focus-visible:outline-[#0F766E]',
  },

  'flowers-gifts': {
    id: 'flowers-gifts',
    personalityName: 'Editorial Floral Gallery',
    isDark: false,
    ambientBackdropImage: '/backgrounds/ambient-flowers-gifts.webp',
    pageBgHex: '#FDF6F7',
    pageBgClass: 'bg-[#FDF6F7]',
    textPrimaryClass: 'text-[#23171A]',
    ambientOpacityClass: 'opacity-42',
    ambientOverlayGradient:
      'linear-gradient(180deg, rgba(253,246,247,0.16) 0%, rgba(253,246,247,0.74) 64%, #FDF6F7 100%)',
    headerSurfaceClass:
      'border-b border-[#F0DCE0] bg-[#FDF6F7]/88 backdrop-blur-xl',
    headerSearchInputClass:
      'border-[#EED5DA] bg-white/92 text-[#23171A] placeholder:text-[#7C6368] focus:border-[#9F1239] focus:bg-white focus:ring-[#9F1239]/20',
    headerBadgeClass: 'bg-[#9F1239]/10 text-[#9F1239]',
    headerActivePillClass: 'bg-[#9F1239] text-white shadow-xs',
    headerInactivePillClass:
      'border border-[#F0DCE0] bg-white/95 text-[#23171A] hover:border-[#9F1239]/45',
    cardVariant: 'floral-editorial',
    cardClass:
      'rounded-[24px] border border-[#F0DCE0] bg-white/95 shadow-[0_6px_20px_rgba(159,18,57,0.05)] hover:shadow-[0_10px_26px_rgba(159,18,57,0.09)]',
    mediaContainerClass: 'rounded-[20px] bg-[#FDF2F4]',
    mediaPaddingClass: 'p-3.5',
    mediaImgFitClass: 'object-contain',
    pricePresentation: 'pomegranate',
    priceClass: 'text-[#B3203F]',
    gridMode: 'gallery',
    gridClass: 'grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4',
    heroCardClass: 'rounded-[26px] border border-[#F0DCE0] shadow-[0_8px_24px_rgba(159,18,57,0.1)]',
    heroOverlayGradient: 'from-[#6D1029]/85 via-[#9F1239]/68 to-[#BE123C]/45',
    heroAccentColorHex: '#9F1239',
    sponsoredAdClass:
      'rounded-[24px] border border-[#F0DCE0] bg-white/90 backdrop-blur-md shadow-xs',
    primaryAccentBgClass: 'bg-[#9F1239] hover:bg-[#881337]',
    primaryAccentTextClass: 'text-[#9F1239]',
    focusOutlineClass: 'focus-visible:outline-[#9F1239]',
  },

  cosmetics: {
    id: 'cosmetics',
    personalityName: 'Matte Champagne Editorial',
    isDark: false,
    ambientBackdropImage: '/backgrounds/ambient-cosmetics.webp',
    pageBgHex: '#FAF6F2',
    pageBgClass: 'bg-[#FAF6F2]',
    textPrimaryClass: 'text-[#1F1A17]',
    ambientOpacityClass: 'opacity-40',
    ambientOverlayGradient:
      'linear-gradient(180deg, rgba(250,246,242,0.18) 0%, rgba(250,246,242,0.75) 64%, #FAF6F2 100%)',
    headerSurfaceClass:
      'border-b border-[#E7DDD3] bg-[#FAF6F2]/88 backdrop-blur-xl',
    headerSearchInputClass:
      'border-[#E2D5C8] bg-[#FFFDFB] text-[#1F1A17] placeholder:text-[#786B61] focus:border-[#8A4B38] focus:bg-white focus:ring-[#8A4B38]/20',
    headerBadgeClass: 'bg-[#8A4B38]/12 text-[#733D2D]',
    headerActivePillClass: 'bg-[#733D2D] text-white shadow-xs',
    headerInactivePillClass:
      'border border-[#E7DDD3] bg-[#FFFDFB] text-[#1F1A17] hover:border-[#8A4B38]/50',
    cardVariant: 'matte-editorial',
    cardClass:
      'rounded-[20px] border border-[#E7DDD3] bg-[#FFFDFB] shadow-[0_2px_10px_rgba(68,52,38,0.04)] hover:shadow-[0_8px_20px_rgba(68,52,38,0.08)]',
    mediaContainerClass: 'rounded-[16px] bg-[#F7F1EB]',
    mediaPaddingClass: 'p-3',
    mediaImgFitClass: 'object-contain',
    pricePresentation: 'pomegranate',
    priceClass: 'text-[#B3203F]',
    gridMode: 'gallery',
    gridClass: 'grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4',
    heroCardClass: 'rounded-[22px] border border-[#E7DDD3] shadow-[0_6px_20px_rgba(115,61,45,0.1)]',
    heroOverlayGradient: 'from-[#4A261C]/86 via-[#733D2D]/70 to-[#8A4B38]/48',
    heroAccentColorHex: '#733D2D',
    sponsoredAdClass:
      'rounded-[20px] border border-[#E7DDD3] bg-[#FFFDFB]/92 backdrop-blur-md shadow-xs',
    primaryAccentBgClass: 'bg-[#733D2D] hover:bg-[#5B2F22]',
    primaryAccentTextClass: 'text-[#733D2D]',
    focusOutlineClass: 'focus-visible:outline-[#733D2D]',
  },

  home: {
    id: 'home',
    personalityName: 'Structured Warm Linen Catalog',
    isDark: false,
    ambientBackdropImage: '/backgrounds/ambient-home.webp',
    pageBgHex: '#F8F6F2',
    pageBgClass: 'bg-[#F8F6F2]',
    textPrimaryClass: 'text-[#1E1C19]',
    ambientOpacityClass: 'opacity-38',
    ambientOverlayGradient:
      'linear-gradient(180deg, rgba(248,246,242,0.18) 0%, rgba(248,246,242,0.75) 64%, #F8F6F2 100%)',
    headerSurfaceClass:
      'border-b border-[#E5DFD5] bg-[#F8F6F2]/88 backdrop-blur-xl',
    headerSearchInputClass:
      'border-[#DDD5C9] bg-white/95 text-[#1E1C19] placeholder:text-[#6E675E] focus:border-[#6B4F3B] focus:bg-white focus:ring-[#6B4F3B]/20',
    headerBadgeClass: 'bg-[#6B4F3B]/12 text-[#5B4230]',
    headerActivePillClass: 'bg-[#5B4230] text-white shadow-xs',
    headerInactivePillClass:
      'border border-[#E5DFD5] bg-white text-[#1E1C19] hover:border-[#6B4F3B]/45',
    cardVariant: 'structured-catalog',
    cardClass:
      'rounded-2xl border border-[#E5DFD5] bg-white shadow-[0_3px_12px_rgba(52,44,34,0.05)] hover:shadow-[0_8px_20px_rgba(52,44,34,0.09)]',
    mediaContainerClass: 'rounded-xl bg-[#F6F3EE]',
    mediaPaddingClass: 'p-2.5',
    mediaImgFitClass: 'object-contain',
    pricePresentation: 'pomegranate',
    priceClass: 'text-[#B3203F]',
    gridMode: 'structured',
    gridClass: 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4',
    heroCardClass: 'rounded-2xl border border-[#E5DFD5] shadow-[0_6px_18px_rgba(91,66,48,0.1)]',
    heroOverlayGradient: 'from-[#3B2A1E]/88 via-[#5B4230]/72 to-[#6B4F3B]/48',
    heroAccentColorHex: '#5B4230',
    sponsoredAdClass:
      'rounded-2xl border border-[#E5DFD5] bg-white/92 backdrop-blur-md shadow-xs',
    primaryAccentBgClass: 'bg-[#5B4230] hover:bg-[#473325]',
    primaryAccentTextClass: 'text-[#5B4230]',
    focusOutlineClass: 'focus-visible:outline-[#5B4230]',
  },

  electronics: {
    id: 'electronics',
    personalityName: 'Crisp Technical Slate',
    isDark: false,
    ambientBackdropImage: '/backgrounds/ambient-electronics.webp',
    pageBgHex: '#F3F5F8',
    pageBgClass: 'bg-[#F3F5F8]',
    textPrimaryClass: 'text-[#0F172A]',
    ambientOpacityClass: 'opacity-32',
    ambientOverlayGradient:
      'linear-gradient(180deg, rgba(243,245,248,0.22) 0%, rgba(243,245,248,0.78) 64%, #F3F5F8 100%)',
    headerSurfaceClass:
      'border-b border-[#D8E0EA] bg-[#F3F5F8]/90 backdrop-blur-xl',
    headerSearchInputClass:
      'border-[#CBD5E1] bg-white text-[#0F172A] placeholder:text-[#64748B] focus:border-[#1E3A8A] focus:bg-white focus:ring-[#1E3A8A]/20',
    headerBadgeClass: 'bg-[#1E3A8A]/10 text-[#1E3A8A]',
    headerActivePillClass: 'bg-[#0F172A] text-white shadow-xs',
    headerInactivePillClass:
      'border border-[#D8E0EA] bg-white text-[#0F172A] hover:border-[#1E3A8A]/45',
    cardVariant: 'technical-sharp',
    cardClass:
      'rounded-xl border border-[#D8E0EA] bg-white shadow-[0_2px_10px_rgba(15,23,42,0.05)] hover:border-[#94A3B8] hover:shadow-[0_6px_18px_rgba(15,23,42,0.08)]',
    mediaContainerClass: 'rounded-lg bg-[#EEF2F7]',
    mediaPaddingClass: 'p-2',
    mediaImgFitClass: 'object-contain',
    pricePresentation: 'technical',
    priceClass: 'text-[#B3203F]',
    gridMode: 'technical',
    gridClass: 'grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4',
    heroCardClass: 'rounded-xl border border-[#CBD5E1] shadow-[0_6px_20px_rgba(15,23,42,0.12)]',
    heroOverlayGradient: 'from-[#0F172A]/90 via-[#1E293B]/75 to-[#1E3A8A]/55',
    heroAccentColorHex: '#1E3A8A',
    sponsoredAdClass:
      'rounded-xl border border-[#D8E0EA] bg-white/95 backdrop-blur-md shadow-xs',
    primaryAccentBgClass: 'bg-[#0F172A] hover:bg-[#1E293B]',
    primaryAccentTextClass: 'text-[#1E3A8A]',
    focusOutlineClass: 'focus-visible:outline-[#1E3A8A]',
  },

  'mobile-cards': {
    id: 'mobile-cards',
    personalityName: 'Crisp Digital Cards Slate',
    isDark: false,
    ambientBackdropImage: '/backgrounds/ambient-mobile-cards.webp',
    pageBgHex: '#F3F5F8',
    pageBgClass: 'bg-[#F3F5F8]',
    textPrimaryClass: 'text-[#0F172A]',
    ambientOpacityClass: 'opacity-32',
    ambientOverlayGradient:
      'linear-gradient(180deg, rgba(243,245,248,0.22) 0%, rgba(243,245,248,0.78) 64%, #F3F5F8 100%)',
    headerSurfaceClass:
      'border-b border-[#D8E0EA] bg-[#F3F5F8]/90 backdrop-blur-xl',
    headerSearchInputClass:
      'border-[#CBD5E1] bg-white text-[#0F172A] placeholder:text-[#64748B] focus:border-[#1D4ED8] focus:bg-white focus:ring-[#1D4ED8]/20',
    headerBadgeClass: 'bg-[#1D4ED8]/10 text-[#1D4ED8]',
    headerActivePillClass: 'bg-[#1E3A8A] text-white shadow-xs',
    headerInactivePillClass:
      'border border-[#D8E0EA] bg-white text-[#0F172A] hover:border-[#1D4ED8]/45',
    cardVariant: 'technical-sharp',
    cardClass:
      'rounded-xl border border-[#D8E0EA] bg-white shadow-[0_2px_10px_rgba(15,23,42,0.05)] hover:border-[#94A3B8]',
    mediaContainerClass: 'rounded-lg bg-[#EDF2FA]',
    mediaPaddingClass: 'p-2',
    mediaImgFitClass: 'object-contain',
    pricePresentation: 'technical',
    priceClass: 'text-[#B3203F]',
    gridMode: 'technical',
    gridClass: 'grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4',
    heroCardClass: 'rounded-xl border border-[#CBD5E1] shadow-[0_6px_20px_rgba(29,78,216,0.12)]',
    heroOverlayGradient: 'from-[#172554]/90 via-[#1E3A8A]/74 to-[#1D4ED8]/50',
    heroAccentColorHex: '#1D4ED8',
    sponsoredAdClass:
      'rounded-xl border border-[#D8E0EA] bg-white/95 backdrop-blur-md shadow-xs',
    primaryAccentBgClass: 'bg-[#1E3A8A] hover:bg-[#172554]',
    primaryAccentTextClass: 'text-[#1D4ED8]',
    focusOutlineClass: 'focus-visible:outline-[#1D4ED8]',
  },

  clothes: {
    id: 'clothes',
    personalityName: 'Warm Terracotta Apparel Studio',
    isDark: false,
    ambientBackdropImage: '/backgrounds/ambient-clothes.webp',
    pageBgHex: '#FAF6F3',
    pageBgClass: 'bg-[#FAF6F3]',
    textPrimaryClass: 'text-[#1F1A17]',
    ambientOpacityClass: 'opacity-38',
    ambientOverlayGradient:
      'linear-gradient(180deg, rgba(250,246,243,0.18) 0%, rgba(250,246,243,0.75) 64%, #FAF6F3 100%)',
    headerSurfaceClass:
      'border-b border-[#E9DCD3] bg-[#FAF6F3]/88 backdrop-blur-xl',
    headerSearchInputClass:
      'border-[#E2D2C7] bg-white/95 text-[#1F1A17] placeholder:text-[#78695F] focus:border-[#9A3412] focus:bg-white focus:ring-[#9A3412]/20',
    headerBadgeClass: 'bg-[#9A3412]/10 text-[#9A3412]',
    headerActivePillClass: 'bg-[#9A3412] text-white shadow-xs',
    headerInactivePillClass:
      'border border-[#E9DCD3] bg-white text-[#1F1A17] hover:border-[#9A3412]/45',
    cardVariant: 'editorial-apparel',
    cardClass:
      'rounded-[18px] border border-[#E9DCD3] bg-white shadow-[0_4px_14px_rgba(68,42,30,0.05)] hover:shadow-[0_8px_22px_rgba(68,42,30,0.09)]',
    mediaContainerClass: 'rounded-[14px] bg-[#F7F1EC]',
    mediaPaddingClass: 'p-2',
    mediaImgFitClass: 'object-contain',
    pricePresentation: 'pomegranate',
    priceClass: 'text-[#B3203F]',
    gridMode: 'masonry',
    gridClass: 'columns-2 gap-3 sm:columns-3 lg:columns-4',
    heroCardClass: 'rounded-[22px] border border-[#E9DCD3] shadow-[0_6px_18px_rgba(154,52,18,0.1)]',
    heroOverlayGradient: 'from-[#5C200D]/86 via-[#832C11]/72 to-[#9A3412]/48',
    heroAccentColorHex: '#9A3412',
    sponsoredAdClass:
      'rounded-[18px] border border-[#E9DCD3] bg-white/92 backdrop-blur-md shadow-xs',
    primaryAccentBgClass: 'bg-[#9A3412] hover:bg-[#7C2D12]',
    primaryAccentTextClass: 'text-[#9A3412]',
    focusOutlineClass: 'focus-visible:outline-[#9A3412]',
  },

  'baby-toys': {
    id: 'baby-toys',
    personalityName: 'Soft Sky-Cream Nursery',
    isDark: false,
    ambientBackdropImage: '/backgrounds/ambient-baby-toys.webp',
    pageBgHex: '#F5F9FC',
    pageBgClass: 'bg-[#F5F9FC]',
    textPrimaryClass: 'text-[#18222B]',
    ambientOpacityClass: 'opacity-42',
    ambientOverlayGradient:
      'linear-gradient(180deg, rgba(245,249,252,0.16) 0%, rgba(245,249,252,0.74) 64%, #F5F9FC 100%)',
    headerSurfaceClass:
      'border-b border-[#D8E8F4] bg-[#F5F9FC]/88 backdrop-blur-xl',
    headerSearchInputClass:
      'border-[#CCE1F1] bg-white/95 text-[#18222B] placeholder:text-[#5B7285] focus:border-[#0369A1] focus:bg-white focus:ring-[#0369A1]/20',
    headerBadgeClass: 'bg-[#0369A1]/10 text-[#0369A1]',
    headerActivePillClass: 'bg-[#0369A1] text-white shadow-xs',
    headerInactivePillClass:
      'border border-[#D8E8F4] bg-white text-[#18222B] hover:border-[#0369A1]/45',
    cardVariant: 'soft-nursery',
    cardClass:
      'rounded-[22px] border border-[#D8E8F4] bg-white/95 shadow-[0_4px_14px_rgba(3,105,161,0.05)] hover:shadow-[0_8px_20px_rgba(3,105,161,0.09)]',
    mediaContainerClass: 'rounded-[18px] bg-[#F0F7FC]',
    mediaPaddingClass: 'p-2.5',
    mediaImgFitClass: 'object-contain',
    pricePresentation: 'pomegranate',
    priceClass: 'text-[#B3203F]',
    gridMode: 'structured',
    gridClass: 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4',
    heroCardClass: 'rounded-[24px] border border-[#D8E8F4] shadow-[0_6px_18px_rgba(3,105,161,0.1)]',
    heroOverlayGradient: 'from-[#0A4A6E]/86 via-[#0369A1]/70 to-[#0284C7]/45',
    heroAccentColorHex: '#0369A1',
    sponsoredAdClass:
      'rounded-[22px] border border-[#D8E8F4] bg-white/92 backdrop-blur-md shadow-xs',
    primaryAccentBgClass: 'bg-[#0369A1] hover:bg-[#075985]',
    primaryAccentTextClass: 'text-[#0369A1]',
    focusOutlineClass: 'focus-visible:outline-[#0369A1]',
  },

  'pet-shop': {
    id: 'pet-shop',
    personalityName: 'Warm Sage-Oat Natural',
    isDark: false,
    ambientBackdropImage: '/backgrounds/ambient-pet-shop.webp',
    pageBgHex: '#F6F7F2',
    pageBgClass: 'bg-[#F6F7F2]',
    textPrimaryClass: 'text-[#1C1F1A]',
    ambientOpacityClass: 'opacity-40',
    ambientOverlayGradient:
      'linear-gradient(180deg, rgba(246,247,242,0.16) 0%, rgba(246,247,242,0.74) 64%, #F6F7F2 100%)',
    headerSurfaceClass:
      'border-b border-[#DEE3D4] bg-[#F6F7F2]/88 backdrop-blur-xl',
    headerSearchInputClass:
      'border-[#D4DBC8] bg-[#FFFEFB] text-[#1C1F1A] placeholder:text-[#66705D] focus:border-[#2E6F40] focus:bg-white focus:ring-[#2E6F40]/20',
    headerBadgeClass: 'bg-[#2E6F40]/12 text-[#2E6F40]',
    headerActivePillClass: 'bg-[#2E6F40] text-white shadow-xs',
    headerInactivePillClass:
      'border border-[#DEE3D4] bg-[#FFFEFB] text-[#1C1F1A] hover:border-[#2E6F40]/45',
    cardVariant: 'sage-natural',
    cardClass:
      'rounded-2xl border border-[#DEE3D4] bg-[#FFFEFB] shadow-[0_4px_14px_rgba(46,111,64,0.05)] hover:shadow-[0_8px_20px_rgba(46,111,64,0.09)]',
    mediaContainerClass: 'rounded-xl bg-[#F2F5EC]',
    mediaPaddingClass: 'p-2.5',
    mediaImgFitClass: 'object-contain',
    pricePresentation: 'pomegranate',
    priceClass: 'text-[#B3203F]',
    gridMode: 'structured',
    gridClass: 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4',
    heroCardClass: 'rounded-2xl border border-[#DEE3D4] shadow-[0_6px_18px_rgba(46,111,64,0.1)]',
    heroOverlayGradient: 'from-[#1F4A2B]/86 via-[#2E6F40]/70 to-[#487E53]/48',
    heroAccentColorHex: '#2E6F40',
    sponsoredAdClass:
      'rounded-2xl border border-[#DEE3D4] bg-[#FFFEFB]/92 backdrop-blur-md shadow-xs',
    primaryAccentBgClass: 'bg-[#2E6F40] hover:bg-[#245A33]',
    primaryAccentTextClass: 'text-[#2E6F40]',
    focusOutlineClass: 'focus-visible:outline-[#2E6F40]',
  },
};

export function resolveDepartmentThemeId(
  departmentId: DepartmentThemeAlias | string | null | undefined
): DepartmentId {
  if (!departmentId) return 'grocery';
  const normalized = departmentId.trim().toLowerCase();
  switch (normalized) {
    case 'food':
    case 'restaurants':
      return 'food-restaurants';
    case 'sweets':
    case 'bakery':
      return 'sweets-nuts';
    case 'flowers':
      return 'flowers-gifts';
    case 'baby':
      return 'baby-toys';
    case 'pets':
      return 'pet-shop';
    default:
      return normalized in DEPARTMENT_THEMES
        ? (normalized as DepartmentId)
        : 'grocery';
  }
}

/**
 * Returns the complete curated visual theme token map for any department ID or alias.
 */
export function getDepartmentTheme(
  departmentId: DepartmentThemeAlias | string | null | undefined
): DepartmentThemeTokens {
  const resolved = resolveDepartmentThemeId(departmentId);
  return DEPARTMENT_THEMES[resolved] ?? DEPARTMENT_THEMES.grocery;
}
