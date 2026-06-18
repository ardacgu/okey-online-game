type StatBadgeProps = Readonly<{
  label: string;
  value: string;
}>;

export function StatBadge({ label, value }: StatBadgeProps) {
  return (
    <div className="okey-card min-w-28 rounded-xl px-3 py-2">
      <div className="text-xs font-black uppercase tracking-[0.12em] text-[#0b6c5d]">{label}</div>
      <div className="mt-1 text-lg font-black leading-none text-[#23180f]">{value}</div>
    </div>
  );
}
