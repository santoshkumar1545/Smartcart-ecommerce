import {
  ArrowLeft,
  CheckCircle2,
  Heart,
  Minus,
  Plus,
  Scale,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../api/client';
import ProductCard from '../components/ProductCard';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useCompare } from '../context/CompareContext';
import { formatDate, formatINR, resolveImageUrl } from '../utils/format';

export default function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { addToCart, wishlistIds, toggleWishlist } = useCart();
  const { compareIds, toggleCompare } = useCompare();

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeImage, setActiveImage] = useState(0);
  const [quantity, setQuantity] = useState(1);

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadProduct = async () => {
    setLoading(true);
    try {
      const { data } = await api.get(`/products/${id}`);
      setProduct(data);
      setActiveImage(0);
      setQuantity(1);
    } catch {
      toast.error('Product not found');
      navigate('/catalog');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProduct();
  }, [id]);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-2">
          <div className="aspect-square animate-pulse rounded-3xl bg-slate-200" />
          <div className="space-y-4">
            <div className="h-6 w-32 animate-pulse rounded bg-slate-200" />
            <div className="h-10 w-3/4 animate-pulse rounded bg-slate-200" />
            <div className="h-24 w-full animate-pulse rounded bg-slate-200" />
          </div>
        </div>
      </div>
    );
  }

  if (!product) return null;

  const images =
    product.images && product.images.length > 0
      ? product.images
      : [{ id: 0, image_url: product.primary_image, alt_text: product.name }];
  const inWishlist = wishlistIds.has(product.id) || product.in_wishlist;
  const outOfStock = product.stock <= 0;

  const handleAddToCart = async () => {
    if (!isAuthenticated) {
      navigate('/auth');
      return;
    }
    try {
      await addToCart(product.id, quantity);
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not add to cart');
    }
  };

  const handleBuyNow = () => {
    if (!isAuthenticated) {
      navigate('/auth');
      return;
    }
    navigate('/checkout', {
      state: { buyNowItem: { product_id: product.id, quantity } },
    });
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      navigate('/auth');
      return;
    }
    setSubmittingReview(true);
    try {
      await api.post(`/products/${product.id}/reviews`, {
        rating: reviewRating,
        title: reviewTitle,
        comment: reviewComment,
      });
      toast.success('Thank you for your review!');
      setReviewTitle('');
      setReviewComment('');
      loadProduct();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to submit review');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-16 px-4 py-8 sm:px-6 lg:px-8">
      <div>
        <Link
          to="/catalog"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-brand-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Catalog
        </Link>

        <div className="mt-6 grid gap-10 lg:grid-cols-2">
          {/* Gallery */}
          <div className="space-y-4">
            <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-soft">
              <img
                src={resolveImageUrl(images[activeImage]?.image_url)}
                alt={images[activeImage]?.alt_text || product.name}
                className="aspect-square w-full object-cover"
              />
            </div>
            {images.length > 1 && (
              <div className="flex gap-3 overflow-x-auto pb-1">
                {images.map((img, idx) => (
                  <button
                    key={img.id || idx}
                    type="button"
                    onClick={() => setActiveImage(idx)}
                    className={`h-20 w-20 shrink-0 overflow-hidden rounded-2xl border-2 transition ${
                      activeImage === idx ? 'border-brand-600 shadow-sm' : 'border-slate-200 opacity-70'
                    }`}
                  >
                    <img
                      src={resolveImageUrl(img.image_url)}
                      alt={img.alt_text || product.name}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Product Details */}
          <div className="flex flex-col">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider">
              <Link
                to={`/catalog?category=${product.category_slug}`}
                className="rounded-full bg-brand-50 px-3 py-1 text-brand-800"
              >
                {product.category_name}
              </Link>
              <span className="text-slate-400">·</span>
              <span className="text-slate-600">{product.brand}</span>
              <span className="text-slate-400">·</span>
              <span className="font-mono text-slate-400">SKU: {product.sku}</span>
            </div>

            <h1 className="mt-3 font-display text-3xl font-bold leading-tight text-ink sm:text-4xl">
              {product.name}
            </h1>

            <div className="mt-3 flex flex-wrap items-center gap-4">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-sm font-semibold text-amber-700">
                <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
                {Number(product.rating_avg || 0).toFixed(1)} ({product.rating_count} reviews)
              </div>
              <span
                className={`inline-flex items-center gap-1.5 text-sm font-semibold ${
                  outOfStock ? 'text-rose-600' : 'text-brand-700'
                }`}
              >
                <CheckCircle2 className="h-4 w-4" />
                {outOfStock ? 'Out of Stock' : `In Stock (${product.stock} available)`}
              </span>
            </div>

            <div className="mt-6 flex items-baseline gap-3">
              <span className="font-mono text-3xl font-bold text-ink">
                {formatINR(product.effective_price)}
              </span>
              {product.discount_percent > 0 && (
                <>
                  <span className="font-mono text-lg text-slate-400 line-through">
                    {formatINR(product.price)}
                  </span>
                  <span className="rounded-full bg-amber-500 px-2.5 py-0.5 text-xs font-bold text-white">
                    Save {product.discount_percent}%
                  </span>
                </>
              )}
            </div>

            <p className="mt-5 text-sm leading-relaxed text-slate-600 sm:text-base">
              {product.description}
            </p>

            {/* Specifications */}
            {product.specifications && Object.keys(product.specifications).length > 0 && (
              <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Key Specifications
                </p>
                <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                  {Object.entries(product.specifications).map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-xs text-slate-500">{k}</dt>
                      <dd className="font-semibold text-ink">{String(v)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}

            {/* Quantity & CTA Buttons */}
            <div className="mt-7 space-y-4">
              <div className="flex flex-wrap items-center gap-4">
                <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-10 text-center font-mono text-sm font-bold">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(Math.max(1, product.stock), q + 1))}
                    className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={handleAddToCart}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl border-2 border-ink bg-white px-6 py-3 text-sm font-bold text-ink transition hover:bg-slate-50 disabled:opacity-50"
                >
                  <ShoppingBag className="h-4 w-4" />
                  Add to Cart
                </button>

                <button
                  type="button"
                  onClick={() => (isAuthenticated ? toggleWishlist(product.id) : navigate('/auth'))}
                  className={`flex h-12 w-12 items-center justify-center rounded-xl border transition ${
                    inWishlist
                      ? 'border-rose-200 bg-rose-50 text-rose-600'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                  title="Wishlist"
                >
                  <Heart className={`h-5 w-5 ${inWishlist ? 'fill-current' : ''}`} />
                </button>

                <button
                  type="button"
                  onClick={() => toggleCompare(product.id, product.name)}
                  aria-label="Compare product"
                  title={compareIds.includes(product.id) ? 'Remove from compare' : 'Add to compare'}
                  className={`flex h-12 w-12 items-center justify-center rounded-xl border transition ${
                    compareIds.includes(product.id)
                      ? 'border-brand-600 bg-brand-600 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Scale className="h-5 w-5" />
                </button>
              </div>

              <button
                type="button"
                disabled={outOfStock}
                onClick={handleBuyNow}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-900 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-50"
              >
                <Zap className="h-4 w-4" />
                Buy Now — Express Checkout
              </button>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3 text-xs text-slate-600">
              <div className="flex items-center gap-2 rounded-xl bg-slate-100/70 p-3">
                <Truck className="h-4 w-4 text-brand-700" />
                Free delivery above ₹999
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-slate-100/70 p-3">
                <ShieldCheck className="h-4 w-4 text-brand-700" />
                Instant GST PDF invoice
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Customer Reviews */}
      <section className="grid gap-8 border-t border-slate-200 pt-12 lg:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          <h2 className="font-display text-2xl font-bold text-ink">
            Customer Reviews ({product.reviews?.length || 0})
          </h2>
          {product.reviews?.length === 0 ? (
            <p className="text-sm text-slate-500">No reviews yet. Be the first to review this product.</p>
          ) : (
            <div className="space-y-4">
              {product.reviews.map((rev) => (
                <div key={rev.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-ink">{rev.reviewer_name}</span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-700">
                        <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                        {rev.rating}
                      </span>
                    </div>
                    <span className="text-xs text-slate-400">{formatDate(rev.created_at)}</span>
                  </div>
                  {rev.title && <p className="mt-2 text-sm font-bold text-ink">{rev.title}</p>}
                  <p className="mt-1 text-sm text-slate-600">{rev.comment}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <form
          onSubmit={handleReviewSubmit}
          className="h-fit space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-soft"
        >
          <h3 className="font-display text-xl font-bold text-ink">Write a Review</h3>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">Rating</label>
            <select
              value={reviewRating}
              onChange={(e) => setReviewRating(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n} Star{n > 1 ? 's' : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Headline (Optional)
            </label>
            <input
              value={reviewTitle}
              onChange={(e) => setReviewTitle(e.target.value)}
              placeholder="Summarize your experience"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">Review</label>
            <textarea
              required
              rows={3}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="What did you like or dislike?"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submittingReview}
            className="w-full rounded-xl bg-brand-900 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
          >
            {submittingReview ? 'Posting...' : 'Submit Review'}
          </button>
        </form>
      </section>

      {/* Related Products */}
      {product.related_products?.length > 0 && (
        <section className="space-y-5 border-t border-slate-200 pt-12">
          <h2 className="font-display text-2xl font-bold text-ink">Related &amp; Recommended</h2>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {product.related_products.map((rel) => (
              <ProductCard key={rel.id} product={rel} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
