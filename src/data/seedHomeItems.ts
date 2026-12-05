import { HOME_CATEGORY_IMAGES } from './homeAssets';
import { buildSeedHomeData } from './homeSeedData';

const built = buildSeedHomeData(HOME_CATEGORY_IMAGES);

export { HOME_CATEGORY_IMAGES };
export const SEED_HOME_CATEGORIES = built.categories;
export const SEED_HOME_PRODUCTS = built.products;
