import type { DepartmentId } from '../types/grocery';
import { resolveLocalImage } from './localImageAssets';

export const DEPARTMENT_DEFAULT_IMAGES: Record<DepartmentId, string> = {
  grocery: resolveLocalImage(
    'dept_grocery_1796396833948.jpg',
    'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=800&q=80'
  ),
  clothes: resolveLocalImage(
    'dept_clothes_1796396835547.jpg',
    'https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?auto=format&fit=crop&w=800&q=80'
  ),
  cosmetics: resolveLocalImage(
    'dept_cosmetics_1796396834153.jpg',
    'https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=800&q=80'
  ),
  home: resolveLocalImage(
    'dept_home_1796396835071.jpg',
    'https://images.unsplash.com/photo-1513519245088-0e12902e5a38?auto=format&fit=crop&w=800&q=80'
  ),
  electronics: resolveLocalImage(
    'dept_electronics_1796396835832.jpg',
    'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80'
  ),
  'food-restaurants': resolveLocalImage(
    'dept_food_restaurants_1796396835907.jpg',
    'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=800&q=80'
  ),
};
