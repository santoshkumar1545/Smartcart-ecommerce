import {
  Check,
  Download,
  Heart,
  LogOut,
  MapPin,
  Package,
  Settings,
  ShoppingBag,
  Trash2,
  User,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../api/client';
import OrderTimeline from '../components/OrderTimeline';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { formatDateTime, formatINR, resolveImageUrl } from '../utils/format';
import { PREFERENCE_OPTIONS } from './CompleteProfilePage';

export default function AccountPage() {
  const { tab = 'profile' } = useParams();
  const navigate = useNavigate();
  const { user, refreshUser, logout } = useAuth();
  const { addToCart, refreshCart } = useCart();

  const [orders, setOrders] = useState([]);
  const [wishlist, setWishlist] = useState([]);
  const [selectedOrder, setSelectedOrder] = useState(null);

  const [profileForm, setProfileForm] = useState({
    full_name: '',
    phone: '',
    bio: '',
    email_notifications: true,
  });

  const [prefs, setPrefs] = useState({
    preferred_categories: [],
    fashion_preferences: [],
    electronics_preferences: [],
    home_kitchen_preferences: [],
    sports_fitness_preferences: [],
    books_education_preferences: [],
    budget_min: 500,
    budget_max: 25000,
    favorite_brands: [],
  });

  const [newAddress, setNewAddress] = useState({
    label: 'Office',
    recipient_name: '',
    phone: '',
    street_address: '',
    city: '',
    state: '',
    country: 'India',
    pin_code: '',
    is_default: false,
  });

  const [passwordForm, setPasswordForm] = useState({
    current_password: '',
    new_password: '',
  });

  useEffect(() => {
    if (user) {
      setProfileForm({
        full_name: user.profile?.full_name || user.name || '',
        phone: user.profile?.phone || '',
        bio: user.profile?.bio || '',
        email_notifications: user.email_notifications,
      });
      if (user.preferences) {
        setPrefs({
          preferred_categories: user.preferences.preferred_categories || [],
          fashion_preferences: user.preferences.fashion_preferences || [],
          electronics_preferences: user.preferences.electronics_preferences || [],
          home_kitchen_preferences: user.preferences.home_kitchen_preferences || [],
          sports_fitness_preferences: user.preferences.sports_fitness_preferences || [],
          books_education_preferences: user.preferences.books_education_preferences || [],
          budget_min: Number(user.preferences.budget_min ?? 500),
          budget_max: Number(user.preferences.budget_max ?? 25000),
          favorite_brands: user.preferences.favorite_brands || [],
        });
      }
    }
  }, [user]);

  useEffect(() => {
    if (tab === 'orders') {
      api.get('/orders').then(({ data }) => {
        setOrders(data);
        if (data.length > 0 && !selectedOrder) setSelectedOrder(data[0]);
      });
    } else if (tab === 'wishlist') {
      api.get('/wishlist').then(({ data }) => setWishlist(data));
    }
  }, [tab]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    try {
      await api.put('/users/me', profileForm);
      await refreshUser();
      toast.success('Profile updated');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Update failed');
    }
  };

  const handleSavePreferences = async () => {
    try {
      await api.put('/users/preferences', prefs);
      await refreshUser();
      toast.success('Shopping preferences updated');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not save preferences');
    }
  };

  const togglePref = (field, val) => {
    setPrefs((prev) => {
      const exists = prev[field].includes(val);
      return {
        ...prev,
        [field]: exists ? prev[field].filter((x) => x !== val) : [...prev[field], val],
      };
    });
  };

  const handleAddAddress = async (e) => {
    e.preventDefault();
    try {
      await api.post('/users/addresses', newAddress);
      await refreshUser();
      setNewAddress({
        label: 'Home',
        recipient_name: '',
        phone: '',
        street_address: '',
        city: '',
        state: '',
        country: 'India',
        pin_code: '',
        is_default: false,
      });
      toast.success('Address added');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not add address');
    }
  };

  const handleDeleteAddress = async (id) => {
    await api.delete(`/users/addresses/${id}`);
    await refreshUser();
    toast.success('Address removed');
  };

  const handleDownloadInvoice = async (order) => {
    const response = await api.get(`/orders/${order.id}/invoice`, { responseType: 'blob' });
    const blob = new Blob([response.data], { type: 'application/pdf' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SmartCart-Invoice-${order.order_number}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  };

  const handleMoveToCart = async (productId) => {
    await addToCart(productId, 1);
    await api.delete(`/wishlist/${productId}`);
    setWishlist((prev) => prev.filter((w) => w.product_id !== productId));
    await refreshCart();
  };

  const handleRemoveWishlist = async (productId) => {
    await api.delete(`/wishlist/${productId}`);
    setWishlist((prev) => prev.filter((w) => w.product_id !== productId));
    await refreshCart();
    toast.success('Removed from wishlist');
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    try {
      await api.post('/auth/change-password', passwordForm);
      setPasswordForm({ current_password: '', new_password: '' });
      toast.success('Password changed successfully');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not change password');
    }
  };

  const navTabs = [
    { key: 'profile', label: 'My Profile & Addresses', icon: User },
    { key: 'orders', label: 'My Orders & Tracking', icon: Package },
    { key: 'wishlist', label: 'Saved Wishlist', icon: Heart },
    { key: 'settings', label: 'Account Settings', icon: Settings },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">My Account</h1>
          <p className="text-sm text-slate-500">
            Manage your profile, addresses, preferences, wishlist, and order tracking.
          </p>
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-[260px_1fr]">
        {/* Sidebar */}
        <aside className="h-fit space-y-1.5 rounded-3xl border border-slate-200 bg-white p-3 shadow-soft">
          {navTabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <Link
                key={item.key}
                to={`/account/${item.key}`}
                className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold transition ${
                  active ? 'bg-brand-900 text-white' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={async () => {
              await logout();
              navigate('/auth');
            }}
            className="flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm font-semibold text-rose-600 hover:bg-rose-50"
          >
            <LogOut className="h-4 w-4" />
            Logout
          </button>
        </aside>

        {/* Content */}
        <div className="space-y-8">
          {tab === 'profile' && (
            <>
              {/* Personal Info */}
              <form
                onSubmit={handleSaveProfile}
                className="rounded-3xl border border-slate-200 bg-white p-6 shadow-soft space-y-4"
              >
                <h2 className="font-display text-xl font-bold text-ink">Personal Information</h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-500">Full Name</label>
                    <input
                      required
                      value={profileForm.full_name}
                      onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-500">Phone</label>
                    <input
                      value={profileForm.phone}
                      onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-500">Bio / Style Note</label>
                    <input
                      value={profileForm.bio}
                      onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
                      placeholder="e.g. Minimalist tech enthusiast"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-brand-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
                >
                  Save Profile
                </button>
              </form>

              {/* Shopping Preferences */}
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-soft space-y-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-xl font-bold text-ink">Shopping Preferences</h2>
                  <button
                    type="button"
                    onClick={handleSavePreferences}
                    className="rounded-xl bg-ink px-4 py-2 text-xs font-semibold text-white hover:bg-brand-900"
                  >
                    Update Preferences
                  </button>
                </div>

                <div>
                  <p className="mb-2 text-xs font-bold uppercase text-slate-400">Preferred Categories</p>
                  <div className="flex flex-wrap gap-2">
                    {PREFERENCE_OPTIONS.preferred_categories.map((cat) => {
                      const active = prefs.preferred_categories.includes(cat);
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => togglePref('preferred_categories', cat)}
                          className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold ${
                            active
                              ? 'border-brand-600 bg-brand-600 text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-700'
                          }`}
                        >
                          {active && <Check className="h-3 w-3" />}
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-500">Min Budget (₹)</label>
                    <input
                      type="number"
                      value={prefs.budget_min}
                      onChange={(e) => setPrefs({ ...prefs, budget_min: Number(e.target.value) })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-500">Max Budget (₹)</label>
                    <input
                      type="number"
                      value={prefs.budget_max}
                      onChange={(e) => setPrefs({ ...prefs, budget_max: Number(e.target.value) })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Addresses */}
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-soft space-y-5">
                <div className="flex items-center gap-2">
                  <MapPin className="h-5 w-5 text-brand-600" />
                  <h2 className="font-display text-xl font-bold text-ink">Delivery Addresses</h2>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {(user?.addresses || []).map((addr) => (
                    <div
                      key={addr.id}
                      className="flex items-start justify-between rounded-2xl border border-slate-200 p-4 text-sm"
                    >
                      <div>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold">
                          {addr.label} {addr.is_default ? '· Default' : ''}
                        </span>
                        <p className="mt-1.5 font-bold text-ink">{addr.recipient_name}</p>
                        <p className="text-xs text-slate-600">
                          {addr.street_address}, {addr.city}, {addr.state} - {addr.pin_code}
                        </p>
                        <p className="text-xs text-slate-500">{addr.phone}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteAddress(addr.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleAddAddress} className="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3">
                  <input
                    required
                    placeholder="Label (Home/Office)"
                    value={newAddress.label}
                    onChange={(e) => setNewAddress({ ...newAddress, label: e.target.value })}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                  <input
                    required
                    placeholder="Recipient Name"
                    value={newAddress.recipient_name}
                    onChange={(e) => setNewAddress({ ...newAddress, recipient_name: e.target.value })}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                  <input
                    required
                    placeholder="Phone"
                    value={newAddress.phone}
                    onChange={(e) => setNewAddress({ ...newAddress, phone: e.target.value })}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                  <input
                    required
                    placeholder="Street Address"
                    value={newAddress.street_address}
                    onChange={(e) => setNewAddress({ ...newAddress, street_address: e.target.value })}
                    className="sm:col-span-2 rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                  <input
                    required
                    placeholder="PIN Code"
                    value={newAddress.pin_code}
                    onChange={(e) => setNewAddress({ ...newAddress, pin_code: e.target.value })}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                  <input
                    required
                    placeholder="City"
                    value={newAddress.city}
                    onChange={(e) => setNewAddress({ ...newAddress, city: e.target.value })}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                  <input
                    required
                    placeholder="State"
                    value={newAddress.state}
                    onChange={(e) => setNewAddress({ ...newAddress, state: e.target.value })}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-brand-900 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                  >
                    Add Address
                  </button>
                </form>
              </div>
            </>
          )}

          {tab === 'orders' && (
            <div className="space-y-6">
              {orders.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
                  <Package className="mx-auto h-10 w-10 text-slate-300" />
                  <h3 className="mt-3 font-display text-xl font-bold">No Orders Yet</h3>
                  <p className="mt-1 text-sm text-slate-500">
                    Your completed orders, tracking timelines, and PDF invoices will appear here.
                  </p>
                  <Link
                    to="/catalog"
                    className="mt-5 inline-block rounded-full bg-brand-900 px-6 py-2.5 text-sm font-semibold text-white"
                  >
                    Start Shopping
                  </Link>
                </div>
              ) : (
                <>
                  <div className="space-y-3">
                    {orders.map((ord) => (
                      <div
                        key={ord.id}
                        onClick={() => setSelectedOrder(ord)}
                        className={`cursor-pointer rounded-2xl border bg-white p-5 transition ${
                          selectedOrder?.id === ord.id
                            ? 'border-brand-600 shadow-soft'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="font-mono text-sm font-bold text-ink">{ord.order_number}</p>
                            <p className="text-xs text-slate-500">{formatDateTime(ord.created_at)}</p>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-bold text-brand-800">
                              {ord.status}
                            </span>
                            <span className="font-mono text-base font-bold text-ink">
                              {formatINR(ord.total_amount)}
                            </span>
                            {ord.invoice && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDownloadInvoice(ord);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-ink hover:bg-slate-50"
                              >
                                <Download className="h-3.5 w-3.5" />
                                PDF
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {selectedOrder && (
                    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-soft space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                        <div>
                          <h3 className="font-display text-xl font-bold text-ink">
                            Tracking: {selectedOrder.order_number}
                          </h3>
                          <p className="text-xs text-slate-500">
                            Payment: {selectedOrder.payment_method.toUpperCase()} ({selectedOrder.payment_status})
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDownloadInvoice(selectedOrder)}
                          className="inline-flex items-center gap-2 rounded-xl bg-brand-900 px-4 py-2 text-xs font-bold text-white hover:bg-brand-700"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download Invoice PDF
                        </button>
                      </div>

                      <OrderTimeline
                        status={selectedOrder.status}
                        history={selectedOrder.tracking_history}
                      />

                      <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
                        {selectedOrder.items.map((it) => (
                          <div key={it.id} className="flex items-center justify-between px-4 py-3 text-sm">
                            <span>
                              <strong>{it.product_name}</strong> × {it.quantity}
                            </span>
                            <span className="font-mono font-bold">{formatINR(it.total_price)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {tab === 'wishlist' && (
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-soft">
              <h2 className="font-display text-xl font-bold text-ink">Saved Wishlist</h2>
              {wishlist.length === 0 ? (
                <div className="py-12 text-center">
                  <Heart className="mx-auto h-10 w-10 text-slate-300" />
                  <p className="mt-3 text-sm text-slate-500">Your wishlist is empty.</p>
                </div>
              ) : (
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  {wishlist.map((w) => (
                    <div
                      key={w.id}
                      className="flex items-center gap-4 rounded-2xl border border-slate-200 p-3.5"
                    >
                      <img
                        src={resolveImageUrl(w.product.primary_image)}
                        alt={w.product.name}
                        className="h-20 w-20 rounded-xl object-cover bg-slate-100"
                      />
                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/products/${w.product.id}`}
                          className="block truncate text-sm font-semibold text-ink hover:text-brand-700"
                        >
                          {w.product.name}
                        </Link>
                        <p className="font-mono text-sm font-bold text-brand-700">
                          {formatINR(w.product.effective_price)}
                        </p>
                        <div className="mt-2 flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleMoveToCart(w.product_id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-brand-900 px-3 py-1 text-xs font-semibold text-white"
                          >
                            <ShoppingBag className="h-3 w-3" />
                            Move to Cart
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveWishlist(w.product_id)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'settings' && (
            <div className="space-y-6">
              <form
                onSubmit={handleChangePassword}
                className="rounded-3xl border border-slate-200 bg-white p-6 shadow-soft space-y-4"
              >
                <h2 className="font-display text-xl font-bold text-ink">Change Password</h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-500">
                      Current Password
                    </label>
                    <input
                      type="password"
                      value={passwordForm.current_password}
                      onChange={(e) =>
                        setPasswordForm({ ...passwordForm, current_password: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-500">
                      New Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={passwordForm.new_password}
                      onChange={(e) =>
                        setPasswordForm({ ...passwordForm, new_password: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-brand-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
                >
                  Update Password
                </button>
              </form>

              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-soft">
                <h2 className="font-display text-xl font-bold text-ink">Email Preferences</h2>
                <label className="mt-4 flex items-center gap-3 text-sm font-medium text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={profileForm.email_notifications}
                    onChange={async (e) => {
                      const val = e.target.checked;
                      setProfileForm({ ...profileForm, email_notifications: val });
                      await api.put('/users/me', { email_notifications: val });
                      await refreshUser();
                      toast.success('Email notification preference updated');
                    }}
                    className="h-4 w-4 rounded text-brand-600"
                  />
                  Receive order confirmations, invoices, and shipment status updates via email
                </label>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
