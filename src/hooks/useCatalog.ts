import { useCallback, useEffect, useMemo, useState } from 'react';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import {
  ALL_19_CATEGORIES,
  findCategoryByIdOrAlias,
  resolveStorefront19Categories,
} from '../data/categories';
import {
  DEFAULT_STORE_SETTINGS,
  SEED_BANNERS,
  SEED_PRODUCTS,
} from '../data/erbilSeedData';
import {
  DEPARTMENT_SEED_CATEGORIES,
  DEPARTMENT_SEED_PRODUCTS,
  NON_GROCERY_DEPARTMENTS,
  getSeedCategoriesForDepartment,
  getSeedProductsForDepartment,
} from '../data/departmentSeeds';
import {
  fetchActiveBanners,
  fetchActiveProductsPage,
  fetchAllActiveProducts,
  fetchAllCategoriesForStorefront,
  fetchBrandingSettings,
  fetchCmsTranslations,
  fetchDepartmentsSettings,
  fetchStoreSettings,
  loadCachedBrandingSettings,
  seedSampleCatalogToFirestore,
} from '../services/firestoreService';
import type {
  AsyncStatus,
  Banner,
  BrandingSettings,
  Category,
  CmsTranslationsDoc,
  DepartmentsSettingsDoc,
  Product,
  ProductSection,
  StoreSettings,
} from '../types/grocery';
import { matchesProductSectionFlag } from '../utils/adminLogic';
import { filterByDepartment } from '../utils/departmentsLogic';
import {
  matchesCategoryOrAlias,
  mergeBrandingSettings,
} from '../utils/storefrontCatalogLogic';
import { matchesProductSearch } from '../utils/supermarketLogic';

const PAGE_SIZE = 16;

export function useCatalog() {
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [branding, setBranding] = useState<BrandingSettings>(() =>
    loadCachedBrandingSettings()
  );
  const [departmentsSettings, setDepartmentsSettings] =
    useState<DepartmentsSettingsDoc | null>(null);
  const [cms, setCms] = useState<CmsTranslationsDoc>({});
  const [banners, setBanners] = useState<Banner[]>([]);
  const [allDepartmentsCategories, setAllDepartmentsCategories] = useState<Category[]>([]);
  const [categories, setCategories] = useState<Category[]>(ALL_19_CATEGORIES);
  const [pagedProducts, setPagedProducts] = useState<Product[]>([]);
  const [allDepartmentsProducts, setAllDepartmentsProducts] = useState<Product[]>([]);
  const [allActiveProducts, setAllActiveProducts] = useState<Product[]>([]);
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [status, setStatus] = useState<AsyncStatus>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isFirestoreEmpty, setIsFirestoreEmpty] = useState(false);
  const [previewLimit, setPreviewLimit] = useState(PAGE_SIZE);
  const [seeding, setSeeding] = useState(false);
  const [seedMessage, setSeedMessage] = useState<string | null>(null);

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [selectedSubcategoryId, setSelectedSubcategoryId] = useState<string>('all');
  const [selectedSection, setSelectedSection] = useState<'all' | ProductSection>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const loadInitialCatalog = useCallback(async () => {
    setStatus('loading');
    setErrorMessage(null);
    try {
      const [
        liveSettings,
        liveBranding,
        liveDepartmentsSettings,
        liveCms,
        liveBanners,
        liveAllCategories,
        firstPage,
        allProducts,
      ] = await Promise.all([
        fetchStoreSettings().catch(() => DEFAULT_STORE_SETTINGS),
        fetchBrandingSettings().catch(() => mergeBrandingSettings()),
        fetchDepartmentsSettings().catch(() => null),
        fetchCmsTranslations().catch(() => ({})),
        fetchActiveBanners().catch(() => []),
        fetchAllCategoriesForStorefront(),
        fetchActiveProductsPage({ pageSize: PAGE_SIZE }),
        fetchAllActiveProducts().catch(() => []),
      ]);

      setSettings(liveSettings);
      setBranding(liveBranding);
      setDepartmentsSettings(liveDepartmentsSettings);
      setCms(liveCms);

      if (liveAllCategories.length === 0 && firstPage.products.length === 0) {
        // Firestore has not been seeded yet — show local 19-category catalog & Erbil sample preview
        setIsFirestoreEmpty(true);
        setBanners(SEED_BANNERS);
        setAllDepartmentsCategories([
          ...ALL_19_CATEGORIES,
          ...DEPARTMENT_SEED_CATEGORIES,
        ]);
        setCategories(ALL_19_CATEGORIES);
        setAllDepartmentsProducts([
          ...SEED_PRODUCTS,
          ...DEPARTMENT_SEED_PRODUCTS,
        ]);
        setAllActiveProducts(SEED_PRODUCTS);
        setPagedProducts(SEED_PRODUCTS.slice(0, PAGE_SIZE));
        setPreviewLimit(PAGE_SIZE);
        setLastDoc(null);
        setHasMore(SEED_PRODUCTS.length > PAGE_SIZE);
      } else {
        setIsFirestoreEmpty(false);
        setBanners(liveBanners.length > 0 ? liveBanners : SEED_BANNERS);
        const groceryLiveCategories = filterByDepartment(liveAllCategories, 'grocery');
        const resolvedGroceryCategories =
          resolveStorefront19Categories(groceryLiveCategories);
        const otherDeptCategories = liveAllCategories.filter(
          (cat) => cat.isActive && cat.departmentId && cat.departmentId !== 'grocery'
        );
        const fallbackSeedDepartments = [
          ...NON_GROCERY_DEPARTMENTS,
          'sweets-nuts' as const,
        ];
        const fallbackDeptCategories: Category[] = [];
        for (const deptId of fallbackSeedDepartments) {
          const hasLive = otherDeptCategories.some(
            (cat) => cat.departmentId === deptId
          );
          if (!hasLive) {
            fallbackDeptCategories.push(...getSeedCategoriesForDepartment(deptId));
          }
        }
        setAllDepartmentsCategories([
          ...resolvedGroceryCategories,
          ...otherDeptCategories,
          ...fallbackDeptCategories,
        ]);
        setCategories(resolvedGroceryCategories);

        const combinedAllProducts =
          allProducts.length > 0 ? allProducts : firstPage.products;
        const fallbackDeptProducts: Product[] = [];
        for (const deptId of fallbackSeedDepartments) {
          const hasLive = combinedAllProducts.some(
            (prod) => prod.departmentId === deptId
          );
          if (!hasLive) {
            fallbackDeptProducts.push(...getSeedProductsForDepartment(deptId));
          }
        }
        setAllDepartmentsProducts([
          ...combinedAllProducts,
          ...fallbackDeptProducts,
        ]);
        setAllActiveProducts(filterByDepartment(combinedAllProducts, 'grocery'));
        setPagedProducts(filterByDepartment(firstPage.products, 'grocery'));
        setLastDoc(firstPage.lastDoc);
        setHasMore(firstPage.hasMore);
      }

      setStatus('ready');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'CATALOG_LOAD_ERROR');
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    void loadInitialCatalog();
  }, [loadInitialCatalog]);

  const loadMoreProducts = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);

    try {
      if (isFirestoreEmpty) {
        const nextLimit = previewLimit + PAGE_SIZE;
        setPagedProducts(SEED_PRODUCTS.slice(0, nextLimit));
        setPreviewLimit(nextLimit);
        setHasMore(nextLimit < SEED_PRODUCTS.length);
      } else {
        const nextPage = await fetchActiveProductsPage({
          pageSize: PAGE_SIZE,
          lastDoc,
        });
        const groceryNextItems = filterByDepartment(nextPage.products, 'grocery');
        setPagedProducts((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          const merged = [...prev];
          for (const item of groceryNextItems) {
            if (!seen.has(item.id)) merged.push(item);
          }
          return merged;
        });
        setLastDoc(nextPage.lastDoc);
        setHasMore(nextPage.hasMore);
      }
    } catch (err) {
      console.error('Failed to load next product page:', err);
    } finally {
      setLoadingMore(false);
    }
  }, [hasMore, isFirestoreEmpty, lastDoc, loadingMore, previewLimit]);

  const runSeedCatalog = useCallback(async () => {
    setSeeding(true);
    setSeedMessage(null);
    try {
      const result = await seedSampleCatalogToFirestore();
      if (result.seeded) {
        setSeedMessage('SEEDED_OK');
        await loadInitialCatalog();
      } else {
        setSeedMessage('ALREADY_SEEDED');
        await loadInitialCatalog();
      }
    } catch (err) {
      setSeedMessage(err instanceof Error ? err.message : 'SEED_FAILED');
    } finally {
      setSeeding(false);
    }
  }, [loadInitialCatalog]);

  const productsById = useMemo(
    () => new Map(allDepartmentsProducts.map((p) => [p.id, p])),
    [allDepartmentsProducts]
  );

  const selectedCategory = useMemo(
    () =>
      selectedCategoryId === 'all'
        ? null
        : findCategoryByIdOrAlias(categories, selectedCategoryId),
    [categories, selectedCategoryId]
  );

  const isFiltering =
    searchQuery.trim().length > 0 ||
    selectedCategoryId !== 'all' ||
    selectedSubcategoryId !== 'all' ||
    selectedSection !== 'all';

  const visibleProducts = useMemo(() => {
    const source = isFiltering ? allActiveProducts : pagedProducts;
    return source.filter((product) => {
      if (selectedCategoryId !== 'all') {
        if (selectedCategory) {
          if (!matchesCategoryOrAlias(product.categoryId, selectedCategory)) {
            return false;
          }
        } else if (product.categoryId !== selectedCategoryId) {
          return false;
        }
      }
      if (
        selectedSubcategoryId !== 'all' &&
        product.subcategoryId !== selectedSubcategoryId
      ) {
        return false;
      }
      if (
        selectedSection !== 'all' &&
        !matchesProductSectionFlag(product, selectedSection)
      ) {
        return false;
      }
      if (searchQuery.trim() && !matchesProductSearch(product, searchQuery)) {
        return false;
      }
      return true;
    });
  }, [
    allActiveProducts,
    isFiltering,
    pagedProducts,
    searchQuery,
    selectedCategory,
    selectedCategoryId,
    selectedSection,
    selectedSubcategoryId,
  ]);

  const selectCategory = useCallback((categoryId: string) => {
    setSelectedCategoryId(categoryId);
    setSelectedSubcategoryId('all');
  }, []);

  const resetFilters = useCallback(() => {
    setSelectedCategoryId('all');
    setSelectedSubcategoryId('all');
    setSelectedSection('all');
    setSearchQuery('');
  }, []);

  return {
    settings,
    branding,
    departmentsSettings,
    cms,
    banners,
    categories,
    allDepartmentsCategories,
    allActiveProducts,
    allDepartmentsProducts,
    productsById,
    visibleProducts,
    selectedCategory,
    selectedCategoryId,
    selectedSubcategoryId,
    selectedSection,
    searchQuery,
    isFiltering,
    hasMore: !isFiltering && hasMore,
    loadingMore,
    status,
    errorMessage,
    isFirestoreEmpty,
    seeding,
    seedMessage,
    selectCategory,
    setSelectedSubcategoryId,
    setSelectedSection,
    setSearchQuery,
    resetFilters,
    loadMoreProducts,
    retryLoad: () => void loadInitialCatalog(),
    runSeedCatalog,
  };
}
