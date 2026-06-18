import { de } from '@/i18n/de';

type GameMessageProps = Readonly<{
  message: string | null;
}>;

export function GameMessage({ message }: GameMessageProps) {
  return (
    <div
      className={[
        'min-h-12 rounded-2xl border px-4 py-3 text-sm shadow-sm',
        message ? 'border-[#d9a04d]/45 bg-[#fff3cf] text-[#563313]' : 'border-[#7a4b25]/12 bg-[#fffaf0] text-[#72573d]',
      ].join(' ')}
      aria-live="polite"
    >
      <span className="font-semibold">{de.game.error}: </span>
      {message ?? de.game.noError}
    </div>
  );
}
