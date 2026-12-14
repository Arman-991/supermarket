import { APP_CONFIG } from '../config/appConfig';
import type { Banner, Category, Product, StoreSettings } from '../types/grocery';
import { DEFAULT_HERO_BANNERS } from './categories';
import { DEFAULT_15_CATEGORIES } from './defaultCategories';

export const HERO_IMAGE = '/banners/banner-deals.png';
const IMG_TOMATOES = '/src/assets/images/prod_vine_tomatoes_1795087970471.jpg';
const IMG_POMEGRANATES = '/src/assets/images/prod_pomegranates_1795087970182.jpg';
const IMG_CUCUMBERS = '/src/assets/images/prod_cucumbers_1795087971662.jpg';
const IMG_YOGURT = '/src/assets/images/prod_mountain_yogurt_1795087970641.jpg';
const IMG_MILK_DAIRY = '/products/whole-milk-dairy.jpg';
const IMG_FLATBREAD = '/src/assets/images/prod_sesame_flatbread_1795087971803.jpg';
const IMG_OLIVE_OIL = '/src/assets/images/prod_olive_oil_1795087970555.jpg';
const IMG_HONEY = '/src/assets/images/prod_wildflower_honey_1795087970611.jpg';
const IMG_TEA = '/src/assets/images/prod_cardamom_tea_1795087971403.jpg';

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  storeName: APP_CONFIG.brandName,
  whatsappPhone: '9647507442404',
  deliveryFee: 2500,
  minimumOrder: 10000,
  isStoreOpen: true,
  deliveryHoursText: {
    ku: 'ڕۆژانە ٠٨:٠٠ – ٢٣:٠٠ · گەیاندن لە ٤٥ خولەکدا لە هەولێر',
    ar: 'يومياً 08:00 – 23:00 · توصيل خلال 45 دقيقة في أربيل',
    en: 'Daily 08:00 – 23:00 · 45 min delivery across Erbil',
  },
  maxOrdersPerHour: 3,
  themeColor: '#15663C',
  primaryColor: '#15663C',
  logoUrl: APP_CONFIG.logoUrl,
  homeSections: [
    { id: 'deals', visible: true, sortOrder: 1 },
    { id: 'popular', visible: true, sortOrder: 2 },
    { id: 'new', visible: true, sortOrder: 3 },
    { id: 'recommended', visible: true, sortOrder: 4 },
  ],
  contactLinks: [
    {
      id: 'contact-whatsapp',
      type: 'whatsapp',
      labelKu: 'واتساپی فرۆشگا',
      labelAr: 'واتساب المتجر',
      labelEn: 'WhatsApp Support',
      url: 'https://wa.me/9647507442404',
      visible: true,
      sortOrder: 1,
    },
    {
      id: 'contact-phone',
      type: 'phone',
      labelKu: 'پەیوەندی تەلەفۆنی',
      labelAr: 'اتصال هاتفي',
      labelEn: 'Call Store',
      url: 'tel:+9647507442404',
      visible: true,
      sortOrder: 2,
    },
    {
      id: 'contact-instagram',
      type: 'instagram',
      labelKu: 'ئینستاگرام',
      labelAr: 'إنستغرام',
      labelEn: 'Instagram',
      url: 'https://instagram.com',
      visible: true,
      sortOrder: 3,
    },
    {
      id: 'contact-facebook',
      type: 'facebook',
      labelKu: 'فەیسبووک',
      labelAr: 'فيسبوك',
      labelEn: 'Facebook',
      url: 'https://facebook.com',
      visible: true,
      sortOrder: 4,
    },
  ],
};

export const SEED_BANNERS: Banner[] = DEFAULT_HERO_BANNERS;

export const SEED_CATEGORIES: Category[] = DEFAULT_15_CATEGORIES;

type SeedProductInput = Omit<Product, 'isActive'>;

const RAW_SEED_PRODUCTS: SeedProductInput[] = [
  // 1. Fresh Produce (5)
  { id: 'prod-01', categoryId: 'produce', subcategoryId: 'vegetables', nameKu: 'تەماتەی فرێش ١ کگم', nameAr: 'طماطم طازجة 1 كغم', nameEn: 'Fresh Tomatoes 1kg', size: '1 kg', ourPrice: 1250, marketPrice: 1750, referencePrice: 1750, imageUrl: IMG_TOMATOES, section: 'deals', showInDeals: true },
  { id: 'prod-02', categoryId: 'produce', subcategoryId: 'fruits', nameKu: 'هەناری سووری هەڵەبجە', nameAr: 'رمان حلبجة الأحمر', nameEn: 'Halabja Ruby Pomegranates', size: '1.5 kg', ourPrice: 3500, marketPrice: 4500, referencePrice: 4500, imageUrl: IMG_POMEGRANATES, section: 'popular' },
  { id: 'prod-03', categoryId: 'produce', subcategoryId: 'vegetables', nameKu: 'خەیاری وردی شەقڵاوە', nameAr: 'خيار بلدي شقلاوة', nameEn: 'Shaqlawa Crisp Cucumbers', size: '1 kg', ourPrice: 1000, marketPrice: 1500, referencePrice: 1500, imageUrl: IMG_CUCUMBERS, section: 'popular' },
  { id: 'prod-04', categoryId: 'produce', subcategoryId: 'vegetables', nameKu: 'پەتاتەی زەردی خۆماڵی', nameAr: 'بطاطا صفراء محلية', nameEn: 'Local Yellow Potatoes', size: '2 kg', ourPrice: 1500, marketPrice: 2000, referencePrice: 2000, imageUrl: '/categories/fruits-veg.png', section: 'deals', showInDeals: true },
  { id: 'prod-05', categoryId: 'produce', subcategoryId: 'herbs', nameKu: 'دەستەی نەعنا و کەرەوز و ڕێحان', nameAr: 'باقة نعناع وكرفس وريحان', nameEn: 'Fresh Mint, Parsley & Basil Bundle', size: '3 bunches', ourPrice: 750, marketPrice: 1000, imageUrl: IMG_CUCUMBERS, section: 'recommended' },

  // 2. Dairy & Ice Cream (8)
  { id: 'prod-06', categoryId: 'dairy', subcategoryId: 'yogurt', nameKu: 'ماستی یۆنانی ١ کگم', nameAr: 'لبن يوناني 1 كغم', nameEn: 'Greek Yogurt 1kg', size: '1 kg', ourPrice: 3250, marketPrice: 4000, referencePrice: 4000, imageUrl: IMG_YOGURT, section: 'popular' },
  { id: 'prod-07', categoryId: 'dairy', subcategoryId: 'yogurt', nameKu: 'لابنەی تورکی ٥٠٠ گرام', nameAr: 'لبنة تركية 500 غرام', nameEn: 'Turkish Labneh 500g', size: '500 g', ourPrice: 2750, marketPrice: 3500, referencePrice: 3500, imageUrl: IMG_MILK_DAIRY, section: 'deals', showInDeals: true },
  { id: 'prod-08', categoryId: 'meat', subcategoryId: 'eggs', nameKu: 'تەبەقی هێلکەی تازە ٣٠ دانە', nameAr: 'طبق بيض مزرعة 30 بيضة', nameEn: 'Farm Eggs 30pcs', size: '30 pcs', ourPrice: 5250, marketPrice: 6250, referencePrice: 6250, imageUrl: '/categories/meat-eggs.png', section: 'deals', showInDeals: true },
  { id: 'prod-09', categoryId: 'dairy', subcategoryId: 'milk', nameKu: 'شیری پڕچەوری تازە ١ لیتر', nameAr: 'حليب كامل الدسم 1 لتر', nameEn: 'Whole Milk 1L', size: '1 L', ourPrice: 1750, marketPrice: 2250, referencePrice: 2250, imageUrl: IMG_MILK_DAIRY, section: 'deals', showInDeals: true },
  { id: 'prod-10', categoryId: 'dairy', subcategoryId: 'cheese', nameKu: 'پەنیری چیدەر ٢٠٠ گرام', nameAr: 'جبنة شيدر 200 غرام', nameEn: 'Cheddar Cheese 200g', size: '200 g', ourPrice: 3000, marketPrice: 3750, referencePrice: 3750, imageUrl: '/categories/dairy.png', section: 'popular' },
  { id: 'prod-61', categoryId: 'dairy', subcategoryId: 'cheese', nameKu: 'کەرەی خوێدار ٢٠٠ گرام', nameAr: 'زبدة مملحة 200 غرام', nameEn: 'Salted Butter 200g', size: '200 g', ourPrice: 2500, marketPrice: 3000, referencePrice: 3000, imageUrl: IMG_MILK_DAIRY, section: 'popular' },
  { id: 'prod-62', categoryId: 'dairy', subcategoryId: 'milk', nameKu: 'خامەی چێشتلێنان ٥٠٠ مل', nameAr: 'كريمة طبخ 500 مل', nameEn: 'Cooking Cream 500ml', size: '500 ml', ourPrice: 3500, marketPrice: 4250, referencePrice: 4250, imageUrl: '/categories/dairy.png', section: 'new' },
  { id: 'prod-63', categoryId: 'dairy', subcategoryId: 'cheese', nameKu: 'پەنیری کرێمی کیری', nameAr: 'جبنة كيري كريمية', nameEn: 'Kiri Cream Cheese', size: '216 g', ourPrice: 3750, marketPrice: 4500, referencePrice: 4500, imageUrl: IMG_YOGURT, section: 'deals', showInDeals: true },

  // 3. Bakery (5)
  { id: 'prod-11', categoryId: 'bakery', subcategoryId: 'flatbread', nameKu: 'نانی گەرمی کونجی تەنوور', nameAr: 'خبز تنور بالسمسم', nameEn: 'Stone-Baked Sesame Flatbread', size: '3 loaves', ourPrice: 1000, marketPrice: 1250, imageUrl: IMG_FLATBREAD, section: 'popular' },
  { id: 'prod-12', categoryId: 'bakery', subcategoryId: 'flatbread', nameKu: 'سەموونی بەردی عێراقی', nameAr: 'صمون حجري عراقي', nameEn: 'Iraqi Stone-Oven Samoon', size: '8 pcs', ourPrice: 1000, marketPrice: 1000, imageUrl: IMG_FLATBREAD, section: 'popular' },
  { id: 'prod-13', categoryId: 'bakery', subcategoryId: 'flatbread', nameKu: 'نانی تیری گەنمی تەواو', nameAr: 'خبز رقاق بر كامل', nameEn: 'Whole Wheat Thin Flatbread', size: '6 pcs', ourPrice: 1500, marketPrice: 1750, imageUrl: IMG_FLATBREAD, section: 'recommended' },
  { id: 'prod-14', categoryId: 'bakery', subcategoryId: 'pastries', nameKu: 'کولیچەی خورما و گوێز', nameAr: 'كليجة بالتمر والجوز', nameEn: 'Date & Walnut Kleicha Box', size: '500 g', ourPrice: 4500, marketPrice: 5500, imageUrl: IMG_FLATBREAD, section: 'new' },
  { id: 'prod-15', categoryId: 'bakery', subcategoryId: 'pastries', nameKu: 'سەموونی تۆستی نەرم', nameAr: 'خبز توست طري', nameEn: 'Soft Sliced Toast Bread', size: '600 g', ourPrice: 2000, marketPrice: 2250, imageUrl: IMG_FLATBREAD, section: 'recommended' },

  // 4. Meat & Poultry (5)
  { id: 'prod-16', categoryId: 'meat', subcategoryId: 'poultry', nameKu: 'سنگی مریشکی تازەی بێ ئێسک', nameAr: 'صدور دجاج طازجة بدون عظم', nameEn: 'Fresh Boneless Chicken Breast', size: '1 kg', ourPrice: 6500, marketPrice: 7500, imageUrl: HERO_IMAGE, section: 'deals' },
  { id: 'prod-17', categoryId: 'meat', subcategoryId: 'poultry', nameKu: 'مریشکی تەواوی تازەی خۆماڵی', nameAr: 'دجاج كامل طازج محلي', nameEn: 'Whole Fresh Local Chicken', size: '1.3 kg', ourPrice: 5500, marketPrice: 6250, imageUrl: HERO_IMAGE, section: 'popular' },
  { id: 'prod-18', categoryId: 'meat', subcategoryId: 'red_meat', nameKu: 'گۆشتی بەرخی قیمەکراو', nameAr: 'لحم غنم مفروم طازج', nameEn: 'Fresh Minced Lamb', size: '500 g', ourPrice: 9500, marketPrice: 10500, imageUrl: HERO_IMAGE, section: 'recommended' },
  { id: 'prod-19', categoryId: 'meat', subcategoryId: 'red_meat', nameKu: 'تیکەی گۆشتی گوێرەکە', nameAr: 'مكعبات لحم عجل طري', nameEn: 'Tender Beef Stew Cubes', size: '500 g', ourPrice: 8500, marketPrice: 9500, imageUrl: HERO_IMAGE, section: 'new' },
  { id: 'prod-20', categoryId: 'meat', subcategoryId: 'poultry', nameKu: 'ڕانی مریشکی تازە', nameAr: 'أفخاذ دجاج طازجة', nameEn: 'Fresh Chicken Drumsticks', size: '1 kg', ourPrice: 4250, marketPrice: 5000, imageUrl: HERO_IMAGE, section: 'deals' },

  // 5. Groceries & Staples (5)
  { id: 'prod-21', categoryId: 'groceries', subcategoryId: 'rice', nameKu: 'برنجی بەسمەتی دەنک درێژ', nameAr: 'أرز بسمتي حبة طويلة', nameEn: 'Long-Grain Basmati Rice', size: '5 kg', ourPrice: 11500, marketPrice: 13000, imageUrl: IMG_FLATBREAD, section: 'deals' },
  { id: 'prod-22', categoryId: 'groceries', subcategoryId: 'rice', nameKu: 'برنجی کوردی ئاکرێ', nameAr: 'أرز عقرة الكردي', nameEn: 'Akre Kurdish Short-Grain Rice', size: '2 kg', ourPrice: 7500, marketPrice: 8500, imageUrl: IMG_FLATBREAD, section: 'recommended' },
  { id: 'prod-23', categoryId: 'groceries', subcategoryId: 'pasta', nameKu: 'نیسکی سووری هاڕاو', nameAr: 'عدس أحمر مجروش', nameEn: 'Red Split Lentils', size: '1 kg', ourPrice: 2250, marketPrice: 2750, imageUrl: IMG_FLATBREAD, section: 'popular' },
  { id: 'prod-24', categoryId: 'groceries', subcategoryId: 'rice', nameKu: 'بڕوێشی زەردی ورد', nameAr: 'برغل أصفر ناعم', nameEn: 'Fine Golden Bulgur', size: '1 kg', ourPrice: 1750, marketPrice: 2000, imageUrl: IMG_FLATBREAD, section: 'recommended' },
  { id: 'prod-25', categoryId: 'groceries', subcategoryId: 'pasta', nameKu: 'شەعرییەی برژاو بۆ برنج', nameAr: 'شعيرية محمصة للأرز', nameEn: 'Roasted Vermicelli Noodles', size: '500 g', ourPrice: 1000, marketPrice: 1250, imageUrl: IMG_FLATBREAD, section: 'popular' },

  // 6. Oils & Canned (5)
  { id: 'prod-26', categoryId: 'groceries', subcategoryId: 'oils', nameKu: 'زەیتی زەیتوونی سروشتی بەعشیقە', nameAr: 'زيت زيتون بكر بعشيقة', nameEn: 'Bashiqa Cold-Pressed Olive Oil', size: '500 ml', ourPrice: 9500, marketPrice: 11500, imageUrl: IMG_OLIVE_OIL, section: 'deals' },
  { id: 'prod-27', categoryId: 'groceries', subcategoryId: 'oils', nameKu: 'زەیتی گوڵەبەڕۆژەی چێشتلێنان', nameAr: 'زيت دوار الشمس للطبخ', nameEn: 'Pure Sunflower Cooking Oil', size: '1.8 L', ourPrice: 4000, marketPrice: 4750, imageUrl: IMG_OLIVE_OIL, section: 'popular' },
  { id: 'prod-28', categoryId: 'canned', subcategoryId: 'canned_veg', nameKu: 'دۆشاوی تەماتەی خەست', nameAr: 'معجون طماطم مركز', nameEn: 'Double Concentrated Tomato Paste', size: '800 g', ourPrice: 2000, marketPrice: 2500, imageUrl: IMG_TOMATOES, section: 'deals' },
  { id: 'prod-29', categoryId: 'spices', subcategoryId: 'whole_spices', nameKu: 'ڕوبەهەناری سروشتی هەڵەبجە', nameAr: 'دبس رمان حلبجة الطبيعي', nameEn: 'Halabja Natural Pomegranate Molasses', size: '500 ml', ourPrice: 5500, marketPrice: 6500, imageUrl: IMG_POMEGRANATES, section: 'recommended' },
  { id: 'prod-30', categoryId: 'canned', subcategoryId: 'canned_veg', nameKu: 'نۆکی کوڵاوی ئامادە', nameAr: 'حمص حب مسلوق جاهز', nameEn: 'Cooked Whole Chickpeas', size: '400 g', ourPrice: 1000, marketPrice: 1250, imageUrl: IMG_OLIVE_OIL, section: 'new' },

  // 7. Tea & Drinks (5)
  { id: 'prod-31', categoryId: 'beverages', subcategoryId: 'tea_coffee', nameKu: 'چای ڕەشی سیلانی بە هێل', nameAr: 'شاي سيلاني أسود بالهيل', nameEn: 'Ceylon Black Tea with Cardamom', size: '400 g', ourPrice: 6250, marketPrice: 7500, imageUrl: IMG_TEA, section: 'popular' },
  { id: 'prod-32', categoryId: 'beverages', subcategoryId: 'tea_coffee', nameKu: 'قاوەی قەزوانی کوردی', nameAr: 'قهوة القزوان الكردية', nameEn: 'Kurdish Qazwan Pistachio Coffee', size: '250 g', ourPrice: 4500, marketPrice: 5250, imageUrl: IMG_TEA, section: 'recommended' },
  { id: 'prod-33', categoryId: 'beverages', subcategoryId: 'water_juice', nameKu: 'سێتێک ئاوی کانزایی شاخاوی', nameAr: 'صندوق مياه معدنية جبلية', nameEn: 'Mountain Mineral Water Pack', size: '12 x 500 ml', ourPrice: 2000, marketPrice: 2500, imageUrl: IMG_TEA, section: 'deals' },
  { id: 'prod-34', categoryId: 'beverages', subcategoryId: 'water_juice', nameKu: 'شەربەتی هەناری سروشتی ١٠٠٪', nameAr: 'عصير رمان طبيعي 100%', nameEn: '100% Pure Pomegranate Juice', size: '1 L', ourPrice: 3250, marketPrice: 3750, imageUrl: IMG_POMEGRANATES, section: 'new' },
  { id: 'prod-35', categoryId: 'beverages', subcategoryId: 'water_juice', nameKu: 'دۆی ساردی نەعنادار', nameAr: 'شنينة باردة بالنعناع', nameEn: 'Chilled Mint Yogurt Drink (Doogh)', size: '1 L', ourPrice: 1500, marketPrice: 1750, imageUrl: IMG_YOGURT, section: 'popular' },

  // 8. Breakfast & Honey (5)
  { id: 'prod-36', categoryId: 'breakfast', subcategoryId: 'honey_tahini', nameKu: 'هەنگوینی گوڵی شاخاوی زاگرۆس', nameAr: 'عسل أزهار جبال زاغروس', nameEn: 'Zagros Mountain Wildflower Honey', size: '500 g', ourPrice: 15500, marketPrice: 18000, imageUrl: IMG_HONEY, section: 'deals' },
  { id: 'prod-37', categoryId: 'breakfast', subcategoryId: 'honey_tahini', nameKu: 'تەحینی کونجی ئامێدی', nameAr: 'راشي سمسم العمادية', nameEn: 'Amedi Stone-Ground Sesame Tahini', size: '500 g', ourPrice: 4500, marketPrice: 5250, imageUrl: IMG_HONEY, section: 'popular' },
  { id: 'prod-38', categoryId: 'breakfast', subcategoryId: 'honey_tahini', nameKu: 'دۆشاوی خورمای خاوێن', nameAr: 'دبس تمر صافي', nameEn: 'Pure Iraqi Date Syrup', size: '500 g', ourPrice: 2500, marketPrice: 3000, imageUrl: IMG_HONEY, section: 'recommended' },
  { id: 'prod-39', categoryId: 'breakfast', subcategoryId: 'jams_olives', nameKu: 'زەیتوونی سەوزی بێ ناوک', nameAr: 'زيتون أخضر منزوع النوى', nameEn: 'Pitted Green Table Olives', size: '450 g', ourPrice: 3000, marketPrice: 3500, imageUrl: IMG_OLIVE_OIL, section: 'recommended' },
  { id: 'prod-40', categoryId: 'breakfast', subcategoryId: 'jams_olives', nameKu: 'مرەبای هەنجیری شاخاوی', nameAr: 'مربى التين الجبلي', nameEn: 'Mountain Fig Preserve Jam', size: '400 g', ourPrice: 3250, marketPrice: 3750, imageUrl: IMG_HONEY, section: 'new' },

  // 9. Nuts & Snacks (5)
  { id: 'prod-41', categoryId: 'nuts', subcategoryId: 'roasted_nuts', nameKu: 'گوێزی هەورامان پاککراو', nameAr: 'جوز هورامان مقشر', nameEn: 'Shelled Hawraman Walnuts', size: '400 g', ourPrice: 7500, marketPrice: 8750, imageUrl: IMG_HONEY, section: 'recommended' },
  { id: 'prod-42', categoryId: 'nuts', subcategoryId: 'dates_dried', nameKu: 'خورمای خەستاوی نەرم', nameAr: 'تمر خستاوي طري', nameEn: 'Soft Khastawi Dates', size: '1 kg', ourPrice: 3000, marketPrice: 3500, imageUrl: IMG_HONEY, section: 'popular' },
  { id: 'prod-43', categoryId: 'nuts', subcategoryId: 'roasted_nuts', nameKu: 'فستقی برژاوی خوێدار', nameAr: 'فستق حلبي محمص مملح', nameEn: 'Roasted Salted Pistachios', size: '300 g', ourPrice: 6000, marketPrice: 7000, imageUrl: IMG_TEA, section: 'deals' },
  { id: 'prod-44', categoryId: 'snacks', subcategoryId: 'biscuits', nameKu: 'پسکیتی چای کلاسیک', nameAr: 'بسكويت شاي كلاسيكي', nameEn: 'Classic Tea Biscuits Pack', size: '400 g', ourPrice: 1250, marketPrice: 1500, imageUrl: IMG_FLATBREAD, section: 'popular' },
  { id: 'prod-45', categoryId: 'snacks', subcategoryId: 'biscuits', nameKu: 'گەزۆی سلێمانی بە فستق', nameAr: 'من السما السليمانية بالفستق', nameEn: 'Sulaymaniyah Pistachio Gazzo', size: '350 g', ourPrice: 5000, marketPrice: 5750, imageUrl: IMG_HONEY, section: 'new' },

  // 10. Spices & Seasoning (5)
  { id: 'prod-46', categoryId: 'spices', subcategoryId: 'whole_spices', nameKu: 'سماقی سووری ئاکرێ', nameAr: 'سماق أحمر عقرة', nameEn: 'Akre Crimson Ground Sumac', size: '200 g', ourPrice: 2500, marketPrice: 3250, imageUrl: IMG_POMEGRANATES, section: 'recommended' },
  { id: 'prod-47', categoryId: 'spices', subcategoryId: 'whole_spices', nameKu: 'هێلی سەوزی هیندی پلە یەک', nameAr: 'هيل أخضر هندي درجة أولى', nameEn: 'Premium Whole Green Cardamom', size: '100 g', ourPrice: 4500, marketPrice: 5250, imageUrl: IMG_TEA, section: 'popular' },
  { id: 'prod-48', categoryId: 'spices', subcategoryId: 'blends', nameKu: 'بەهاراتی بریانی هەولێر', nameAr: 'بهارات برياني أربيل', nameEn: 'Erbil Signature Biryani Spice', size: '150 g', ourPrice: 2000, marketPrice: 2500, imageUrl: IMG_TEA, section: 'deals' },
  { id: 'prod-49', categoryId: 'spices', subcategoryId: 'blends', nameKu: 'بەهاراتی یاپراخ و دۆڵمە', nameAr: 'بهارات دولمة ويبرق', nameEn: 'Dolma & Stuffed Veg Seasoning', size: '150 g', ourPrice: 2000, marketPrice: 2250, imageUrl: IMG_TEA, section: 'new' },
  { id: 'prod-50', categoryId: 'spices', subcategoryId: 'whole_spices', nameKu: 'خوێی دەریایی سروشتی', nameAr: 'ملح بحري طبيعي', nameEn: 'Natural Fine Sea Salt', size: '750 g', ourPrice: 750, marketPrice: 1000, imageUrl: IMG_YOGURT, section: 'popular' },

  // 11. Baby & Personal Care (5)
  { id: 'prod-51', categoryId: 'baby', subcategoryId: 'diapers', nameKu: 'دایبی منداڵ قەبارە ٤ (نەرم)', nameAr: 'حفاضات أطفال مقاس 4', nameEn: 'Soft Comfort Baby Diapers Size 4', size: '44 pcs', ourPrice: 12500, marketPrice: 14500, imageUrl: IMG_YOGURT, section: 'deals' },
  { id: 'prod-52', categoryId: 'baby', subcategoryId: 'diapers', nameKu: 'دەستماڵی تەڕی بێ بۆن بۆ منداڵ', nameAr: 'مناديل مبللة للأطفال بدون عطر', nameEn: 'Fragrance-Free Baby Wipes', size: '72 wipes', ourPrice: 1750, marketPrice: 2250, imageUrl: IMG_YOGURT, section: 'popular' },
  { id: 'prod-53', categoryId: 'personal_care', subcategoryId: 'hair_body', nameKu: 'شامپۆی ڕۆژانەی گەڵای زەیتوون', nameAr: 'شامبو يومي بخلاصة الزيتون', nameEn: 'Olive Leaf Daily Shampoo', size: '400 ml', ourPrice: 4000, marketPrice: 4750, imageUrl: IMG_OLIVE_OIL, section: 'recommended' },
  { id: 'prod-54', categoryId: 'personal_care', subcategoryId: 'hair_body', nameKu: 'سابوونی دەستی شل بە نەعنا', nameAr: 'غسول يدين سائل بالنعناع', nameEn: 'Mint Liquid Hand Wash', size: '500 ml', ourPrice: 2250, marketPrice: 2750, imageUrl: IMG_CUCUMBERS, section: 'new' },
  { id: 'prod-55', categoryId: 'personal_care', subcategoryId: 'oral_care', nameKu: 'هەویری ددانی تازەبەخش', nameAr: 'معجون أسنان منعش', nameEn: 'Fresh Mint Toothpaste', size: '100 ml', ourPrice: 2000, marketPrice: 2500, imageUrl: IMG_YOGURT, section: 'popular' },

  // 12. Cleaning & Home Kitchen (5)
  { id: 'prod-56', categoryId: 'cleaning', subcategoryId: 'detergents', nameKu: 'شۆرەری قاپ بە لیمۆی سروشتی', nameAr: 'سائل جلي بالليمون الطبيعي', nameEn: 'Lemon Dishwashing Liquid', size: '750 ml', ourPrice: 2000, marketPrice: 2500, referencePrice: 2500, imageUrl: '/categories/detergents.png', section: 'deals', showInDeals: true },
  { id: 'prod-57', categoryId: 'cleaning', subcategoryId: 'detergents', nameKu: 'تایتی جلشۆری ئۆتۆماتیک', nameAr: 'مسحوق غسيل أوتوماتيك', nameEn: 'Automatic Laundry Detergent', size: '3 kg', ourPrice: 8500, marketPrice: 9750, referencePrice: 9750, imageUrl: '/categories/detergents.png', section: 'deals', showInDeals: true },
  { id: 'prod-58', categoryId: 'cleaning', subcategoryId: 'paper', nameKu: 'کلینیکسی چێشتخانەی ٣ چین', nameAr: 'مناديل مطبخ 3 طبقات', nameEn: '3-Ply Kitchen Paper Towels', size: '4 rolls', ourPrice: 3000, marketPrice: 3500, imageUrl: '/categories/detergents.png', section: 'popular' },
  { id: 'prod-59', categoryId: 'cleaning', subcategoryId: 'paper', nameKu: 'پاکەتی کلینیکسی دەموچاو', nameAr: 'عبوة مناديل وجه ناعمة', nameEn: 'Soft Facial Tissue Pack', size: '5 boxes', ourPrice: 4500, marketPrice: 5250, imageUrl: '/categories/detergents.png', section: 'recommended' },
  { id: 'prod-60', categoryId: 'home_kitchen', subcategoryId: 'storage', nameKu: 'کیسی خۆڵی ئەستووری قایم', nameAr: 'أكياس نفايات سميكة قوية', nameEn: 'Heavy-Duty Kitchen Trash Bags', size: '30 bags', ourPrice: 1750, marketPrice: 2000, imageUrl: '/categories/home.png', section: 'new' },

  // 13. Extra Core Grocery & New 19-Category Items (Cola, Chips, Petshop, Fashion, Electrical, Tobacco)
  { id: 'prod-64', categoryId: 'beverages', subcategoryId: 'soft_drinks', nameKu: 'کۆلا ١.٥ لیتر', nameAr: 'كولا 1.5 لتر', nameEn: 'Cola 1.5L', size: '1.5 L', ourPrice: 1250, marketPrice: 1500, referencePrice: 1500, imageUrl: '/categories/beverages.png', section: 'deals', showInDeals: true },
  { id: 'prod-65', categoryId: 'snacks', subcategoryId: 'chips', nameKu: 'چیپسی پەتاتەی خوێدار', nameAr: 'شيبس بطاطا مملح', nameEn: 'Salted Potato Chips', size: '160 g', ourPrice: 1500, marketPrice: 2000, referencePrice: 2000, imageUrl: '/categories/snacks.png', section: 'deals', showInDeals: true },
  { id: 'prod-66', categoryId: 'petshop', subcategoryId: 'cat_food', nameKu: 'خواردنی وشکی پشیلە ١ کگم', nameAr: 'طعام قطط جاف 1 كغم', nameEn: 'Dry Cat Food 1kg', size: '1 kg', ourPrice: 5500, marketPrice: 6500, referencePrice: 6500, imageUrl: '/categories/petshop.png', section: 'popular' },
  { id: 'prod-67', categoryId: 'fashion-apparel', subcategoryId: 'basics', nameKu: 'گۆرەوی لۆکەی ڕۆژانە ٣ جووت', nameAr: 'جوارب قطنية يومية 3 أزواج', nameEn: 'Everyday Cotton Socks 3-Pack', size: '3 pairs', ourPrice: 4000, marketPrice: 5000, imageUrl: '/categories/fashion.png', section: 'recommended' },
  { id: 'prod-68', categoryId: 'electrical-digital', subcategoryId: 'batteries', nameKu: 'پاتری قەڵەمی AA پاکەتی ٨ دانە', nameAr: 'بطاريات AA عبوة 8 قطع', nameEn: 'Alkaline AA Batteries 8-Pack', size: '8 pcs', ourPrice: 3500, marketPrice: 4250, referencePrice: 4250, imageUrl: '/categories/electrical.png', section: 'popular' },
  { id: 'prod-69', categoryId: 'tobacco', subcategoryId: 'lighters', nameKu: 'چەرخی گازی قایم ٢ دانە', nameAr: 'ولاعات غاز عملية 2 قطعة', nameEn: 'Classic Windproof Lighters 2-Pack', size: '2 pcs', ourPrice: 1500, marketPrice: 2000, imageUrl: '/categories/tobacco.png', section: 'recommended' },
];

export const SEED_PRODUCTS: Product[] = RAW_SEED_PRODUCTS.map((item) => ({
  ...item,
  isActive: true,
}));
