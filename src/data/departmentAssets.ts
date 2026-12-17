import type { DepartmentId } from '../types/grocery';
import { resolveLocalImage } from './localImageAssets';

export const DEPARTMENT_DEFAULT_IMAGES: Record<DepartmentId, string> = {
  grocery: resolveLocalImage(
    'dept_grocery_1796396833948.jpg',
    '/categories/fruits-veg.png'
  ),
  pharmacy: resolveLocalImage(
    'dept_pharmacy_1797503627331.jpg',
    '/categories/cosmetics.png'
  ),
  'flowers-gifts': resolveLocalImage(
    'dept_flowers_gifts_1797503627721.jpg',
    '/categories/fruits-veg.png'
  ),
  cosmetics: resolveLocalImage(
    'dept_cosmetics_1796396834153.jpg',
    '/categories/cosmetics.png'
  ),
  home: resolveLocalImage(
    'dept_home_1796396835071.jpg',
    '/categories/home.png'
  ),
  'food-restaurants': resolveLocalImage(
    'dept_food_restaurants_1796396835907.jpg',
    '/categories/bread-groceries.png'
  ),
  'sweets-nuts': resolveLocalImage(
    'dept_sweets_nuts_1797503627423.jpg',
    '/categories/nuts.png'
  ),
  clothes: resolveLocalImage(
    'dept_clothes_1796396835547.jpg',
    '/categories/fashion.png'
  ),
  'baby-toys': resolveLocalImage(
    'dept_baby_toys_1797503627652.jpg',
    '/categories/baby.png'
  ),
  'pet-shop': resolveLocalImage(
    'dept_pet_shop_1797503626921.jpg',
    '/categories/petshop.png'
  ),
  electronics: resolveLocalImage(
    'dept_electronics_1796396835832.jpg',
    '/categories/electrical.png'
  ),
  'mobile-cards': resolveLocalImage(
    'dept_mobile_cards_1797503628350.jpg',
    '/categories/electrical.png'
  ),
};
