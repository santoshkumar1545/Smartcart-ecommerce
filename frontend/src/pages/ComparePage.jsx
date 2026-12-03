import {
  Award,
  Camera,
  Check,
  Plus,
  Scale,
  Search,
  ShoppingBag,
  Star,
  Tag,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api/client';
import VisualSearchModal from '../components/VisualSearchModal';
import { useAccessibility } from '../context/AccessibilityContext';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useCompare } from '../context/CompareContext';
import { formatINR, resolveImageUrl } from '../utils/format';

export default function ComparePage() {
  const { compareIds, maxCompare, addToCompare, removeFromCompare, clearCompare } = useCompare();
  const { isAuthenticated } = useAuth();
  const { addToCart } = useCart();
  const { speak } = useAccessibility();
  const navigate = useNavigate();

  const [comparison, setComparison] = useState(null);
  const [loading, setLoading] = useState(false);

  // Search to add products
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [quickCatalog, setQuickCatalog] = useState([]);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);

  useEffect(() => {
    api
      .get('/products', { params: { sort: 'popular', limit: 8 } })
      .then(({ data }) => setQuickCatalog(data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (compareIds.length === 0) {
      setComparison(null);
      return;
    }
    let active = true;
    setLoading(true);
    api
      .post('/products/compare', { product_ids: compareIds })
      .then(({ data }) => {
        if (active) setComparison(data);
      })
      .catch(() => {
        if (active) setComparison(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [compareIds]);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get('/products/suggestions', {
          params: { q: trimmed, limit: 6 },
        });
        setSuggestions(data);
      } catch {
        setSuggestions([]);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleAddToCart = async (productId) => {
    if (!isAuthenticated) {
      toast('Sign in to add products to your cart');
      navigate('/auth');
      return;
    }
    await addToCart(productId, 1);
  };

  const items = comparison?.items || [];
  const specKeys = comparison?.spec_keys || [];

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
            <Scale className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-brand-700">
              Side-by-Side Comparison ({compareIds.length}/{maxCompare})
            </p>
            <h1 className="font-display text-3xl font-bold text-ink">Compare Products</h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {comparison?.spoken_summary && (
            <button
              type="button"
              onClick={() => speak(comparison.spoken_summary, { force: true })}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-ink hover:bg-slate-50"
            >
              <Volume2 className="h-4 w-4 text-brand-700" />
              Read Comparison Aloud
            </button>
          )}
          <button
            type="button"
            onClick={() => setCameraModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-900 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-brand-700"
          >
            <Camera className="h-4 w-4" />
            Take Photo to Compare
          </button>
          {compareIds.length > 0 && (
            <button
              type="button"
              onClick={clearCompare}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear All
            </button>
          )}
        </div>
      </div>

      {/* Add Products via Search or Camera */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-soft">
        <div className="grid gap-4 lg:grid-cols-[1fr_auto] lg:items-center">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search products in SmartCart to add to comparison (e.g. Sony, Keychron, Nike, Kettle)..."
              aria-label="Search products to add to comparison"
              className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 py-3 pl-10 pr-10 text-sm text-ink focus:border-brand-600 focus:bg-white focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSuggestions([]);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            )}

            {suggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-elevated">
                <div className="divide-y divide-slate-100">
                  {suggestions.map((s) => {
                    const added = compareIds.includes(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        disabled={added}
                        onClick={() => {
                          addToCompare(s.id, s.name);
                          setSearchQuery('');
                          setSuggestions([]);
                        }}
                        className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-slate-50 disabled:opacity-60"
                      >
                        <img
                          src={resolveImageUrl(s.primary_image)}
                          alt={s.name}
                          className="h-10 w-10 rounded-lg object-cover bg-slate-100"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-ink">{s.name}</p>
                          <p className="text-xs text-slate-500">
                            {s.brand} · {s.category_name}
                          </p>
                        </div>
                        <span className="font-mono text-xs font-bold text-brand-700">
                          {formatINR(s.effective_price)}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-bold text-brand-800">
                          {added ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                          {added ? 'Added' : 'Add'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setCameraModalOpen(true)}
            className="inline-flex items-center justify-center gap-2 rounded-2xl border border-brand-200 bg-brand-50 px-5 py-3 text-xs font-bold text-brand-800 transition hover:bg-brand-100"
          >
            <Camera className="h-4 w-4" />
            Snap / Upload Photo to Find &amp; Compare
          </button>
        </div>

        {/* Quick-Add Suggestions */}
        {quickCatalog.length > 0 && (
          <div className="mt-4">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Quick-Pick Catalog Products
            </p>
            <div className="flex flex-wrap gap-2">
              {quickCatalog.map((prod) => {
                const selected = compareIds.includes(prod.id);
                return (
                  <button
                    key={prod.id}
                    type="button"
                    onClick={() =>
                      selected
                        ? removeFromCompare(prod.id)
                        : addToCompare(prod.id, prod.name)
                    }
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                      selected
                        ? 'border-brand-600 bg-brand-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-brand-400'
                    }`}
                  >
                    {selected ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                    <span className="max-w-[180px] truncate">{prod.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Comparison Matrix */}
      {loading ? (
        <div className="h-80 animate-pulse rounded-3xl bg-slate-200" />
      ) : items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <Scale className="mx-auto h-12 w-12 text-slate-300" />
          <h2 className="mt-4 font-display text-2xl font-bold text-ink">
            Select Products to Compare Side by Side
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm text-slate-500">
            Search products above, click the <strong>Compare</strong> button on any product card, or
            take a photo of an item to instantly match and compare specifications and prices.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => setCameraModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-full bg-brand-900 px-6 py-3 text-sm font-bold text-white hover:bg-brand-700"
            >
              <Camera className="h-4 w-4" />
              Take Photo to Compare
            </button>
            <Link
              to="/catalog"
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-6 py-3 text-sm font-semibold text-ink hover:bg-slate-50"
            >
              Browse Catalog
            </Link>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-3xl border border-slate-200 bg-white shadow-soft">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 align-top">
                <th className="w-48 bg-slate-50/70 p-5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Product Overview
                </th>
                {items.map((item) => {
                  const isBestPrice = comparison?.best_price_product_id === item.id && items.length > 1;
                  const isBestRated = comparison?.best_rated_product_id === item.id && items.length > 1;
                  const isBestDiscount =
                    comparison?.best_discount_product_id === item.id && items.length > 1;

                  return (
                    <th key={item.id} className="w-64 border-l border-slate-200 p-5 align-top">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap gap-1">
                          {isBestPrice && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 text-[10px] font-bold text-brand-800">
                              <Tag className="h-2.5 w-2.5" />
                              Best Value
                            </span>
                          )}
                          {isBestRated && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-700">
                              <Award className="h-2.5 w-2.5" />
                              Top Rated
                            </span>
                          )}
                          {isBestDiscount && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[10px] font-bold text-rose-700">
                              Max Savings
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFromCompare(item.id)}
                          aria-label={`Remove ${item.name} from comparison`}
                          className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      <Link to={`/products/${item.id}`} className="mt-3 block">
                        <img
                          src={resolveImageUrl(item.primary_image)}
                          alt={item.name}
                          className="aspect-[4/3] w-full rounded-2xl object-cover bg-slate-100"
                        />
                        <p className="mt-3 text-xs font-bold uppercase tracking-wider text-brand-700">
                          {item.brand}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-sm font-bold text-ink hover:text-brand-700">
                          {item.name}
                        </p>
                      </Link>
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="bg-slate-50/70 px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Price
                </td>
                {items.map((item) => (
                  <td key={item.id} className="border-l border-slate-200 px-5 py-3.5">
                    <span className="font-mono text-lg font-bold text-ink">
                      {formatINR(item.effective_price)}
                    </span>
                    {item.discount_percent > 0 && (
                      <span className="ml-2 font-mono text-xs text-slate-400 line-through">
                        {formatINR(item.price)}
                      </span>
                    )}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="bg-slate-50/70 px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Discount
                </td>
                {items.map((item) => (
                  <td key={item.id} className="border-l border-slate-200 px-5 py-3.5 font-semibold">
                    {item.discount_percent > 0 ? (
                      <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-700">
                        {item.discount_percent}% OFF
                      </span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="bg-slate-50/70 px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Category
                </td>
                {items.map((item) => (
                  <td key={item.id} className="border-l border-slate-200 px-5 py-3.5 text-slate-700">
                    {item.category_name}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="bg-slate-50/70 px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Rating &amp; Reviews
                </td>
                {items.map((item) => (
                  <td key={item.id} className="border-l border-slate-200 px-5 py-3.5">
                    <span className="inline-flex items-center gap-1 font-semibold text-ink">
                      <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                      {Number(item.rating_avg || 0).toFixed(1)}
                    </span>
                    <span className="ml-1.5 text-xs text-slate-500">
                      ({item.rating_count} reviews)
                    </span>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="bg-slate-50/70 px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Availability
                </td>
                {items.map((item) => (
                  <td key={item.id} className="border-l border-slate-200 px-5 py-3.5 font-medium">
                    {item.stock > 0 ? (
                      <span className="text-brand-700">In Stock ({item.stock})</span>
                    ) : (
                      <span className="text-rose-600">Out of Stock</span>
                    )}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="bg-slate-50/70 px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Total Sold
                </td>
                {items.map((item) => (
                  <td key={item.id} className="border-l border-slate-200 px-5 py-3.5 font-mono text-slate-600">
                    {item.sales_count} units
                  </td>
                ))}
              </tr>

              {specKeys.map((specKey) => (
                <tr key={specKey}>
                  <td className="bg-slate-50/70 px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                    {specKey}
                  </td>
                  {items.map((item) => (
                    <td key={item.id} className="border-l border-slate-200 px-5 py-3.5 text-ink">
                      {item.specifications?.[specKey] ?? (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}

              <tr>
                <td className="bg-slate-50/70 px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Overview
                </td>
                {items.map((item) => (
                  <td
                    key={item.id}
                    className="border-l border-slate-200 px-5 py-3.5 text-xs leading-relaxed text-slate-600"
                  >
                    {item.description}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="bg-slate-50/70 px-5 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Action
                </td>
                {items.map((item) => (
                  <td key={item.id} className="border-l border-slate-200 px-5 py-4">
                    <button
                      type="button"
                      disabled={item.stock <= 0}
                      onClick={() => handleAddToCart(item.id)}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-900 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-brand-700 disabled:opacity-50"
                    >
                      <ShoppingBag className="h-3.5 w-3.5" />
                      Add to Cart
                    </button>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}

      <VisualSearchModal
        open={cameraModalOpen}
        onClose={() => setCameraModalOpen(false)}
        compareMode
      />
    </div>
  );
}
