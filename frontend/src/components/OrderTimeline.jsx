import { CheckCircle2, Clock, PackageCheck, Truck, XCircle } from 'lucide-react';
import { formatDateTime } from '../utils/format';

const TRACKING_STEPS = [
  'Order Placed',
  'Order Confirmed',
  'Processing',
  'Shipped',
  'Out for Delivery',
  'Delivered',
];

export default function OrderTimeline({ status, history = [] }) {
  const isCancelled = status === 'Cancelled';
  const currentIdx = TRACKING_STEPS.indexOf(status);

  if (isCancelled) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4">
        <div className="flex items-center gap-2.5 text-rose-700 font-semibold">
          <XCircle className="h-5 w-5" />
          Order Cancelled
        </div>
        {history.length > 0 && (
          <p className="mt-1 text-xs text-rose-600">{history[history.length - 1]?.note}</p>
        )}
      </div>
    );
  }

  const historyMap = {};
  history.forEach((h) => {
    historyMap[h.status] = h;
  });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {TRACKING_STEPS.map((step, index) => {
          const completed = currentIdx >= index;
          const isCurrent = currentIdx === index;
          const entry = historyMap[step];

          let Icon = Clock;
          if (step === 'Shipped' || step === 'Out for Delivery') Icon = Truck;
          else if (step === 'Delivered') Icon = PackageCheck;
          else if (completed) Icon = CheckCircle2;

          return (
            <div
              key={step}
              className={`relative rounded-xl border p-3 transition ${
                completed
                  ? isCurrent
                    ? 'border-brand-600 bg-brand-50/70 shadow-sm'
                    : 'border-brand-200 bg-white'
                  : 'border-slate-200 bg-slate-50/60 opacity-60'
              }`}
            >
              <div className="flex items-center gap-2">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    completed ? 'text-brand-600' : 'text-slate-400'
                  }`}
                />
                <span className="text-xs font-semibold text-ink leading-tight">{step}</span>
              </div>
              {entry ? (
                <p className="mt-1.5 text-[10px] text-slate-500">
                  {formatDateTime(entry.timestamp)}
                </p>
              ) : (
                <p className="mt-1.5 text-[10px] text-slate-400">
                  {completed ? 'Completed' : 'Pending'}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {history.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Activity Log</p>
          <ul className="mt-2 space-y-1.5">
            {[...history].reverse().map((event, idx) => (
              <li key={idx} className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                <span className="font-medium text-ink">
                  <strong className="text-brand-700">{event.status}</strong> — {event.note}
                </span>
                <span className="font-mono text-[11px] text-slate-400">
                  {formatDateTime(event.timestamp)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
