import type { Category, DepartmentId, Product } from '../types/grocery';
import { DEPARTMENT_SEED_IMAGES } from './departmentSeedAssets';
import {
  NON_GROCERY_DEPARTMENTS,
  buildAllDepartmentSeeds,
  type NonGroceryDepartmentId,
} from './departmentSeedsPure';

export { NON_GROCERY_DEPARTMENTS, type NonGroceryDepartmentId };

const BUILT = buildAllDepartmentSeeds(DEPARTMENT_SEED_IMAGES);

export const DEPARTMENT_SEED_CATEGORIES: Category[] = BUILT.categories;
export const DEPARTMENT_SEED_PRODUCTS: Product[] = BUILT.products;

export function getSeedCategoriesForDepartment(
  deptId: DepartmentId
): Category[] {
  if (deptId === 'grocery') return [];
  return BUILT.categoriesByDepartment[deptId] ?? [];
}

export function getSeedProductsForDepartment(deptId: DepartmentId): Product[] {
  if (deptId === 'grocery') return [];
  return BUILT.productsByDepartment[deptId] ?? [];
}
