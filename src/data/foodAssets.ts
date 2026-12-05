import type { FoodCategoryId } from './foodSeedData';
import { resolveLocalImage } from './localImageAssets';

export const FOOD_CATEGORY_IMAGES: Record<FoodCategoryId, string> = {
  'food-kurdish': resolveLocalImage(
    'food_kurdish_platter_1796454950464.jpg',
    'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=800&q=80'
  ),
  'food-grill': resolveLocalImage(
    'food_kebab_grill_1796454950166.jpg',
    'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=800&q=80'
  ),
  'food-burgers': resolveLocalImage(
    'food_smash_burger_1796454951412.jpg',
    'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=800&q=80'
  ),
  'food-pizza': resolveLocalImage(
    'food_woodfired_pizza_1796454951270.jpg',
    'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=800&q=80'
  ),
  'food-shawarma': resolveLocalImage(
    'food_chicken_shawarma_1796454952295.jpg',
    'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?auto=format&fit=crop&w=800&q=80'
  ),
  'food-desserts': resolveLocalImage(
    'food_baklava_cafe_1796454953287.jpg',
    'https://images.unsplash.com/photo-1519676867240-f03562e64548?auto=format&fit=crop&w=800&q=80'
  ),
};
