export function MobileRoomFallback({ roomCode }: Readonly<{ roomCode: string }>) {
  const roomCodeValue = JSON.stringify(roomCode).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e').replaceAll('&', '\\u0026');

  return (
    <section id="okey-mobile-room-fallback" hidden className="mx-3 my-4 rounded border-2 border-amber-500 bg-[#241207] p-4 text-[#fff8ea] shadow-xl">
      <strong className="block text-base text-amber-300">Mobile-Notfallbedienung fuer Raum {roomCode}</strong>
      <p className="mt-1 text-sm text-[#fff8ea]/80">React konnte nicht gestartet werden. Bot- und Startaktionen nutzen die vorhandene Raum-API.</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <button data-fallback-bot="easy" type="button" className="rounded border border-amber-300 px-3 py-2 font-black">Bot easy</button>
        <button data-fallback-bot="medium" type="button" className="rounded border border-amber-300 px-3 py-2 font-black">Bot medium</button>
        <button data-fallback-bot="hard" type="button" className="rounded border border-amber-300 px-3 py-2 font-black">Bot hard</button>
      </div>
      <button id="okey-fallback-start-game" type="button" className="mt-3 w-full rounded bg-[#d9a04d] px-3 py-3 font-black text-[#23180f]">Spiel starten</button>
      <p id="okey-room-fallback-message" className="mt-3 min-h-5 text-sm" aria-live="polite" />
      <script
        dangerouslySetInnerHTML={{
          __html: `(function () {
  var roomCode = ${roomCodeValue};
  var fallback = document.getElementById('okey-mobile-room-fallback');
  var message = document.getElementById('okey-room-fallback-message');
  function setMessage(value) { if (message) message.textContent = value; }
  function headers() {
    var value = { 'content-type': 'application/json' };
    try { var token = window.sessionStorage.getItem('okey-mobile-fallback-token'); if (token) value.authorization = 'Bearer ' + token; } catch (error) {}
    return value;
  }
  async function request(path, body) {
    var response = await fetch(path, { method: 'POST', headers: headers(), body: body ? JSON.stringify(body) : undefined });
    var data = await response.json();
    if (!response.ok) throw new Error(data.error && data.error.message || 'Anfrage fehlgeschlagen.');
    return data;
  }
  function run(action) { return function () { action().catch(function (error) { setMessage(error && error.message || 'Die Aktion ist fehlgeschlagen.'); }); }; }
  Array.prototype.forEach.call(document.querySelectorAll('[data-fallback-bot]'), function (button) {
    button.addEventListener('click', run(async function () {
      setMessage('Bot wird hinzugefuegt ...');
      await request('/api/online/rooms/' + roomCode + '/bots', { difficulty: button.getAttribute('data-fallback-bot') });
      setMessage('Bot hinzugefuegt. Weitere Bots koennen hinzugefuegt werden.');
    }));
  });
  var startButton = document.getElementById('okey-fallback-start-game');
  if (startButton) startButton.addEventListener('click', run(async function () {
    setMessage('Spiel wird gestartet ...');
    var data = await request('/api/online/rooms/' + roomCode + '/start');
    if (data.game && data.game.gameId) window.location.assign('/online/game/' + data.game.gameId);
    else setMessage('Spiel gestartet.');
  }));
  window.setTimeout(function () {
    if (!window.__okeyClientHydrated && fallback) {
      fallback.hidden = false;
      setMessage('React wurde nicht geladen. Die Notfallbedienung ist aktiv.');
    }
  }, 1800);
}());`,
        }}
      />
    </section>
  );
}
