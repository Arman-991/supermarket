import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  loadCachedFavorites,
  saveCachedFavorites,
  syncUserFavoritesToFirestore,
} from '../services/firestoreService';
import type { UserProfile } from '../types/grocery';
import { mergeFavoriteIds, toggleFavoriteId } from '../utils/forYouLogic';

export function useFavorites(uid: string | null, profile: UserProfile | null) {
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() =>
    loadCachedFavorites()
  );
  const hasMergedRemoteForUidRef = useRef<string | null>(null);

  // Merge remote Firestore favorites once per signed-in profile session
  useEffect(() => {
    if (!uid || !profile) return;
    if (hasMergedRemoteForUidRef.current === uid) return;
    hasMergedRemoteForUidRef.current = uid;

    if (Array.isArray(profile.favoriteIds) && profile.favoriteIds.length > 0) {
      setFavoriteIds((prev) => {
        const merged = mergeFavoriteIds(prev, profile.favoriteIds);
        saveCachedFavorites(merged);
        return merged;
      });
    }
  }, [profile, uid]);

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const isFavorite = useCallback(
    (productId: string) => favoriteSet.has(productId),
    [favoriteSet]
  );

  const toggleFavorite = useCallback(
    (productId: string) => {
      setFavoriteIds((prev) => {
        const next = toggleFavoriteId(prev, productId);
        saveCachedFavorites(next);
        void syncUserFavoritesToFirestore(uid, next, Boolean(profile));
        return next;
      });
    },
    [profile, uid]
  );

  return {
    favoriteIds,
    favoriteSet,
    isFavorite,
    toggleFavorite,
  };
}
