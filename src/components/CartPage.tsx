/**
 * Market Paper Receipt Cart & Order Approval page module.
 * Re-exports the full checkout container (`CartPage`) and its companion thermal
 * receipt paper (`ReceiptOrderPaper`) while preserving 100% compatibility with
 * `CartDrawer` consumers, Firestore order submission, pricingEngine.ts,
 * Membership tiers, Top Person Promo codes, and WhatsApp receipt flows.
 */
export {
  CartDrawer as CartPage,
  type CheckoutSubmissionOptions,
} from './CartDrawer';
export {
  ReceiptOrderPaper,
  ApprovedReceiptStamp,
  ReceiptZigZagEdge,
  type ReceiptOrderPaperProps,
  type ReceiptBreakdownLine,
} from './ReceiptOrderPaper';
