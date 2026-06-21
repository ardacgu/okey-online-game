import { ClientSmokeProbe } from '@/components/debug/ClientSmokeProbe';
import { MobileDebugBootstrap } from '@/components/debug/MobileDebugBootstrap';
import { isDevelopmentDebugEnabled } from '@/components/debug/mobile-debug';

export default function ClientSmokePage() {
  return (
    <main className="okey-page flex min-h-dvh items-center justify-center p-6">
      <MobileDebugBootstrap enabled={isDevelopmentDebugEnabled(process.env.NODE_ENV !== 'production')} />
      <section className="w-full max-w-xl rounded-lg border border-amber-700/40 bg-stone-950/90 p-6 text-amber-50 shadow-2xl">
        <h1 className="text-2xl font-semibold">Server page rendered</h1>
        <p id="okey-client-smoke-status" className="mt-4 text-lg">Client component mounted: no</p>
        <p className="mt-6 break-all text-sm text-amber-100">User-Agent und Script-/Chunk-Status stehen in der Entwicklungsdiagnose oben links.</p>
      </section>
      <ClientSmokeProbe />
    </main>
  );
}
