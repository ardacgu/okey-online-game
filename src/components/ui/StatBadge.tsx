type StatBadgeProps = Readonly<{
  label: string;
  value: string;
}>;

export function StatBadge({ label, value }: StatBadgeProps) {
  return (
    <div className="min-w-28 rounded-md border border-emerald-900/10 bg-emerald-50 px-3 py-2 text-slate-950 shadow-sm">
      <div className="text-xs uppercase tracking-wide text-emerald-800">{label}</div>
      <div className="mt-1 text-lg font-semibold leading-none">{value}</div>
    </div>
  );
}
