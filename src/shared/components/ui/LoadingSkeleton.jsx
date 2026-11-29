export default function LoadingSkeleton({ count = 3 }) {
  return (
    <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: count }).map((_, index) => (
        <div className="app-card p-6" key={index}>
          <div className="h-12 w-12 animate-pulse rounded-2xl bg-brand-100" />
          <div className="mt-5 h-5 w-36 animate-pulse rounded bg-slate-200" />
          <div className="mt-3 h-4 w-full animate-pulse rounded bg-slate-100" />
          <div className="mt-2 h-4 w-3/4 animate-pulse rounded bg-slate-100" />
          <div className="mt-8 h-11 animate-pulse rounded-2xl bg-brand-100" />
        </div>
      ))}
    </div>
  );
}
