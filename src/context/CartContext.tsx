import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  clearCachedCartEverywhere,
  clearCartInFirestore,
  hasExplicitCachedCart,
  loadCachedCart,
  saveCachedCart,
  syncCartToUserDoc,
} from '../services/firestoreService';
import { trackFunnelEvent } from '../services/funnelService';
import type {
  CartItem,
  LiveCartSummary,
  OrderItemSnapshot,
  OrderRecord,
  Product,
  ResolvedCartLine,
  StoreSettings,
  UserProfile,
} from '../types/grocery';
import {
  calculateLiveCartSummary,
  hasStaleCartFromOrders,
  isProductOrderable,
  reorderCartItemsFromLiveCatalog,
  resolveLiveCartLines,
  setCartItemOptions,
  updateCartItems,
} from '../utils/supermarketLogic';
import {
  evaluateDaily250DealsCart,
  isDaily250DealProduct,
  type Daily250DealsEvaluation,
} from '../utils/viralGrowthEngine';

export interface AddWithOptionsInput {
  selectedSize?: string;
  selectedColor?: string;
  selectedVariant?: string;
  selectedOptionLabel?: string;
  selectedAddonIds?: string[];
  kitchenNote?: string;
  quantityDelta?: number;
}

export interface NormalizedCartEntry {
  product: Product;
  quantity: number;
}

export interface CartContextValue {
  items: CartItem[];
  cartItems: NormalizedCartEntry[];
  cartMap: Record<string, number>;
  lines: ResolvedCartLine[];
  summary: LiveCartSummary;
  dailyDealEval: Daily250DealsEvaluation;
  itemCount: number;
  cartCount: number;
  getLiveLines: () => ResolvedCartLine[];
  getQuantity: (productId: string) => number;
  increment: (product: Product) => void;
  addWithOptions: (product: Product, options: AddWithOptionsInput) => void;
  decrement: (product: Product) => void;
  remove: (productId: string) => void;
  clear: () => void;
  clearCart: () => void;
  reorderFromItems: (
    orderItems: OrderItemSnapshot[]
  ) => { addedCount: number; skippedCount: number };
}

const CartContext = createContext<CartContextValue | null>(null);

interface CartProviderProps {
  children: ReactNode;
  productsById: Map<string, Product>;
  settings: StoreSettings;
  uid: string | null;
  profile: UserProfile | null;
  orders: OrderRecord[];
  ordersLoading: boolean;
  onCartCleared?: () => void;
}

export function CartProvider({
  children,
  productsById,
  settings,
  uid,
  profile,
  orders,
  ordersLoading,
  onCartCleared,
}: CartProviderProps) {
  const [items, setItems] = useState<CartItem[]>(() => loadCachedCart());
  const hydratedFromRemoteRef = useRef(false);
  const clearedLocallyRef = useRef(false);
  const itemsRef = useRef<CartItem[]>(items);
  itemsRef.current = items;

  // Hydrate cart from Firestore profile ONLY on a brand-new device with no local cart key yet,
  // and ONLY after orders finish loading so stale items from completed orders can never be restored.
  useEffect(() => {
    if (
      !profile ||
      ordersLoading ||
      hydratedFromRemoteRef.current ||
      clearedLocallyRef.current
    ) {
      return;
    }

    hydratedFromRemoteRef.current = true;

    // Never override an explicit localStorage cart key (including "[]")
    if (hasExplicitCachedCart()) return;
    if (profile.cart.length === 0 || itemsRef.current.length > 0) return;

    // Never hydrate stale items that belong to an already Confirmed/Delivered order
    if (hasStaleCartFromOrders(profile.cart, orders)) {
      clearCachedCartEverywhere();
      onCartCleared?.();
      void clearCartInFirestore(uid);
      return;
    }

    itemsRef.current = profile.cart;
    setItems(profile.cart);
    saveCachedCart(profile.cart);
  }, [onCartCleared, orders, ordersLoading, profile, uid]);

  /**
   * Single atomic helper that synchronously clears the cart across all 3 stores:
   * 1. React CartContext items -> []
   * 2. localStorage suppermart_cart_v1 -> "[]" (plus removes any legacy keys & profile cart mirror)
   * 3. Firestore users/{uid} -> setDoc(..., { cart: [] }, { merge: true })
   */
  const clearCart = useCallback(() => {
    hydratedFromRemoteRef.current = true;
    clearedLocallyRef.current = true;
    itemsRef.current = [];
    setItems([]);
    clearCachedCartEverywhere();
    onCartCleared?.();
    void clearCartInFirestore(uid);
  }, [onCartCleared, uid]);

  const commitCart = useCallback(
    (nextItems: CartItem[]) => {
      if (nextItems.length === 0) {
        clearCart();
        return;
      }
      hydratedFromRemoteRef.current = true;
      clearedLocallyRef.current = false;
      itemsRef.current = nextItems;
      setItems(nextItems);
      saveCachedCart(nextItems);
      void syncCartToUserDoc(uid, nextItems, Boolean(profile));
    },
    [clearCart, profile, uid]
  );

  const lines = useMemo(
    () => resolveLiveCartLines(items, productsById),
    [items, productsById]
  );

  const linesRef = useRef<ResolvedCartLine[]>(lines);
  linesRef.current = lines;

  const cartItems = useMemo<NormalizedCartEntry[]>(
    () => lines.map((line) => ({ product: line.product, quantity: line.quantity })),
    [lines]
  );

  const cartMap = useMemo<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const line of lines) {
      map[line.product.id] = line.quantity;
    }
    return map;
  }, [lines]);

  const summary = useMemo(
    () => calculateLiveCartSummary(lines, settings),
    [lines, settings]
  );

  const dailyDealEval = useMemo(
    () => evaluateDaily250DealsCart(lines),
    [lines]
  );

  // Badge count and Cart screen count derive identically from normalized cartItems
  const cartCount = useMemo(
    () => cartItems.reduce((sum, entry) => sum + entry.quantity, 0),
    [cartItems]
  );
  const itemCount = cartCount;

  const getLiveLines = useCallback(() => linesRef.current, []);

  const getQuantity = useCallback(
    (productId: string) =>
      cartMap[productId] ??
      items.find((entry) => entry.productId === productId)?.quantity ??
      0,
    [cartMap, items]
  );

  const increment = useCallback(
    (product: Product) => {
      if (!isProductOrderable(product)) return;
      void trackFunnelEvent('add_to_cart', {
        uid,
        productId: product.id,
        valueIqd: product.ourPrice,
      });
      const currentItems = itemsRef.current;
      if (isDaily250DealProduct(product)) {
        // Strictly limit 1 daily 250 IQD deal product (qty 1) per order; swap if another deal SKU is already in cart
        const withoutOtherDeals = currentItems.filter((entry) => {
          if (entry.productId === product.id) return true;
          const p = productsById.get(entry.productId) ?? entry.productSnapshot;
          return !isDaily250DealProduct(p);
        });
        commitCart(updateCartItems(withoutOtherDeals, product.id, 1, product));
        return;
      }
      const current =
        currentItems.find((e) => e.productId === product.id)?.quantity ?? 0;
      commitCart(updateCartItems(currentItems, product.id, current + 1, product));
    },
    [commitCart, productsById, uid]
  );

  const addWithOptions = useCallback(
    (product: Product, options: AddWithOptionsInput) => {
      if (!isProductOrderable(product)) return;
      void trackFunnelEvent('add_to_cart', {
        uid,
        productId: product.id,
        valueIqd: product.ourPrice,
      });
      if (isDaily250DealProduct(product)) {
        const withoutOtherDeals = itemsRef.current.filter((entry) => {
          if (entry.productId === product.id) return true;
          const p = productsById.get(entry.productId) ?? entry.productSnapshot;
          return !isDaily250DealProduct(p);
        });
        commitCart(
          setCartItemOptions(
            withoutOtherDeals,
            product.id,
            { ...options, quantityDelta: 1 },
            product
          )
        );
        return;
      }
      commitCart(setCartItemOptions(itemsRef.current, product.id, options, product));
    },
    [commitCart, productsById, uid]
  );

  const decrement = useCallback(
    (product: Product) => {
      const currentItems = itemsRef.current;
      const current =
        currentItems.find((e) => e.productId === product.id)?.quantity ?? 0;
      commitCart(updateCartItems(currentItems, product.id, current - 1, product));
    },
    [commitCart]
  );

  const remove = useCallback(
    (productId: string) => {
      commitCart(updateCartItems(itemsRef.current, productId, 0));
    },
    [commitCart]
  );

  const reorderFromItems = useCallback(
    (
      orderItems: OrderItemSnapshot[]
    ): { addedCount: number; skippedCount: number } => {
      const { nextCart, addedCount, skippedCount } =
        reorderCartItemsFromLiveCatalog(itemsRef.current, orderItems, productsById);

      if (addedCount > 0) {
        const enriched = nextCart.map((entry) => {
          const prod = productsById.get(entry.productId);
          return prod ? { ...entry, productSnapshot: prod } : entry;
        });
        commitCart(enriched);
      }
      return { addedCount, skippedCount };
    },
    [commitCart, productsById]
  );

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      cartItems,
      cartMap,
      lines,
      summary,
      dailyDealEval,
      itemCount,
      cartCount,
      getLiveLines,
      getQuantity,
      increment,
      addWithOptions,
      decrement,
      remove,
      clear: clearCart,
      clearCart,
      reorderFromItems,
    }),
    [
      addWithOptions,
      cartCount,
      cartItems,
      cartMap,
      clearCart,
      dailyDealEval,
      decrement,
      getLiveLines,
      getQuantity,
      increment,
      itemCount,
      items,
      lines,
      remove,
      reorderFromItems,
      summary,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCartContext(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCartContext must be used inside a CartProvider');
  }
  return ctx;
}
