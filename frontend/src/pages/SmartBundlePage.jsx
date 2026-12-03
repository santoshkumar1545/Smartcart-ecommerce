import { motion } from 'framer-motion';
import {
  ArrowRight,
  Layers,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Tag,
  Volume2,
  Wand2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAccessibility } from '../context/AccessibilityContext';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { formatINR, resolveImageUrl } from '../utils/format';

const PRESET_GOALS = [
  'Work From Home Desk Setup',
  'Home Barista Morning',
  'Fitness & Recovery Kit',
  'Minimalist Wardrobe Capsule',
  'Student & Tech Starter',
];

export default function SmartBundlePage() {
  const { user, isAuthenticated } = useAuth();
  const { addToCart, applyCoupon } = useCart();
  const { speak } = useAccessibility();
  const navigate = useNavigate();

  const [goal, setGoal] = useState('Work From Home Desk Setup');
  const [maxBudget, setMaxBudget] = useState(25000);
  const [maxItems, setMaxItems] = useState(4);
  const [bundle, setBundle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [addingKit, setAddingKit] = useState(false);
  const [openSwapIdx, setOpenSwapIdx] = useState(null);

  useEffect(() => {
    if (user?.preferences?.budget_max && Number(user.preferences.budget_max) >= 2000) {
      setMaxBudget(Number(user.preferences.budget_max));
    }
  }, [user]);

  const generateBundle = useCallback(
    async (targetGoal = goal, targetBudget = maxBudget, targetItems = maxItems) => {
      setLoading(true);
      setOpenSwapIdx(null);
      try {
        const { data } = await api.post('/products/smart-bundle', {
          goal: targetGoal,
          max_budget: Number(targetBudget),
          max_items: Number(targetItems),
        });
        setBundle(data);
      } catch (err) {
        toast.error(err.response?.data?.detail || 'Could not generate bundle');
      } finally {
        setLoading(false);
      }
    },
    [goal, maxBudget, maxItems]
  );

  useEffect(() => {
    generateBundle('Work From Home Desk Setup', 25000, 4);
  }, []);

  const handleSwapProduct = (slotIndex, altProduct) => {
    setBundle((prev) => {
      if (!prev) return prev;
      const prevSelected = prev.slots[slotIndex].selected;
      const newAlts = [
        prevSelected,
        ...prev.slots[slotIndex].alternatives.filter((a) => a.id !== altProduct.id),
      ];
      const nextSlots = prev.slots.map((slot, idx) =>
        idx === slotIndex ? { ...slot, selected: altProduct, alternatives: newAlts } : slot
      );

      const newSubtotal = nextSlots.reduce((acc, s) => acc + Number(s.selected.effective_price), 0);
      const newMrp = nextSlots.reduce((acc, s) => acc + Number(s.selected.price), 0);
      const newFinal = Math.max(0, newSubtotal - Number(prev.coupon_discount || 0));

      return {
        ...prev,
        slots: nextSlots,
        subtotal: Math.round(newSubtotal * 100) / 100,
        product_savings: Math.round(Math.max(0, newMrp - newSubtotal) * 100) / 100,
        final_estimated_total: Math.round(newFinal * 100) / 100,
        budget_remaining: Math.round(Math.max(0, prev.max_budget - newFinal) * 100) / 100,
      };
    });
    setOpenSwapIdx(null);
    toast.success(`Swapped to ${altProduct.name}`);
    speak(`Swapped slot to ${altProduct.name}`);
  };

  const handleAddEntireKit = async () => {
    if (!isAuthenticated) {
      toast('Sign in to add the SmartBundle kit to your cart');
      navigate('/auth');
      return;
    }
    if (!bundle?.slots?.length) return;
    setAddingKit(true);
    try {
      for (const slot of bundle.slots) {
        await addToCart(slot.selected.id, 1);
      }
      if (bundle.recommended_coupon) {
        try {
          await applyCoupon(bundle.recommended_coupon);
        } catch {
          // ignore if coupon min not met after swap
        }
      }
      toast.success('Entire SmartBundle added to your cart!');
      speak('Entire SmartBundle kit added to cart.');
      navigate('/cart');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not add entire kit');
    } finally {
      setAddingKit(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6 lg:px-8">
      {/* Header Banner */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-3xl bg-gradient-to-br from-brand-900 via-brand-900 to-slate-900 p-7 text-white shadow-elevated sm:p-10"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-brand-100">
              <Wand2 className="h-3.5 w-3.5" />
              SmartBundle Kit Architect
            </span>
            <h1 className="mt-3 font-display text-3xl font-bold sm:text-4xl">
              Build a Personalized Product Kit Under Your Budget
            </h1>
            <p className="mt-2 text-sm text-slate-200">
              Pick a lifestyle goal and target budget. SmartCart automatically pairs multi-category
              essentials, prioritizes your preferences, and applies the highest-value coupon.
            </p>
          </div>
          {bundle && (
            <button
              type="button"
              onClick={() => speak(bundle.spoken_summary, { force: true })}
              className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20"
            >
              <Volume2 className="h-4 w-4" />
              Read Kit Aloud
            </button>
          )}
        </div>

        {/* Preset Goal Chips */}
        <div className="mt-6 flex flex-wrap gap-2">
          {PRESET_GOALS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => {
                setGoal(preset);
                generateBundle(preset, maxBudget, maxItems);
              }}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                goal === preset
                  ? 'bg-white text-brand-900 shadow-sm'
                  : 'border border-white/20 bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              {preset}
            </button>
          ))}
        </div>

        {/* Controls Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            generateBundle(goal, maxBudget, maxItems);
          }}
          className="mt-6 grid gap-4 rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm sm:grid-cols-[1fr_200px_140px_auto]"
        >
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-brand-100">
              Goal or Occasion
            </label>
            <input
              type="text"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="e.g. Gifts for a coffee lover"
              className="w-full rounded-xl border border-white/20 bg-white/95 px-3.5 py-2 text-sm text-slate-900"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-brand-100">
              Max Budget ({formatINR(maxBudget)})
            </label>
            <input
              type="range"
              min={3000}
              max={75000}
              step={1000}
              value={maxBudget}
              onChange={(e) => setMaxBudget(Number(e.target.value))}
              className="mt-2 w-full accent-emerald-400"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-brand-100">
              Kit Size
            </label>
            <select
              value={maxItems}
              onChange={(e) => setMaxItems(Number(e.target.value))}
              className="w-full rounded-xl border border-white/20 bg-white/95 px-3 py-2 text-sm text-slate-900"
            >
              {[2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n} Items
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-amber-400"
            >
              <Sparkles className="h-4 w-4" />
              {loading ? 'Building...' : 'Build Kit'}
            </button>
          </div>
        </form>
      </motion.section>

      {/* Bundle Grid + Summary */}
      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: maxItems }).map((_, idx) => (
            <div key={idx} className="h-72 animate-pulse rounded-2xl bg-slate-200" />
          ))}
        </div>
      ) : bundle && bundle.slots.length > 0 ? (
        <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
          <div className="grid gap-5 sm:grid-cols-2">
            {bundle.slots.map((slot, idx) => {
              const prod = slot.selected;
              const swapOpen = openSwapIdx === idx;
              return (
                <div
                  key={`${slot.slot_label}-${prod.id}`}
                  className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-soft"
                >
                  <div className="flex items-center justify-between gap-2 pb-3">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-[11px] font-bold text-brand-800">
                      <Layers className="h-3 w-3" />
                      {slot.slot_label}
                    </span>
                    {slot.alternatives.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setOpenSwapIdx(swapOpen ? null : idx)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
                      >
                        <RefreshCw className="h-3 w-3" />
                        {swapOpen ? 'Close Swaps' : 'Swap Item'}
                      </button>
                    )}
                  </div>

                  <Link
                    to={`/products/${prod.id}`}
                    className="flex items-center gap-4 rounded-xl bg-slate-50/70 p-2.5 transition hover:bg-slate-100"
                  >
                    <img
                      src={resolveImageUrl(prod.primary_image)}
                      alt={prod.name}
                      className="h-20 w-20 shrink-0 rounded-xl object-cover bg-slate-100"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-brand-700">
                        {prod.brand}
                      </p>
                      <p className="line-clamp-2 text-sm font-semibold text-ink">{prod.name}</p>
                      <div className="mt-1 flex items-baseline gap-2">
                        <span className="font-mono text-sm font-bold text-ink">
                          {formatINR(prod.effective_price)}
                        </span>
                        {prod.discount_percent > 0 && (
                          <span className="font-mono text-xs text-slate-400 line-through">
                            {formatINR(prod.price)}
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>

                  {swapOpen && (
                    <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                      <p className="text-[11px] font-bold uppercase text-slate-400">
                        Swap with Alternative
                      </p>
                      {slot.alternatives.map((alt) => (
                        <button
                          key={alt.id}
                          type="button"
                          onClick={() => handleSwapProduct(idx, alt)}
                          className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2 text-left text-xs transition hover:border-brand-500 hover:bg-brand-50/40"
                        >
                          <span className="truncate font-semibold text-ink">{alt.name}</span>
                          <span className="shrink-0 font-mono font-bold text-brand-700">
                            {formatINR(alt.effective_price)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Bundle Pricing & One-Click Add */}
          <aside className="h-fit space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-soft">
            <h2 className="font-display text-xl font-bold text-ink">Kit Savings Breakdown</h2>

            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Items Subtotal ({bundle.slots.length})</span>
                <span className="font-mono font-semibold text-ink">{formatINR(bundle.subtotal)}</span>
              </div>
              {bundle.product_savings > 0 && (
                <div className="flex justify-between text-brand-700">
                  <span>Catalog Markdowns</span>
                  <span className="font-mono font-semibold">
                    - {formatINR(bundle.product_savings)}
                  </span>
                </div>
              )}
              {bundle.recommended_coupon && (
                <div className="flex items-center justify-between rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-xs text-brand-800">
                  <span className="inline-flex items-center gap-1.5 font-bold">
                    <Tag className="h-3.5 w-3.5" />
                    Best Coupon: <span className="font-mono">{bundle.recommended_coupon}</span>
                  </span>
                  <span className="font-mono font-bold">
                    - {formatINR(bundle.coupon_discount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-bold text-ink">
                <span>Estimated Kit Total</span>
                <span className="font-mono text-xl text-brand-900">
                  {formatINR(bundle.final_estimated_total)}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Budget headroom remaining: <strong className="font-mono">{formatINR(bundle.budget_remaining)}</strong>
              </p>
            </div>

            <button
              type="button"
              disabled={addingKit}
              onClick={handleAddEntireKit}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-900 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-60"
            >
              <ShoppingBag className="h-4 w-4" />
              {addingKit ? 'Adding Kit...' : 'Add Entire Kit to Cart'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </aside>
        </div>
      ) : (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="font-display text-xl font-bold text-ink">
            Try raising your budget slightly to fit a multi-item kit.
          </p>
        </div>
      )}
    </div>
  );
}
