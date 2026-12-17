# SupperMart Firestore Role Security & RBAC Checklist

Last verified against `/firestore.rules` and `/firebase-blueprint.json`.

## 1. Role Separation Matrix

| Role | Verification Primitive in `firestore.rules` | Read Scope | Write Scope | Explicitly Blocked |
| --- | --- | --- | --- | --- |
| **Customer** | `isSignedIn()` + `isUserSelf(uid)` | Public catalog (`categories`, `products`, `banners`, `settings/store|departments|rewardRules|flexConfig|clubConfig|branding`, `zones`, `cities`, `referralCodes`, active `promoCodes`); own `users/{uid}`, `customers/{uid}`, `orders` where `userId == request.auth.uid`, `streaks/{uid}`, `scratchCards`, `cashBankLedger`, `savingsLedger`, `storyClaims`. | Update own `users/{uid}` profile/cart/location (only safe fields; cannot alter `isVerified`, `flexBalanceOwed`, `flexCreditLimit`, `completedPaidOrders`, `walletBalance` beyond bounded scratch card/claim); create own COD/Flex `orders`; create own `storyClaims` (`status == 'pending_review'`). | Reading other customers' profiles/orders/phones; editing `partners`, `partnerSecrets`, `admins`, `auditLogs`, `funnelEvents`, `orders/{id}/adminNotes`. |
| **Investor / FBA Merchant** | `isPartner()` + `getPartnerActorId()` | Own `partners/{partnerId}` record; `partnerSales` filtered strictly where `resource.data.partnerId == getPartnerActorId()` (zero customer PII stored on sales records); own `partnerPayouts` and `partnerRequests`. | Create `partnerRequests` (`restock` or `flash_discount`, forced `status == 'pending'`) scoped strictly to own `partnerId`. | Reading customer names/phones/addresses, `orders`, `users`, other partners' records, `partnerSecrets`, or modifying product prices/payouts directly. |
| **Driver** | `isDriver()` (`portalSessions/{uid}.role == 'driver'`) | Operational `orders` queue, `zones`, `cities`, active catalog needed for delivery handoff. | Update assigned delivery status (`Accepted` → `On the Way` → `Delivered`), live GPS `driverLocation` / ETA, Flex `flexUpfrontCollectedIqd`, and settle delivered customer stats / Flex repayment ledger atomically. | Editing catalog pricing/settings, reading `partnerSecrets`/`adminConfig`, deleting orders, or writing `admins`/`auditLogs`. |
| **Warehouse Picker** | `isWarehouse()` (`portalSessions/{uid}.role == 'warehouse'`) | Operational `orders` packing queue (`Confirmed`, `Packing`, `Ready for Pickup`), `products`, `zones`. | Update packing status (`Packing`, `Ready for Pickup`), `collectedProductIds`, `packingStartedAtMs`/`packingCompletedAtMs`, and atomic shelf `qtyOnShelf` decrement. | Reading `adminConfig`/`partnerSecrets`, changing customer wallets/tiers directly, deleting orders, or modifying Owner-only settings. |
| **Admin / CEO Owner** | `isOwner()` / `isAdmin()` | Full store oversight: `orders` (incl. `adminNotes`), `users`, `customers`, `partners`, `partnerSales`, `partnerPayouts`, `partnerRequests`, `promoCodes`, `storyClaims`, `funnelEvents`, `auditLogs`, `adminConfig`, `admins`. | Full catalog/settings/pricing/payout/story-claim/promo/Flex management (`staff` restricted in Admin UI & rules; `owner` exclusively controls `admins`, `auditLogs` read, `funnelEvents` read, `settings/flexConfig`, `settings/clubConfig`, `partnerPayouts`, backups). | Customer-initiated wallet/BNPL tampering (`allow update, delete: if false` on immutable `auditLogs` and `funnelEvents`). |

## 2. Anti-Tampering & Fraud Guardrails Checklist

- [x] **Default-Deny Catch-All:** `match /{document=**} { allow read, write: if false; }` remains at top of `firestore.rules`.
- [x] **Strict Path Validation (`isValidId`):** Every single-document rule validates document ID length (`1..128`) and safe characters (`^[a-zA-Z0-9_\-]+$`).
- [x] **Wallet & Club Tier Hardening:** `users/{uid}` self-updates cannot arbitrarily increase `walletBalance`, `completedPaidOrders`, `isVerified`, `flexCreditLimit`, `flexBalanceOwed`, or `membershipTier` (except bounded one-time Founding 500 signup bonus & bounded scratch card reward).
- [x] **Flex 70/30 BNPL Debt Lock:** `flexOverdue` (`flexBalanceOwed > 0 && now > flexDueDate`) blocks subsequent Flex checkouts and pauses free-delivery perks until settled.
- [x] **Referral Self-Use & Phone Hash Blocking:** `referralCodes/{codeId}` maps promo codes to `uid` + `phoneHash` (`fnv1a`) without exposing customer phone numbers publicly; self-referrals and matching normalized phones are blocked.
- [x] **250 IQD Daily Deal Threshold:** Requires `nonDealSubtotalIqd >= 15,000 IQD` and permits maximum 1 deal item (`quantity: 1`) per basket.
- [x] **Story Claim Uniqueness:** `storyClaims` enforces `status == 'pending_review'` on customer creation and links one claim per delivered order (`{uid}_{orderId}`).
- [x] **Immutable Funnel Telemetry:** `funnelEvents/{eventId}` allows `create` only with strict enum + bounded payload validation and `request.time`, allows `get, list` strictly for `isOwner()`, and denies `update, delete`.
- [x] **Partner Secret Isolation:** `partnerSecrets/{partnerId}` is never client-readable (`allow read: if false`).

## 3. Pre-Production Review Reminder

Always review `/firestore.rules` with `npx eslint firestore.rules` after any schema or role update and verify rules in Firebase Console before broad public rollout.
