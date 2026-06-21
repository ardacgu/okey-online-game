export function MobileLobbyFallback() {
  return (
    <section id="okey-mobile-lobby-fallback" hidden className="mx-3 my-4 rounded border-2 border-amber-500 bg-[#241207] p-4 text-[#fff8ea] shadow-xl">
      <strong className="block text-base text-amber-300">Mobile-Notfallbedienung</strong>
      <p className="mt-1 text-sm text-[#fff8ea]/80">React konnte nicht gestartet werden. Raumfunktionen laufen direkt ueber die vorhandene API.</p>
      <label className="mt-3 block text-sm font-bold" htmlFor="okey-fallback-display-name">Anzeigename</label>
      <input id="okey-fallback-display-name" className="mt-1 w-full rounded border border-amber-300 bg-white px-3 py-2 text-[#23180f]" defaultValue="Spieler" maxLength={24} />
      <button id="okey-fallback-create-room" type="button" className="mt-3 w-full rounded bg-[#d9a04d] px-3 py-3 font-black text-[#23180f]">Raum erstellen</button>
      <label className="mt-4 block text-sm font-bold" htmlFor="okey-fallback-room-code">Raumcode</label>
      <input id="okey-fallback-room-code" className="mt-1 w-full rounded border border-amber-300 bg-white px-3 py-2 uppercase text-[#23180f]" maxLength={8} />
      <button id="okey-fallback-join-room" type="button" className="mt-3 w-full rounded border border-amber-300 px-3 py-3 font-black text-amber-100">Raum beitreten</button>
      <p id="okey-fallback-message" className="mt-3 min-h-5 text-sm" aria-live="polite" />
      <script
        dangerouslySetInnerHTML={{
          __html: `(function () {
  var fallback = document.getElementById('okey-mobile-lobby-fallback');
  var message = document.getElementById('okey-fallback-message');
  var nameInput = document.getElementById('okey-fallback-display-name');
  var roomInput = document.getElementById('okey-fallback-room-code');
  var createButton = document.getElementById('okey-fallback-create-room');
  var joinButton = document.getElementById('okey-fallback-join-room');
  var identity = null;
  function storedToken() {
    try { return window.sessionStorage.getItem('okey-mobile-fallback-token'); } catch (error) { return null; }
  }
  function setMessage(value) { if (message) message.textContent = value; }
  function headers() {
    var value = { 'content-type': 'application/json' };
    var token = identity && identity.token || storedToken();
    if (token) value.authorization = 'Bearer ' + token;
    return value;
  }
  async function getIdentity() {
    if (identity) return identity;
    var response = await fetch('/api/online/fallback-identity', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ displayName: (nameInput && nameInput.value || 'Spieler').trim() || 'Spieler' })
    });
    var data = await response.json();
    if (!response.ok) throw new Error(data.error && data.error.message || 'Identitaet konnte nicht erstellt werden.');
    identity = data;
    if (data.token) {
      try { window.sessionStorage.setItem('okey-mobile-fallback-token', data.token); } catch (error) {}
    }
    return data;
  }
  async function request(path, body) {
    await getIdentity();
    var response = await fetch(path, { method: 'POST', headers: headers(), body: JSON.stringify(body) });
    var data = await response.json();
    if (!response.ok) throw new Error(data.error && data.error.message || 'Anfrage fehlgeschlagen.');
    return data;
  }
  async function createRoom() {
    setMessage('Raum wird erstellt ...');
    var displayName = (nameInput && nameInput.value || 'Spieler').trim() || 'Spieler';
    var data = await request('/api/online/rooms', { displayName: displayName });
    window.location.assign('/online/room/' + data.room.roomCode);
  }
  async function joinRoom() {
    setMessage('Raum wird beigetreten ...');
    var displayName = (nameInput && nameInput.value || 'Spieler').trim() || 'Spieler';
    var roomCode = (roomInput && roomInput.value || '').trim();
    var data = await request('/api/online/rooms/join', { roomCode: roomCode, displayName: displayName });
    window.location.assign('/online/room/' + data.room.roomCode);
  }
  function run(action) {
    return function () { action().catch(function (error) { setMessage(error && error.message || 'Die Aktion ist fehlgeschlagen.'); }); };
  }
  if (createButton) createButton.addEventListener('click', run(createRoom));
  if (joinButton) joinButton.addEventListener('click', run(joinRoom));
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
