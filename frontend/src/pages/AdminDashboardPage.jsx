import {
  BarChart3,
  FolderTree,
  Package,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../api/client';
import { formatDate, formatINR, resolveImageUrl } from '../utils/format';

const ORDER_STATUSES = [
  'Order Placed',
  'Order Confirmed',
  'Processing',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
];

export default function AdminDashboardPage() {
  const [section, setSection] = useState('overview');
  const [analytics, setAnalytics] = useState(null);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [orders, setOrders] = useState([]);
  const [users, setUsers] = useState([]);
  const [coupons, setCoupons] = useState([]);

  const [newProduct, setNewProduct] = useState({
    category_id: '',
    name: '',
    brand: '',
    description: '',
    price: '',
    discount_price: '',
    stock: 20,
    sku: '',
    tags: '',
    image_url: '',
    is_featured: false,
    is_trending: false,
  });

  const [newCategory, setNewCategory] = useState({ name: '', slug: '', description: '' });
  const [newCoupon, setNewCoupon] = useState({
    code: '',
    description: '',
    discount_type: 'percentage',
    discount_value: 10,
    min_order_amount: 500,
    max_discount_amount: 1000,
  });

  const loadAll = async () => {
    try {
      const [anaRes, prodRes, catRes, ordRes, usrRes, cpnRes] = await Promise.all([
        api.get('/admin/analytics'),
        api.get('/admin/products'),
        api.get('/products/categories'),
        api.get('/admin/orders'),
        api.get('/admin/users'),
        api.get('/admin/coupons'),
      ]);
      setAnalytics(anaRes.data);
      setProducts(prodRes.data);
      setCategories(catRes.data);
      setOrders(ordRes.data);
      setUsers(usrRes.data);
      setCoupons(cpnRes.data);
      if (catRes.data.length > 0 && !newProduct.category_id) {
        setNewProduct((prev) => ({ ...prev, category_id: String(catRes.data[0].id) }));
      }
    } catch {
      toast.error('Failed to load admin console data');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    try {
      const { data } = await api.post('/admin/upload-image', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setNewProduct((prev) => ({ ...prev, image_url: data.image_url }));
      toast.success('Image uploaded');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Upload failed');
    }
  };

  const handleCreateProduct = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/products', {
        category_id: Number(newProduct.category_id),
        name: newProduct.name,
        brand: newProduct.brand,
        description: newProduct.description,
        price: Number(newProduct.price),
        discount_price: newProduct.discount_price ? Number(newProduct.discount_price) : null,
        stock: Number(newProduct.stock),
        sku: newProduct.sku,
        tags: newProduct.tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        is_featured: newProduct.is_featured,
        is_trending: newProduct.is_trending,
        images: newProduct.image_url
          ? [{ image_url: newProduct.image_url, is_primary: true, sort_order: 0 }]
          : [],
      });
      toast.success('Product added to catalog');
      setNewProduct({
        category_id: categories[0] ? String(categories[0].id) : '',
        name: '',
        brand: '',
        description: '',
        price: '',
        discount_price: '',
        stock: 20,
        sku: '',
        tags: '',
        image_url: '',
        is_featured: false,
        is_trending: false,
      });
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not create product');
    }
  };

  const handleUpdateStock = async (prod, newStock) => {
    try {
      await api.put(`/admin/products/${prod.id}`, { stock: Math.max(0, Number(newStock)) });
      toast.success(`Updated stock for ${prod.name}`);
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Update failed');
    }
  };

  const handleDeleteProduct = async (id) => {
    try {
      await api.delete(`/admin/products/${id}`);
      toast.success('Product deleted');
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not delete product');
    }
  };

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/categories', newCategory);
      setNewCategory({ name: '', slug: '', description: '' });
      toast.success('Category added');
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to add category');
    }
  };

  const handleOrderStatusChange = async (orderId, status) => {
    try {
      await api.put(`/admin/orders/${orderId}/status`, { status });
      toast.success(`Order updated to ${status}`);
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not update order');
    }
  };

  const handleCreateCoupon = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/coupons', {
        ...newCoupon,
        discount_value: Number(newCoupon.discount_value),
        min_order_amount: Number(newCoupon.min_order_amount),
        max_discount_amount: newCoupon.max_discount_amount
          ? Number(newCoupon.max_discount_amount)
          : null,
      });
      setNewCoupon({
        code: '',
        description: '',
        discount_type: 'percentage',
        discount_value: 10,
        min_order_amount: 500,
        max_discount_amount: 1000,
      });
      toast.success('Coupon created');
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not create coupon');
    }
  };

  const navItems = [
    { key: 'overview', label: 'Analytics', icon: BarChart3 },
    { key: 'products', label: 'Products & Stock', icon: Package },
    { key: 'categories', label: 'Categories', icon: FolderTree },
    { key: 'orders', label: 'Orders', icon: ShoppingBag },
    { key: 'coupons', label: 'Coupons', icon: Tag },
    { key: 'users', label: 'Users', icon: Users },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand-700">
            Operations Control
          </p>
          <h1 className="font-display text-3xl font-bold text-ink">SmartCart Admin Dashboard</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setSection(item.key)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                  section === item.key
                    ? 'bg-brand-900 text-white shadow-sm'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Overview Analytics */}
      {section === 'overview' && analytics && (
        <div className="mt-8 space-y-8">
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft">
              <p className="text-xs font-bold uppercase text-slate-400">Total Revenue</p>
              <p className="mt-2 font-mono text-3xl font-bold text-brand-900">
                {formatINR(analytics.total_revenue)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft">
              <p className="text-xs font-bold uppercase text-slate-400">Total Orders</p>
              <p className="mt-2 font-mono text-3xl font-bold text-ink">{analytics.total_orders}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft">
              <p className="text-xs font-bold uppercase text-slate-400">Registered Users</p>
              <p className="mt-2 font-mono text-3xl font-bold text-ink">{analytics.total_users}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft">
              <p className="text-xs font-bold uppercase text-slate-400">Active Products</p>
              <p className="mt-2 font-mono text-3xl font-bold text-ink">
                {analytics.total_products}
                <span className="ml-2 text-xs font-normal text-amber-600">
                  ({analytics.low_stock_count} low stock)
                </span>
              </p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-soft">
              <h2 className="font-display text-xl font-bold text-ink">Popular Products</h2>
              <div className="mt-4 divide-y divide-slate-100">
                {analytics.popular_products.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={resolveImageUrl(p.primary_image)}
                        alt={p.name}
                        className="h-10 w-10 rounded-lg object-cover bg-slate-100"
                      />
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-ink">{p.name}</p>
                        <p className="text-xs text-slate-500">
                          Sold: {p.sales_count} · Stock: {p.stock}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono font-bold text-brand-700">{formatINR(p.price)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-soft">
              <h2 className="font-display text-xl font-bold text-ink">Orders by Status</h2>
              <div className="mt-4 space-y-2.5">
                {Object.entries(analytics.orders_by_status).map(([st, count]) => (
                  <div
                    key={st}
                    className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-2.5 text-sm"
                  >
                    <span className="font-medium text-ink">{st}</span>
                    <span className="font-mono font-bold text-brand-800">{count}</span>
                  </div>
                ))}
                {Object.keys(analytics.orders_by_status).length === 0 && (
                  <p className="text-sm text-slate-500">No orders placed yet.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Products Management */}
      {section === 'products' && (
        <div className="mt-8 space-y-8">
          <form
            onSubmit={handleCreateProduct}
            className="rounded-3xl border border-slate-200 bg-white p-6 shadow-soft space-y-4"
          >
            <h2 className="flex items-center gap-2 font-display text-xl font-bold text-ink">
              <Plus className="h-5 w-5 text-brand-600" />
              Add New Product
            </h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <select
                required
                value={newProduct.category_id}
                onChange={(e) => setNewProduct({ ...newProduct, category_id: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                required
                placeholder="Product Name"
                value={newProduct.name}
                onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="Brand"
                value={newProduct.brand}
                onChange={(e) => setNewProduct({ ...newProduct, brand: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                required
                type="number"
                placeholder="Price (₹)"
                value={newProduct.price}
                onChange={(e) => setNewProduct({ ...newProduct, price: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
              />
              <input
                type="number"
                placeholder="Discount Price (Optional)"
                value={newProduct.discount_price}
                onChange={(e) => setNewProduct({ ...newProduct, discount_price: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  type="number"
                  placeholder="Stock"
                  value={newProduct.stock}
                  onChange={(e) => setNewProduct({ ...newProduct, stock: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                />
                <input
                  required
                  placeholder="SKU"
                  value={newProduct.sku}
                  onChange={(e) => setNewProduct({ ...newProduct, sku: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                />
              </div>
              <input
                placeholder="Tags (comma-separated)"
                value={newProduct.tags}
                onChange={(e) => setNewProduct({ ...newProduct, tags: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                placeholder="Image URL (or upload below)"
                value={newProduct.image_url}
                onChange={(e) => setNewProduct({ ...newProduct, image_url: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-brand-400 bg-brand-50/60 px-3 py-2 text-xs font-semibold text-brand-800 hover:bg-brand-50">
                <Upload className="h-4 w-4" />
                Upload Product Image
                <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
              </label>
              <textarea
                required
                rows={2}
                placeholder="Product description..."
                value={newProduct.description}
                onChange={(e) => setNewProduct({ ...newProduct, description: e.target.value })}
                className="sm:col-span-3 rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex gap-4 text-sm">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={newProduct.is_featured}
                    onChange={(e) => setNewProduct({ ...newProduct, is_featured: e.target.checked })}
                  />
                  Featured
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={newProduct.is_trending}
                    onChange={(e) => setNewProduct({ ...newProduct, is_trending: e.target.checked })}
                  />
                  Trending
                </label>
              </div>
              <button
                type="submit"
                className="rounded-xl bg-brand-900 px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
              >
                Create Product
              </button>
            </div>
          </form>

          <div className="overflow-x-auto rounded-3xl border border-slate-200 bg-white shadow-soft">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3">Inventory</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <img
                          src={resolveImageUrl(p.primary_image)}
                          alt={p.name}
                          className="h-10 w-10 rounded-lg object-cover bg-slate-100"
                        />
                        <div>
                          <p className="font-semibold text-ink">{p.name}</p>
                          <p className="font-mono text-xs text-slate-400">{p.sku}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{p.category_name}</td>
                    <td className="px-4 py-3 font-mono font-semibold">
                      {formatINR(p.effective_price)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleUpdateStock(p, p.stock - 1)}
                          className="rounded border px-2 py-0.5 text-xs"
                        >
                          -
                        </button>
                        <span className="font-mono font-bold">{p.stock}</span>
                        <button
                          type="button"
                          onClick={() => handleUpdateStock(p, p.stock + 5)}
                          className="rounded border px-2 py-0.5 text-xs"
                        >
                          +5
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(p.id)}
                        className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Categories */}
      {section === 'categories' && (
        <div className="mt-8 grid gap-6 lg:grid-cols-[360px_1fr]">
          <form
            onSubmit={handleCreateCategory}
            className="h-fit space-y-3 rounded-3xl border border-slate-200 bg-white p-6 shadow-soft"
          >
            <h2 className="font-display text-xl font-bold text-ink">New Category</h2>
            <input
              required
              placeholder="Category Name"
              value={newCategory.name}
              onChange={(e) => setNewCategory({ ...newCategory, name: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              required
              placeholder="Slug (e.g. smart-home)"
              value={newCategory.slug}
              onChange={(e) => setNewCategory({ ...newCategory, slug: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
            />
            <textarea
              placeholder="Description"
              value={newCategory.description}
              onChange={(e) => setNewCategory({ ...newCategory, description: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-brand-900 py-2.5 text-sm font-semibold text-white"
            >
              Add Category
            </button>
          </form>

          <div className="grid gap-4 sm:grid-cols-2">
            {categories.map((c) => (
              <div key={c.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-soft">
                <p className="font-bold text-ink">{c.name}</p>
                <p className="font-mono text-xs text-brand-700">{c.slug}</p>
                <p className="mt-1 text-xs text-slate-500">{c.description}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Orders Management */}
      {section === 'orders' && (
        <div className="mt-8 overflow-x-auto rounded-3xl border border-slate-200 bg-white shadow-soft">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Order #</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Payment</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.map((ord) => (
                <tr key={ord.id}>
                  <td className="px-4 py-3 font-mono font-bold text-ink">{ord.order_number}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{formatDate(ord.created_at)}</td>
                  <td className="px-4 py-3 text-xs">
                    <span className="uppercase font-semibold">{ord.payment_method}</span> ·{' '}
                    {ord.payment_status}
                  </td>
                  <td className="px-4 py-3 font-mono font-bold">{formatINR(ord.total_amount)}</td>
                  <td className="px-4 py-3">
                    <select
                      value={ord.status}
                      onChange={(e) => handleOrderStatusChange(ord.id, e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-ink"
                    >
                      {ORDER_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
              {orders.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    No customer orders yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Coupons Management */}
      {section === 'coupons' && (
        <div className="mt-8 grid gap-6 lg:grid-cols-[360px_1fr]">
          <form
            onSubmit={handleCreateCoupon}
            className="h-fit space-y-3 rounded-3xl border border-slate-200 bg-white p-6 shadow-soft"
          >
            <h2 className="font-display text-xl font-bold text-ink">Create Coupon</h2>
            <input
              required
              placeholder="Code (e.g. SAVE20)"
              value={newCoupon.code}
              onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value.toUpperCase() })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono uppercase"
            />
            <input
              placeholder="Description"
              value={newCoupon.description}
              onChange={(e) => setNewCoupon({ ...newCoupon, description: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <select
              value={newCoupon.discount_type}
              onChange={(e) => setNewCoupon({ ...newCoupon, discount_type: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="percentage">Percentage (%)</option>
              <option value="fixed">Fixed Amount (₹)</option>
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                type="number"
                placeholder="Value"
                value={newCoupon.discount_value}
                onChange={(e) => setNewCoupon({ ...newCoupon, discount_value: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
              />
              <input
                type="number"
                placeholder="Min Order (₹)"
                value={newCoupon.min_order_amount}
                onChange={(e) => setNewCoupon({ ...newCoupon, min_order_amount: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-brand-900 py-2.5 text-sm font-semibold text-white"
            >
              Save Coupon
            </button>
          </form>

          <div className="space-y-3">
            {coupons.map((cp) => (
              <div
                key={cp.id}
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-soft"
              >
                <div>
                  <span className="font-mono text-sm font-bold text-brand-900">{cp.code}</span>
                  <p className="text-xs text-slate-600">{cp.description}</p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Used {cp.used_count} times · Min order {formatINR(cp.min_order_amount)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await api.put(`/admin/coupons/${cp.id}/toggle`);
                      loadAll();
                    }}
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      cp.is_active ? 'bg-brand-50 text-brand-800' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {cp.is_active ? 'Active' : 'Paused'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.delete(`/admin/coupons/${cp.id}`);
                      loadAll();
                    }}
                    className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Users */}
      {section === 'users' && (
        <div className="mt-8 overflow-x-auto rounded-3xl border border-slate-200 bg-white shadow-soft">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Provider</th>
                <th className="px-4 py-3">Orders</th>
                <th className="px-4 py-3">Total Spent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-ink">{u.name}</p>
                    <p className="text-xs text-slate-500">{u.email}</p>
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold uppercase">
                      {u.role}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs uppercase text-slate-500">{u.auth_provider}</td>
                  <td className="px-4 py-3 font-mono">{u.order_count}</td>
                  <td className="px-4 py-3 font-mono font-semibold">{formatINR(u.total_spent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
