import { Link } from 'react-router-dom';
import { ShieldCheck, Sparkles } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="mt-20 border-t border-slate-200 bg-white">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-4 lg:px-8">
        <div className="md:col-span-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-900 text-white">
              <Sparkles className="h-4 w-4 text-brand-100" />
            </div>
            <span className="font-display text-lg font-bold text-ink">SmartCart</span>
          </div>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-600">
            A personalized smart e-commerce storefront blending curated recommendations,
            transparent pricing, Razorpay test-mode checkout, instant ReportLab GST invoices,
            and live order tracking.
          </p>
        </div>

        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Shop</h4>
          <ul className="mt-3 space-y-2 text-sm text-slate-600">
            <li><Link to="/catalog" className="hover:text-brand-700">All Products</Link></li>
            <li><Link to="/catalog?category=electronics" className="hover:text-brand-700">Electronics & Audio</Link></li>
            <li><Link to="/catalog?category=fashion" className="hover:text-brand-700">Fashion & Apparel</Link></li>
            <li><Link to="/catalog?category=home-kitchen" className="hover:text-brand-700">Home & Kitchen</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Account & Ops</h4>
          <ul className="mt-3 space-y-2 text-sm text-slate-600">
            <li><Link to="/account/orders" className="hover:text-brand-700">Track Orders</Link></li>
            <li><Link to="/account/wishlist" className="hover:text-brand-700">Wishlist</Link></li>
            <li><Link to="/account/profile" className="hover:text-brand-700">Preferences & Addresses</Link></li>
            <li>
              <Link to="/admin/login" className="inline-flex items-center gap-1.5 text-brand-700 font-medium hover:underline">
                <ShieldCheck className="h-3.5 w-3.5" />
                Admin Console
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-slate-100 py-4 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} SmartCart Personalized Commerce. Built with FastAPI, PostgreSQL & React.
      </div>
    </footer>
  );
}
