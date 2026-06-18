import Link from 'next/link';
import Image from 'next/image';
import { de } from '@/i18n/de';

export default function Home() {
  return (
    <main className="okey-page">
      <section className="okey-page-shell grid min-h-screen content-center gap-8 lg:grid-cols-[minmax(0,1fr)_460px] lg:items-center">
        <div className="okey-glass-card rounded-[1.5rem] p-5 sm:p-7">
          <Image
            src="/images/okey-logo.png"
            alt="Okey Online Logo"
            width={132}
            height={132}
            priority
            className="okey-brand-logo h-24 w-24 sm:h-32 sm:w-32"
          />
          <p className="okey-eyebrow">{de.common.developmentNotice}</p>
          <h1 className="mt-4 text-5xl font-black tracking-tight text-[#23180f] sm:text-6xl">{de.common.appName}</h1>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-[#5f452e]">
            Klassisches türkisches Okey mit warmem Holz, grüner Tischfläche und klarer Bedienung fuer lokale und
            Online-Runden.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              className="okey-button inline-flex items-center justify-center px-5 py-3 text-sm"
              href="/play/local"
            >
              {de.common.localGameLink}
            </Link>
            <Link
              className="okey-button-secondary inline-flex items-center justify-center px-5 py-3 text-sm"
              href="/online"
            >
              {de.common.onlineGameLink}
            </Link>
          </div>
          <div className="mt-5 border-t border-[#7a4b25]/15 pt-4">
            <Link className="okey-button-ghost inline-flex items-center justify-center px-4 py-2 text-xs" href="/debug-game">
              {de.common.debugLink}
            </Link>
          </div>
        </div>
        <div className="okey-table-shell p-4 sm:p-5">
          <div className="okey-felt rounded-[1.5rem] p-6 text-center text-[#fff8ea]">
            <div className="mx-auto mb-5 grid h-24 w-24 place-items-center rounded-full border border-[#fff8ea]/24 bg-[#fff8ea]/12 shadow-inner">
              <Image
              src="/images/okey-logo.png"
              alt=""
              width={88}
              height={88}
              priority
              className="okey-brand-logo h-20 w-20 rounded-full"
            />
            </div>
            <div className="mx-auto grid max-w-sm grid-cols-5 gap-2">
              {Array.from({ length: 15 }, (_, index) => (
                <div key={index} className="okey-tile flex h-14 items-center justify-center rounded-lg border border-[#d3b98d] text-sm font-black text-[#23180f]">
                  {index % 3 === 0 ? 'R' : index % 3 === 1 ? 'B' : 'S'}
                  {(index % 13) + 1}
                </div>
              ))}
            </div>
            <p className="mt-5 text-sm font-semibold text-[#fff8ea]/78">Lokale Engine, klare Phasen, responsive Oberfläche.</p>
          </div>
        </div>
      </section>
    </main>
  );
}
