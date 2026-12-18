import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  readCachedAppSplashConfig,
  readCachedStoreMasterConfig,
  subscribeAppSplashConfig,
  subscribeStoreMasterConfig,
} from '../services/storeConfigService';
import type { AppSplashConfig, StoreMasterConfig } from '../types/grocery';

interface StoreConfigContextValue {
  storeConfig: StoreMasterConfig;
  splashConfig: AppSplashConfig;
  configReady: boolean;
}

const StoreConfigContext = createContext<StoreConfigContextValue | null>(null);

export function StoreConfigProvider({ children }: { children: ReactNode }) {
  const [storeConfig, setStoreConfig] = useState<StoreMasterConfig>(() =>
    readCachedStoreMasterConfig()
  );
  const [splashConfig, setSplashConfig] = useState<AppSplashConfig>(() =>
    readCachedAppSplashConfig()
  );
  const [configReady, setConfigReady] = useState(false);

  useEffect(() => {
    const unsubStore = subscribeStoreMasterConfig((next) => {
      setStoreConfig(next);
      setConfigReady(true);
    });
    const unsubSplash = subscribeAppSplashConfig((next) => {
      setSplashConfig(next);
    });
    return () => {
      unsubStore();
      unsubSplash();
    };
  }, []);

  const value = useMemo<StoreConfigContextValue>(
    () => ({ storeConfig, splashConfig, configReady }),
    [configReady, splashConfig, storeConfig]
  );

  return (
    <StoreConfigContext.Provider value={value}>
      {children}
    </StoreConfigContext.Provider>
  );
}

export function useStoreConfig(): StoreConfigContextValue {
  const ctx = useContext(StoreConfigContext);
  if (!ctx) {
    return {
      storeConfig: readCachedStoreMasterConfig(),
      splashConfig: readCachedAppSplashConfig(),
      configReady: false,
    };
  }
  return ctx;
}
