import type { Banner, Category } from '../types/grocery';

export interface StorefrontCategoryDef extends Category {
  bgColor: string;
  legacyCategoryIds: string[];
}

/**
 * Complete 19-category Suppermart grocery catalog definition.
 * Every category maps to a local crisp 256x256 PNG in `public/categories/`
 * and preserves `legacyCategoryIds` so existing Firestore products render
 * inside their matching category seamlessly.
 */
export const ALL_19_CATEGORIES: StorefrontCategoryDef[] = [
  {
    id: 'fruits-vegetables',
    nameKu: 'میوە و سەوزەی فرێش',
    nameAr: 'الفواكه والخضروات',
    nameEn: 'Fresh Fruits & Vegetables',
    icon: '/categories/fruits-veg.png',
    imageUrl: '/categories/fruits-veg.png',
    bgColor: 'bg-[#E6F9F0]',
    legacyCategoryIds: ['produce', 'fruits_vegetables', 'fruits-veg'],
    sortOrder: 1,
    isActive: true,
    departmentId: 'grocery',
    subcategories: [
      { id: 'vegetables', nameKu: 'سەوزەوات', nameAr: 'خضروات', nameEn: 'Vegetables' },
      { id: 'fruits', nameKu: 'میوە', nameAr: 'فواكه', nameEn: 'Fruits' },
      { id: 'herbs', nameKu: 'گەڵاسەوزە', nameAr: 'ورقيات طازجة', nameEn: 'Fresh Herbs' },
    ],
  },
  {
    id: 'bread-groceries',
    nameKu: 'خواربار و نان',
    nameAr: 'البقالة والخبز',
    nameEn: 'Groceries & Bread',
    icon: '/categories/bread-groceries.png',
    imageUrl: '/categories/bread-groceries.png',
    bgColor: 'bg-[#FEF3C7]',
    legacyCategoryIds: ['bakery', 'groceries', 'bread'],
    sortOrder: 2,
    isActive: true,
    departmentId: 'grocery',
    subcategories: [
      { id: 'flatbread', nameKu: 'نان و سەموون', nameAr: 'خبز وصمون', nameEn: 'Bread & Flatbread' },
      { id: 'rice', nameKu: 'برنج و نیسک', nameAr: 'أرز وبقوليات', nameEn: 'Rice & Grains' },
      { id: 'oils', nameKu: 'زەیت و ڕۆن', nameAr: 'زيوت الطبخ', nameEn: 'Cooking Oils' },
      { id: 'pastries', nameKu: 'شیرینی فڕن', nameAr: 'معجنات', nameEn: 'Pastries' },
    ],
  },
  {
    id: 'meat-chicken-eggs',
    nameKu: 'گۆشت، مریشک و هێلکە',
    nameAr: 'اللحوم والدواجن والبيض',
    nameEn: 'Meat, Chicken & Eggs',
    icon: '/categories/meat-eggs.png',
    imageUrl: '/categories/meat-eggs.png',
    bgColor: 'bg-[#FFE4E6]',
    legacyCategoryIds: ['meat', 'meat_poultry', 'eggs'],
    sortOrder: 3,
    isActive: true,
    departmentId: 'grocery',
    subcategories: [
      { id: 'poultry', nameKu: 'مریشک', nameAr: 'دواجن', nameEn: 'Poultry' },
      { id: 'red_meat', nameKu: 'گۆشتی سوور', nameAr: 'لحوم حمراء', nameEn: 'Red Meat' },
      { id: 'eggs', nameKu: 'هێلکە', nameAr: 'بيض المزرعة', nameEn: 'Farm Eggs' },
    ],
  },
  {
    id: 'dairy-icecream',
    nameKu: 'شیرەمەنی و ئایسکریم',
    nameAr: 'الألبان والآيس كريم',
    nameEn: 'Dairy & Ice Cream',
    icon: '/categories/dairy.png',
    imageUrl: '/categories/dairy.png',
    bgColor: 'bg-[#E0F2FE]',
    legacyCategoryIds: ['dairy', 'dairy_eggs'],
    sortOrder: 4,
    isActive: true,
    departmentId: 'grocery',
    subcategories: [
      { id: 'milk', nameKu: 'شیر و خامە', nameAr: 'حليب وقشطة', nameEn: 'Milk & Cream' },
      { id: 'yogurt', nameKu: 'ماست و لابنە', nameAr: 'لبن ولبنة', nameEn: 'Yogurt & Labneh' },
      { id: 'cheese', nameKu: 'پەنیر و کەرە', nameAr: 'أجبان وزبدة', nameEn: 'Cheese & Butter' },
      { id: 'eggs', nameKu: 'هێلکە', nameAr: 'بيض', nameEn: 'Eggs' },
    ],
  },
  {
    id: 'beverages',
    nameKu: 'نوشیدنییەکان',
    nameAr: 'المشروبات',
    nameEn: 'Beverages',
    icon: '/categories/beverages.png',
    imageUrl: '/categories/beverages.png',
    bgColor: 'bg-[#F0F9FF]',
    legacyCategoryIds: ['drinks', 'tea_drinks'],
    sortOrder: 5,
    isActive: true,
    departmentId: 'grocery',
    subcategories: [
      { id: 'tea_coffee', nameKu: 'چا و قاوە', nameAr: 'شاي وقهوة', nameEn: 'Tea & Coffee' },
      { id: 'water_juice', nameKu: 'ئاو و شەربەت', nameAr: 'مياه وعصائر', nameEn: 'Water & Juices' },
      { id: 'soft_drinks', nameKu: 'خواردنەوەی گازی', nameAr: 'مشروبات غازية', nameEn: 'Soft Drinks' },
    ],
  },
  {
    id: 'water-gas',
    nameKu: 'ئاو و غاز',
    nameAr: 'المياه والغاز',
    nameEn: 'Water & Gas',
    icon: '/categories/beverages.png',
    imageUrl: '/categories/beverages.png',
    bgColor: 'bg-[#E0F2FE]',
    legacyCategoryIds: ['water_gas', 'water', 'gas'],
    sortOrder: 5.5,
    isActive: true,
    departmentId: 'grocery',
    subcategories: [
      { id: 'drinking_water', nameKu: 'ئاوی خواردنەوە و گاڵۆن', nameAr: 'مياه الشرب والغالون', nameEn: 'Drinking Water & Gallons' },
      { id: 'cooking_gas', nameKu: 'بۆتڵی غازی ماڵان', nameAr: 'أسطوانات الغاز المنزلي', nameEn: 'Cooking Gas Cylinders' },
    ],
  },
  {
    id: 'snacks',
    nameKu: 'سووکە ژەم و تنقلات',
    nameAr: 'التسالي والوجبات الخفيفة',
    nameEn: 'Snacks',
    icon: '/categories/snacks.png',
    imageUrl: '/categories/snacks.png',
    bgColor: 'bg-[#FFF1F2]',
    legacyCategoryIds: ['chips', 'biscuits'],
    sortOrder: 6,
    isActive: true,
    departmentId: 'grocery',
    subcategories: [
      { id: 'chips', nameKu: 'چیپس و کەرەکەر', nameAr: 'شيبس ومقرمشات', nameEn: 'Chips & Crisps' },
      { id: 'biscuits', nameKu: 'پسکیت و چۆکلێت', nameAr: 'بسكويت وشوكولاتة', nameEn: 'Biscuits & Chocolate' },
    ],
  },
  {
    id: 'breakfast',
    nameKu: 'نانی بەیانی',
    nameAr: 'الفطور',
    nameEn: 'Breakfast',
    icon: '/categories/breakfast.png',
    imageUrl: '/categories/breakfast.png',
    bgColor: 'bg-[#FEF3C7]',
    legacyCategoryIds: ['breakfast_honey'],
    sortOrder: 7,
    isActive: true,
    departmentId: 'grocery',
    subcategories: [
      { id: 'honey_tahini', nameKu: 'هەنگوین و تەحین', nameAr: 'عسل وراشي', nameEn: 'Honey & Tahini' },
      { id: 'jams_olives', nameKu: 'مرەبا و زەیتوون', nameAr: 'مربى وزيتون', nameEn: 'Jams & Olives' },
    ],
  },
  {
    id: 'baby',
    nameKu: 'پێداویستی منداڵ و ساوا',
    nameAr: 'مستلزمات الأطفال',
    nameEn: 'Baby & Infant',
    icon: '/categories/baby.png',
    imageUrl: '/categories/baby.png',
    bgColor: 'bg-[#F5F3FF]',
    legacyCategoryIds: ['baby_mother'],
    sortOrder: 8,
    isActive: true,
    departmentId: 'grocery',
    subcategories: [
      { id: 'diapers', nameKu: 'دایبی و دەستماڵ', nameAr: 'حفاضات ومناديل', nameEn: 'Diapers & Wipes' },
      { id: 'baby_food', nameKu: 'شیری منداڵ', nameAr: 'حليب وطعام أطفال', nameEn: 'Baby Formula' },
    ],
  },
  {
    id: 'detergents',
    nameKu: 'پاککەرەوە و دەستمال',
    nameAr: 'المنظفات والورقيات',
    nameEn: 'Detergents & Cleaning',
    icon: '/categories/detergents.png',
    imageUrl: '/categories/detergents.png',
    bgColor: 'bg-[#ECFDF5]',
    legacyCategoryIds: ['cleaning', 'cleaning_detergents'],
    sortOrder: 9,
    isActive: true,
    departmentId: 'grocery',
    subcategories: [
      { id: 'detergents', nameKu: 'جلشۆر و قاپشۆر', nameAr: 'مساحيق غسيل وجلي', nameEn: 'Laundry & Dish' },
      { id: 'paper', nameKu: 'کلینیکس و کاغەز', nameAr: 'مناديل وورقيات', nameEn: 'Paper & Tissues' },
    ],
  },
  {
    id: 'canned-frozen',
    nameKu: 'کۆنسێرو و بەستوو',
    nameAr: 'المعلبات والمجمدات',
    nameEn: 'Canned & Frozen',
    icon: '/categories/canned-frozen.png',
    imageUrl: '/categories/canned-frozen.png',
    bgColor: 'bg-[#EFF6FF]',
    legacyCategoryIds: ['canned', 'frozen'],
    sortOrder: 10,
    isActive: true,
    departmentId: 'grocery',
    subcategories: [
      { id: 'canned_veg', nameKu: 'دۆشاو و قتوو', nameAr: 'معجون ومعلبات', nameEn: 'Tomato Paste & Beans' },
      { id: 'ready_meals', nameKu: 'بەستوو و ئامادە', nameAr: 'مجمدات جاهزة', nameEn: 'Frozen Ready' },
    ],
  },
  {
    id: 'spices-condiments',
    nameKu: 'چاشنی و بەهارات',
    nameAr: 'التوابل والبهارات',
    nameEn: 'Spices & Condiments',
    icon: '/categories/spices.png',
    imageUrl: '/categories/spices.png',
    bgColor: 'bg-[#FFF7ED]',
    legacyCategoryIds: ['spices', 'sauces'],
    sortOrder: 11,
    isActive: true,
    departmentId: 'grocery',
    subcategories: [
      { id: 'whole_spices', nameKu: 'بەهارات و هێل', nameAr: 'توابل وهيل', nameEn: 'Spices & Herbs' },
      { id: 'blends', nameKu: 'سۆس و تێکەڵە', nameAr: 'صلصات وخلطات', nameEn: 'Sauces & Blends' },
    ],
  },
  {
    id: 'nuts-sweets',
    nameKu: 'چەرەزات و شیرینی',
    nameAr: 'المكسرات والحلويات',
    nameEn: 'Nuts & Sweets',
    icon: '/categories/nuts.png',
    imageUrl: '/categories/nuts.png',
    bgColor: 'bg-[#FEF2F2]',
    legacyCategoryIds: ['nuts', 'dates_dried'],
    sortOrder: 12,
    isActive: true,
    departmentId: 'grocery',
    subcategories: [
      { id: 'roasted_nuts', nameKu: 'چەرەزاتی برژاو', nameAr: 'مكسرات محمصة', nameEn: 'Roasted Nuts' },
      { id: 'dates_dried', nameKu: 'خورما و میوەی وشک', nameAr: 'تمور وفواكه مجففة', nameEn: 'Dates & Dried Fruit' },
    ],
  },
  {
    id: 'home-lifestyle',
    nameKu: 'کەلوپەلی ناوماڵ',
    nameAr: 'المنزل وأسلوب الحياة',
    nameEn: 'Home & Lifestyle',
    icon: '/categories/home.png',
    imageUrl: '/categories/home.png',
    bgColor: 'bg-[#F8FAFC]',
    legacyCategoryIds: ['home_kitchen', 'home-general'],
    sortOrder: 13,
    isActive: true,
    departmentId: 'grocery',
    subcategories: [
      { id: 'storage', nameKu: 'پێداویستی چێشتخانە', nameAr: 'أدوات المطبخ', nameEn: 'Kitchen Essentials' },
      { id: 'foil_bags', nameKu: 'کیس و فۆیل', nameAr: 'أكياس ورقائق', nameEn: 'Bags & Foil' },
    ],
  },
  {
    id: 'cosmetics-hygiene',
    nameKu: 'ماکیاژ و تەندروستی',
    nameAr: 'التجميل والعناية',
    nameEn: 'Cosmetics & Hygiene',
    icon: '/categories/cosmetics.png',
    imageUrl: '/categories/cosmetics.png',
    bgColor: 'bg-[#FDF2F8]',
    legacyCategoryIds: ['personal_care', 'cosmetics-general'],
    sortOrder: 14,
    isActive: true,
    departmentId: 'grocery',
    subcategories: [
      { id: 'hair_body', nameKu: 'شامپۆ و سابوون', nameAr: 'شامبو وصابون', nameEn: 'Hair & Body' },
      { id: 'oral_care', nameKu: 'ددانی و تەندروستی', nameAr: 'العناية بالفم', nameEn: 'Oral Care' },
    ],
  },
  {
    id: 'petshop',
    nameKu: 'پێت شاپ',
    nameAr: 'مستلزمات الحيوانات',
    nameEn: 'Pet Shop',
    icon: '/categories/petshop.png',
    imageUrl: '/categories/petshop.png',
    bgColor: 'bg-[#FFFBEB]',
    legacyCategoryIds: ['pets'],
    sortOrder: 15,
    isActive: true,
    departmentId: 'grocery',
    subcategories: [
      { id: 'cat_food', nameKu: 'خواردنی پشیلە', nameAr: 'طعام القطط', nameEn: 'Cat Food' },
      { id: 'dog_care', nameKu: 'خواردنی سەگ و چاودێری', nameAr: 'طعام وعناية الحيوانات', nameEn: 'Dog & Pet Care' },
    ],
  },
  {
    id: 'fashion-apparel',
    nameKu: 'پۆشاک و مۆد',
    nameAr: 'الملابس والأزياء',
    nameEn: 'Fashion',
    icon: '/categories/fashion.png',
    imageUrl: '/categories/fashion.png',
    bgColor: 'bg-[#FAFAF9]',
    legacyCategoryIds: ['fashion', 'clothes-general'],
    sortOrder: 16,
    isActive: true,
    departmentId: 'grocery',
    subcategories: [
      { id: 'basics', nameKu: 'پۆشاکی ڕۆژانە', nameAr: 'ملابس يومية', nameEn: 'Everyday Basics' },
    ],
  },
  {
    id: 'electrical-digital',
    nameKu: 'کارەبا و دیجیتاڵ',
    nameAr: 'الكهربائيات والإلكترونيات',
    nameEn: 'Electrical & Digital',
    icon: '/categories/electrical.png',
    imageUrl: '/categories/electrical.png',
    bgColor: 'bg-[#F1F5F9]',
    legacyCategoryIds: ['electrical', 'electronics-general'],
    sortOrder: 17,
    isActive: true,
    departmentId: 'grocery',
    subcategories: [
      { id: 'batteries', nameKu: 'پاتری و شاحنە', nameAr: 'بطاريات وشواحن', nameEn: 'Batteries & Cables' },
    ],
  },
  {
    id: 'staples-coupons',
    nameKu: 'کالاکانی بەشەخۆراک',
    nameAr: 'المواد التموينية',
    nameEn: 'Staples & Essentials',
    icon: '/categories/staples.png',
    imageUrl: '/categories/staples.png',
    bgColor: 'bg-[#ECFDF5]',
    legacyCategoryIds: ['groceries', 'staples'],
    sortOrder: 18,
    isActive: true,
    departmentId: 'grocery',
    subcategories: [
      { id: 'rice', nameKu: 'برنج و شەکر', nameAr: 'أرز وسكر', nameEn: 'Rice & Sugar' },
      { id: 'oils', nameKu: 'زەیت و دۆشاو', nameAr: 'زيوت ومعجون', nameEn: 'Oils & Paste' },
      { id: 'pasta', nameKu: 'نیسک و ماکارۆنی', nameAr: 'بقوليات ومعكرونة', nameEn: 'Lentils & Pasta' },
    ],
  },
  {
    id: 'tobacco',
    nameKu: 'دخانیات',
    nameAr: 'التبغ والولاعات',
    nameEn: 'Tobacco & Lighters',
    icon: '/categories/tobacco.png',
    imageUrl: '/categories/tobacco.png',
    bgColor: 'bg-[#F8FAFC]',
    legacyCategoryIds: ['lighters'],
    sortOrder: 19,
    isActive: true,
    departmentId: 'grocery',
    subcategories: [
      { id: 'lighters', nameKu: 'چەرخ و پێداویستی', nameAr: 'ولاعات وإكسسوارات', nameEn: 'Lighters & Accessories' },
    ],
  },
];

export const DEFAULT_HERO_BANNERS: Banner[] = [
  {
    id: 'banner-daily-deals',
    titleKu: 'داشکاندنی ڕۆژانە تا ٤٠٪ لەسەر شیرەمەنی و تازە',
    titleAr: 'تخفيضات يومية حتى 40% على الألبان والطازج',
    titleEn: 'Up to 40% Off Daily Fresh & Dairy Essentials',
    imageUrl: '/banners/banner-deals.png',
    linkCategoryId: 'dairy-icecream',
    sortOrder: 1,
    isActive: true,
  },
  {
    id: 'banner-pantry-pack',
    titleKu: 'پاکێجی چێشتخانە: زەیت، برنج و خواربار بە نرخی هەرزان',
    titleAr: 'سلة المؤونة: زيت، أرز وبقالة بأفضل سعر',
    titleEn: 'Weekly Pantry Savings — Oil, Rice & Staples',
    imageUrl: '/banners/banner-pantry.png',
    linkCategoryId: 'staples-coupons',
    sortOrder: 2,
    isActive: true,
  },
  {
    id: 'banner-free-delivery',
    titleKu: 'گەیاندنی بێبەرامبەر لەسەر داواکاری سەرووی ٢٠٬٠٠٠ دینار',
    titleAr: 'توصيل مجاني للطلبات فوق 20,000 د.ع خلال 45 دقيقة',
    titleEn: 'Free 45-Min Delivery on Orders Over 20,000 IQD',
    imageUrl: '/banners/banner-delivery.png',
    linkCategoryId: 'fruits-vegetables',
    sortOrder: 3,
    isActive: true,
  },
];

const DEFAULT_19_BY_ID = new Map(ALL_19_CATEGORIES.map((c) => [c.id, c]));

const isLegacyBundledCategoryJpg = (url: string | undefined): boolean => {
  const trimmed = url?.trim() ?? '';
  return trimmed.startsWith('/categories/') && trimmed.endsWith('.jpg');
};

const pickLiveCategoryMedia = (
  liveUrl: string | undefined,
  fallbackUrl: string
): string => {
  const trimmed = liveUrl?.trim() ?? '';
  if (!trimmed || isLegacyBundledCategoryJpg(trimmed)) {
    return fallbackUrl;
  }
  return trimmed;
};

/**
 * Merges live Firestore categories with the canonical 19-category list so:
 * - Admin photo, title, bgColor, and active/hidden changes override defaults immediately.
 * - Legacy bundled `/categories/*.jpg` docs automatically upgrade to the crisp transparent `/categories/*.png` illustrations.
 * - All 19 categories exist out-of-the-box with zero broken icons.
 * - Legacy category aliases (`produce`, `dairy`, `bakery`, etc.) stay attached for product matching.
 */
export function resolveStorefront19Categories(
  liveCategories: Category[]
): StorefrontCategoryDef[] {
  const liveById = new Map<string, Category>();
  for (const cat of liveCategories) {
    liveById.set(cat.id, cat);
  }

  const merged: StorefrontCategoryDef[] = [];

  for (const base of ALL_19_CATEGORIES) {
    const live = liveById.get(base.id);
    if (live) {
      if (!live.isActive) continue;
      const resolvedPhoto = pickLiveCategoryMedia(
        live.imageUrl,
        pickLiveCategoryMedia(live.icon, base.imageUrl ?? base.icon)
      );
      merged.push({
        ...base,
        ...live,
        icon: resolvedPhoto,
        imageUrl: resolvedPhoto,
        bgColor: live.bgColor?.trim() || base.bgColor,
        subcategories:
          Array.isArray(live.subcategories) && live.subcategories.length > 0
            ? live.subcategories
            : base.subcategories,
        legacyCategoryIds: base.legacyCategoryIds,
      });
    } else {
      merged.push(base);
    }
  }

  // Append any custom owner-created grocery categories not already covered by the 19 canonical IDs or their legacy aliases
  const coveredLegacyIds = new Set<string>();
  for (const base of ALL_19_CATEGORIES) {
    coveredLegacyIds.add(base.id);
    for (const alias of base.legacyCategoryIds) {
      coveredLegacyIds.add(alias);
    }
  }

  for (const live of liveCategories) {
    if (!live.isActive) continue;
    if (live.departmentId && live.departmentId !== 'grocery') continue;
    if (DEFAULT_19_BY_ID.has(live.id) || coveredLegacyIds.has(live.id)) continue;
    merged.push({
      ...live,
      icon: live.imageUrl?.trim() || live.icon?.trim() || '/categories/staples.png',
      imageUrl: live.imageUrl?.trim() || '/categories/staples.png',
      bgColor: live.bgColor?.trim() || 'bg-[#F8FAFC]',
      legacyCategoryIds: [],
    });
  }

  return merged.sort((a, b) => a.sortOrder - b.sortOrder);
}

/**
 * Resolves any category ID (canonical 19 ID or legacy ID like 'dairy'/'produce')
 * into its canonical category from the active storefront category list.
 */
export function findCategoryByIdOrAlias(
  categories: Category[],
  categoryId: string | null | undefined
): Category | null {
  if (!categoryId || categoryId === 'all') return null;
  const direct = categories.find((c) => c.id === categoryId);
  if (direct) return direct;
  return (
    categories.find((c) =>
      c.legacyCategoryIds?.includes(categoryId)
    ) ?? null
  );
}
