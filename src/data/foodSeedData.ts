import type { Category, Product, ProductAddon } from '../types/grocery';

export type FoodCategoryId =
  | 'food-kurdish'
  | 'food-grill'
  | 'food-burgers'
  | 'food-pizza'
  | 'food-shawarma'
  | 'food-desserts';

export interface FoodCategoryDefinition {
  id: FoodCategoryId;
  nameKu: string;
  nameAr: string;
  nameEn: string;
  icon: string;
  sortOrder: number;
}

export interface FoodMealDefinition {
  id: string;
  categoryId: FoodCategoryId;
  nameKu: string;
  nameAr: string;
  nameEn: string;
  size: string;
  ourPrice: number;
  marketPrice: number;
  restaurantName: string;
  prepTime: string;
  descriptionKu: string;
  descriptionAr: string;
  descriptionEn: string;
  section: Product['section'];
  showInDeals?: boolean;
  showInPopular?: boolean;
  isNew?: boolean;
  addons: ProductAddon[];
}

const COMMON_DRINK_ADDON: ProductAddon = {
  id: 'soft-drink',
  nameKu: 'خواردنەوەی گازی سارد',
  nameAr: 'مشروب غازي بارد',
  nameEn: 'Cold Soft Drink',
  price: 1000,
};

const FRIES_ADDON: ProductAddon = {
  id: 'crispy-fries',
  nameKu: 'پەتاتەی سوورکراوە',
  nameAr: 'بطاطا مقلية مقرمشة',
  nameEn: 'Crispy Fries',
  price: 1500,
};

const EXTRA_CHEESE_ADDON: ProductAddon = {
  id: 'extra-cheese',
  nameKu: 'پەنیری زیادە',
  nameAr: 'جبنة إضافية',
  nameEn: 'Extra Cheese',
  price: 1000,
};

const GARLIC_TOUM_ADDON: ProductAddon = {
  id: 'garlic-toum',
  nameKu: 'سۆسی سیر (توومیە)',
  nameAr: 'ثومية إضافية',
  nameEn: 'Extra Garlic Toum',
  price: 500,
};

const LABAN_DOOGH_ADDON: ProductAddon = {
  id: 'fresh-doogh',
  nameKu: 'دۆی سارد و تازە',
  nameAr: 'شنينة / عيران طازج',
  nameEn: 'Fresh Cold Doogh',
  price: 1000,
};

const SAMOON_BREAD_ADDON: ProductAddon = {
  id: 'warm-bread',
  nameKu: 'نانی گەرم (٢ دانە)',
  nameAr: 'خبز ساخن (قطعتان)',
  nameEn: 'Warm Flatbread (2 pcs)',
  price: 750,
};

const EXTRA_PISTACHIO_ADDON: ProductAddon = {
  id: 'extra-pistachio',
  nameKu: 'فستەقی زیادە',
  nameAr: 'فستق حلبي إضافي',
  nameEn: 'Extra Crushed Pistachio',
  price: 1000,
};

const ESPRESSO_SHOT_ADDON: ProductAddon = {
  id: 'extra-shot',
  nameKu: 'شۆتی ئێسپرێسۆی زیادە',
  nameAr: 'شوت إسبريسو إضافي',
  nameEn: 'Extra Espresso Shot',
  price: 1000,
};

export const FOOD_CATEGORY_DEFINITIONS: FoodCategoryDefinition[] = [
  {
    id: 'food-kurdish',
    nameKu: 'خواردنی کوردی',
    nameAr: 'أكلات كردية',
    nameEn: 'Kurdish & Traditional',
    icon: '🍲',
    sortOrder: 101,
  },
  {
    id: 'food-grill',
    nameKu: 'کەباب و برژاو',
    nameAr: 'كباب ومشويات',
    nameEn: 'Kebab & Grill',
    icon: '🍢',
    sortOrder: 102,
  },
  {
    id: 'food-burgers',
    nameKu: 'بەرگەر و فاست فوود',
    nameAr: 'برغر ووجبات سريعة',
    nameEn: 'Burgers & Fast Food',
    icon: '🍔',
    sortOrder: 103,
  },
  {
    id: 'food-pizza',
    nameKu: 'پیتزا و پاستا',
    nameAr: 'بيتزا وباستا',
    nameEn: 'Pizza & Pasta',
    icon: '🍕',
    sortOrder: 104,
  },
  {
    id: 'food-shawarma',
    nameKu: 'شاورمە و ساندویچ',
    nameAr: 'شاورما وساندويش',
    nameEn: 'Shawarma & Sandwiches',
    icon: '🌯',
    sortOrder: 105,
  },
  {
    id: 'food-desserts',
    nameKu: 'شیرینی و کافێ',
    nameAr: 'حلويات وكافيه',
    nameEn: 'Sweets & Cafe',
    icon: '🧁',
    sortOrder: 106,
  },
];

export const FOOD_MEAL_DEFINITIONS: FoodMealDefinition[] = [
  // 1. Kurdish & Traditional
  {
    id: 'meal-citadel-quzi',
    categoryId: 'food-kurdish',
    nameKu: 'قۆزی بەرخی قەڵا لەگەڵ برنج',
    nameAr: 'قوزي لحم غنم القلعة مع الرز',
    nameEn: 'Citadel Slow-Roasted Lamb Quzi',
    size: '1 Person',
    ourPrice: 14000,
    marketPrice: 16500,
    restaurantName: 'Citadel Kurdish Kitchen',
    prepTime: '30 min',
    descriptionKu:
      'گۆشتی بەرخی نەرم و کوڵاو لەسەر برنجی کوردی و بادەم و کشمیش، لەگەڵ شلەی فاسۆلیا و زەڵاتە.',
    descriptionAr:
      'لحم غنم طري مطهو ببطء على أرز بسمتي بالمكسرات والزبيب مع مرق فاصوليا وسلطة طازجة.',
    descriptionEn:
      'Tender slow-braised Erbil lamb shank over saffron basmati rice with toasted almonds, served with bean stew and fresh salad.',
    section: 'popular',
    showInDeals: true,
    showInPopular: true,
    addons: [LABAN_DOOGH_ADDON, SAMOON_BREAD_ADDON, COMMON_DRINK_ADDON],
  },
  {
    id: 'meal-erbil-dolma',
    categoryId: 'food-kurdish',
    nameKu: 'دۆڵمەی گەرمی هەولێری',
    nameAr: 'دولمة أربيلية ساخنة',
    nameEn: 'Traditional Erbil Dolma Platter',
    size: 'Family Plate',
    ourPrice: 9500,
    marketPrice: 11500,
    restaurantName: 'Citadel Kurdish Kitchen',
    prepTime: '25 min',
    descriptionKu:
      'گەڵامێو و پیاز و باینجان و بیبەر پڕکراو بە برنج و قیمە و ترشی سماق، بە گەرمی دەگاتە دەستت.',
    descriptionAr:
      'ورق عنب وبصل وباذنجان وفلفل محشي بالأرز واللحم المفروم بلمسة السماق الكردي.',
    descriptionEn:
      'Hand-rolled grape leaves, onions, eggplant, and peppers stuffed with spiced rice and minced lamb, finished with sumac.',
    section: 'popular',
    showInPopular: true,
    addons: [LABAN_DOOGH_ADDON, SAMOON_BREAD_ADDON, COMMON_DRINK_ADDON],
  },
  {
    id: 'meal-kurdish-biryani',
    categoryId: 'food-kurdish',
    nameKu: 'بریانی مریشک و کشمیش و بادەم',
    nameAr: 'برياني دجاج باللوز والزبيب',
    nameEn: 'Erbil Spiced Chicken Biryani',
    size: '1 Person',
    ourPrice: 8000,
    marketPrice: 9500,
    restaurantName: 'Diwan Home Kitchen',
    prepTime: '25 min',
    descriptionKu:
      'برنجی بۆنداری بریانی لەگەڵ مریشکی سوورکراوە، شەعریە، بادەم و پەتاتەی سوورکراوە و شلەی بامێ.',
    descriptionAr:
      'أرز برياني عطري مع دجاج محمر وشعيرية ولوز وبطاطا مقلية يقدم مع مرق البامية.',
    descriptionEn:
      'Fragrant spiced rice layered with roasted chicken, vermicelli, toasted almonds, and golden potatoes, served with okra stew.',
    section: 'deals',
    showInDeals: true,
    addons: [LABAN_DOOGH_ADDON, COMMON_DRINK_ADDON],
  },

  // 2. Kebab & Grill
  {
    id: 'meal-erbil-lamb-kebab',
    categoryId: 'food-grill',
    nameKu: 'کەبابی خەڵووزی هەولێر (٢ شیش)',
    nameAr: 'كباب أربيل على الفحم (سيخان)',
    nameEn: 'Charcoal Erbil Lamb Kebab (2 Skewers)',
    size: '2 Skewers',
    ourPrice: 10500,
    marketPrice: 12500,
    restaurantName: 'Erbil Grill House',
    prepTime: '25 min',
    descriptionKu:
      'دوو شیش کەبابی گۆشتی بەرخی تازە لەسەر خەڵووز، لەگەڵ تەماتە و بیبەری برژاو و پیازی سماق و نانی گەرم.',
    descriptionAr:
      'سيخان من كباب لحم الغنم الطازج مشوي على الفحم مع طماطم وفلفل مشوي وبصل بالسماق وخبز ساخن.',
    descriptionEn:
      'Two hand-minced fresh lamb kebab skewers flame-grilled over charcoal with charred tomatoes, sumac onions, and warm flatbread.',
    section: 'popular',
    showInDeals: true,
    showInPopular: true,
    addons: [LABAN_DOOGH_ADDON, SAMOON_BREAD_ADDON, GARLIC_TOUM_ADDON, COMMON_DRINK_ADDON],
  },
  {
    id: 'meal-mixed-grill-feast',
    categoryId: 'food-grill',
    nameKu: 'تێکەڵەی برژاوی شاهانە (کەباب و تکە)',
    nameAr: 'مشاوي مشكلة ملكية (كباب وتكة)',
    nameEn: 'Royal Mixed Grill Platter',
    size: '4 Skewers',
    ourPrice: 17500,
    marketPrice: 20500,
    restaurantName: 'Erbil Grill House',
    prepTime: '35 min',
    descriptionKu:
      '٢ شیش کەبابی بەرخ، ١ شیش تکەی گۆشت و ١ شیش شیش تاووق لەگەڵ حومس، زەڵاتە و نانی گەرم.',
    descriptionAr:
      'سيخان كباب غنم وسيخ تكة لحم وسيخ شيش طاووق مع حمص وسلطة وخبز تنور ساخن.',
    descriptionEn:
      '2 lamb kebab skewers, 1 lamb tikka, and 1 marinated shish tawook with creamy hummus, grilled vegetables, and fresh bread.',
    section: 'popular',
    showInPopular: true,
    addons: [LABAN_DOOGH_ADDON, FRIES_ADDON, GARLIC_TOUM_ADDON, COMMON_DRINK_ADDON],
  },
  {
    id: 'meal-shish-tawook',
    categoryId: 'food-grill',
    nameKu: 'شیش تاووقی مریشک لەسەر خەڵووز',
    nameAr: 'شيش طاووق دجاج مشوي على الفحم',
    nameEn: 'Charcoal Chicken Shish Tawook',
    size: '2 Skewers',
    ourPrice: 9000,
    marketPrice: 10500,
    restaurantName: 'Shorsh Charcoal Grill',
    prepTime: '20 min',
    descriptionKu:
      'پارچە سنگی مریشکی مەرینێیتکراو بە ماست و سیر و لیمۆ، لەگەڵ سۆسی توومیە و پەتاتەی سوورکراوە.',
    descriptionAr:
      'مكعبات صدر دجاج متبلة باللبن والثوم والليمون مشوية على الفحم مع ثومية وبطاطا مقلية.',
    descriptionEn:
      'Yogurt-and-lemon marinated chicken breast skewers grilled over charcoal, served with garlic toum, pickles, and fries.',
    section: 'deals',
    showInDeals: true,
    addons: [GARLIC_TOUM_ADDON, FRIES_ADDON, COMMON_DRINK_ADDON],
  },

  // 3. Burgers & Fast Food
  {
    id: 'meal-double-smash-burger',
    categoryId: 'food-burgers',
    nameKu: 'دەبڵ سماش چێز بەرگەر کۆمبۆ',
    nameAr: 'كومبو دبل سماش تشيز برغر',
    nameEn: 'Double Smash Cheeseburger Combo',
    size: 'Burger + Fries',
    ourPrice: 8500,
    marketPrice: 10000,
    restaurantName: 'Empire Smash Burger',
    prepTime: '20 min',
    descriptionKu:
      'دوو پارچە گۆشتی گا بە پەنیری چێدار و سۆسی تایبەت لە نانی بریۆشی گەرم لەگەڵ پەتاتەی سوورکراوە.',
    descriptionAr:
      'قطعتان لحم بقري سماش مع جبنة شيدر وصوص خاص في خبز بريوش طري مع بطاطا مقلية مقرمشة.',
    descriptionEn:
      'Two crispy-edged smashed beef patties with melted aged cheddar, pickles, house sauce on toasted brioche, plus golden fries.',
    section: 'popular',
    showInDeals: true,
    showInPopular: true,
    addons: [EXTRA_CHEESE_ADDON, FRIES_ADDON, COMMON_DRINK_ADDON],
  },
  {
    id: 'meal-crispy-chicken-burger',
    categoryId: 'food-burgers',
    nameKu: 'بەرگەری مریشکی کریسپی زینگەر',
    nameAr: 'برغر دجاج كريسبي زنجر',
    nameEn: 'Crispy Zinger Chicken Burger',
    size: 'Burger + Fries',
    ourPrice: 7000,
    marketPrice: 8500,
    restaurantName: 'Empire Smash Burger',
    prepTime: '18 min',
    descriptionKu:
      'سنگی مریشکی تورت و برژاو لەگەڵ کاهوو، پەنیر و سۆسی مایۆنیزی کەمێک توون لەگەڵ پەتاتە.',
    descriptionAr:
      'صدر دجاج مقرمش ومتبل مع خس وجبنة وصوص مايونيز حار خفيف يقدم مع بطاطا مقلية.',
    descriptionEn:
      'Crunchy buttermilk-fried chicken fillet topped with crisp lettuce, cheddar, and mildly spiced mayo, served with seasoned fries.',
    section: 'new',
    isNew: true,
    addons: [EXTRA_CHEESE_ADDON, GARLIC_TOUM_ADDON, COMMON_DRINK_ADDON],
  },
  {
    id: 'meal-crispy-chicken-box',
    categoryId: 'food-burgers',
    nameKu: 'بۆکسی ٥ پارچە مریشکی کریسپی',
    nameAr: 'بوكس ٥ قطع دجاج كريسبي',
    nameEn: '5-Piece Crispy Chicken Strips Box',
    size: '5 Pcs + Fries',
    ourPrice: 7500,
    marketPrice: 9000,
    restaurantName: 'Ankawa Fried Chicken',
    prepTime: '20 min',
    descriptionKu:
      '٥ پارچە سنگی مریشکی کریسپی گەرم لەگەڵ پەتاتە، سەڵاتەی کۆڵسڵۆ، سەموون و سۆسی سیر.',
    descriptionAr:
      '٥ قطع ستريبس دجاج مقرمش مع بطاطا وسلطة كول سلو وصمون وصوص ثوم.',
    descriptionEn:
      'Five golden hand-breaded chicken tenders with crispy fries, creamy coleslaw, garlic dip, and warm bun.',
    section: 'deals',
    showInDeals: true,
    addons: [EXTRA_CHEESE_ADDON, GARLIC_TOUM_ADDON, COMMON_DRINK_ADDON],
  },

  // 4. Pizza & Pasta
  {
    id: 'meal-pepperoni-pizza',
    categoryId: 'food-pizza',
    nameKu: 'پیتزای پێپەرۆنی فڕنی دار (گەورە)',
    nameAr: 'بيتزا بيبروني فرن الحطب (كبير)',
    nameEn: 'Wood-Fired Pepperoni Pizza (Large)',
    size: '12 inch · 8 Slices',
    ourPrice: 11500,
    marketPrice: 13500,
    restaurantName: 'Napolitana Erbil',
    prepTime: '25 min',
    descriptionKu:
      'هەویری ئیتاڵی تەنک بە سۆسی تەماتەی تازە، پەنیری مۆزارێلای نەرم و پێپەرۆنی حەڵاڵی برژاو.',
    descriptionAr:
      'عجينة إيطالية هشة مع صلصة طماطم طازجة وجبنة موزاريلا وبيبروني حلال مشوي في فرن الحطب.',
    descriptionEn:
      'Hand-stretched artisan dough topped with crushed San Marzano tomato sauce, melted mozzarella, and crispy beef pepperoni.',
    section: 'popular',
    showInDeals: true,
    showInPopular: true,
    addons: [EXTRA_CHEESE_ADDON, GARLIC_TOUM_ADDON, COMMON_DRINK_ADDON],
  },
  {
    id: 'meal-margherita-pizza',
    categoryId: 'food-pizza',
    nameKu: 'پیتزای مارگێریتا بە پەنیر و ڕیحانە',
    nameAr: 'بيتزا مارغريتا بالجبن والريحان',
    nameEn: 'Classic Margherita Pizza',
    size: '12 inch · 8 Slices',
    ourPrice: 9000,
    marketPrice: 10500,
    restaurantName: 'Napolitana Erbil',
    prepTime: '22 min',
    descriptionKu:
      'سۆسی تەماتەی ئیتاڵی، پەنیری مۆزارێلای تازە، گەڵای ڕیحانە و زەیتی زەیتوونی پاک.',
    descriptionAr:
      'صلصة طماطم إيطالية مع جبنة موزاريلا طازجة وأوراق الريحان ورشة زيت زيتون بكر.',
    descriptionEn:
      'Stone-baked pizza with rich tomato sauce, creamy mozzarella, fresh sweet basil leaves, and extra-virgin olive oil.',
    section: 'deals',
    showInDeals: true,
    addons: [EXTRA_CHEESE_ADDON, COMMON_DRINK_ADDON],
  },
  {
    id: 'meal-chicken-alfredo-pasta',
    categoryId: 'food-pizza',
    nameKu: 'پاستای فێتۆچینی ئەلفرێدۆی مریشک',
    nameAr: 'باستا فيتوتشيني ألفريدو بالدجاج',
    nameEn: 'Creamy Chicken Alfredo Fettuccine',
    size: '1 Bowl',
    ourPrice: 9500,
    marketPrice: 11000,
    restaurantName: 'Napolitana Erbil',
    prepTime: '20 min',
    descriptionKu:
      'پاستای فێتۆچینی لە سۆسی کرێمی پەنیری پارمێزان و قارچک لەگەڵ پارچە مریشکی برژاو.',
    descriptionAr:
      'مكرونة فيتوتشيني بصلصة الكريمة وجبنة البارميزان والفطر مع شرائح الدجاج المشوي.',
    descriptionEn:
      'Silky fettuccine tossed in rich parmesan cream sauce with sauteed mushrooms and grilled herbed chicken breast.',
    section: 'new',
    isNew: true,
    addons: [EXTRA_CHEESE_ADDON, COMMON_DRINK_ADDON],
  },

  // 5. Shawarma & Sandwiches
  {
    id: 'meal-chicken-shawarma-arabi',
    categoryId: 'food-shawarma',
    nameKu: 'شاورمەی مریشکی عەرەبی لەگەڵ پەتاتە',
    nameAr: 'وجبة شاورما دجاج عربي مع بطاطا',
    nameEn: 'Chicken Shawarma Arabi Box',
    size: 'Cut Wrap + Fries',
    ourPrice: 5500,
    marketPrice: 7000,
    restaurantName: 'Ankawa Shawarma King',
    prepTime: '15 min',
    descriptionKu:
      'شاورمەی مریشکی برژاو لە نانی ساجی گەرم و بڕاو، لەگەڵ پەتاتەی سوورکراوە، تڕشی و سۆسی توومیە.',
    descriptionAr:
      'شاورما دجاج مشوية على السيخ في خبز صاج مقرمش مقطعة مع بطاطا مقلية ومخلل وثومية.',
    descriptionEn:
      'Toasted saj chicken shawarma sliced into bites, served with golden fries, pickles, and signature creamy garlic toum.',
    section: 'popular',
    showInDeals: true,
    showInPopular: true,
    addons: [EXTRA_CHEESE_ADDON, GARLIC_TOUM_ADDON, FRIES_ADDON, COMMON_DRINK_ADDON],
  },
  {
    id: 'meal-beef-shawarma-saj',
    categoryId: 'food-shawarma',
    nameKu: 'شاورمەی گۆشتی گەورەی ساج',
    nameAr: 'شاورما لحم صاج حجم كبير',
    nameEn: 'Large Beef Saj Shawarma Wrap',
    size: 'Large Wrap',
    ourPrice: 5000,
    marketPrice: 6000,
    restaurantName: 'Ankawa Shawarma King',
    prepTime: '15 min',
    descriptionKu:
      'شاورمەی گۆشتی تازە لەگەڵ سۆسی تاهینی، پیازی سماق، تەماتە و تڕشی لە نانی ساجی گەرم.',
    descriptionAr:
      'شاورما لحم طازجة مع صوص الطحينة وبصل بالسماق وطماطم ومخلل في خبز صاج محمص.',
    descriptionEn:
      'Spit-roasted spiced beef strips wrapped in toasted saj bread with tahini sauce, sumac onions, tomato, and pickles.',
    section: 'popular',
    showInPopular: true,
    addons: [FRIES_ADDON, GARLIC_TOUM_ADDON, COMMON_DRINK_ADDON],
  },
  {
    id: 'meal-chicken-fajita-sub',
    categoryId: 'food-shawarma',
    nameKu: 'ساندویچی فاهیتای مریشک و پەنیر',
    nameAr: 'ساندويش فاهيتا دجاج بالجبنة',
    nameEn: 'Cheesy Chicken Fajita Sub',
    size: 'Sub + Fries',
    ourPrice: 6500,
    marketPrice: 8000,
    restaurantName: 'Gulan Sandwich Bar',
    prepTime: '18 min',
    descriptionKu:
      'مریشکی سوورکراوە لەگەڵ بیبەری ڕەنگاوڕەنگ، قارچک و پەنیری مۆزارێلای تواوە لە سەموونی فەڕەنسی.',
    descriptionAr:
      'دجاج متبل مع فلفل ألوان وفطر وجبنة موزاريلا ذائبة في صمون فرنسي طازج.',
    descriptionEn:
      'Sizzling spiced chicken with bell peppers, onions, mushrooms, and melted mozzarella in a toasted sub roll with fries.',
    section: 'new',
    isNew: true,
    addons: [EXTRA_CHEESE_ADDON, FRIES_ADDON, COMMON_DRINK_ADDON],
  },

  // 6. Sweets & Cafe
  {
    id: 'meal-pistachio-baklava',
    categoryId: 'food-desserts',
    nameKu: 'پاقڵاوەی فستەقی قەیسەری (٥٠٠ گرام)',
    nameAr: 'بقلاوة فستق حلبي القيسرية (٥٠٠ غم)',
    nameEn: 'Qaysari Pistachio Baklava Box',
    size: '500g Box',
    ourPrice: 9000,
    marketPrice: 11000,
    restaurantName: 'Qaysari Sweets & Cafe',
    prepTime: '15 min',
    descriptionKu:
      'پاقڵاوەی تورت و تازە پڕکراو بە فستەقی سەوزی عەنتابی و شیلەی سووک، ئامادەی میوانی و خێزان.',
    descriptionAr:
      'بقلاوة مقرمشة طازجة محشوة بالفستق الحلبي الأخضر الفاخر مع قطر خفيف.',
    descriptionEn:
      'Crisp golden filo pastry layers generously filled with roasted green pistachios and light blossom syrup.',
    section: 'popular',
    showInDeals: true,
    showInPopular: true,
    addons: [EXTRA_PISTACHIO_ADDON],
  },
  {
    id: 'meal-hot-kunafa',
    categoryId: 'food-desserts',
    nameKu: 'کونافەی گەرمی پەنیر و فستەق',
    nameAr: 'كنافة نابلسية ساخنة بالجبن والفستق',
    nameEn: 'Hot Cheese & Pistachio Kunafa',
    size: '2 Portions',
    ourPrice: 6500,
    marketPrice: 8000,
    restaurantName: 'Qaysari Sweets & Cafe',
    prepTime: '18 min',
    descriptionKu:
      'کونافەی گەرمی تازە برژاو بە پەنیری نەرم و فستەقی سەوز و شیلەی جیاکراو.',
    descriptionAr:
      'كنافة ساخنة مقرمشة محشوة بالجبنة الذائبة ومزينة بالفستق الحلبي مع قطر جانبي.',
    descriptionEn:
      'Freshly baked golden kunafa with stretchy sweet cheese, crushed green pistachio, and warm syrup on the side.',
    section: 'popular',
    showInPopular: true,
    addons: [EXTRA_PISTACHIO_ADDON],
  },
  {
    id: 'meal-iced-spanish-latte',
    categoryId: 'food-desserts',
    nameKu: 'ئایس سپانیش لاتێ (گەورە)',
    nameAr: 'آيس سبانيش لاتيه (كبير)',
    nameEn: 'Iced Spanish Latte (Large)',
    size: '450 ml',
    ourPrice: 4500,
    marketPrice: 5500,
    restaurantName: 'Qaysari Sweets & Cafe',
    prepTime: '12 min',
    descriptionKu:
      'قاوەی ئێسپرێسۆی تازە لەگەڵ شیری سارد و شیری چڕکراو، سارد و تامخۆش.',
    descriptionAr:
      'إسبريسو طازج محضر مع حليب بارد وحليب مكثف محلى ومكعبات الثلج.',
    descriptionEn:
      'Double-shot freshly pulled espresso poured over chilled milk, sweetened condensed milk, and crystal ice.',
    section: 'new',
    isNew: true,
    addons: [ESPRESSO_SHOT_ADDON],
  },
];

export function buildSeedFoodData(
  imageByCategory: Record<FoodCategoryId, string>
): { categories: Category[]; products: Product[] } {
  const categories: Category[] = FOOD_CATEGORY_DEFINITIONS.map((def) => ({
    id: def.id,
    nameKu: def.nameKu,
    nameAr: def.nameAr,
    nameEn: def.nameEn,
    icon: def.icon,
    imageUrl: imageByCategory[def.id],
    subcategories: [],
    sortOrder: def.sortOrder,
    isActive: true,
    departmentId: 'food-restaurants',
  }));

  const products: Product[] = FOOD_MEAL_DEFINITIONS.map((def) => ({
    id: def.id,
    categoryId: def.categoryId,
    subcategoryId: '',
    nameKu: def.nameKu,
    nameAr: def.nameAr,
    nameEn: def.nameEn,
    size: def.size,
    ourPrice: def.ourPrice,
    marketPrice: def.marketPrice,
    imageUrl: imageByCategory[def.categoryId],
    section: def.section,
    inStock: true,
    showInDeals: Boolean(def.showInDeals),
    showInPopular: Boolean(def.showInPopular),
    isNew: Boolean(def.isNew),
    isActive: true,
    departmentId: 'food-restaurants',
    restaurantName: def.restaurantName,
    prepTime: def.prepTime,
    descriptionKu: def.descriptionKu,
    descriptionAr: def.descriptionAr,
    descriptionEn: def.descriptionEn,
    addons: def.addons,
  }));

  return { categories, products };
}
