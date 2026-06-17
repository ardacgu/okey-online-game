import Link from 'next/link';
import { de } from '@/i18n/de';

export default function Home() {
  return (
    <main className="min-h-screen bg-[#e8f0ec] px-5 py-8 text-slate-950">
      <section className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-6xl content-center gap-8 lg:grid-cols-[1fr_420px] lg:items-center">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">{de.common.developmentNotice}</p>
          <h1 className="mt-4 text-5xl font-black tracking-normal text-slate-950 sm:text-6xl">{de.common.appName}</h1>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-700">
            Klassisches türkisches Okey als lokales Testspiel. Der zweite Meilenstein konzentriert sich auf den
            vollständigen Zugablauf, ein hochwertiges Spielfeld und eine saubere Engine als Grundlage für spätere
            Online-Funktionen.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              className="inline-flex min-h-12 items-center justify-center rounded-md bg-slate-950 px-5 py-3 text-sm font-bold text-white outline-none transition hover:bg-slate-800 focus-visible:ring-4 focus-visible:ring-cyan-300"
              href="/play/local"
            >
              {de.common.localGameLink}
            </Link>
            <Link
              className="inline-flex min-h-12 items-center justify-center rounded-md border border-emerald-700 bg-emerald-50 px-5 py-3 text-sm font-bold text-emerald-950 outline-none transition hover:bg-emerald-100 focus-visible:ring-4 focus-visible:ring-cyan-300"
              href="/online"
            >
              {de.common.onlineGameLink}
            </Link>
            <Link
              className="inline-flex min-h-12 items-center justify-center rounded-md border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-950 outline-none transition hover:bg-slate-50 focus-visible:ring-4 focus-visible:ring-cyan-300"
              href="/debug-game"
            >
              {de.common.debugLink}
            </Link>
          </div>
        </div>
        <div className="rounded-2xl bg-[#123f32] p-5 shadow-2xl shadow-emerald-950/20">
          <div className="rounded-[28px] border-[16px] border-[#b98746] bg-[#0f6a49] p-6 text-center text-white">
            <div className="mx-auto grid max-w-sm grid-cols-5 gap-2">
              {Array.from({ length: 15 }, (_, index) => (
                <div key={index} className="flex h-14 items-center justify-center rounded bg-stone-50 text-sm font-bold text-slate-950 shadow">
                  {index % 3 === 0 ? 'R' : index % 3 === 1 ? 'B' : 'S'}
                  {(index % 13) + 1}
                </div>
              ))}
            </div>
            <p className="mt-5 text-sm text-white/75">Lokale Engine, klare Phasen, responsive Oberfläche.</p>
          </div>
        </div>
      </section>
    </main>
  );
}
