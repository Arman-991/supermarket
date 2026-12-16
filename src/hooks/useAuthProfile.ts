import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '../lib/firebase';
import {
  clearCachedCartEverywhere,
  ensureAnonymousCustomerAuth,
  fetchUserProfile,
  loadCachedCart,
  loadCachedProfile,
  saveCachedProfile,
  signOutCurrentUser,
  upsertUserProfile,
} from '../services/firestoreService';
import type {
  CartItem,
  Language,
  ProfileFormInput,
  UserProfile,
} from '../types/grocery';
import { normalizeIraqiPhone } from '../utils/supermarketLogic';

export function useAuthProfile(
  language: Language,
  onSyncLanguage: (lang: Language) => void
) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [anonymousDisabled, setAnonymousDisabled] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(() =>
    loadCachedProfile()
  );
  const [profileLoading, setProfileLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let authGeneration = 0;

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (!active) return;
      const myGeneration = ++authGeneration;

      if (!currentUser) {
        setUser(null);
        const silent = await ensureAnonymousCustomerAuth();
        if (!active || myGeneration !== authGeneration) return;
        setAnonymousDisabled(silent.anonymousDisabled);
        if (!silent.user) {
          setUser(null);
          setAuthReady(true);
          setProfileLoading(false);
          return;
        }
        // onAuthStateChanged will fire again with the signed-in anonymous user
        return;
      }

      setUser(currentUser);
      setAnonymousDisabled(false);
      setAuthReady(true);

      if (auth.currentUser?.uid !== currentUser.uid) {
        return;
      }

      const remoteProfile = await fetchUserProfile(currentUser.uid).catch(
        () => null
      );

      if (!active || myGeneration !== authGeneration) return;

      if (remoteProfile) {
        setProfile(remoteProfile);
        onSyncLanguage(remoteProfile.language);
      } else {
        const cached = loadCachedProfile();
        if (cached) {
          setProfile({ ...cached, uid: currentUser.uid });
        }
      }
      setProfileLoading(false);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [onSyncLanguage]);

  const saveProfile = useCallback(
    async (
      input: ProfileFormInput,
      currentCart?: CartItem[]
    ): Promise<UserProfile> => {
      const normalized = normalizeIraqiPhone(input.phoneInput);
      const cartToSave = currentCart ?? loadCachedCart();
      const sameVerifiedPhone =
        Boolean(profile?.whatsappVerified) &&
        Boolean(profile?.phoneNormalized) &&
        profile?.phoneNormalized === normalized.phoneNormalized;
      const resolvedWhatsappVerified =
        input.whatsappVerified === true || sameVerifiedPhone;
      const resolvedReceiveWhatsappReceipts =
        input.receiveWhatsappReceipts ??
        (resolvedWhatsappVerified ? true : profile?.receiveWhatsappReceipts ?? profile?.whatsappOptIn ?? true);

      const saved = await upsertUserProfile(user?.uid ?? null, {
        name: input.fullName.trim(),
        fullName: input.fullName.trim(),
        phone: normalized.phoneDisplay,
        phoneDisplay: normalized.phoneDisplay,
        phoneNormalized: normalized.phoneNormalized,
        whatsappNumber: input.whatsappNumber?.trim() || normalized.phoneDisplay,
        whatsappVerified: resolvedWhatsappVerified,
        whatsappVerifiedAt: resolvedWhatsappVerified
          ? input.whatsappVerified === true
            ? Date.now()
            : profile?.whatsappVerifiedAt ?? Date.now()
          : null,
        receiveWhatsappReceipts: resolvedReceiveWhatsappReceipts,
        whatsappOptIn: resolvedReceiveWhatsappReceipts,
        addressText: input.addressText.trim() || input.neighborhoodNote?.trim() || 'Erbil',
        neighborhoodNote: (input.neighborhoodNote ?? input.addressText ?? '').trim(),
        buildingNotes: input.buildingNotes.trim(),
        gps: input.gps,
        location: input.gps,
        language: input.language || language,
        referredBy: input.referredBy ?? null,
        onboardingCompleted: true,
        cart: cartToSave,
      });

      setProfile(saved);
      onSyncLanguage(saved.language);
      return saved;
    },
    [language, onSyncLanguage, profile, user?.uid]
  );

  const clearProfileCartLocal = useCallback(() => {
    setProfile((prev) => (prev ? { ...prev, cart: [] } : prev));
  }, []);

  const logoutAndReset = useCallback(async () => {
    saveCachedProfile(null);
    clearCachedCartEverywhere();
    setProfile(null);
    try {
      await signOutCurrentUser();
    } catch {
      // ignore sign-out error on offline reset
    }
  }, []);

  return {
    user,
    authReady,
    anonymousDisabled,
    profile,
    profileLoading,
    saveProfile,
    clearProfileCartLocal,
    logoutAndReset,
  };
}
