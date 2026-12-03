export default function SkeletonCard() {
  return (
    <div className="animate-pulse overflow-hidden rounded-2xl border border-slate-200 bg-white p-4">
      <div className="aspect-[4/3] w-full rounded-xl bg-slate-200" />
      <div className="mt-4 h-3 w-20 rounded bg-slate-200" />
      <div className="mt-2 h-4 w-full rounded bg-slate-200" />
      <div className="mt-1 h-4 w-2/3 rounded bg-slate-200" />
      <div className="mt-5 flex items-center justify-between">
        <div className="h-5 w-20 rounded bg-slate-200" />
        <div className="h-8 w-16 rounded-xl bg-slate-200" />
      </div>
    </div>
  );
}
