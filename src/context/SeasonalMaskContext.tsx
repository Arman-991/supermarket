import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { db, getFirebaseStorage } from '../lib/firebase';
import {
  DEFAULT_SEASONAL_MASK_CONFIG,
  SEASONAL_MASK_PRESETS,
  isSeasonalMaskActiveForDepartment,
  isSeasonalMaskDarkSurface,
  isValidSeasonalMaskPresetId,
  mergeSeasonalMaskConfig,
  sanitizeSeasonalMaskPayload,
  type SeasonalMaskConfig,
  type SeasonalMaskPresetId,
} from '../config/seasonalMaskPresets';
import type { DepartmentId } from '../types/grocery';
import {
  logAdminAction,
  type AdminActor,
} from '../admin/services/adminFirestoreService';

export const SEASONAL_MASK_STORAGE_KEY = 'suppermart_seasonal_mask_v1';

function readCachedSeasonalMask(): SeasonalMaskConfig {
  try {
    if (typeof window === 'undefined') return DEFAULT_SEASONAL_MASK_CONFIG;
    const raw = window.localStorage.getItem(SEASONAL_MASK_STORAGE_KEY);
    if (!raw) return DEFAULT_SEASONAL_MASK_CONFIG;
    const parsed = JSON.parse(raw) as Partial<
      Record<keyof SeasonalMaskConfig, unknown>
    >;
    return mergeSeasonalMaskConfig(parsed);
  } catch {
    return DEFAULT_SEASONAL_MASK_CONFIG;
  }
}

function writeCachedSeasonalMask(config: SeasonalMaskConfig): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(
      SEASONAL_MASK_STORAGE_KEY,
      JSON.stringify(config)
    );
  } catch {
    // Ignore private-mode / quota errors
  }
}

function readUrlPresetOverride(): SeasonalMaskPresetId | null {
  try {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const param = params.get('seasonalMask');
    if (param && isValidSeasonalMaskPresetId(param)) {
      return param;
    }
    return null;
  } catch {
    return null;
  }
}

export async function saveSeasonalMaskConfigAdmin(
  actor: AdminActor,
  nextConfig: SeasonalMaskConfig
): Promise<SeasonalMaskConfig> {
  const now = Date.now();
  const clean = sanitizeSeasonalMaskPayload({
    ...nextConfig,
    updatedAtMs: now,
  });

  await setDoc(
    doc(db, 'settings', 'seasonalMask'),
    {
      ...clean,
      updatedAtMs: now,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  writeCachedSeasonalMask(clean);

  await logAdminAction(
    actor,
    'update_seasonal_mask',
    'settings',
    'seasonalMask',
    `Updated Supermarket Seasonal Mask (${clean.presetId}, enabled=${clean.enabled})`,
    {
      presetId: clean.presetId,
      enabled: clean.enabled,
    }
  );

  return clean;
}

export type SeasonalMaskAssetSlot =
  | 'awning'
  | 'garland_left'
  | 'garland_right'
  | 'card_corner'
  | 'background';

export function uploadSeasonalMaskAssetToStorage(
  file: File,
  slot: SeasonalMaskAssetSlot,
  onProgress?: (percent: number) => void
): Promise<string> {
  return new Promise((resolve, reject) => {
    const storageInstance = getFirebaseStorage();
    if (!storageInstance) {
      reject(
        new Error(
          'Firebase Storage is unavailable right now. Paste a direct PNG/WebP URL instead.'
        )
      );
      return;
    }

    const ext =
      file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') ||
      'png';
    const path = `branding/mask/${slot}_${Date.now()}_${Math.random()
      .toString(36)
      .slice(2, 6)}.${ext}`;
    const storageRef = ref(storageInstance, path);

    const task = uploadBytesResumable(storageRef, file, {
      contentType: file.type || 'image/png',
      cacheControl: 'public, max-age=31536000',
    });

    task.on(
      'state_changed',
      (snap) => {
        if (snap.totalBytes > 0) {
          onProgress?.(
            Math.round((snap.bytesTransferred / snap.totalBytes) * 100)
          );
        }
      },
      (err) => {
        reject(
          new Error(
            err?.message || 'Upload failed. Paste a direct PNG/WebP URL instead.'
          )
        );
      },
      async () => {
        try {
          resolve(await getDownloadURL(task.snapshot.ref));
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}

export interface SeasonalMaskContextValue {
  mask: SeasonalMaskConfig;
  loading: boolean;
  isDarkSurface: boolean;
  isActiveForDepartment: (
    departmentId: DepartmentId | null | undefined
  ) => boolean;
}

const SeasonalMaskContext = createContext<SeasonalMaskContextValue>({
  mask: DEFAULT_SEASONAL_MASK_CONFIG,
  loading: false,
  isDarkSurface: isSeasonalMaskDarkSurface(DEFAULT_SEASONAL_MASK_CONFIG),
  isActiveForDepartment: (departmentId) =>
    isSeasonalMaskActiveForDepartment(
      DEFAULT_SEASONAL_MASK_CONFIG,
      departmentId
    ),
});

export function SeasonalMaskProvider({ children }: { children: ReactNode }) {
  const [liveMask, setLiveMask] = useState<SeasonalMaskConfig>(() =>
    readCachedSeasonalMask()
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const refDoc = doc(db, 'settings', 'seasonalMask');
    const unsubscribe = onSnapshot(
      refDoc,
      (snap) => {
        if (snap.exists()) {
          const merged = mergeSeasonalMaskConfig(
            snap.data() as Partial<Record<keyof SeasonalMaskConfig, unknown>>
          );
          setLiveMask(merged);
          writeCachedSeasonalMask(merged);
        }
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );
    return unsubscribe;
  }, []);

  const effectiveMask = useMemo<SeasonalMaskConfig>(() => {
    const urlOverride = readUrlPresetOverride();
    if (!urlOverride) return liveMask;
    const presetConfig = SEASONAL_MASK_PRESETS[urlOverride].config;
    return {
      ...presetConfig,
      bannerTitle: { ...presetConfig.bannerTitle },
      bannerSubtitle: { ...presetConfig.bannerSubtitle },
    };
  }, [liveMask]);

  const value = useMemo<SeasonalMaskContextValue>(() => {
    const isDarkSurface = isSeasonalMaskDarkSurface(effectiveMask);
    return {
      mask: effectiveMask,
      loading,
      isDarkSurface,
      isActiveForDepartment: (departmentId) =>
        isSeasonalMaskActiveForDepartment(effectiveMask, departmentId),
    };
  }, [effectiveMask, loading]);

  return (
    <SeasonalMaskContext.Provider value={value}>
      {children}
    </SeasonalMaskContext.Provider>
  );
}

export function useSeasonalMask(): SeasonalMaskContextValue {
  return useContext(SeasonalMaskContext);
}
