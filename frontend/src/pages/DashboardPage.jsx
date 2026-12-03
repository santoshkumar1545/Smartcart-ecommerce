import { motion } from 'framer-motion';
import {
  ArrowRight,
  Clock,
  Flame,
  Percent,
  Sparkles,
  Tag,
  TrendingUp,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { API_BASE_URL } from '../api/client';
import ProductCard from '../components/ProductCard';
import SearchBar from '../components/SearchBar';
import SkeletonCard from '../components/SkeletonCard';
import { useAuth } from '../context/AuthContext';
import { resolveImageUrl } from '../utils/format';

function ProductSection({ title, subtitle, icon: Icon, products, viewAllTo }) {
  if (!products || products.length === 0) return null;
  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand-700">
            {Icon && <Icon className="h-4 w-4" />}
            {subtitle}
          </div>
          <h2 className="mt-1 font-display text-2xl font-bold text-ink sm:text-3xl">{title}</h2>
        </div>
        {viewAllTo && (
          <Link
            to={viewAllTo}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:text-brand-900"
          >
            View all
            <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {products.slice(0, 4).map((prod) => (
          <ProductCard key={prod.id} product={prod} />
        ))}
      </div>
    </section>
  );
}

export default function DashboardPage() {
  const { isAuthenticated, user } = useAuth();
  const [feed, setFeed] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const loadDashboard = useCallback(() => {
    setLoading(true);
    setLoadError('');
    api
      .get('/products/dashboard')
      .then(({ data }) => {
        setFeed(data);
      })
      .catch((err) => {
        setLoadError(
          err.response?.data?.detail ||
            'Unable to reach the SmartCart backend API. If hosted on Render free tier, the backend may be waking up—please retry in a few seconds.'
        );
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, isAuthenticated, user?.is_profile_completed]);

  return (
    <div className="mx-auto max-w-7xl space-y-14 px-4 py-8 sm:px-6 lg:px-8">
      {/* Editorial Hero Banner */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-900 via-brand-900 to-slate-900 p-7 text-white shadow-elevated sm:p-12"
      >
        <div className="relative z-10 max-w-2xl">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-brand-100 backdrop-blur-sm">
            <Sparkles className="h-3.5 w-3.5" />
            {isAuthenticated ? 'Personalized For You' : 'Smart E-Commerce Storefront'}
          </span>
          <h1 className="mt-4 font-display text-3xl font-bold leading-tight sm:text-5xl">
            {feed?.welcome_message || 'Curated essentials, tailored to how you live and work.'}
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-200 sm:text-base">
            Explore recommendations tuned to your preferred categories, favorite brands, recent views,
            and budget — plus instant coupon savings on checkout.
          </p>

          <SearchBar
            variant="hero"
            placeholder="Search products, brands, or categories..."
            className="mt-6 max-w-xl"
          />

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              to="/catalog"
              className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-bold text-brand-900 shadow-sm transition hover:bg-brand-50"
            >
              Browse Full Catalog
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/smart-bundle"
              className="inline-flex items-center gap-2 rounded-full bg-amber-500 px-5 py-3 text-sm font-bold text-slate-950 shadow-sm transition hover:bg-amber-400"
            >
              <Sparkles className="h-4 w-4" />
              Build Smart Kit
            </Link>
            {isAuthenticated && !user?.is_profile_completed ? (
              <Link
                to="/complete-profile"
                className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-5 py-3 text-sm font-semibold text-white hover:bg-white/20"
              >
                Personalize Preferences
              </Link>
            ) : !isAuthenticated ? (
              <Link
                to="/auth"
                className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-5 py-3 text-sm font-semibold text-white hover:bg-white/20"
              >
                Sign In for Personalized Picks
              </Link>
            ) : null}
          </div>
        </div>

        {/* Promo coupon pill */}
        <div className="mt-8 flex flex-wrap items-center gap-3 rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm lg:absolute lg:bottom-8 lg:right-8 lg:mt-0 lg:max-w-xs lg:flex-col lg:items-start">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
            <Tag className="h-4 w-4" />
            Live Coupon Offers
          </div>
          <p className="text-xs text-slate-100">
            Use <span className="font-mono font-bold text-white">SMART10</span> for 10% off or{' '}
            <span className="font-mono font-bold text-white">WELCOME250</span> for ₹250 instant savings.
          </p>
        </div>
      </motion.section>

      {/* Categories Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold text-ink">Shop by Category</h2>
          <Link to="/catalog" className="text-sm font-semibold text-brand-700 hover:underline">
            All categories
          </Link>
        </div>
        {loading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="h-32 animate-pulse rounded-2xl bg-slate-200" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {(feed?.categories || []).map((cat) => (
              <Link
                key={cat.id}
                to={`/catalog?category=${cat.slug}`}
                aria-label={`Browse ${cat.name} category`}
                className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-soft transition hover:-translate-y-1 hover:border-brand-500 hover:shadow-elevated"
              >
                <div className="aspect-[16/10] overflow-hidden rounded-xl bg-slate-100">
                  <img
                    src={resolveImageUrl(cat.image_url)}
                    alt={cat.name}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                </div>
                <p className="mt-2.5 truncate text-sm font-semibold text-ink group-hover:text-brand-700">
                  {cat.name}
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>

      {loading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <SkeletonCard key={idx} />
          ))}
        </div>
      ) : loadError ? (
        <div className="rounded-3xl border border-amber-200 bg-amber-50/70 p-8 text-center dark:border-amber-700/40 dark:bg-amber-950/30">
          <h3 className="font-display text-xl font-bold text-ink">Connecting to SmartCart API</h3>
          <p className="mx-auto mt-2 max-w-xl text-sm text-slate-600">{loadError}</p>
          <p className="mt-2 font-mono text-xs text-slate-500">API target: {API_BASE_URL}</p>
          <button
            type="button"
            onClick={loadDashboard}
            className="mt-5 rounded-full bg-brand-900 px-6 py-2.5 text-sm font-bold text-white hover:bg-brand-700"
          >
            Retry Loading Products
          </button>
        </div>
      ) : (
        <>
          <ProductSection
            title="Recommended For You"
            subtitle="Smart Personalization Engine"
            icon={Sparkles}
            products={feed?.recommended}
            viewAllTo="/catalog"
          />

          <ProductSection
            title="Special Offers & Discounts"
            subtitle="Limited-Time Markdowns"
            icon={Percent}
            products={feed?.special_offers}
            viewAllTo="/catalog?on_sale=true"
          />

          <ProductSection
            title="Featured Picks"
            subtitle="Editorially Selected"
            icon={Sparkles}
            products={feed?.featured}
            viewAllTo="/catalog?featured=true"
          />

          <ProductSection
            title="Trending Now"
            subtitle="Most Explored This Week"
            icon={Flame}
            products={feed?.trending}
            viewAllTo="/catalog?trending=true"
          />

          <ProductSection
            title="Best-Selling Products"
            subtitle="Customer Favorites"
            icon={TrendingUp}
            products={feed?.best_selling}
            viewAllTo="/catalog?sort=popular"
          />

          <ProductSection
            title="Recently Added"
            subtitle="Fresh Arrivals"
            icon={Clock}
            products={feed?.recently_added}
            viewAllTo="/catalog?sort=newest"
          />

          {feed?.recently_viewed?.length > 0 && (
            <ProductSection
              title="Recently Viewed"
              subtitle="Pick Up Where You Left Off"
              icon={Clock}
              products={feed.recently_viewed}
            />
          )}
        </>
      )}
    </div>
  );
}
