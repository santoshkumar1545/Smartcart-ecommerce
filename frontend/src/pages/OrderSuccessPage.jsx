import { CheckCircle2, Download, Mail, Package, ShoppingBag } from 'lucide-react';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Link, useLocation, useParams } from 'react-router-dom';
import api from '../api/client';
import OrderTimeline from '../components/OrderTimeline';
import { formatDateTime, formatINR } from '../utils/format';

export default function OrderSuccessPage() {
  const { orderId } = useParams();
  const location = useLocation();
  const [order, setOrder] = useState(location.state?.order || null);
  const [loading, setLoading] = useState(!location.state?.order);
  const [emailing, setEmailing] = useState(false);

  useEffect(() => {
    if (!order) {
      api
        .get(`/orders/${orderId}`)
        .then(({ data }) => setOrder(data))
        .catch(() => toast.error('Could not load order details'))
        .finally(() => setLoading(false));
    }
  }, [orderId, order]);

  const handleDownloadPdf = async () => {
    try {
      const response = await api.get(`/orders/${orderId}/invoice`, {
        responseType: 'blob',
      });
      const blob = new Blob([response.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `SmartCart-Invoice-${order.order_number}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      toast.error('Failed to download PDF invoice');
    }
  };

  const handleEmailInvoice = async () => {
    setEmailing(true);
    try {
      const { data } = await api.post(`/orders/${orderId}/email-invoice`);
      toast.success(data.message);
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not email invoice');
    } finally {
      setEmailing(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <div className="h-72 animate-pulse rounded-3xl bg-slate-200" />
      </div>
    );
  }

  if (!order) return null;

  const addr = order.shipping_address || {};

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-10 sm:px-6">
      <div className="rounded-3xl border border-brand-200 bg-white p-8 shadow-soft">
        <div className="flex flex-col items-start justify-between gap-4 border-b border-slate-100 pb-6 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-brand-700">
                Order Successful
              </p>
              <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
                Thank you! Your order is confirmed.
              </h1>
              <p className="mt-1 text-xs text-slate-500">
                Order ID: <span className="font-mono font-bold text-ink">{order.order_number}</span>{' '}
                · Placed on {formatDateTime(order.created_at)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-900 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700"
            >
              <Download className="h-4 w-4" />
              Download Invoice PDF
            </button>
            <button
              type="button"
              disabled={emailing}
              onClick={handleEmailInvoice}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-ink hover:bg-slate-50"
            >
              <Mail className="h-4 w-4" />
              {emailing ? 'Sending...' : 'Email Invoice'}
            </button>
          </div>
        </div>

        {/* Tracking Timeline */}
        <div className="mt-6">
          <OrderTimeline status={order.status} history={order.tracking_history} />
        </div>

        {/* Delivery & Payment Grid */}
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 text-sm">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Delivery Address
            </p>
            <p className="mt-1.5 font-bold text-ink">{addr.recipient_name}</p>
            <p className="text-slate-600">{addr.street_address}</p>
            <p className="text-slate-600">
              {addr.city}, {addr.state} - {addr.pin_code}
            </p>
            <p className="text-slate-600">{addr.country}</p>
            <p className="mt-1 text-xs text-slate-500">Phone: {addr.phone}</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 text-sm">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Payment Information
            </p>
            <p className="mt-1.5">
              Method: <strong className="uppercase">{order.payment_method}</strong>
            </p>
            <p>
              Payment Status: <strong className="text-brand-700">{order.payment_status}</strong>
            </p>
            {order.invoice && (
              <p className="mt-1 font-mono text-xs text-slate-500">
                Invoice #: {order.invoice.invoice_number}
              </p>
            )}
            {order.payment?.razorpay_payment_id && (
              <p className="font-mono text-xs text-slate-500">
                Txn ID: {order.payment.razorpay_payment_id}
              </p>
            )}
          </div>
        </div>

        {/* Items & Breakdown */}
        <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200">
          <div className="divide-y divide-slate-100">
            {order.items.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                <div>
                  <p className="font-semibold text-ink">{item.product_name}</p>
                  <p className="text-xs text-slate-500">
                    SKU: {item.product_sku} · {item.quantity} × {formatINR(item.unit_price)}
                  </p>
                </div>
                <span className="font-mono font-bold text-ink">{formatINR(item.total_price)}</span>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 border-t border-slate-200 bg-slate-50/70 p-4 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-mono">{formatINR(order.subtotal)}</span>
            </div>
            {order.discount_amount > 0 && (
              <div className="flex justify-between text-brand-700">
                <span>Discount</span>
                <span className="font-mono">- {formatINR(order.discount_amount)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>Tax (GST)</span>
              <span className="font-mono">{formatINR(order.tax_amount)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Delivery Charges</span>
              <span className="font-mono">
                {order.delivery_charge === 0 ? 'FREE' : formatINR(order.delivery_charge)}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-ink">
              <span>Grand Total</span>
              <span className="font-mono text-lg text-brand-900">{formatINR(order.total_amount)}</span>
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap justify-between gap-3">
          <Link
            to="/account/orders"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-ink hover:bg-slate-50"
          >
            <Package className="h-4 w-4" />
            View All My Orders
          </Link>
          <Link
            to="/catalog"
            className="inline-flex items-center gap-2 rounded-xl bg-ink px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-900"
          >
            <ShoppingBag className="h-4 w-4" />
            Continue Shopping
          </Link>
        </div>
      </div>
    </div>
  );
}
