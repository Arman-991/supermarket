import type { Language } from '../types/grocery';

/**
 * Suppermart Centralized Copy & Editorial Strings (Part 1 Foundation).
 *
 * Positioning rules:
 * - Written by hand in plain, natural Sorani Kurdish first (short sentences, concrete promises),
 *   plus matching English and Arabic.
 * - Leads with: one stop for Erbil families at LOWER PRICES THAN THE BAZAAR + Cash on Delivery.
 * - NEVER leads with delivery speed or claims "20-minute delivery" / "fast delivery".
 */

export const SITE_CANONICAL_URL = 'https://suppermart1.netlify.app/';
export const OG_IMAGE_ABSOLUTE_URL =
  'https://suppermart1.netlify.app/og-suppermart-erbil.webp';
export const STORE_WHATSAPP_DIGITS = '9647507442404';
export const STORE_WHATSAPP_URL = `https://wa.me/${STORE_WHATSAPP_DIGITS}`;

export interface SuppermartCopySet {
  meta: {
    title: string;
    description: string;
    ogTitle: string;
    ogDescription: string;
    ogImageAlt: string;
  };
  nav: {
    home: string;
    departments: string;
    deals: string;
    orders: string;
    club: string;
    profile: string;
    basket: string;
  };
  home: {
    eyebrow: string;
    headline: string;
    subheadline: string;
    primaryCta: string;
    secondaryCta: string;
    searchPlaceholder: string;
    departmentsHeading: string;
    featuredHeading: string;
    erbilScopeNote: string;
  };
  basketComparison: {
    title: string;
    subtitle: string;
    bazaarColumn: string;
    suppermartColumn: string;
    savingsLabel: string;
    bazaarTotalLabel: string;
    suppermartTotalLabel: string;
    youSaveLabel: string;
    todoFootnote: string;
    shopBasketCta: string;
  };
  cashOnDelivery: {
    title: string;
    body: string;
    bulletCheckAtDoor: string;
    bulletPayCash: string;
    bulletNoCardNeeded: string;
  };
  club: {
    name: string;
    title: string;
    summary: string;
    tiersSummary: string;
    normalBaselineNote: string;
    ctaLabel: string;
  };
  receipt: {
    title: string;
    orderNumberLabel: string;
    itemsTotalLabel: string;
    bazaarSavingsLabel: string;
    deliveryFeeLabel: string;
    freeDeliveryLabel: string;
    cashDueLabel: string;
    paymentMethodValue: string;
    closingNote: string;
    whatsappHelpLabel: string;
  };
  noscript: {
    heading: string;
    body: string;
    whatsappCta: string;
  };
}

export const SUPPERMART_STRINGS: Record<Language, SuppermartCopySet> = {
  ku: {
    meta: {
      title: 'Suppermart — پێداویستی ماڵ و سەوزە و خواردن بە نرخی کەمتر لە بازاڕ لە هەولێر',
      description:
        'یەک شوێن بۆ سەوزە و میوەی تازە، پێداویستی ڕۆژانە، خواردن و بەشەکانی دیکە لە هەولێر بە نرخی کەمتر لە بازاڕ. پارەدان بە کاش لە بەردەرگا.',
      ogTitle: 'Suppermart هەولێر — هەموو پێداویستی ماڵ بە نرخی کەمتر لە بازاڕ',
      ogDescription:
        'سەبەتەی خێزانی هەرزانتر لە بازاڕ بۆ خێزانەکانی هەولێر. پشکنینی کاڵا و پارەدانی کاش لە کاتی وەرگرتن، لەگەڵ پاشەکەوتی SupperMart Club.',
      ogImageAlt: 'سەبەتەی سەوزە و میوەی تازەی Suppermart بە نرخی کەمتر لە بازاڕ لە هەولێر',
    },
    nav: {
      home: 'سەرەکی',
      departments: 'بەشەکان',
      deals: 'داشکاندنەکان',
      orders: 'داواکارییەکان',
      club: 'کڵەب',
      profile: 'پڕۆفایل',
      basket: 'سەبەتە',
    },
    home: {
      eyebrow: 'هەولێر · پارەدانی کاش لە بەردەرگا',
      headline: 'پێداویستی ماڵ بە نرخی کەمتر لە بازاڕ.',
      subheadline:
        'سەوزە و میوەی تازە، خواردنی ڕۆژانە و هەموو بەشەکانی ماڵ لە یەک سەبەتەدا بۆ خێزانەکانی هەولێر.',
      primaryCta: 'دەستبکە بە کڕین',
      secondaryCta: 'بەراوردی نرخی بازاڕ ببینە',
      searchPlaceholder: 'گەڕان بۆ برنج، تەماتە، هێلکە، نان، پاککەرەوە...',
      departmentsHeading: 'هەموو بەشەکانی Suppermart',
      featuredHeading: 'پێداویستییە ڕۆژانەکان بە نرخی کەمتر',
      erbilScopeNote: 'گەیاندن بۆ گەڕەکەکانی هەولێر، ڕۆژانە ٠٨:٠٠ تا ٢٣:٠٠.',
    },
    basketComparison: {
      title: 'سەبەتەی ئاسایی خێزان لە هەولێر',
      subtitle: 'بەراوردی نرخی کاڵا سەرەکییەکانی ماڵ لەگەڵ نرخی ئاسایی بازاڕ.',
      bazaarColumn: 'نرخی بازاڕ',
      suppermartColumn: 'Suppermart',
      savingsLabel: 'پاشەکەوت',
      bazaarTotalLabel: 'کۆی بازاڕ',
      suppermartTotalLabel: 'کۆی Suppermart',
      youSaveLabel: 'لەم سەبەتەیەدا پاشەکەوتی دەکەیت',
      todoFootnote:
        'تێبینی: هەندێک نرخی بەراوردی بازاڕ هەفتانە لە بازاڕەکانی هەولێر نوێ دەکرێنەوە و پشتڕاست دەکرێن.',
      shopBasketCta: 'هەڵبژاردنی پێداویستییەکان',
    },
    cashOnDelivery: {
      title: 'پارەدان بە کاش لە بەردەرگا',
      body: 'پێویست بە کارتی بانک نییە. داواکارییەکەت تۆمار بکە و لە کاتی وەرگرتنی کاڵاکان پارەکە بە دیناری عێراقی بدە.',
      bulletCheckAtDoor: 'سەیری سەبەتەکەت بکە پێش پارەدان.',
      bulletPayCash: 'پارەدان بە دیناری عێراقی لە بەردەرگای ماڵ.',
      bulletNoCardNeeded: 'بێ کارتی بانک و بێ تێچووی شاراوە.',
    },
    club: {
      name: 'SupperMart Club',
      title: 'پاشەکەوتی زیاتر بە کارتی SupperMart Club',
      summary:
        'بۆ ئەو خێزانانەی هەفتانە کڕین دەکەن: داشکاندنی ڕاستەوخۆ، کاش بانکی زیاتر، و گەیاندنی خۆڕایی بە کەمترین بڕ.',
      tiersSummary: 'ئاستەکان: Silver · Gold · Platinum · VIP',
      normalBaselineNote:
        'بەکارهێنەری ئاسایی: گەیاندنی خۆڕایی لە ٣٠,٠٠٠ د.ع بەسەرەوە و ١٪ کاش بانک.',
      ctaLabel: 'بینینی کارتەکانی کڵەب',
    },
    receipt: {
      title: 'وەسڵی داواکاری Suppermart',
      orderNumberLabel: 'ژمارەی داواکاری',
      itemsTotalLabel: 'کۆی کاڵاکان',
      bazaarSavingsLabel: 'پاشەکەوتت بەرامبەر بازاڕ',
      deliveryFeeLabel: 'کرێی گەیاندن',
      freeDeliveryLabel: 'خۆڕایی',
      cashDueLabel: 'بڕی پارەی کاش لە بەردەرگا',
      paymentMethodValue: 'کاش لە کاتی وەرگرتن (IQD)',
      closingNote: 'سوپاس بۆ متمانەت بە Suppermart. هەر پرسیارێکت هەبێت لە واتساپ وەڵامت دەدەینەوە.',
      whatsappHelpLabel: 'پەیوەندی لە ڕێگەی واتساپ',
    },
    noscript: {
      heading: 'Suppermart هەولێر — پێداویستی ماڵ بە نرخی کەمتر لە بازاڕ',
      body: 'جاڤاسکریپت لە وێبگەڕەکەتدا کارا نییە، بەڵام دەتوانیت ڕاستەوخۆ لە ڕێگەی واتساپەوە لیستەکەت بنێریت و پارە لە بەردەرگا بە کاش بدەیت.',
      whatsappCta: 'داواکردن لە ڕێگەی واتساپەوە',
    },
  },
  en: {
    meta: {
      title: 'Suppermart — Groceries & Home Essentials Below Bazaar Prices in Erbil',
      description:
        'One stop for fresh produce, daily groceries, food, and home essentials in Erbil at lower prices than the bazaar. Pay cash on delivery.',
      ogTitle: 'Suppermart Erbil — Everyday Groceries Below Bazaar Prices',
      ogDescription:
        'Save on your family basket in Erbil compared to regular bazaar prices. Cash on delivery plus SupperMart Club savings.',
      ogImageAlt: 'Suppermart Erbil fresh produce and daily essentials basket below bazaar prices',
    },
    nav: {
      home: 'Home',
      departments: 'Departments',
      deals: 'Savings',
      orders: 'Orders',
      club: 'Club',
      profile: 'Account',
      basket: 'Basket',
    },
    home: {
      eyebrow: 'Erbil · Cash on Delivery',
      headline: 'Home essentials for less than the bazaar.',
      subheadline:
        'Fresh produce, daily groceries, food, and household staples in one order for Erbil families.',
      primaryCta: 'Start shopping',
      secondaryCta: 'Compare bazaar basket',
      searchPlaceholder: 'Search rice, tomatoes, eggs, bread, detergent...',
      departmentsHeading: 'All Suppermart Departments',
      featuredHeading: 'Daily essentials below bazaar prices',
      erbilScopeNote: 'Delivering across Erbil neighborhoods daily, 08:00 to 23:00.',
    },
    basketComparison: {
      title: 'Usual Erbil Family Basket',
      subtitle: 'Real price comparison on everyday kitchen staples against regular bazaar rates.',
      bazaarColumn: 'Bazaar',
      suppermartColumn: 'Suppermart',
      savingsLabel: 'Saved',
      bazaarTotalLabel: 'Bazaar total',
      suppermartTotalLabel: 'Suppermart total',
      youSaveLabel: 'You save on this basket',
      todoFootnote:
        'Note: Bazaar reference prices are reviewed weekly across Erbil markets; items marked TODO are pending fresh verification.',
      shopBasketCta: 'Browse daily staples',
    },
    cashOnDelivery: {
      title: 'Pay Cash on Delivery',
      body: 'No bank card needed. Place your order and pay in Iraqi Dinars when your basket arrives at your door.',
      bulletCheckAtDoor: 'Inspect your basket before paying.',
      bulletPayCash: 'Pay in IQD cash at your doorstep.',
      bulletNoCardNeeded: 'No bank card required and no hidden fees.',
    },
    club: {
      name: 'SupperMart Club',
      title: 'Save more every week with SupperMart Club',
      summary:
        'Built for regular Erbil household shopping: instant cart discounts, higher Cash Bank rewards, and lower free-delivery thresholds.',
      tiersSummary: 'Tiers: Silver · Gold · Platinum · VIP',
      normalBaselineNote:
        'Standard customers: free delivery from 30,000 IQD and 1% Cash Bank.',
      ctaLabel: 'See Club cards',
    },
    receipt: {
      title: 'Suppermart Order Receipt',
      orderNumberLabel: 'Order number',
      itemsTotalLabel: 'Items subtotal',
      bazaarSavingsLabel: 'Saved vs. bazaar',
      deliveryFeeLabel: 'Delivery fee',
      freeDeliveryLabel: 'Free',
      cashDueLabel: 'Cash due at door',
      paymentMethodValue: 'Cash on Delivery (IQD)',
      closingNote: 'Thank you for shopping with Suppermart. Message us on WhatsApp anytime for help.',
      whatsappHelpLabel: 'Message on WhatsApp',
    },
    noscript: {
      heading: 'Suppermart Erbil — Groceries Below Bazaar Prices',
      body: 'JavaScript is off in your browser. You can still send your shopping list directly on WhatsApp and pay cash at your door.',
      whatsappCta: 'Order via WhatsApp',
    },
  },
  ar: {
    meta: {
      title: 'Suppermart — مقاضي البيت والخضار بأسعار أقل من السوق في أربيل',
      description:
        'مكان واحد للخضار والفواكه الطازجة ومستلزمات البيت اليومية في أربيل بأسعار أقل من السوق. الدفع نقداً عند الاستلام.',
      ogTitle: 'Suppermart أربيل — مستلزمات البيت بأسعار أقل من السوق',
      ogDescription:
        'وفّر في سلة عائلتك اليومية في أربيل مقارنة بأسعار السوق. الدفع كاش عند الباب مع توفير SupperMart Club.',
      ogImageAlt: 'سلة خضار وفواكه ومقاضي Suppermart بأسعار أقل من السوق في أربيل',
    },
    nav: {
      home: 'الرئيسية',
      departments: 'الأقسام',
      deals: 'التوفير',
      orders: 'طلباتي',
      club: 'النادي',
      profile: 'حسابي',
      basket: 'السلة',
    },
    home: {
      eyebrow: 'أربيل · الدفع نقداً عند الاستلام',
      headline: 'مستلزمات بيتك بأسعار أقل من السوق.',
      subheadline:
        'خضار وفواكه طازجة ومواد غذائية وأقسام المنزل اليومية في طلب واحد لعائلات أربيل.',
      primaryCta: 'ابدأ التسوق',
      secondaryCta: 'قارن سلة السوق',
      searchPlaceholder: 'ابحث عن أرز، طماطم، بيض، خبز، منظفات...',
      departmentsHeading: 'جميع أقسام Suppermart',
      featuredHeading: 'أساسيات يومية بأسعار أقل من السوق',
      erbilScopeNote: 'التوصيل لأحياء أربيل يومياً من 08:00 حتى 23:00.',
    },
    basketComparison: {
      title: 'سلة العائلة المعتادة في أربيل',
      subtitle: 'مقارنة واضحة لأسعار المواد الأساسية اليومية مقابل أسعار السوق العادية.',
      bazaarColumn: 'سعر السوق',
      suppermartColumn: 'Suppermart',
      savingsLabel: 'التوفير',
      bazaarTotalLabel: 'مجموع السوق',
      suppermartTotalLabel: 'مجموع Suppermart',
      youSaveLabel: 'توفّر في هذه السلة',
      todoFootnote:
        'ملاحظة: تتم مراجعة أسعار السوق المرجعية أسبوعياً في أسواق أربيل وتحديثها باستمرار.',
      shopBasketCta: 'تصفح المواد الأساسية',
    },
    cashOnDelivery: {
      title: 'الدفع نقداً عند الاستلام',
      body: 'لا تحتاج إلى بطاقة بنكية. أرسل طلبك وادفع بالدينار العراقي عند وصول السلة إلى بابك.',
      bulletCheckAtDoor: 'تأكد من أغراضك قبل الدفع.',
      bulletPayCash: 'الدفع نقداً بالدينار العراقي عند الباب.',
      bulletNoCardNeeded: 'بدون بطاقة بنكية وبدون رسوم مخفية.',
    },
    club: {
      name: 'SupperMart Club',
      title: 'توفير أكبر أسبوعياً مع بطاقة SupperMart Club',
      summary:
        'للعائلات التي تتسوق أسبوعياً في أربيل: خصم فوري على السلة، كاش بنك أعلى، وتوصيل مجاني بحد أدنى أقل.',
      tiersSummary: 'الفئات: Silver · Gold · Platinum · VIP',
      normalBaselineNote:
        'المستخدم العادي: توصيل مجاني من 30,000 د.ع وكاش بنك 1%.',
      ctaLabel: 'عرض بطاقات النادي',
    },
    receipt: {
      title: 'إيصال طلب Suppermart',
      orderNumberLabel: 'رقم الطلب',
      itemsTotalLabel: 'مجموع المواد',
      bazaarSavingsLabel: 'توفيرك مقارنة بالسوق',
      deliveryFeeLabel: 'أجرة التوصيل',
      freeDeliveryLabel: 'مجاني',
      cashDueLabel: 'المبلغ النقدي عند الاستلام',
      paymentMethodValue: 'نقداً عند الاستلام (د.ع)',
      closingNote: 'شكراً لثقتك بـ Suppermart. تواصل معنا على واتساب في أي وقت.',
      whatsappHelpLabel: 'تواصل عبر واتساب',
    },
    noscript: {
      heading: 'Suppermart أربيل — مستلزمات البيت بأسعار أقل من السوق',
      body: 'جافاسكريبت غير مفعّلة في متصفحك. يمكنك إرسال قائمة مشترياتك مباشرة عبر واتساب والدفع نقداً عند الباب.',
      whatsappCta: 'اطلب عبر واتساب',
    },
  },
};

export function getSuppermartStrings(language: Language): SuppermartCopySet {
  return SUPPERMART_STRINGS[language] ?? SUPPERMART_STRINGS.ku;
}
