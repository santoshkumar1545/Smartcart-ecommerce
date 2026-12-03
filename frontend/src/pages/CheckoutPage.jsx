import { CheckCircle2, CreditCard, MapPin, Plus, ShieldCheck, Truck } from 'lucide-react';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useLocation, useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { formatINR, resolveImageUrl } from '../utils/format';

export default function CheckoutPage() {
  const { user, refreshUser } = useAuth();
  const { cart, refreshCart } = useCart();
  const navigate = useNavigate();
  const location = useLocation();

  const buyNowItem = location.state?.buyNowItem || null;

  const [summary, setSummary] = useState(null);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [selectedAddressId, setSelectedAddressId] = useState(null);
  const [addingAddress, setAddingAddress] = useState(false);
  const [newAddress, setNewAddress] = useState({
    label: 'Home',
    recipient_name: '',
    phone: '',
    street_address: '',
    city: '',
    state: '',
    country: 'India',
    pin_code: '',
    is_default: true,
  });

  const [paymentMethod, setPaymentMethod] = useState('razorpay');
  const [placing, setPlacing] = useState(false);
  const [simModalOrder, setSimModalOrder] = useState(null);
  const [idempotencyKey] = useState(() => `sc_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`);

  useEffect(() => {
    if (user?.addresses?.length > 0 && !selectedAddressId) {
      const def = user.addresses.find((a) => a.is_default) || user.addresses[0];
      setSelectedAddressId(def.id);
    } else if (user && user.addresses?.length === 0) {
      setAddingAddress(true);
      setNewAddress((prev) => ({
        ...prev,
        recipient_name: user.profile?.full_name || user.name || '',
        phone: user.profile?.phone || '',
      }));
    }
  }, [user, selectedAddressId]);

  useEffect(() => {
    let active = true;
    setLoadingSummary(true);
    api
      .post('/orders/checkout-summary', {
        coupon_code: cart.coupon_code || null,
        buy_now_item: buyNowItem,
      })
      .then(({ data }) => {
        if (active) setSummary(data);
      })
      .catch((err) => {
        toast.error(err.response?.data?.detail || 'Your cart is empty');
        navigate('/cart');
      })
      .finally(() => {
        if (active) setLoadingSummary(false);
      });
    return () => {
      active = false;
    };
  }, [buyNowItem, cart.coupon_code, navigate]);

  const handleSaveAddress = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.post('/users/addresses', newAddress);
      await refreshUser();
      setSelectedAddressId(data.id);
      setAddingAddress(false);
      toast.success('Delivery address saved');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not save address');
    }
  };

  const finalizeOrder = async (paymentPayload = {}) => {
    setPlacing(true);
    try {
      const { data: order } = await api.post('/orders', {
        address_id: selectedAddressId,
        payment_method: paymentMethod,
        coupon_code: summary?.coupon_code || null,
        idempotency_key: idempotencyKey,
        buy_now_item: buyNowItem,
        ...paymentPayload,
      });
      await refreshCart();
      toast.success('Order confirmed!');
      navigate(`/order-success/${order.id}`, { state: { order }, replace: true });
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Order placement failed');
    } finally {
      setPlacing(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (!selectedAddressId) {
      toast.error('Please select or add a delivery address');
      return;
    }

    if (paymentMethod === 'cod') {
      await finalizeOrder();
      return;
    }

    // Online payment via Razorpay Test Mode
    setPlacing(true);
    try {
      const { data: rzpOrder } = await api.post('/orders/razorpay/create-order', {
        coupon_code: summary?.coupon_code || null,
        buy_now_item: buyNowItem,
      });

      if (rzpOrder.is_test_simulation) {
        setPlacing(false);
        setSimModalOrder(rzpOrder);
        return;
      }

      if (!window.Razorpay) {
        throw new Error('Razorpay Checkout script failed to load.');
      }

      const options = {
        key: rzpOrder.razorpay_key_id,
        amount: rzpOrder.amount_paise,
        currency: rzpOrder.currency,
        name: 'SmartCart',
        description: 'SmartCart Order Checkout (Test Mode)',
        order_id: rzpOrder.razorpay_order_id,
        prefill: {
          name: user?.name,
          email: user?.email,
          contact: user?.profile?.phone || '',
        },
        handler: async (response) => {
          await finalizeOrder({
            razorpay_order_id: response.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature,
          });
        },
        modal: {
          ondismiss: () => setPlacing(false),
        },
      };
      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (err) {
      setPlacing(false);
      toast.error(err.response?.data?.detail || err.message || 'Could not initialize payment');
    }
  };

  const handleCompleteSimulatedPayment = async () => {
    if (!simModalOrder) return;
    setPlacing(true);
    try {
      const { data: authData } = await api.post('/orders/razorpay/simulate-authorize', {
        razorpay_order_id: simModalOrder.razorpay_order_id,
      });
      setSimModalOrder(null);
      await finalizeOrder(authData);
    } catch (err) {
      setPlacing(false);
      toast.error(err.response?.data?.detail || 'Simulated payment authorization failed');
    }
  };

  if (loadingSummary) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12">
        <div className="h-64 animate-pulse rounded-3xl bg-slate-200" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="font-display text-3xl font-bold text-ink">Checkout</h1>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_380px]">
        <div className="space-y-8">
          {/* Step 1: Delivery Address */}
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-soft">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <MapPin className="h-5 w-5 text-brand-600" />
                <h2 className="font-display text-xl font-bold text-ink">1. Delivery Address</h2>
              </div>
              <button
                type="button"
                onClick={() => setAddingAddress((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" />
                {addingAddress ? 'Cancel' : 'Add New Address'}
              </button>
            </div>

            {user?.addresses?.length > 0 && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {user.addresses.map((addr) => {
                  const selected = selectedAddressId === addr.id;
                  return (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => setSelectedAddressId(addr.id)}
                      className={`rounded-2xl border p-4 text-left transition ${
                        selected
                          ? 'border-brand-600 bg-brand-50/60 shadow-sm'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                          {addr.label}
                        </span>
                        {selected && <CheckCircle2 className="h-4 w-4 text-brand-600" />}
                      </div>
                      <p className="mt-2 text-sm font-bold text-ink">{addr.recipient_name}</p>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {addr.street_address}, {addr.city}, {addr.state} - {addr.pin_code}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">Phone: {addr.phone}</p>
                    </button>
                  );
                })}
              </div>
            )}

            {addingAddress && (
              <form
                onSubmit={handleSaveAddress}
                className="mt-5 grid gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2"
              >
                <input
                  required
                  placeholder="Label (Home / Office)"
                  value={newAddress.label}
                  onChange={(e) => setNewAddress({ ...newAddress, label: e.target.value })}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Recipient Full Name"
                  value={newAddress.recipient_name}
                  onChange={(e) => setNewAddress({ ...newAddress, recipient_name: e.target.value })}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Phone Number"
                  value={newAddress.phone}
                  onChange={(e) => setNewAddress({ ...newAddress, phone: e.target.value })}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="PIN Code"
                  value={newAddress.pin_code}
                  onChange={(e) => setNewAddress({ ...newAddress, pin_code: e.target.value })}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="House / Street Address"
                  value={newAddress.street_address}
                  onChange={(e) => setNewAddress({ ...newAddress, street_address: e.target.value })}
                  className="sm:col-span-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="City"
                  value={newAddress.city}
                  onChange={(e) => setNewAddress({ ...newAddress, city: e.target.value })}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="State"
                  value={newAddress.state}
                  onChange={(e) => setNewAddress({ ...newAddress, state: e.target.value })}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                />
                <div className="sm:col-span-2 flex justify-end">
                  <button
                    type="submit"
                    className="rounded-xl bg-ink px-5 py-2 text-xs font-semibold text-white hover:bg-brand-900"
                  >
                    Save Address
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* Step 2: Items Review */}
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-soft">
            <h2 className="font-display text-xl font-bold text-ink">2. Review Selected Products</h2>
            <div className="mt-4 divide-y divide-slate-100">
              {(summary?.items || []).map((item) => (
                <div key={item.product_id} className="flex items-center gap-4 py-3">
                  <img
                    src={resolveImageUrl(item.primary_image)}
                    alt={item.name}
                    className="h-14 w-14 rounded-xl object-cover bg-slate-100"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{item.name}</p>
                    <p className="text-xs text-slate-500">
                      {item.brand} · Qty: {item.quantity} × {formatINR(item.unit_price)}
                    </p>
                  </div>
                  <span className="font-mono text-sm font-bold text-ink">
                    {formatINR(item.line_total)}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Step 3: Payment Method */}
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-soft">
            <div className="flex items-center gap-2.5">
              <CreditCard className="h-5 w-5 text-brand-600" />
              <h2 className="font-display text-xl font-bold text-ink">3. Select Payment Method</h2>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setPaymentMethod('razorpay')}
                className={`rounded-2xl border p-4 text-left transition ${
                  paymentMethod === 'razorpay'
                    ? 'border-brand-600 bg-brand-50/70'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <p className="text-sm font-bold text-ink">Razorpay Online (Test Mode)</p>
                <p className="mt-1 text-xs text-slate-500">
                  UPI, Cards, Netbanking &amp; Wallets with HMAC verification.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setPaymentMethod('cod')}
                className={`rounded-2xl border p-4 text-left transition ${
                  paymentMethod === 'cod'
                    ? 'border-brand-600 bg-brand-50/70'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Truck className="h-4 w-4 text-brand-700" />
                  <p className="text-sm font-bold text-ink">Cash on Delivery (COD)</p>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Pay conveniently via cash or UPI when your order arrives.
                </p>
              </button>
            </div>
          </section>
        </div>

        {/* Order Total Summary */}
        <aside className="h-fit space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-soft">
          <h2 className="font-display text-xl font-bold text-ink">Order Summary</h2>
          <div className="space-y-2.5 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-mono font-medium text-ink">{formatINR(summary?.subtotal)}</span>
            </div>
            {summary?.discount_amount > 0 && (
              <div className="flex justify-between text-brand-700">
                <span>Discount ({summary.coupon_code})</span>
                <span className="font-mono font-semibold">- {formatINR(summary.discount_amount)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>GST (18%)</span>
              <span className="font-mono font-medium text-ink">{formatINR(summary?.tax_amount)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Delivery Charges</span>
              <span className="font-mono font-medium text-ink">
                {summary?.delivery_charge === 0 ? 'FREE' : formatINR(summary?.delivery_charge)}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-bold text-ink">
              <span>Total Payable</span>
              <span className="font-mono text-xl text-brand-900">
                {formatINR(summary?.total_amount)}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={placing}
            onClick={handlePlaceOrder}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-900 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-60"
          >
            <ShieldCheck className="h-4 w-4" />
            {placing
              ? 'Confirming Order...'
              : paymentMethod === 'razorpay'
              ? 'Pay & Place Order'
              : 'Confirm COD Order'}
          </button>
        </aside>
      </div>

      {/* Local Razorpay Test-Mode Modal when API keys are not yet configured */}
      {simModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-elevated">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-brand-700">
                  Razorpay Test Mode Gateway
                </p>
                <h3 className="font-display text-xl font-bold text-ink">Authorize Test Payment</h3>
              </div>
              <span className="font-mono text-lg font-bold text-brand-900">
                {formatINR(simModalOrder.total_amount)}
              </span>
            </div>
            <p className="mt-4 text-xs leading-relaxed text-slate-600">
              Razorpay test API keys are running in local sandbox simulation mode. Approving below
              generates a server-signed Razorpay test payment payload and verifies the HMAC-SHA256
              signature before confirming your order.
            </p>
            <div className="mt-4 rounded-xl bg-slate-50 p-3 font-mono text-xs text-slate-700">
              Order Ref: {simModalOrder.razorpay_order_id}
            </div>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => setSimModalOrder(null)}
                className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={placing}
                onClick={handleCompleteSimulatedPayment}
                className="flex-1 rounded-xl bg-brand-600 py-2.5 text-sm font-bold text-white hover:bg-brand-700"
              >
                {placing ? 'Verifying...' : 'Simulate Success'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
