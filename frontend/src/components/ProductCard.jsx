import { motion } from 'framer-motion';
import { Heart, Scale, ShoppingBag, Sparkles, Star } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useCompare } from '../context/CompareContext';
import { formatINR, resolveImageUrl } from '../utils/format';

export default function ProductCard({ product }) {
  const { isAuthenticated } = useAuth();
  const { addToCart, wishlistIds, toggleWishlist } = useCart();
  const { compareIds, toggleCompare } = useCompare();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);

  const inWishlist = wishlistIds.has(product.id);
  const inCompare = compareIds.includes(product.id);
  const outOfStock = product.stock <= 0;

  const handleAdd = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAuthenticated) {
      navigate('/auth');
      return;
    }
    setAdding(true);
    try {
      await addToCart(product.id, 1);
    } finally {
      setAdding(false);
    }
  };

  const handleWishlist = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAuthenticated) {
      navigate('/auth');
      return;
    }
    await toggleWishlist(product.id);
  };

  return (
    <motion.div
      whileHover={{ y: -4 }}
      transition={{ duration: 0.2 }}
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-soft transition-shadow hover:shadow-elevated"
    >
      <Link
        to={`/products/${product.id}`}
        aria-label={`${product.name} by ${product.brand}, price ${Math.round(product.effective_price)} rupees`}
        className="relative aspect-[4/3] overflow-hidden bg-slate-100"
      >
        <img
          src={resolveImageUrl(product.primary_image)}
          alt={product.name}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />

        {/* Badges */}
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          {product.discount_percent > 0 && (
            <span className="rounded-full bg-amber-500 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm">
              {product.discount_percent}% OFF
            </span>
          )}
          {outOfStock && (
            <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
              Out of Stock
            </span>
          )}
        </div>

        <div className="absolute right-3 top-3 flex flex-col gap-2">
          <button
            type="button"
            onClick={handleWishlist}
            aria-label={inWishlist ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
            className={`flex h-9 w-9 items-center justify-center rounded-full bg-white/90 backdrop-blur-sm shadow-sm transition hover:scale-110 ${
              inWishlist ? 'text-rose-500' : 'text-slate-600'
            }`}
          >
            <Heart className={`h-4 w-4 ${inWishlist ? 'fill-current' : ''}`} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              toggleCompare(product.id, product.name);
            }}
            title={inCompare ? 'Remove from comparison' : 'Add to compare'}
            aria-label={inCompare ? `Remove ${product.name} from compare` : `Compare ${product.name}`}
            className={`flex h-9 w-9 items-center justify-center rounded-full backdrop-blur-sm shadow-sm transition hover:scale-110 ${
              inCompare
                ? 'bg-brand-600 text-white'
                : 'bg-white/90 text-slate-600'
            }`}
          >
            <Scale className="h-4 w-4" />
          </button>
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
          <span className="font-semibold uppercase tracking-wider text-brand-700">{product.brand}</span>
          <span className="inline-flex items-center gap-1 font-medium text-slate-700">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            {Number(product.rating_avg || 0).toFixed(1)}
          </span>
        </div>

        <Link
          to={`/products/${product.id}`}
          aria-label={`${product.name} by ${product.brand}, price ${Math.round(product.effective_price)} rupees, rating ${Number(product.rating_avg || 0).toFixed(1)} out of 5`}
          className="mt-1.5"
        >
          <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-ink transition group-hover:text-brand-700">
            {product.name}
          </h3>
        </Link>

        {product.recommendation_reason && (
          <div className="mt-2 inline-flex items-center gap-1 rounded-lg bg-brand-50 px-2 py-1 text-[11px] font-medium text-brand-800">
            <Sparkles className="h-3 w-3 shrink-0 text-brand-600" />
            <span className="truncate">{product.recommendation_reason}</span>
          </div>
        )}

        <div className="mt-auto flex items-end justify-between gap-2 pt-4">
          <div>
            <div className="font-mono text-base font-bold text-ink">
              {formatINR(product.effective_price)}
            </div>
            {product.discount_percent > 0 && (
              <div className="font-mono text-xs text-slate-400 line-through">
                {formatINR(product.price)}
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={outOfStock || adding}
            onClick={handleAdd}
            aria-label={`Add ${product.name} to cart for ${Math.round(product.effective_price)} rupees`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-ink px-3 py-2 text-xs font-semibold text-white transition hover:bg-brand-900 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            {adding ? 'Adding...' : 'Add'}
          </button>
        </div>
      </div>
    </motion.div>
  );
}
