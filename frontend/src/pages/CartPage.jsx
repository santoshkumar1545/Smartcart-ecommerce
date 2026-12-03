import { ArrowRight, Minus, Plus, ShoppingBag, Tag, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { Link, useNavigate } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { formatINR, resolveImageUrl } from '../utils/format';

export default function CartPage() {
  const { cart, updateCartItem, removeCartItem, applyCoupon, removeCoupon } = useCart();
  const [couponInput, setCouponInput] = useState('');
  const [applying, setApplying] = useState(false);
  const navigate = useNavigate();

  const handleApplyCoupon = async (e) => {
    e.preventDefault();
    if (!couponInput.trim()) return;
    setApplying(true);
    try {
      await applyCoupon(couponInput.trim());
      setCouponInput('');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Invalid coupon code');
    } finally {
      setApplying(false);
    }
  };

  if (cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-brand-50 text-brand-700">
          <ShoppingBag className="h-9 w-9" />
        </div>
        <h1 className="mt-6 font-display text-3xl font-bold text-ink">Your SmartCart is Empty</h1>
        <p className="mt-2 text-sm text-slate-500">
          Discover personalized picks and trending essentials to start building your order.
        </p>
        <Link
          to="/catalog"
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-brand-900 px-6 py-3 text-sm font-semibold text-white hover:bg-brand-700"
        >
          Explore Products
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="font-display text-3xl font-bold text-ink">Shopping Cart ({cart.item_count})</h1>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_380px]">
        {/* Items */}
        <div className="space-y-4">
          {cart.items.map((item) => (
            <div
              key={item.id}
              className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-soft sm:flex-row sm:items-center"
            >
              <Link to={`/products/${item.product_id}`} className="h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                <img
                  src={resolveImageUrl(item.primary_image)}
                  alt={item.name}
                  className="h-full w-full object-cover"
                />
              </Link>

              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold uppercase tracking-wider text-brand-700">
                  {item.brand}
                </p>
                <Link
                  to={`/products/${item.product_id}`}
                  className="mt-0.5 block truncate text-base font-semibold text-ink hover:text-brand-700"
                >
                  {item.name}
                </Link>
                <div className="mt-1 flex items-center gap-2">
                  <span className="font-mono text-sm font-bold text-ink">
                    {formatINR(item.unit_price)}
                  </span>
                  {item.original_price > item.unit_price && (
                    <span className="font-mono text-xs text-slate-400 line-through">
                      {formatINR(item.original_price)}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 sm:justify-end">
                <div className="inline-flex items-center rounded-xl border border-slate-200 p-1">
                  <button
                    type="button"
                    onClick={() => updateCartItem(item.id, item.quantity - 1)}
                    className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-8 text-center font-mono text-sm font-bold">{item.quantity}</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateCartItem(item.id, Math.min(item.stock, item.quantity + 1))
                    }
                    className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="text-right">
                  <p className="font-mono text-sm font-bold text-ink">{formatINR(item.line_total)}</p>
                </div>

                <button
                  type="button"
                  onClick={() => removeCartItem(item.id)}
                  className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  title="Remove item"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Summary Card */}
        <aside className="h-fit space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-soft">
          <h2 className="font-display text-xl font-bold text-ink">Order Summary</h2>

          {/* Coupon form */}
          <div>
            {cart.coupon_code ? (
              <div className="flex items-center justify-between rounded-xl border border-brand-200 bg-brand-50 px-3.5 py-2.5 text-xs">
                <div>
                  <span className="font-mono font-bold text-brand-900">{cart.coupon_code}</span>
                  <p className="text-brand-700">{cart.coupon_description}</p>
                </div>
                <button
                  type="button"
                  onClick={removeCoupon}
                  className="rounded-full p-1 text-brand-700 hover:bg-brand-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <form onSubmit={handleApplyCoupon} className="flex gap-2">
                <div className="relative flex-1">
                  <Tag className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    placeholder="Coupon (e.g. SMART10)"
                    className="w-full rounded-xl border border-slate-200 py-2 pl-8 pr-3 text-xs font-mono uppercase"
                  />
                </div>
                <button
                  type="submit"
                  disabled={applying}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-900"
                >
                  Apply
                </button>
              </form>
            )}
          </div>

          <div className="space-y-2.5 border-t border-slate-100 pt-4 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-mono font-medium text-ink">{formatINR(cart.subtotal)}</span>
            </div>
            {cart.discount_amount > 0 && (
              <div className="flex justify-between text-brand-700">
                <span>Coupon Discount</span>
                <span className="font-mono font-semibold">- {formatINR(cart.discount_amount)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>Estimated GST (18%)</span>
              <span className="font-mono font-medium text-ink">{formatINR(cart.tax_amount)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Delivery Charges</span>
              <span className="font-mono font-medium text-ink">
                {cart.delivery_charge === 0 ? 'FREE' : formatINR(cart.delivery_charge)}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-bold text-ink">
              <span>Payable Total</span>
              <span className="font-mono text-lg text-brand-900">{formatINR(cart.total_amount)}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/checkout')}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-900 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700"
          >
            Proceed to Checkout
            <ArrowRight className="h-4 w-4" />
          </button>
        </aside>
      </div>
    </div>
  );
}
