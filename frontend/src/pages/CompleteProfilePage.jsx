import { motion } from 'framer-motion';
import { Check, MapPin, Sparkles, UserCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';

export const PREFERENCE_OPTIONS = {
  preferred_categories: [
    'Electronics & Audio',
    'Fashion & Apparel',
    'Home & Kitchen',
    'Sports & Fitness',
    'Books & Education',
    'Accessories & Lifestyle',
  ],
  fashion_preferences: ['Minimalist', 'Linen & Cotton', 'Sneakers', 'Streetwear', 'Smart Casual'],
  electronics_preferences: ['Wireless Audio', 'Mechanical Keyboards', 'Smartwatches', 'ANC', 'Desk Setup'],
  home_kitchen_preferences: ['Espresso & Coffee', 'Smart Lighting', 'Cookware', 'Minimalist', 'Heirloom'],
  sports_fitness_preferences: ['Yoga & Mobility', 'Strength Training', 'Home Gym', 'Running'],
  books_education_preferences: ['Technology', 'Software Architecture', 'Design & Architecture', 'Product Craft'],
};

const POPULAR_BRANDS = ['Sony', 'Keychron', 'Nothing', 'Garmin', 'Nike', 'Andamen', 'Fellow', 'Bellroy', "O'Reilly Media"];

export default function CompleteProfilePage() {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    street_address: '',
    city: '',
    state: '',
    country: 'India',
    pin_code: '',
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

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      const defAddr = user.addresses?.find((a) => a.is_default) || user.addresses?.[0];
      setForm({
        full_name: user.profile?.full_name || user.name || '',
        email: user.email || '',
        phone: user.profile?.phone || defAddr?.phone || '',
        street_address: defAddr?.street_address || '',
        city: defAddr?.city || '',
        state: defAddr?.state || '',
        country: defAddr?.country || 'India',
        pin_code: defAddr?.pin_code || '',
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

  const toggleChip = (field, value) => {
    setPrefs((prev) => {
      const exists = prev[field].includes(value);
      return {
        ...prev,
        [field]: exists ? prev[field].filter((v) => v !== value) : [...prev[field], value],
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/users/complete-profile', {
        ...form,
        preferences: prefs,
      });
      await refreshUser();
      toast.success('Profile & shopping preferences saved!');
      navigate('/');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not save profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-3xl border border-slate-200 bg-white p-6 shadow-soft sm:p-10"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
            <UserCheck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
              Complete Your SmartCart Profile
            </h1>
            <p className="text-sm text-slate-500">
              Add your delivery details and pick your favorite categories so we can personalize your dashboard.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-8 space-y-8">
          {/* Contact & Delivery Address */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-2 text-sm font-bold text-ink">
              <MapPin className="h-4 w-4 text-brand-600" />
              Personal &amp; Delivery Information
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Full Name</label>
                <input
                  required
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Email Address</label>
                <input
                  type="email"
                  disabled
                  value={form.email}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Phone Number</label>
                <input
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+91 9876543210"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">PIN Code</label>
                <input
                  required
                  value={form.pin_code}
                  onChange={(e) => setForm({ ...form, pin_code: e.target.value })}
                  placeholder="560038"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  House Number / Street Address
                </label>
                <input
                  required
                  value={form.street_address}
                  onChange={(e) => setForm({ ...form, street_address: e.target.value })}
                  placeholder="42 Residency Road, Indiranagar"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">City</label>
                <input
                  required
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  placeholder="Bengaluru"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">State</label>
                  <input
                    required
                    value={form.state}
                    onChange={(e) => setForm({ ...form, state: e.target.value })}
                    placeholder="Karnataka"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Country</label>
                  <input
                    required
                    value={form.country}
                    onChange={(e) => setForm({ ...form, country: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Shopping Preferences */}
          <section className="space-y-5">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-2 text-sm font-bold text-ink">
              <Sparkles className="h-4 w-4 text-brand-600" />
              Shopping Preferences (Select multiple)
            </div>

            {[
              ['preferred_categories', 'Preferred Product Categories'],
              ['fashion_preferences', 'Fashion Preferences'],
              ['electronics_preferences', 'Electronics Preferences'],
              ['home_kitchen_preferences', 'Home & Kitchen Products'],
              ['sports_fitness_preferences', 'Sports & Fitness Products'],
              ['books_education_preferences', 'Books & Educational Products'],
            ].map(([field, label]) => (
              <div key={field}>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {label}
                </p>
                <div className="flex flex-wrap gap-2">
                  {PREFERENCE_OPTIONS[field].map((opt) => {
                    const active = prefs[field].includes(opt);
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => toggleChip(field, opt)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                          active
                            ? 'border-brand-600 bg-brand-600 text-white shadow-sm'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-brand-300'
                        }`}
                      >
                        {active && <Check className="h-3 w-3" />}
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            {/* Budget Range */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Preferred Min Budget (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={prefs.budget_min}
                  onChange={(e) => setPrefs({ ...prefs, budget_min: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Preferred Max Budget (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={prefs.budget_max}
                  onChange={(e) => setPrefs({ ...prefs, budget_max: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono"
                />
              </div>
            </div>

            {/* Favorite Brands */}
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Favorite Brands (Optional)
              </p>
              <div className="flex flex-wrap gap-2">
                {POPULAR_BRANDS.map((brand) => {
                  const active = prefs.favorite_brands.includes(brand);
                  return (
                    <button
                      key={brand}
                      type="button"
                      onClick={() => toggleChip('favorite_brands', brand)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'border-ink bg-ink text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      {active && <Check className="h-3 w-3" />}
                      {brand}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <div className="flex justify-end border-t border-slate-100 pt-6">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-brand-900 px-8 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-60"
            >
              {saving ? 'Saving Profile...' : 'Save & Go to Personalized Dashboard'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
