import { ArrowRight, Scale, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import api from '../api/client';
import { useCompare } from '../context/CompareContext';
import { resolveImageUrl } from '../utils/format';

export default function CompareTray() {
  const { compareIds, maxCompare, removeFromCompare, clearCompare } = useCompare();
  const location = useLocation();
  const [items, setItems] = useState([]);

  useEffect(() => {
    if (compareIds.length === 0 || location.pathname === '/compare') {
      setItems([]);
      return;
    }
    let active = true;
    api
      .post('/products/compare', { product_ids: compareIds })
      .then(({ data }) => {
        if (active) setItems(data.items || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [compareIds, location.pathname]);

  if (compareIds.length === 0 || location.pathname === '/compare') return null;

  return (
    <div className="fixed bottom-4 left-1/2 z-40 w-[94%] max-w-3xl -translate-x-1/2 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-elevated backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <Scale className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-ink">
              Compare Products ({compareIds.length}/{maxCompare})
            </p>
            <p className="text-[11px] text-slate-500">Select 2–4 products or scan by camera</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {items.map((item) => (
            <div key={item.id} className="relative">
              <img
                src={resolveImageUrl(item.primary_image)}
                alt={item.name}
                title={item.name}
                className="h-10 w-10 rounded-lg border border-slate-200 object-cover bg-slate-100"
              />
              <button
                type="button"
                onClick={() => removeFromCompare(item.id)}
                aria-label={`Remove ${item.name} from compare`}
                className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-slate-800 text-white hover:bg-rose-600"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={clearCompare}
            className="rounded-xl px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100"
          >
            Clear
          </button>
          <Link
            to="/compare"
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-900 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-brand-700"
          >
            Compare Now
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
