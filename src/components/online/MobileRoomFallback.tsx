export function MobileRoomFallback({ enabled = false }: Readonly<{ enabled?: boolean }>) {
  if (!enabled) {
    return null;
  }

  return (
    <aside data-testid="mobile-emergency-controls" className="mx-auto mt-3 w-[min(100%-1.5rem,32rem)] rounded border border-amber-500/60 bg-amber-100 p-3 text-sm text-[#563313]" role="status">
      Mobile-Diagnose aktiv. Bot- und Startaktionen laufen über die normalen React-Buttons.
    </aside>
  );
}
