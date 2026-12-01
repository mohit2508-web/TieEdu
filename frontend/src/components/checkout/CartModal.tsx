import React, { useEffect, useRef, useState } from 'react';
import { Company, ContentModule, CartItem, CompanyModuleItem, CourseCartItem } from '@/types';
import { BrandTile } from '@/components/common/BrandTile';
import {
  validateCouponApi, createOrderApi, confirmPaymentApi, getOrderStatusApi,
  getCheckoutPaymentInfoApi, verifyRazorpayPaymentApi, fetchActiveCouponsApi,
} from '@/lib/api';
import { fetchLibrarySettingsApi } from '@/lib/communityApi';
import { summarizePackItems, isCompanyItem, isModuleItem, isCourseItem, SINGLE_MODULE_PRICE, COMPLETE_PACK_PRICE, packPrice } from '@/lib/packPricing';
import { useFestival } from '@/lib/festival';
import { useCart } from '@/context/CartContext';
import { useShell } from '@/context/ShellContext';
import { PENDING_COUPON_KEY } from '@/components/home/OffersStrip';
import { Sheet } from '@/components/common/Sheet';
import { X, ShoppingBag, Lock, ShieldCheck, CheckCircle2, Trash2, Tag, ArrowRight, RefreshCw, PartyPopper, Layers, Zap, Copy, ArrowLeft, Hourglass, AlertTriangle, QrCode, Gift } from 'lucide-react';

const inputCls = "w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm bg-app-warm focus:outline-none focus:ring-2 focus:ring-signal focus:bg-white";

const ROUND_CHIP: Record<string, string> = {
  OA: 'bg-amber-100 text-amber-800',
  Technical: 'bg-signal-soft text-link',
  SystemDesign: 'bg-purple-100 text-purple-700',
  HR: 'bg-emerald-100 text-emerald-700',
  Managerial: 'bg-teal-100 text-teal-700',
};

/**
 * The cart drawer is mounted once, globally, by `AppShell`.
 *
 * It used to be rendered by every page with its own `items` array and eight
 * props, which meant the drawer a student opened from `/compare` knew nothing
 * about the rounds they had added on a company page. Everything it needs now
 * comes from `CartContext` (lines + page-registered cross-sell) and
 * `ShellContext` (visibility), so the cart behaves the same on every route.
 */
export const CartModal: React.FC = () => {
  const { items, remove, clear, scope } = useCart();
  const { isOpen, closeOverlay } = useShell();
  const {
    companyName = 'your',
    missingModules = [],
    onAddModules,
    onAddCompletePack,
    suggestedCompanies = [],
    onAddCompany,
    onCheckoutSuccess,
  } = scope;

  const isOpenNow = isOpen('cart');
  const onClose = () => closeOverlay('cart');

  const [couponCode, setCouponCode] = useState('');
  // Gift a course (COURSE_LIBRARY_PLAN.md §10.5) — offered only when an admin
  // switched gifting on and the cart holds courses alone.
  const [giftsEnabled, setGiftsEnabled] = useState(false);
  const [isGift, setIsGift] = useState(false);
  const [gift, setGift] = useState({ recipient_name: '', recipient_email: '', message: '' });
  const giftOrder = useRef(false);
  const [appliedCouponCode, setAppliedCouponCode] = useState('');
  const [discount, setDiscount] = useState(0);
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [couponMessage, setCouponMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [activeCoupons, setActiveCoupons] = useState<any[]>([]);

  // UPI lifecycle: 'cart' -> 'pay' (QR shown) -> 'pending' (manual verification) -> 'done' | 'rejected'
  const [step, setStep] = useState<'cart' | 'pay' | 'pending' | 'rejected'>('cart');
  const [order, setOrder] = useState<any>(null);
  const [upiId, setUpiId] = useState('');
  const [upiQr, setUpiQr] = useState('');
  const [merchantName, setMerchantName] = useState('TiEEdu');
  const [upiInstructions, setUpiInstructions] = useState('');
  const [paymentMode, setPaymentMode] = useState<'upi' | 'razorpay'>('upi');
  const [copied, setCopied] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const festival = useFestival();
  const summary = summarizePackItems(items);
  const finalTotal = Math.max(0, summary.subtotal - discount);
  // What the cart would become if every missing round of the open vault were added.
  const withMissing = missingModules.length > 0
    ? summarizePackItems([...items, ...missingModules.map(m => ({ kind: 'company' as const, id: m.company_id || 'x', slug: 'x', name: companyName, logo_url: '', module_id: m.id, module_title: m.title, module_count: 1, price: SINGLE_MODULE_PRICE } as CompanyModuleItem))])
    : null;
  const filledSubtotal = withMissing?.subtotal ?? summary.subtotal;
  const comboFillSavings = onAddCompletePack && withMissing ? filledSubtotal - summary.subtotal : 0;

  // Load merchant UPI settings + live coupon chips when the drawer opens.
  useEffect(() => {
    if (!isOpenNow) return;
    let cancelled = false;
    getCheckoutPaymentInfoApi().then((info) => {
      if (cancelled) return;
      setPaymentMode(info.mode || 'upi');
      setMerchantName(info.merchant_name || 'TiEEdu');
      setUpiInstructions(info.instructions || '');
    }).catch(() => { /* keep defaults */ });
    fetchActiveCouponsApi().then((data) => {
      if (!cancelled) setActiveCoupons(data || []);
    }).catch(() => { /* no coupon chips */ });
    fetchLibrarySettingsApi().then((st) => {
      if (!cancelled) setGiftsEnabled(!!st?.gifts_enabled);
    }).catch(() => { /* gifting stays hidden */ });
    return () => { cancelled = true; };
  }, [isOpenNow]);

  // A coupon staged by an offer click (`?coupon=` in the URL, or the pending
  // key the offers strip writes) is applied once here, through the same
  // server validation as a hand-typed code — never trusted from the URL.
  const stagedCouponConsumed = React.useRef(false);
  useEffect(() => {
    if (!isOpenNow || stagedCouponConsumed.current || appliedCouponCode) return;
    let staged: string | null = null;
    try {
      staged = new URLSearchParams(window.location.search).get('coupon');
      if (!staged) staged = window.localStorage.getItem(PENDING_COUPON_KEY);
    } catch {
      // No URL or storage access: the manual coupon box still works.
    }
    staged = (staged || '').trim().toUpperCase();
    if (!staged) return;
    stagedCouponConsumed.current = true;
    try {
      window.localStorage.removeItem(PENDING_COUPON_KEY);
    } catch {
      // Best effort; a stale key simply stages again next open.
    }
    void applyCouponHandler(staged);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpenNow]);

  // Reset per-open state (order/step) so reopening never shows a stale order.
  useEffect(() => {
    if (isOpenNow) {
      setStep('cart');
      setOrder(null);
      setPayError(null);
      setCopied(false);
      if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
    } else {
      // The staged coupon is single-shot per drawer session: closing without
      // buying re-arms it, so a second look at the cart re-applies the offer
      // instead of silently dropping it.
      stagedCouponConsumed.current = false;
    }
  }, [isOpenNow]);

  useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current); }, []);

  const applyCouponHandler = async (code: string) => {
    const cleanCode = code.trim().toUpperCase();
    setCouponCode(cleanCode);
    if (!cleanCode) return;
    setApplyingCoupon(true);
    setCouponMessage(null);
    try {
      // Course ids ride along so a scoped coupon ("only GenAI") answers for
      // THIS cart instead of the subtotal alone. The server re-resolves every
      // line against the catalogue at order time — this is context, not trust.
      const courseIds = items.filter(isCourseItem).map((c: any) => c.course_id || c.id).filter(Boolean);
      const res = await validateCouponApi(cleanCode, summary.subtotal, courseIds, summary.preSaleSubtotal);
      if (res.valid) {
        setDiscount(res.discount || 0);
        setAppliedCouponCode(cleanCode);
        setCouponMessage({ text: `${res.message}${res.discount ? ` — ₹${res.discount} off` : ''}`, type: 'success' });
      } else {
        setDiscount(0);
        setAppliedCouponCode('');
        setCouponMessage({ text: `❌ ${res.message || 'Invalid or expired coupon code'}`, type: 'error' });
      }
    } catch (e: any) {
      setDiscount(0);
      setAppliedCouponCode('');
      setCouponMessage({ text: `❌ ${e?.message || 'Could not validate coupon'}`, type: 'error' });
    } finally {
      setApplyingCoupon(false);
    }
  };

  const buildOrderItems = () => {
    return items.map((item) => {
      if (isCourseItem(item)) {
        const c = item as CourseCartItem;
        // `price` is sent only so the receipt can be rendered optimistically —
        // the server re-reads `price_inr` from the stored course and ignores it.
        return { kind: 'course', id: c.id, course_id: c.id, slug: c.slug, name: c.name, price: c.price };
      }
      if (isModuleItem(item)) {
        const mi = item as CompanyModuleItem;
        return {
          kind: 'company',
          id: mi.id,
          slug: mi.slug,
          name: mi.name,
          logo_url: mi.logo_url,
          module_id: mi.module_id,
          module_title: mi.module_title,
          round_type: mi.round_type,
          module_ids: mi.module_ids,
          price: mi.price || SINGLE_MODULE_PRICE,
        };
      }
      if (isCompanyItem(item)) {
        const company = item as Company;
        return { kind: 'company', id: company.id, slug: company.slug, name: company.name, price: COMPLETE_PACK_PRICE };
      }
      const plan = item as any;
      return { kind: 'plan', id: plan.id, scope: plan.scope, name: plan.name, price: plan.price };
    });
  };

  const loadRazorpayCheckout = (): Promise<void> =>
    new Promise((resolve, reject) => {
      if ((window as any).Razorpay) return resolve();
      const s = document.createElement('script');
      s.src = 'https://checkout.razorpay.com/v1/checkout.js';
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('Razorpay checkout script could not be loaded'));
      document.head.appendChild(s);
    });

  const stopPolling = () => {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
  };

  const copyUpiId = async () => {
    if (!upiId) return;
    try { await navigator.clipboard.writeText(upiId); } catch { /* fallback below */ }
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const finishPurchase = () => {
    stopPolling();
    // Diwali S3: FestivalLayer celebrates a paid order with fireworks.
    if (festival.active) {
      window.dispatchEvent(new CustomEvent('tieedu:purchase', { detail: { saved: Math.max(0, summary.saleSavings) } }));
    }
    setStep('cart');
    setTimeout(() => {
      /*
       * Emptied here, centrally, rather than in each page's `onCheckoutSuccess`.
       *
       * The cart is now shared and checkout can be started from any route, so a
       * page-level clear was never enough: only `/compare` cleared, which meant a
       * purchase finished from a vault or a course page left the paid lines in
       * the cart, and the next checkout attempt re-submitted them.
       *
       * The page callback still runs — it refetches what it owns (unlock state,
       * company list, course record) — but it no longer owns cart lifetime.
       */
      clear();
      onCheckoutSuccess?.();
      onClose();
      if (giftOrder.current) {
        giftOrder.current = false;
        setIsGift(false);
        setGift({ recipient_name: '', recipient_email: '', message: '' });
        window.location.assign('/gifts');
      }
      setOrder(null);
      setDiscount(0);
      setCouponCode('');
      setAppliedCouponCode('');
      setCouponMessage(null);
      setPayError(null);
    }, 1500);
  };

  // Persistent poll until an admin verifies (paid) or rejects the payment.
  const startVerificationPolling = (orderId: string) => {
    stopPolling();
    let attempts = 0;
    pollRef.current = setInterval(async () => {
      attempts += 1;
      try {
        const st = await getOrderStatusApi(orderId);
        if (st.status === 'paid') {
          setStep('cart');
          finishPurchase();
        } else if (st.status === 'rejected') {
          stopPolling();
          setStep('rejected');
          setPayError(st.reject_reason ? `Payment could not be verified: ${st.reject_reason}` : 'Payment could not be verified by our team.');
        }
      } catch { /* transient — keep polling */ }
      if (attempts > 180) stopPolling(); // ~15 min cap
    }, 5000);
  };

  const handleConfirmPayment = async () => {
    if (!order) return;
    setIsProcessing(true);
    setPayError(null);
    try {
      await confirmPaymentApi(order.id);
      setIsProcessing(false);
      setStep('pending');
      startVerificationPolling(order.id);
    } catch (e: any) {
      setIsProcessing(false);
      setPayError(e?.message || 'Could not confirm your payment — please try again.');
    }
  };

  const canGift = giftsEnabled && items.length > 0 && items.every((it) => isCourseItem(it));

  const handlePay = async () => {
    setIsProcessing(true);
    setPayError(null);
    try {
      const asGift = canGift && isGift;
      if (asGift && gift.recipient_name.trim().length < 2) {
        throw new Error('Add the name of the person you are gifting to.');
      }
      giftOrder.current = asGift;
      const created = await createOrderApi({
        amount: summary.subtotal,
        items: buildOrderItems(),
        coupon_code: appliedCouponCode || undefined,
        ...(asGift ? { gift } : {}),
      });
      if (!created?.id) throw new Error('Order could not be created — please retry.');

      // Real gateway: Razorpay checkout + server-side signature verification.
      if (created.gateway === 'razorpay' && created.gateway_order_id && created.key_id) {
        await loadRazorpayCheckout();
        const rzp = new (window as any).Razorpay({
          key: created.key_id,
          amount: created.amount_paisa,
          currency: 'INR',
          name: 'TiEEdu',
          description: 'Vault access unlock',
          order_id: created.gateway_order_id,
          handler: async (resp: any) => {
            try {
              await verifyRazorpayPaymentApi(created.id, resp.razorpay_payment_id, resp.razorpay_signature);
              setIsProcessing(false);
              finishPurchase();
            } catch {
              setIsProcessing(false);
              setPayError('Payment could not be verified — contact contact@tieedu.in for help.');
            }
          },
          modal: { ondismiss: () => setIsProcessing(false) },
          theme: { color: '#FFA41B' }, // Warm Paper amber; Razorpay needs a hex
        });
        rzp.on?.('payment.failed', () => {
          setIsProcessing(false);
          setPayError('Payment failed or was cancelled — please try again.');
        });
        rzp.open();
        return;
      }

      // UPI flow: fetch QR/UPI-id for this order, show the payment screen.
      const st = await getOrderStatusApi(created.id);
      if (st.status !== 'created') throw new Error('Order is not in a payable state.');
      if (st.upi_id || st.upi_qr) {
        setUpiId(st.upi_id || '');
        setUpiQr(st.upi_qr || '');
        setMerchantName(st.merchant_name || merchantName);
        setUpiInstructions(st.instructions || upiInstructions);
      }
      setOrder(created);
      setStep('pay');
    } catch (e: any) {
      const msg = e?.message || 'Checkout failed — please try again.';
      setPayError(msg.includes('Authentication required') ? 'Please sign in before checking out.' : msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const resetToCart = () => {
    stopPolling();
    setStep('cart');
    setPayError(null);
  };

  /*
   * Phase 2: this is now a `Sheet` so the cart gets the shared sheet contract —
   * drag-to-dismiss, backdrop tap, focus moved in and restored, and a Tab trap.
   * Escape and the body scroll lock stay with `ShellContext`, which already owns
   * both for the `cart` overlay.
   *
   * `scroll={false}` and the custom `header` keep the existing checkout layout
   * byte-for-byte: two mutually exclusive screens, each with its own pinned
   * totals-and-pay row.
   */
  return (
    <Sheet
      open={isOpenNow}
      onClose={onClose}
      title="Your Vault Cart"
      side="right"
      zIndex={50}
      scroll={false}
      closeOnEscape={false}
      blocksScroll={false}
      className="border-l border-gray-200 md:w-[540px] sm:w-[480px]"
      data-testid="cart"
      header={
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 sm:py-5 border-b border-gray-200 shrink-0 bg-white">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-ink/5 border border-brand-ink/10 text-brand-ink flex items-center justify-center shadow-sm">
              <ShoppingBag className="w-5 h-5 text-amber-deep" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-base text-brand-ink">Your Vault Cart</h3>
                <span className="px-2 py-0.5 bg-amber-100 text-amber-800 border border-amber-200 rounded-full text-xs font-bold">
                  {items.length} {items.length === 1 ? 'item' : 'items'}
                </span>
              </div>
              <p className="text-sm text-[color:var(--text-muted)]">Combo pricing · server-validated coupons</p>
            </div>
          </div>
          <button onClick={onClose} aria-label="Close cart" className="w-10 h-10 rounded-full bg-app-warm hover:bg-surface-hover text-[color:var(--text-muted)] flex items-center justify-center transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col">
        {/* Body */}
        {step === 'pay' && (
          /* UPI PAYMENT SCREEN */
          <div className="flex-1 overflow-y-auto px-6 py-6 space-y-4">
            <button onClick={resetToCart} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[--text-muted] hover:text-brand-ink">
              <ArrowLeft className="w-4 h-4" /> Back to cart
            </button>

            <div className="bg-brand-ink rounded-2xl text-white p-6 text-center space-y-4 shadow-md">
              <div className="flex items-center justify-center gap-2 text-white/80 text-xs font-bold uppercase tracking-widest">
                <QrCode className="w-4 h-4" /> Pay via UPI
              </div>
              <div>
                <div className="text-sm text-white/80">Amount to pay</div>
                <div className="text-4xl font-extrabold mt-1">₹{finalTotal}</div>
                <div className="text-xs text-white/80 mt-1">Pay the exact amount — larger/smaller transfers delay verification</div>
              </div>

              {upiQr ? (
                <div className="inline-block bg-white p-3 rounded-xl">
                  {/*
                   * Deliberately a plain `<img>`, and deliberately not migrated to
                   * `next/image`.
                   *
                   * This is the QR code a student scans to pay. `next/image` would
                   * add three ways for that to fail, and no upside to trade against
                   * them: the optimizer re-encodes the image, and a re-encoded QR
                   * that any scanner rejects is an unpaid order; a lazy load defers
                   * the code until someone scrolls to it, which is the wrong moment
                   * to be waiting on a network request; and if the optimizer is
                   * unavailable the image is simply gone, with no fallback.
                   *
                   * The width/height are the part that was worth taking from the
                   * migration: they reserve the 192px box so the payment panel does
                   * not jump when the QR arrives.
                   */}
                  {/* eslint-disable-next-line @next/next/no-img-element -- payment QR, see above */}
                  <img src={upiQr} alt="UPI QR code" width={192} height={192} className="w-48 h-48 object-contain rounded-lg" />
                </div>
              ) : upiId ? (
                <div className="bg-white/10 border border-white/20 rounded-xl p-4">
                  <div className="text-xs text-white/80 mb-2">Pay to UPI ID</div>
                  <button onClick={copyUpiId} className="inline-flex items-center gap-2 bg-white text-brand-ink font-bold px-4 py-2.5 rounded-lg text-sm hover:bg-surface-hover transition-colors">
                    {upiId}
                    {copied ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  </button>
                  <p className="text-xs text-white/80 mt-2">Or {copied ? 'copied!' : 'tap to copy'} — open any UPI app and send the exact amount.</p>
                </div>
              ) : (
                <div className="bg-white/10 border border-white/20 rounded-xl p-4 text-sm">
                  <p className="text-white/80">{merchantName} hasn&apos;t linked a UPI ID yet. Please contact contact@tieedu.in to complete your purchase.</p>
                </div>
              )}

              {upiInstructions && (
                <p className="text-sm text-white/80 leading-relaxed">{upiInstructions}</p>
              )}
            </div>

            <div className="bg-app-warm border border-gray-200 rounded-xl p-4 space-y-2 text-sm text-body">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-success mt-0.5 shrink-0" />
                <span>After transferring, tap <b>“I&apos;ve made the payment”</b>. Our team verifies every UPI payment manually before unlocking.</span>
              </div>
              <div className="flex items-start gap-2">
                <Hourglass className="w-4 h-4 text-amber-deep mt-0.5 shrink-0" />
                <span>Verification usually takes a few minutes. Your vault unlocks automatically once approved.</span>
              </div>
            </div>

            <button
              onClick={handleConfirmPayment}
              disabled={isProcessing || (!upiId && !upiQr)}
              className="w-full py-3.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-bold rounded-xl flex items-center justify-center gap-2 shadow-md transition-all"
            >
              {isProcessing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
              {isProcessing ? 'Confirming…' : "I&apos;ve made the payment"}
            </button>

            {payError && (
              <div className="text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{payError}</div>
            )}
          </div>
        )}

        {step === 'pending' && (
          /* AWAITING VERIFICATION */
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
            <div className="relative">
              <div className="w-20 h-20 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center shadow-md">
                <RefreshCw className="w-10 h-10 animate-spin" />
              </div>
              <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-money border-2 border-white" />
            </div>
            <h4 className="font-bold text-xl text-heading">Payment received — verification in progress</h4>
            <p className="text-sm text-body max-w-sm leading-relaxed">
              Order <b className="text-brand-ink">{order?.id}</b> is now with our team. We manually verify every UPI transfer; your vault unlocks automatically once approved. This page updates on its own.
            </p>
            <div className="flex items-center gap-2 text-xs text-[--text-muted]">
              <Hourglass className="w-4 h-4" /> Usually approved within minutes
            </div>
            <button onClick={onClose} className="mt-2 px-5 py-2.5 bg-app-warm hover:bg-surface-hover border border-gray-200 text-body text-sm font-semibold rounded-xl transition-all">
              Close & track later from your account
            </button>
            {payError && (
              <div className="text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2 w-full">{payError}</div>
            )}
          </div>
        )}

        {step === 'rejected' && (
          /* VERIFICATION REJECTED */
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
            <div className="w-20 h-20 rounded-full bg-red-100 text-red-600 flex items-center justify-center shadow-md">
              <AlertTriangle className="w-10 h-10" />
            </div>
            <h4 className="font-bold text-xl text-heading">Payment couldn&apos;t be verified</h4>
            <p className="text-sm text-body max-w-sm leading-relaxed">
              {payError || 'Our team could not match this payment to a transfer. If you did pay, share your screenshot with the UTR at contact@tieedu.in.'}
            </p>
            <div className="px-4 py-2.5 bg-app-warm border border-gray-200 rounded-xl text-sm text-body">
              Order <b className="text-brand-ink">{order?.id}</b>
            </div>
            <button
              onClick={resetToCart}
              className="mt-2 px-5 py-2.5 bg-brand-ink hover:bg-brand-ink text-white text-sm font-bold rounded-xl transition-all"
            >
              Try again with a new order
            </button>
          </div>
        )}

        {step === 'cart' && items.length === 0 && (
          /* EMPTY STATE */
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-app-warm text-[--text-muted] flex items-center justify-center border border-gray-200">
              <ShoppingBag className="w-7 h-7" />
            </div>
            <h4 className="font-bold text-lg text-heading">Your cart is empty</h4>
            <p className="text-sm text-[--text-muted] max-w-xs">
              Add a premium round pack or the full {companyName} Complete Pack to start.
            </p>
            <button onClick={onClose} className="px-5 py-2.5 bg-brand-ink hover:bg-brand-ink text-white text-sm font-semibold rounded-xl transition-all shadow-sm">
              Browse Vault Directory
            </button>
          </div>
        )}

        {step === 'cart' && items.length > 0 && (
          <>
            {/* Scrollable content */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-4 sm:space-y-5">

              {/* Combo helper */}
              {missingModules.length > 0 && (
                <div className="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 rounded-2xl p-4 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-money text-money-ink flex items-center justify-center shrink-0">
                      <Layers className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-extrabold text-brand-ink">
                        Complete Pack for just ₹{Math.max(0, comboFillSavings)} more — unlock everything
                      </h4>
                      <p className="text-sm text-body leading-relaxed mt-1">
                        Missing {missingModules.map(m => m.round_type).filter(Boolean).join(', ') || 'rounds'} included — add them and save more with the combo. Compare: {summary.moduleCount} module{summary.moduleCount === 1 ? '' : 's'} = ₹{summary.subtotal}, the whole pack = ₹{filledSubtotal} only.
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => onAddModules?.(missingModules)}
                      className="flex-1 px-3 py-2 bg-white border-2 border-amber-300 hover:border-amber-400 text-amber-800 text-sm font-bold rounded-xl transition-all"
                    >
                      <Zap className="w-3.5 h-3.5 inline -mt-0.5 mr-1" /> Add remaining {missingModules.length}
                    </button>
                    <button
                      onClick={() => onAddCompletePack?.()}
                      className="flex-1 px-3 py-2 bg-money hover:bg-money text-money-ink text-sm font-bold rounded-xl transition-all"
                    >
                      Complete Pack ₹{filledSubtotal}
                    </button>
                  </div>
                </div>
              )}

              {/* Item List */}
              <div className="space-y-2.5">
                {items.map((item, idx) => {
                  const isCourse = isCourseItem(item);
                  const isModule = !isCourse && isModuleItem(item);
                  const mi = isModule ? (item as CompanyModuleItem) : null;
                  const isCompanyLegacy = !isModule && !isCourse && isCompanyItem(item);
                  const name = isCourse
                    ? (item as CourseCartItem).name
                    : isModule ? mi!.name : 'name' in item ? item.name : (item as any).name;
                  const logoUrl = isCourse
                    ? null
                    : isModule ? mi!.logo_url : isCompanyLegacy ? (item as Company).logo_url : null;
                  const price = isCourse
                    ? (item as CourseCartItem).price
                    : isModule ? (mi!.price || SINGLE_MODULE_PRICE) : isCompanyLegacy ? COMPLETE_PACK_PRICE : (item as any).price;
                  const label = isCourse
                    ? `Course${(item as CourseCartItem).lesson_count ? ` · ${(item as CourseCartItem).lesson_count} lessons` : ''}`
                    : isModule
                      ? (mi!.module_ids && mi!.module_ids.length > 0 ? 'Complete Pack — all rounds' : mi!.module_title || 'Round pack')
                      : isCompanyLegacy ? 'Company vault unlock' : 'All-Access Placement Pass';

                  return (
                    <div key={idx} className="flex items-center justify-between p-3.5 bg-app-warm rounded-xl border border-gray-200 text-sm hover:border-signal/40 transition-all">
                      <div className="flex items-center gap-3 min-w-0">
                        {logoUrl !== null ? (
                          <BrandTile name={name} src={logoUrl} className="w-10 h-10 rounded-lg p-0.5" />
                        ) : (
                          <div className="w-10 h-10 rounded-lg bg-brand-ink text-white flex items-center justify-center font-bold text-xs">
                            {isModule ? 'PK' : isCourse ? 'CRS' : 'PRO'}
                          </div>
                        )}
                        <div className="min-w-0">
                          <span className="font-bold text-heading block truncate">{name}</span>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="text-sm text-[--text-muted] truncate">{label}</span>
                            {isModule && mi!.round_type && (
                              <span className={`text-xs font-bold px-1.5 py-0.5 rounded ${ROUND_CHIP[mi!.round_type] || 'bg-gray-100 text-gray-600'}`}>
                                {mi!.round_type}
                              </span>
                            )}
                            {isModule && mi!.module_ids && mi!.module_ids.length > 0 && (
                              <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700">BEST DEAL</span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-bold text-sm text-brand-ink">₹{price}</span>
                        <button onClick={() => remove(idx)} className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Remove item">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {canGift && (
                <div className="bg-app-warm p-4 rounded-xl border border-gray-200 space-y-2.5">
                  <label className="flex items-center gap-2 text-sm font-bold text-body">
                    <input type="checkbox" checked={isGift} onChange={(e) => setIsGift(e.target.checked)} className="h-4 w-4" />
                    <Gift className="w-4 h-4 text-amber-deep" /> This is a gift for someone else
                  </label>
                  {isGift && (
                    <div className="space-y-2">
                      <input className={inputCls} placeholder="Their name" value={gift.recipient_name} onChange={(e) => setGift({ ...gift, recipient_name: e.target.value })} maxLength={80} />
                      <input className={inputCls} placeholder="Their email (optional, for your records)" value={gift.recipient_email} onChange={(e) => setGift({ ...gift, recipient_email: e.target.value })} maxLength={200} />
                      <textarea className={inputCls} placeholder="A short message (optional)" value={gift.message} onChange={(e) => setGift({ ...gift, message: e.target.value })} maxLength={500} rows={2} />
                      <p className="text-xs text-muted">After payment you get a gift link to send them. The courses open in their account, not yours.</p>
                    </div>
                  )}
                </div>
              )}

              {/* Coupon Section */}
              <div className="bg-app-warm p-4 rounded-xl border border-gray-200 space-y-2.5">
                <span className="text-sm font-bold text-body flex items-center gap-1.5">
                  <Tag className="w-4 h-4 text-amber-deep" /> Apply Discount Code <span className="text-xs font-semibold text-emerald-600">server-validated</span>
                </span>

                <div className="flex gap-2">
                  <input
                type="text"
                placeholder="Enter coupon code"
                value={couponCode}
                /* Coupons are minted uppercase, so the keyboard's shift lock and
                   the autocapitalise both save the student from typing a code
                   that the server will reject on case. `done` because there is
                   nothing after it in the sheet - Return should try the code. */
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                enterKeyHint="done"
                onChange={(e) => setCouponCode(e.target.value)}
                    className={inputCls}
                  />
                  <button onClick={() => applyCouponHandler(couponCode)} disabled={applyingCoupon} className="px-4 py-2 bg-brand-ink hover:bg-brand-ink disabled:opacity-60 text-white text-sm font-bold rounded-xl transition-all inline-flex items-center gap-1.5">
                    {applyingCoupon ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Tag className="w-3.5 h-3.5" />} Apply
                  </button>
                </div>

                {activeCoupons.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {activeCoupons.map(c => (
                      <button
                        key={c.id}
                        onClick={() => applyCouponHandler(c.code)}
                        className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-bold rounded-md transition-all flex items-center gap-1"
                      >
                        <Tag className="w-3 h-3 text-amber-deep" /> {c.label || c.code}
                      </button>
                    ))}
                  </div>
                )}

                {couponMessage && (
                  <p className={`text-sm font-semibold ${couponMessage.type === 'success' ? 'text-emerald-700' : 'text-red-600'}`}>
                    {couponMessage.text}
                  </p>
                )}
              </div>

              {/* Cross-sell */}
              {suggestedCompanies.length > 0 && (
                <div className="bg-app-warm p-4 rounded-xl border border-gray-200 space-y-2.5">
                  <span className="text-sm font-bold text-body flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-amber-deep" /> Students also add these packs
                  </span>
                  {suggestedCompanies.map(c => {
                    // Real, per-company pack price — a vault with one premium round is
                    // Rs 99, not a "Complete Pack Rs 249".
                    const cRounds = c.premium_module_count ?? 0;
                    const cPrice = packPrice(cRounds);
                    return (
                    <button
                      key={c.id}
                      onClick={() => onAddCompany?.(c)}
                      className="w-full flex items-center justify-between gap-3 px-3 py-2.5 bg-white border border-gray-200 hover:border-signal/40 rounded-xl transition-all group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <BrandTile name={c.name} src={c.logo_url} className="w-8 h-8 rounded-lg p-0.5" />
                        <div className="text-left min-w-0">
                          <span className="font-bold text-sm text-heading block truncate">
                            {c.name} {cRounds > 1 ? 'Complete Pack' : 'Round Pack'}
                          </span>
                          <span className="text-sm text-[--text-muted]">
                            {c.accuracy_report_count ? `${c.accuracy_report_count} verified detail` : 'Full round-by-round detail'} · {cRounds} Round{cRounds === 1 ? '' : 's'}
                          </span>
                        </div>
                      </div>
                      <span className="text-sm font-extrabold text-amber-deep group-hover:underline">+ Add ₹{cPrice}</span>
                    </button>
                    );
                  })}
                </div>
              )}

              {/* Payment Method Note */}
              <div className="bg-signal-soft/70 border border-line rounded-xl p-3.5 text-sm text-link flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-link mt-0.5 shrink-0" />
                <span>
                  {paymentMode === 'razorpay'
                    ? 'Checkout runs through Razorpay with card/UPI support — your vault unlocks instantly.'
                    : 'Pay by UPI QR — our team manually verifies your transfer before unlocking. No cards, no auto-debit.'}
                </span>
              </div>
            </div>

            {/* Sticky Footer */}
            <div className="px-4 sm:px-6 py-4 sm:py-5 border-t border-gray-200 bg-app-warm shrink-0 space-y-3">
              <div className="text-sm space-y-1.5">
                <div className="flex justify-between text-gray-500">
                  <span>Subtotal{summary.savingsTotal > 0 ? ` (${summary.moduleCount} module pack)` : ''}</span>
                  <span>
                    {summary.saleSavings > 0 && <s className="mr-1.5 opacity-70">₹{summary.preSaleSubtotal}</s>}
                    ₹{summary.subtotal}
                  </span>
                </div>
                {summary.savingsTotal - summary.saleSavings > 0 && (
                  <div className="flex justify-between text-emerald-600 font-semibold">
                    <span>Pack savings (combo)</span><span>-₹{summary.savingsTotal - summary.saleSavings}</span>
                  </div>
                )}
                {summary.saleSavings > 0 && (
                  <div className="diwali-cart-line flex justify-between font-bold">
                    <span>🪔 Diwali sale ({festival.discount_percent}% OFF)</span><span>-₹{summary.saleSavings}</span>
                  </div>
                )}
                {discount > 0 && (
                  <div className="flex justify-between text-emerald-600 font-semibold">
                    <span>Coupon Discount ({appliedCouponCode})</span><span>-₹{discount}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-lg text-heading pt-2 border-t border-dashed border-gray-300">
                  <span>Total Payable</span><span className="text-link">₹{finalTotal}</span>
                </div>
              </div>

              <button onClick={handlePay} disabled={isProcessing} className="w-full py-3.5 bg-money hover:bg-money text-money-ink text-xs sm:text-sm font-bold rounded-xl flex items-center justify-center gap-2 shadow-md transition-all disabled:opacity-75">
                {isProcessing ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Creating your order…</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>{paymentMode === 'razorpay' ? `Pay ₹${finalTotal} Securely` : `Pay ₹${finalTotal} via UPI`}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              {payError && (
                <div className="mt-2 text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{payError}</div>
              )}

              <div className="flex items-center justify-center text-xs text-[color:var(--text-muted)] pt-1">
                <div className="flex items-center gap-1"><ShieldCheck className="w-4 h-4 text-success" /> 256-Bit SSL Encrypted</div>
              </div>
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
};