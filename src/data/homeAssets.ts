import type { HomeCategoryId } from './homeSeedData';
import { resolveLocalImage } from './localImageAssets';

export const HOME_CATEGORY_IMAGES: Record<HomeCategoryId, string> = {
  'home-cookware': resolveLocalImage(
    'home_cookware_kitchen_1796455361482.jpg',
    'https://images.unsplash.com/photo-1556911220-bff31c812dba?auto=format&fit=crop&w=800&q=80'
  ),
  'home-tea-coffee': resolveLocalImage(
    'home_tea_coffee_1796455362379.jpg',
    'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=800&q=80'
  ),
  'home-bedding': resolveLocalImage(
    'home_bedding_towels_1796455362727.jpg',
    'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?auto=format&fit=crop&w=800&q=80'
  ),
  'home-storage': resolveLocalImage(
    'home_storage_organizers_1796455364115.jpg',
    'https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=800&q=80'
  ),
  'home-decor': resolveLocalImage(
    'home_decor_lighting_1796455364603.jpg',
    'https://images.unsplash.com/photo-1513519245088-0e12902e5a38?auto=format&fit=crop&w=800&q=80'
  ),
  'home-appliances': resolveLocalImage(
    'home_small_appliances_1796455364428.jpg',
    'https://images.unsplash.com/photo-1570222094114-d054a817e56b?auto=format&fit=crop&w=800&q=80'
  ),
};
