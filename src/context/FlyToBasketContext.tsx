import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  KineticBasketArc,
  type KineticBasketArcHandle,
} from '../components/ui/KineticBasketArc';
import { triggerSyncedBasketBounce } from '../utils/flyToBasket';

interface FlyToBasketContextValue {
  /** Launches a 520ms GPU-only curved thumbnail arc + dashed leaf trail into the Floating Basket. */
  triggerFly: (sourceEl: HTMLElement | null, imageUrl?: string | null) => void;
  /** Triggers the synced spring-bounce landing & Wheat +1 badge on the Floating Basket. */
  triggerBounce: () => void;
  /** Increments every time a flying item lands inside the basket. */
  bounceTick: number;
}

const FlyToBasketContext = createContext<FlyToBasketContextValue | null>(null);

export function FlyToBasketProvider({ children }: { children: ReactNode }) {
  const arcRef = useRef<KineticBasketArcHandle | null>(null);
  const [bounceTick, setBounceTick] = useState(0);

  const triggerBounce = useCallback(() => {
    triggerSyncedBasketBounce();
    setBounceTick((tick) => tick + 1);
  }, []);

  const triggerFly = useCallback(
    (sourceEl: HTMLElement | null, imageUrl?: string | null) => {
      if (arcRef.current) {
        arcRef.current.launchArc(sourceEl, imageUrl);
      } else {
        triggerBounce();
      }
    },
    [triggerBounce]
  );

  const value = useMemo<FlyToBasketContextValue>(
    () => ({
      triggerFly,
      triggerBounce,
      bounceTick,
    }),
    [bounceTick, triggerBounce, triggerFly]
  );

  return (
    <FlyToBasketContext.Provider value={value}>
      {children}
      <KineticBasketArc ref={arcRef} onLand={triggerBounce} />
    </FlyToBasketContext.Provider>
  );
}

export function useFlyToBasket(): FlyToBasketContextValue {
  const ctx = useContext(FlyToBasketContext);
  if (!ctx) {
    return {
      triggerFly: () => undefined,
      triggerBounce: () => triggerSyncedBasketBounce(),
      bounceTick: 0,
    };
  }
  return ctx;
}
