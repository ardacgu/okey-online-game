import { de } from '@/i18n/de';

type GameMessageProps = Readonly<{
  message: string | null;
}>;

export function GameMessage({ message }: GameMessageProps) {
  return (
    <div
      className={[
        'min-h-12 rounded-lg border px-4 py-3 text-sm',
        message ? 'border-amber-300 bg-amber-50 text-amber-950' : 'border-slate-200 bg-white text-slate-500',
      ].join(' ')}
      aria-live="polite"
    >
      <span className="font-semibold">{de.game.error}: </span>
      {message ?? de.game.noError}
    </div>
  );
}
