import { FOOD_CATEGORY_IMAGES } from './foodAssets';
import { buildSeedFoodData } from './foodSeedData';

const built = buildSeedFoodData(FOOD_CATEGORY_IMAGES);

export const SEED_FOOD_CATEGORIES = built.categories;
export const SEED_FOOD_PRODUCTS = built.products;
export { FOOD_CATEGORY_IMAGES };
