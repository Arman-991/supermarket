import { FOOD_CATEGORY_IMAGES } from './foodAssets';
import { HOME_CATEGORY_IMAGES } from './homeAssets';
import type { DepartmentSeedImageMap } from './departmentSeedsPure';
import { resolveLocalImage } from './localImageAssets';

const clothesMensImg = resolveLocalImage(
  'clothes_mens_wear_1796456896529.jpg',
  'https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?auto=format&fit=crop&w=800&q=80'
);
const clothesWomensImg = resolveLocalImage(
  'clothes_womens_fashion_1796456896772.jpg',
  'https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=800&q=80'
);
const deptClothesImg = resolveLocalImage(
  'dept_clothes_1796396835547.jpg',
  'https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?auto=format&fit=crop&w=800&q=80'
);
const cosmeticsSkincareImg = resolveLocalImage(
  'cosmetics_skincare_set_1796456896786.jpg',
  'https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=800&q=80'
);
const cosmeticsPerfumeImg = resolveLocalImage(
  'cosmetics_perfume_makeup_1796456897417.jpg',
  'https://images.unsplash.com/photo-1541643600914-78b084683601?auto=format&fit=crop&w=800&q=80'
);
const deptCosmeticsImg = resolveLocalImage(
  'dept_cosmetics_1796396834153.jpg',
  'https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=800&q=80'
);
const electronicsMobileImg = resolveLocalImage(
  'electronics_mobile_audio_1796456898768.jpg',
  'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80'
);
const electronicsPowerImg = resolveLocalImage(
  'electronics_power_accessories_1796456899214.jpg',
  'https://images.unsplash.com/photo-1583863788434-e58a36330cf0?auto=format&fit=crop&w=800&q=80'
);
const deptElectronicsImg = resolveLocalImage(
  'dept_electronics_1796396835832.jpg',
  'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80'
);

export const DEPARTMENT_SEED_IMAGES: DepartmentSeedImageMap = {
  // Food & Restaurants (6 category-matched photos)
  'food-kurdish': FOOD_CATEGORY_IMAGES['food-kurdish'],
  'food-grill': FOOD_CATEGORY_IMAGES['food-grill'],
  'food-burgers': FOOD_CATEGORY_IMAGES['food-burgers'],
  'food-pizza': FOOD_CATEGORY_IMAGES['food-pizza'],
  'food-shawarma': FOOD_CATEGORY_IMAGES['food-shawarma'],
  'food-desserts': FOOD_CATEGORY_IMAGES['food-desserts'],

  // Clothes (3 cohesive local fashion studio photos with stock fallbacks)
  'clothes-men': clothesMensImg,
  'clothes-women': clothesWomensImg,
  'clothes-kids': deptClothesImg,
  'clothes-shoes': clothesMensImg,
  'clothes-modest': clothesWomensImg,
  'clothes-accessories': deptClothesImg,

  // Cosmetics (3 cohesive local beauty studio photos with stock fallbacks)
  'cosmetics-skincare': cosmeticsSkincareImg,
  'cosmetics-makeup': cosmeticsPerfumeImg,
  'cosmetics-perfumes': cosmeticsPerfumeImg,
  'cosmetics-haircare': deptCosmeticsImg,
  'cosmetics-bodycare': cosmeticsSkincareImg,
  'cosmetics-grooming': deptCosmeticsImg,

  // Home (6 category-matched photos)
  'home-cookware': HOME_CATEGORY_IMAGES['home-cookware'],
  'home-tea-coffee': HOME_CATEGORY_IMAGES['home-tea-coffee'],
  'home-bedding': HOME_CATEGORY_IMAGES['home-bedding'],
  'home-storage': HOME_CATEGORY_IMAGES['home-storage'],
  'home-decor': HOME_CATEGORY_IMAGES['home-decor'],
  'home-appliances': HOME_CATEGORY_IMAGES['home-appliances'],

  // Electronics (3 cohesive local tech studio photos with stock fallbacks)
  'elec-phones': electronicsMobileImg,
  'elec-chargers': electronicsPowerImg,
  'elec-audio': electronicsMobileImg,
  'elec-watches': electronicsMobileImg,
  'elec-powerbanks': electronicsPowerImg,
  'elec-accessories': deptElectronicsImg,
};
