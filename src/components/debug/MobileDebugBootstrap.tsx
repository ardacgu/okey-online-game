type MobileDebugBootstrapProps = Readonly<{
  enabled: boolean;
}>;

export function MobileDebugBootstrap({ enabled }: MobileDebugBootstrapProps) {
  if (!enabled) {
    return null;
  }

  return (
    <>
      <aside id="okey-mobile-debug-panel" className="pointer-events-none fixed left-2 top-2 z-[99999] max-h-[45vh] w-[min(90vw,32rem)] overflow-auto rounded border-2 border-amber-300 bg-black/95 p-3 font-mono text-xs leading-5 text-amber-100 shadow-2xl">
        <strong className="block text-sm text-amber-300">DEBUG MOBILE ACTIVE</strong>
        <div id="okey-mobile-debug-inline">Inline debug script: waiting</div>
        <div id="okey-mobile-debug-hydration">React hydrated: no</div>
        <div id="okey-mobile-debug-probe">React probe mounted: no</div>
        <div id="okey-mobile-debug-client-smoke">Client smoke mounted: no</div>
        <div id="okey-mobile-debug-online-lobby">OnlineLobby mounted: no</div>
        <div id="okey-mobile-debug-local-game">LocalGame mounted: no</div>
        <div id="okey-mobile-debug-online-game">OnlineGame mounted: no</div>
        <div id="okey-mobile-debug-url" className="break-all text-amber-200">URL wird geladen ...</div>
        <div id="okey-mobile-debug-input" className="break-all text-amber-200">Input: waiting</div>
        <div id="okey-mobile-debug-viewport" className="break-all text-amber-200">Viewport: waiting</div>
        <div id="okey-mobile-debug-scripts">Next scripts: checking ...</div>
        <div id="okey-mobile-debug-native-scripts">Native scripts: pending</div>
        <div id="okey-mobile-debug-chunk-fetch">First chunk fetch: pending</div>
        <div id="okey-mobile-debug-errors">Window errors: none | Resource errors: none</div>
        <div id="okey-mobile-debug-script-details" className="max-h-24 overflow-auto break-all text-[10px] leading-4 text-amber-200">Script details: checking ...</div>
        <div id="okey-mobile-debug-user-agent" className="break-all text-amber-200">User-Agent wird geladen ...</div>
        <div className="mt-2 border-t border-amber-300/40 pt-2 text-[10px] uppercase text-amber-300">Letzte Ereignisse</div>
        <div id="okey-mobile-debug-events">Warte auf Browser-Ereignisse ...</div>
      </aside>
      <script
        dangerouslySetInnerHTML={{
          __html: `(function () {
  var key = '__okeyMobileDebug';
  var state = window[key] = window[key] || { entries: [], listeners: [], hydrated: false, statuses: {}, scripts: {}, windowErrors: [], resourceErrors: [], nativeScripts: {}, chunkFetch: 'pending' };
  var panel = document.getElementById('okey-mobile-debug-panel');
  var inline = document.getElementById('okey-mobile-debug-inline');
  var hydration = document.getElementById('okey-mobile-debug-hydration');
  var probe = document.getElementById('okey-mobile-debug-probe');
  var clientSmoke = document.getElementById('okey-mobile-debug-client-smoke');
  var onlineLobby = document.getElementById('okey-mobile-debug-online-lobby');
  var localGame = document.getElementById('okey-mobile-debug-local-game');
  var onlineGame = document.getElementById('okey-mobile-debug-online-game');
  var url = document.getElementById('okey-mobile-debug-url');
  var input = document.getElementById('okey-mobile-debug-input');
  var viewport = document.getElementById('okey-mobile-debug-viewport');
  var scripts = document.getElementById('okey-mobile-debug-scripts');
  var nativeScripts = document.getElementById('okey-mobile-debug-native-scripts');
  var chunkFetch = document.getElementById('okey-mobile-debug-chunk-fetch');
  var errors = document.getElementById('okey-mobile-debug-errors');
  var scriptDetails = document.getElementById('okey-mobile-debug-script-details');
  var userAgent = document.getElementById('okey-mobile-debug-user-agent');
  var events = document.getElementById('okey-mobile-debug-events');
  function statusText(element, label, name) {
    if (element) element.textContent = label + ': ' + (state.statuses[name] || 'no');
  }
  function shortUrl(value) {
    if (!value) return 'inline';
    return value.length > 90 ? '...' + value.slice(-87) : value;
  }
  function scriptStateLine(script) {
    var src = script.getAttribute('src') || 'inline';
    var stateKey = script.__okeyMobileDebugKey || src;
    var status = state.scripts[stateKey] || 'pending';
    return shortUrl(src) + ' | type=' + (script.type || 'classic') + ' | async=' + !!script.async + ' | defer=' + !!script.defer + ' | ' + status;
  }
  function renderScripts() {
    var allScripts = Array.prototype.slice.call(document.querySelectorAll('script'));
    var nextScripts = allScripts.filter(function (script) { return (script.src || '').indexOf('/_next/static/') !== -1; });
    if (scripts) scripts.textContent = 'Scripts: ' + allScripts.length + ', Next chunks: ' + nextScripts.length;
    if (scriptDetails) scriptDetails.textContent = nextScripts.length ? nextScripts.slice(0, 12).map(scriptStateLine).join(' | ') : 'No Next static scripts found';
  }
  function render() {
    if (inline) inline.textContent = 'Inline debug script: active';
    if (hydration) hydration.textContent = 'React hydrated: ' + (state.hydrated ? 'yes' : 'no');
    statusText(probe, 'React probe mounted', 'reactProbe');
    statusText(clientSmoke, 'Client smoke mounted', 'clientSmoke');
    statusText(onlineLobby, 'OnlineLobby mounted', 'onlineLobby');
    statusText(localGame, 'LocalGame mounted', 'localGame');
    statusText(onlineGame, 'OnlineGame mounted', 'onlineGame');
    if (url) url.textContent = 'URL: ' + window.location.href;
    if (input) input.textContent = 'Input: action=' + (state.lastAction || 'none') + ', pointer=' + (state.lastPointerTarget || 'none') + ', click=' + (state.lastClickTarget || 'none') + ', href=' + (state.lastClickedHref || 'none') + ', at=' + (state.lastInputTimestamp || 'none');
    if (viewport) viewport.textContent = 'Viewport: path=' + window.location.pathname + ', w=' + window.innerWidth + ', h=' + window.innerHeight + ', scroll=' + Math.round(window.scrollX) + ',' + Math.round(window.scrollY);
    renderScripts();
    if (nativeScripts) nativeScripts.textContent = 'Native scripts: inline=' + (state.nativeScripts.inline || 'pending') + ', classic=' + (state.nativeScripts.classic || 'pending') + ', module=' + (state.nativeScripts.module || 'pending');
    if (chunkFetch) chunkFetch.textContent = 'First chunk fetch: ' + state.chunkFetch;
    if (errors) errors.textContent = 'Window errors: ' + (state.windowErrors.length ? state.windowErrors.join(' | ') : 'none') + ' | Resource errors: ' + (state.resourceErrors.length ? state.resourceErrors.join(' | ') : 'none');
    if (userAgent) userAgent.textContent = 'User-Agent: ' + navigator.userAgent;
    if (events) events.textContent = state.entries.length ? state.entries.join(' | ') : 'Warte auf Browser-Ereignisse ...';
    if (panel) panel.style.display = 'block';
  }
  state.record = state.record || function (message) {
    state.entries.push(new Date().toLocaleTimeString() + ' ' + message);
    state.entries.splice(0, Math.max(0, state.entries.length - 16));
    state.listeners.forEach(function (listener) { listener(state.entries.slice()); });
    render();
  };
  state.setHydrated = state.setHydrated || function () { state.hydrated = true; render(); };
  state.setStatus = state.setStatus || function (name, value) { state.statuses[name] = value; render(); };
  state.setScriptStatus = state.setScriptStatus || function (key, value) { state.scripts[key] = value; render(); };
  function targetLabel(target) {
    if (!target || !target.tagName) return 'unknown';
    var label = target.tagName.toLowerCase() + (target.id ? '#' + target.id : '') + (target.dataset && target.dataset.testid ? '[' + target.dataset.testid + ']' : '');
    var href = target.closest && target.closest('a[href]') ? target.closest('a[href]').getAttribute('href') : '';
    var text = (target.textContent || '').replace(/\\s+/g, ' ').trim();
    if (href) label += ' href=' + href;
    if (text) label += ' text=' + text.slice(0, 48);
    return label;
  }
  function addError(list, value) {
    list.push(value);
    if (list.length > 3) list.shift();
  }
  window.addEventListener('error', function (event) {
    if (event.target && event.target !== window) {
      var resource = event.target.src || event.target.href || event.target.tagName || 'unknown resource';
      state.lastResourceError = resource;
      addError(state.resourceErrors, shortUrl(resource));
      if (event.target.__okeyMobileDebugKey) state.setScriptStatus(event.target.__okeyMobileDebugKey, 'error');
      state.record('resource error: ' + resource);
      return;
    }
    var detail = (event.message || 'unknown error') + (event.filename ? ' @ ' + shortUrl(event.filename) + ':' + event.lineno + ':' + event.colno : '') + (event.error && event.error.stack ? ' ' + String(event.error.stack).slice(0, 180) : '');
    addError(state.windowErrors, detail);
    state.record('window.onerror: ' + detail);
  }, true);
  window.addEventListener('unhandledrejection', function (event) {
    var detail = event.reason && event.reason.message ? event.reason.message : String(event.reason || 'unknown');
    addError(state.windowErrors, 'rejection: ' + detail);
    state.record('unhandledrejection: ' + detail);
  });
  window.addEventListener('okey-mobile-debug', function (event) {
    var detail = event.detail || {};
    if (detail.type === 'status' && detail.name) state.setStatus(detail.name, detail.value || 'yes');
    if (detail.message) state.record(detail.message);
  });
  ['pointerdown', 'touchstart', 'click', 'focusin'].forEach(function (type) {
    window.addEventListener(type, function (event) {
      var label = targetLabel(event.target);
      state.lastAction = type;
      state.lastInputTimestamp = new Date().toLocaleTimeString();
      if (type === 'pointerdown' || type === 'touchstart') state.lastPointerTarget = label;
      if (type === 'click') {
        state.lastClickTarget = label;
        var anchor = event.target && event.target.closest ? event.target.closest('a[href]') : null;
        state.lastClickedHref = anchor ? anchor.getAttribute('href') : 'none';
      }
      state.record(type + ': ' + label);
      render();
    }, true);
  });
  function watchScript(script) {
    var src = script.getAttribute('src') || 'inline';
    var key = 'next:' + src;
    if (script.__okeyMobileDebugKey || src.indexOf('/_next/static/') === -1) return;
    script.__okeyMobileDebugKey = key;
    state.scripts[key] = 'pending';
    script.addEventListener('load', function () { state.setScriptStatus(key, 'loaded'); state.record('script load: ' + shortUrl(src)); }, true);
    script.addEventListener('error', function () { state.setScriptStatus(key, 'error'); state.record('script error: ' + shortUrl(src)); }, true);
    var resources = window.performance && window.performance.getEntriesByType ? window.performance.getEntriesByType('resource') : [];
    if (resources.some(function (entry) { return entry.name === script.src; })) state.scripts[key] = 'fetched';
  }
  function watchKnownScripts() {
    Array.prototype.forEach.call(document.querySelectorAll('script'), watchScript);
    render();
  }
  watchKnownScripts();
  if (window.MutationObserver) {
    new window.MutationObserver(function (records) {
      records.forEach(function (record) {
        Array.prototype.forEach.call(record.addedNodes, function (node) {
          if (node.tagName === 'SCRIPT') watchScript(node);
        });
      });
      render();
    }).observe(document.documentElement, { childList: true, subtree: true });
  } else {
    state.record('MutationObserver is unavailable');
  }
  try {
    state.nativeScripts.inline = 'ok';
    var classic = document.createElement('script');
    classic.__okeyMobileDebugKey = 'native:classic';
    classic.text = 'window.__okeyMobileDebug.nativeScripts.classic = "ok"; window.__okeyMobileDebug.record("native classic script ok");';
    document.head.appendChild(classic);
  } catch (error) {
    state.nativeScripts.classic = 'error: ' + (error && error.message ? error.message : String(error));
  }
  try {
    var module = document.createElement('script');
    module.type = 'module';
    module.__okeyMobileDebugKey = 'native:module';
    var moduleSource = 'window.__okeyMobileDebug.nativeScripts.module = "ok"; window.__okeyMobileDebug.record("native module script ok");';
    if (!window.URL || !window.URL.createObjectURL || !window.Blob) throw new Error('Blob module test is unavailable');
    var moduleUrl = window.URL.createObjectURL(new window.Blob([moduleSource], { type: 'text/javascript' }));
    module.src = moduleUrl;
    module.addEventListener('load', function () { window.URL.revokeObjectURL(moduleUrl); if (state.nativeScripts.module !== 'ok') state.nativeScripts.module = 'loaded'; render(); });
    module.addEventListener('error', function () { window.URL.revokeObjectURL(moduleUrl); state.nativeScripts.module = 'error'; render(); });
    document.head.appendChild(module);
  } catch (error) {
    state.nativeScripts.module = 'error: ' + (error && error.message ? error.message : String(error));
  }
  window.setTimeout(function () {
    var firstChunk = Array.prototype.slice.call(document.querySelectorAll('script[src*="/_next/static/"]'))[0];
    if (!firstChunk || !firstChunk.src) {
      state.chunkFetch = 'no Next chunk found';
      render();
      return;
    }
    if (!window.fetch) {
      state.chunkFetch = 'fetch is unavailable';
      render();
      return;
    }
    window.fetch(firstChunk.src, { cache: 'no-store' }).then(function (response) {
      return response.text().then(function (text) {
        state.chunkFetch = 'status=' + response.status + ', type=' + (response.headers.get('content-type') || 'missing') + ', body=' + text.slice(0, 80).replace(/\\s+/g, ' ');
        render();
      });
    }).catch(function (error) {
      state.chunkFetch = 'error: ' + (error && error.message ? error.message : String(error));
      render();
    });
  }, 0);
  state.record('debug bootstrap ready');
}());`,
        }}
      />
    </>
  );
}
