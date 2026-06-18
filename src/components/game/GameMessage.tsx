import { de } from '@/i18n/de';

type GameMessageProps = Readonly<{
  message: string | null;
}>;

export function GameMessage({ message }: GameMessageProps) {
  if (!message) {
    return null;
  }

  return (
    <div
      className="okey-toast rounded-2xl border border-[#d9a04d]/45 bg-[#fff3cf] px-4 py-3 text-sm text-[#563313] shadow-xl"
      aria-live="polite"
    >
      <span className="font-semibold">{de.game.error}: </span>
      {message}
    </div>
  );
}
