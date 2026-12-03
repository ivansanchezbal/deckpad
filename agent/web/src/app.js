/* DeckPad — interfaz de la tableta */
(() => {
  "use strict";

  // ------------------------------------------------------------ token
  const url = new URL(location.href);
  if (url.searchParams.get("token")) {
    localStorage.setItem("deckpad_token", url.searchParams.get("token"));
    url.searchParams.delete("token");
    history.replaceState(null, "", url.pathname + url.search);
  }
  let TOKEN = localStorage.getItem("deckpad_token") || "";

  const $ = (s) => document.querySelector(s);
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const el = (tag, cls, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  window.__deckpadStarted = true;

  async function api(path, opts = {}) {
    const r = await fetch(path, Object.assign({}, opts, {
      headers: Object.assign({ "X-DeckPad-Token": TOKEN, "Content-Type": "application/json" }, opts.headers || {}),
    }));
    if (r.status === 401) { showLogin(); throw new Error("Token incorrecto"); }
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body.detail || `HTTP ${r.status}`);
    return body;
  }

  // ------------------------------------------------------------ estado
  let DECK = null;
  let HOSTS = {};
  let page = Number(localStorage.getItem("deckpad_page") || 0);

  // ------------------------------------------------------------ toast / modal
  let toastTimer;
  function toast(msg, bad = false) {
    const t = $("#toast");
    t.textContent = msg;
    t.className = "show" + (bad ? " bad" : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.className = ""), bad ? 4000 : 1800);
  }
  function confirmBox(text) {
    return new Promise((res) => {
      $("#modal-text").textContent = text;
      $("#modal").hidden = false;
      const done = (v) => { $("#modal").hidden = true; res(v); };
      $("#modal-yes").onclick = () => done(true);
      $("#modal-no").onclick = () => done(false);
    });
  }
  function showLogin() {
    $("#login").hidden = false;
    $("#login-token").focus();
  }
  async function doLogin() {
    const v = $("#login-token").value.trim();
    $("#login-err").textContent = "";
    if (/^\d{4,6}$/.test(v)) {            // PIN corto -> pedimos el token al agente
      try {
        const r = await fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pin: v }) });
        const b = await r.json().catch(() => ({}));
        if (!r.ok) { $("#login-err").textContent = b.detail || "PIN incorrecto"; return; }
        TOKEN = b.token;
      } catch (e) { $("#login-err").textContent = "No se puede conectar con el agente"; return; }
    } else {
      TOKEN = v;                           // token largo pegado a mano
    }
    localStorage.setItem("deckpad_token", TOKEN);
    $("#login").hidden = true;
    $("#login-token").value = "";
    boot();
  }
  $("#login-ok").onclick = doLogin;
  $("#login-token").addEventListener("keydown", (e) => { if (e.key === "Enter") doLogin(); });

  // ------------------------------------------------------------ deck
  function renderTabs() {
    const tabs = $("#tabs");
    tabs.innerHTML = "";
    const pages = DECK.deck.pages || [];
    if (page >= pages.length) page = 0;
    if (pages.length < 2) { tabs.hidden = true; return; }
    tabs.hidden = false;
    pages.forEach((p, i) => {
      const b = el("button", i === page ? "active" : "", esc(p.name));
      b.onclick = () => { page = i; localStorage.setItem("deckpad_page", i); renderTabs(); renderGrid(); renderWidgets(); };
      tabs.appendChild(b);
    });
  }

  function hostOf(b) {
    return !b.host || b.host === "local" ? DECK.name : b.host;
  }

  // Iconos de línea (SVG) para botones sin programa: todos sobre la misma baldosa blanca
  const GLYPHS = {
    prev: '<path d="M19 20 9 12l10-8v16zM5 19V5"/>',
    play: '<path d="M6 4v16l14-8z"/>',
    pause: '<path d="M7 4h3v16H7zM14 4h3v16h-3z"/>',
    next: '<path d="M5 4l10 8-10 8V4zM19 5v14"/>',
    voldown: '<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/>',
    volup: '<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
    mute: '<path d="M11 5 6 9H2v6h4l5 4V5zM23 9l-6 6M17 9l6 6"/>',
    mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3"/>',
    micoff: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3M3 3l18 18"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    tablet: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01M9 7l3 3 3-3M12 10V4"/>',
    speaker: '<rect x="5" y="2" width="14" height="20" rx="3"/><circle cx="12" cy="14" r="4"/><path d="M12 6h.01"/>',
    terminal: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m6 9 3 3-3 3M12 15h6"/>',
    spark: '<path d="M12 2v20M2 12h20M5 5l14 14M19 5 5 19"/>',
    notes: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8l1.5 1.5L12 7M8 14l1.5 1.5L12 13M14 8h3M14 14h3"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  };
  function glyph(name, color, size) {
    return `<svg viewBox="0 0 24 24" width="${size || 52}%" height="${size || 52}%" fill="none" stroke="${color || "#1c1c1e"}" ` +
      `stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${GLYPHS[name] || ""}</svg>`;
  }

  function renderGrid() {
    const grid = $("#grid");
    const pg = DECK.deck.pages[page] || {};
    if (pg.type === "spotify") return renderSpotifyGrid(grid, true);
    const cols = DECK.deck.columns || 5;
    grid.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
    grid.style.setProperty("--cols", cols);
    grid.setAttribute("data-cols", cols);
    grid.innerHTML = "";
    const buttons = (DECK.deck.pages[page] || {}).buttons || [];
    for (const b of buttons) {
      const k = el("button", "key");
      k.style.width = `${100 / cols}%`;   // solo cuenta sin CSS Grid
      const ico = el("span", "ico");
      if (b.icon && b.icon.indexOf("svg:") === 0) {          // icono de línea en baldosa blanca
        ico.className = "ico real";
        ico.innerHTML = glyph(b.icon.slice(4), b.color);
      } else {
        if (b.color) { ico.style.setProperty("--c", b.color); ico.style.backgroundColor = b.color; }
        ico.innerHTML = b.icon && /^(https?:|\/|data:)/.test(b.icon)
          ? `<img src="${esc(b.icon)}" alt="">` : esc(b.icon || "▪");
      }
      // Icono original del programa: se pide al PC y, si llega, sustituye al emoji
      if (b.real_icon !== false) {
        const img = new Image();
        img.onload = () => {
          ico.className = "ico real";
          ico.style.backgroundColor = "";
          ico.style.removeProperty("--c");
          ico.innerHTML = "";
          ico.appendChild(img);
        };
        img.src = `/api/icon/${encodeURIComponent(b.id)}?token=${encodeURIComponent(TOKEN)}`;
      }
      k.appendChild(ico);
      k.appendChild(el("span", "lbl", esc(b.label || b.id)));
      k.dataset.host = hostOf(b);
      k.onclick = () => press(b, k);
      grid.appendChild(k);
      if (b.action && b.action.type === "mic_mute") micKey(b, k);
    }
    applyHostState();
  }

  async function press(b, k) {
    if (navigator.vibrate) navigator.vibrate(15);
    if (b.action && b.action.type === "notes") return openNotes();
    if (b.confirm && !(await confirmBox(`¿Ejecutar «${b.label || b.id}»?`))) return;
    k.classList.remove("ok", "fail");
    try {
      const r = await api(`/api/press/${encodeURIComponent(b.id)}`, { method: "POST" });
      void k.offsetWidth;
      k.classList.add(r.ok === false ? "fail" : "ok");
      if (r.yt) openPlayer(r.yt, hostOf(b));
      if (typeof r.muted === "boolean") setMicKey(k, b, r.muted);
      if (r.output) toast(r.output.slice(0, 200), r.ok === false);
    } catch (e) {
      void k.offsetWidth;
      k.classList.add("fail");
      toast(e.message, true);
    }
  }

  // ------------------------------------------------------------ notas (lista de tareas, guardada en el PC)
  let NOTES = [];
  function paintNotes() {
    const list = $("#notes-list");
    list.innerHTML = "";
    const sorted = NOTES.filter((n) => !n.done).concat(NOTES.filter((n) => n.done));   // hechas al final
    if (!sorted.length) { list.appendChild(el("div", "notes-empty", "No hay notas. Escribe arriba la primera.")); return; }
    for (const n of sorted) {
      const row = el("div", "note" + (n.done ? " done" : ""));
      const chk = el("button", "chk", n.done ? glyph("check", "#fff", 70) : "");
      chk.onclick = () => notesCall(`/api/notes/${n.id}`, { done: !n.done });
      const del = el("button", "del", glyph("trash", "#ff3b30", 60));
      del.onclick = () => notesCall(`/api/notes/${n.id}`, { delete: true });
      row.appendChild(chk);
      row.appendChild(el("span", "txt", esc(n.text)));
      row.appendChild(del);
      list.appendChild(row);
    }
  }
  async function notesCall(path, body) {
    try {
      const r = await api(path, body === undefined ? {} : { method: "POST", body: JSON.stringify(body) });
      NOTES = r.notes || [];
      paintNotes();
    } catch (e) { toast(e.message, true); }
  }
  function openNotes() {
    $("#notes").hidden = false;
    notesCall("/api/notes");
  }
  $("#notes-close").onclick = () => { $("#notes").hidden = true; };
  $("#notes-clear").onclick = () => notesCall("/api/notes-clear-done", {});
  $("#notes-form").onsubmit = (e) => {
    e.preventDefault();
    const inp = $("#notes-input");
    const text = inp.value.trim();
    if (!text) return;
    inp.value = "";
    notesCall("/api/notes", { text });
  };

  // ------------------------------------------------------------ micrófono del PC
  function setMicKey(k, b, muted) {
    k.classList.toggle("active", muted);
    const ico = k.querySelector(".ico");
    ico.innerHTML = glyph(muted ? "micoff" : "mic", muted ? "#fff" : (b.color || "#1c1c1e"));
    k.querySelector(".lbl").textContent = muted ? "Micro silenciado" : (b.label || "Silenciar micro");
  }
  async function micKey(b, k) {
    try {
      const d = await api(dataUrl("mic", hostOf(b) === DECK.name ? null : hostOf(b)));
      if (d.ok) setMicKey(k, b, d.muted);
    } catch (e) { /* sin estado: el botón funciona igual */ }
  }

  // ------------------------------------------------------------ Spotify (pestaña Música)
  let SPOT = null;          // último estado recibido
  const spHost = () => {
    const pg = DECK.deck.pages[page] || {};
    const w = (pg.widgets || DECK.deck.widgets || []).filter((x) => x.type === "spotify")[0];
    return w && w.host && w.host !== DECK.name ? w.host : null;
  };
  async function spCmd(action, value) {
    try {
      await api("/api/spotify", { method: "POST", body: JSON.stringify({ action, value, host: spHost() }) });
      setTimeout(refreshSpotify, 400);
    } catch (e) { toast(e.message, true); }
  }
  // Altavoces en orden fijo: se recuerdan y se ordenan por nombre; los que Spotify no ve en ese
  // momento se quedan en su sitio, atenuados (las Alexa aparecen y desaparecen de la lista).
  let spGridSig = "";
  function knownSpeakers(devs) {
    let known = {};
    try { known = JSON.parse(localStorage.getItem("deckpad_speakers") || "{}"); } catch (e) { known = {}; }
    devs.forEach((d) => { known[d.name] = d.id; });
    try { localStorage.setItem("deckpad_speakers", JSON.stringify(known)); } catch (e) { /* sin almacenamiento */ }
    return Object.keys(known).sort((x, y) => x.localeCompare(y, "es")).map((name) => {
      const live = devs.filter((d) => d.name === name)[0];
      return { name, id: live ? live.id : known[name], active: !!(live && live.active), present: !!live };
    });
  }
  function renderSpotifyGrid(grid, force) {
    const cols = DECK.deck.columns || 5;
    let msg = null;
    if (!SPOT) msg = "Cargando Spotify…";
    else if (!SPOT.configured) msg = "Spotify no está conectado. En el PC abre <b>http://127.0.0.1:8765/spotify</b> y sigue los pasos.";
    const list = msg ? [] : knownSpeakers(SPOT.devices || []);
    if (!msg && !list.length) msg = "No veo ningún altavoz. Pon música en Spotify o di «Alexa, pon Spotify» y aparecerán aquí.";
    const sig = msg || list.map((d) => d.name + (d.active ? "*" : "") + (d.present ? "" : "~")).join("|");
    if (!force && sig === spGridSig && grid.childNodes.length) return;   // nada ha cambiado: no repintar
    spGridSig = sig;
    grid.innerHTML = "";
    grid.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
    if (msg) { grid.appendChild(el("div", "sp-msg", msg)); return; }
    for (const d of list) {
      const k = el("button", "key" + (d.active ? " sp-on" : "") + (d.present ? "" : " sp-away"));
      k.style.width = `${100 / cols}%`;
      k.appendChild(el("span", "ico real", glyph("speaker", d.active ? "#1ed760" : "#1c1c1e")));
      k.appendChild(el("span", "lbl", esc(d.name)));
      k.onclick = () => {
        if (navigator.vibrate) navigator.vibrate(15);
        if (!d.present) return toast(`${d.name} no está disponible ahora: di «Alexa, pon Spotify» en esa habitación`, true);
        spCmd("transfer", d.id);
      };
      grid.appendChild(k);
    }
  }
  async function refreshSpotify() {
    const pg = DECK.deck.pages[page] || {};
    try {
      SPOT = await api(dataUrl("spotify", spHost()));
    } catch (e) { SPOT = { ok: false, configured: true, error: e.message }; }
    if (pg.type === "spotify") renderSpotifyGrid($("#grid"));
    const card = $("#sp-card");
    if (card) paintSpotify(card);
  }
  const mmss = (ms) => { const t = Math.max(0, Math.floor(ms / 1000)); return Math.floor(t / 60) + ":" + ("0" + (t % 60)).slice(-2); };
  function paintSpotify(card) {
    const d = SPOT;
    if (!d) { card.innerHTML = `${head("Spotify")}<div class="sub">Cargando…</div>`; return; }
    if (!d.configured) { card.innerHTML = `${head("Spotify")}<div class="sub">Conecta Spotify en el PC: http://127.0.0.1:8765/spotify</div>`; return; }
    if (!d.ok) { card.innerHTML = `${head("Spotify")}<div class="err">${esc(d.error)}</div>`; return; }
    const vol = d.device && d.device.volume != null ? d.device.volume : null;
    const prog = d.duration_ms ? d.progress_ms + (d.playing ? Date.now() - d.at * 1000 : 0) : 0;
    const pct = d.duration_ms ? Math.min(100, (prog / d.duration_ms) * 100) : 0;
    const mini = card.dataset.size === "mini";
    card.className = "widget sp " + (card.dataset.size || "") + (mini ? "" : " wide");
    if (mini) {
      card.innerHTML = `
        <div class="sp-art">${d.art ? `<img src="${esc(d.art)}" alt="">` : glyph("speaker", "#fff", 50)}</div>
        <div class="sp-info">
          <div class="sp-title">${esc(d.title || "Nada sonando")}</div>
          <div class="sp-artist">${esc(d.device ? d.device.name + (d.artist ? " · " + d.artist : "") : (d.artist || ""))}</div>
        </div>
        <div class="sp-ctrl">
          <button class="c sm" data-a="prev">${glyph("prev", null, 50)}</button>
          <button class="c big" data-a="toggle">${glyph(d.playing ? "pause" : "play", "#fff", 46)}</button>
          <button class="c sm" data-a="next">${glyph("next", null, 50)}</button>
        </div>`;
      Array.prototype.forEach.call(card.querySelectorAll("[data-a]"), (btn) => {
        btn.onclick = () => { if (navigator.vibrate) navigator.vibrate(15); spCmd(btn.getAttribute("data-a")); };
      });
      return;
    }
    card.innerHTML = `
      <div class="sp-art">${d.art ? `<img src="${esc(d.art)}" alt="">` : glyph("speaker", "#fff", 50)}</div>
      <div class="sp-info">
        <div class="w-head" style="margin-bottom:4px">Spotify ${d.device ? `<span class="pill dev">● ${esc(d.device.name)}</span>` : ""}</div>
        <div class="sp-title">${esc(d.title || "Nada sonando")}</div>
        <div class="sp-artist">${esc([d.artist, d.album].filter(Boolean).join(" · "))}</div>
        ${d.duration_ms ? `<div class="sp-prog"><span>${mmss(prog)}</span><div class="bar"><i style="width:${pct}%;background:#1c1c1e"></i></div><span>${mmss(d.duration_ms)}</span></div>` : ""}
      </div>
      <div class="sp-ctrl">
        <button class="c" data-a="prev">${glyph("prev", null, 46)}</button>
        <button class="c big" data-a="toggle">${glyph(d.playing ? "pause" : "play", "#fff", 46)}</button>
        <button class="c" data-a="next">${glyph("next", null, 46)}</button>
      </div>
      <div class="sp-vol">
        <button class="c sm" data-a="vol_down">${glyph("voldown", null, 50)}</button>
        <div class="vol"><div class="bar"><i style="width:${vol || 0}%;background:#1c1c1e"></i></div><span>${vol == null ? "–" : vol + " %"}</span></div>
        <button class="c sm" data-a="vol_up">${glyph("volup", null, 50)}</button>
      </div>`;
    Array.prototype.forEach.call(card.querySelectorAll("[data-a]"), (btn) => {
      btn.onclick = () => { if (navigator.vibrate) navigator.vibrate(15); spCmd(btn.getAttribute("data-a")); };
    });
  }

  // ------------------------------------------------------------ YouTube: reproductor de la tableta
  let ytPlayer = null, ytCurrent = null, ytApi = null;

  function loadYtApi() {
    if (ytApi) return ytApi;
    ytApi = new Promise((resolve, reject) => {
      if (window.YT && window.YT.Player) return resolve();
      window.onYouTubeIframeAPIReady = () => resolve();
      const sc = document.createElement("script");
      sc.src = "https://www.youtube.com/iframe_api";
      sc.onerror = () => { ytApi = null; reject(new Error("Sin conexión con YouTube")); };
      document.head.appendChild(sc);
      setTimeout(() => reject(new Error("YouTube no responde")), 10000);
    });
    return ytApi;
  }

  async function openPlayer(yt, host) {
    ytCurrent = { videoId: yt.videoId, start: yt.start, host, openedAt: Date.now() };
    $("#player-title").textContent = yt.title || "YouTube";
    $("#player").hidden = false;
    // YouTube elige la calidad según el tamaño del reproductor: se crea a 1280x720 píxeles reales
    // y se amplía con CSS para llenar la pantalla. Así no pasa de 720p y la tableta no se atasca.
    $("#player-box").innerHTML = '<div id="yt-wrap"><div id="yt-frame"></div></div>';
    fitYtWrap();
    try {
      await loadYtApi();
      ytPlayer = new window.YT.Player("yt-frame", {
        width: "100%", height: "100%",
        videoId: yt.videoId,
        playerVars: { start: yt.start, autoplay: 1, playsinline: 1, rel: 0, modestbranding: 1, vq: "hd720" },
        events: {
          onReady: (e) => {
            try { e.target.setPlaybackQuality("hd720"); e.target.playVideo(); } catch (err) { /* sin autoplay */ }
          },
        },
      });
    } catch (e) {
      // sin la API de YouTube: reproductor simple (el segundo de vuelta se estima)
      ytPlayer = null;
      $("#player-box").innerHTML = `<div id="yt-wrap"><iframe allow="autoplay; fullscreen" allowfullscreen
        referrerpolicy="strict-origin-when-cross-origin"
        src="https://www.youtube.com/embed/${encodeURIComponent(yt.videoId)}?start=${yt.start}&autoplay=1&playsinline=1&rel=0&vq=hd720"></iframe></div>`;
      fitYtWrap();
    }
  }

  function fitYtWrap() {
    const wrap = $("#yt-wrap"), box = $("#player-box");
    if (!wrap || !box) return;
    const dpr = window.devicePixelRatio || 1;
    const w = 1280 / dpr, h = 720 / dpr;                     // 720p en píxeles físicos
    const sc = Math.min(box.clientWidth / w, box.clientHeight / h);
    wrap.style.width = w + "px";
    wrap.style.height = h + "px";
    wrap.style.left = (box.clientWidth - w * sc) / 2 + "px";
    wrap.style.top = (box.clientHeight - h * sc) / 2 + "px";
    const t = `scale(${sc})`;
    wrap.style.webkitTransform = t;
    wrap.style.transform = t;
  }
  window.addEventListener("resize", fitYtWrap);

  function currentYtTime() {
    try { if (ytPlayer && ytPlayer.getCurrentTime) return ytPlayer.getCurrentTime(); } catch (e) { /* estimar */ }
    return ytCurrent ? ytCurrent.start + (Date.now() - ytCurrent.openedAt) / 1000 : 0;
  }

  function closePlayer() {
    try { if (ytPlayer && ytPlayer.destroy) ytPlayer.destroy(); } catch (e) { /* ya cerrado */ }
    ytPlayer = null;
    $("#player-box").innerHTML = "";
    $("#player").hidden = true;
  }

  $("#player-close").onclick = closePlayer;
  $("#player-back").onclick = async () => {
    if (!ytCurrent) return closePlayer();
    const body = { videoId: ytCurrent.videoId, time: currentYtTime(), host: ytCurrent.host };
    closePlayer();
    try {
      await api("/api/yt/to-pc", { method: "POST", body: JSON.stringify(body) });
      toast("Sigue en el PC");
    } catch (e) { toast(e.message, true); }
  };

  // ------------------------------------------------------------ hosts
  async function refreshHosts() {
    try { HOSTS = await api("/api/hosts"); } catch (e) { return; }
    const box = $("#hosts");
    box.innerHTML = "";
    if (Object.keys(HOSTS).length < 2) { applyHostState(); return; }   // solo el PC: no hace falta
    for (const name of Object.keys(HOSTS)) {
      const st = HOSTS[name];
      const h = el("span", "host" + (st.online ? " on" : ""), esc(name));
      h.title = st.online ? `${st.ms} ms` : "sin conexión";
      box.appendChild(h);
    }
    applyHostState();
  }
  function applyHostState() {
    Array.prototype.forEach.call(document.querySelectorAll(".key"), (k) => {
      const st = HOSTS[k.dataset.host];
      k.classList.toggle("offline", !!st && !st.online);
    });
  }

  // ------------------------------------------------------------ widgets
  const fmtTok = (n) => n >= 1e9 ? (n / 1e9).toFixed(2) + "B" : n >= 1e6 ? (n / 1e6).toFixed(1) + "M"
    : n >= 1e3 ? (n / 1e3).toFixed(1) + "k" : String(n);
  const level = (p) => (p >= 90 ? "bad" : p >= 70 ? "warn" : "");
  function untilText(iso) {
    if (!iso) return "";
    const ms = new Date(iso) - Date.now();
    if (ms <= 0) return "Reiniciando…";
    const m = Math.round(ms / 60000), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
    if (d) return `Se reinicia en ${d} d ${h} h`;
    return `Se reinicia en ${h ? h + " h " : ""}${m % 60} min`;
  }
  function meter(label, pct, sub) {
    const p = Math.max(0, Math.min(100, pct == null ? 0 : pct));
    return `<div class="meter"><div class="meter-top"><span>${esc(label)}</span><b>${Math.round(p)}%</b></div>
      <div class="bar ${level(p)}"><i style="width:${p}%"></i></div>${sub ? `<div class="sub">${esc(sub)}</div>` : ""}</div>`;
  }
  const dataUrl = (src, host) => `/api/data/${src}` + (host ? `?host=${encodeURIComponent(host)}` : "");

  const head = (title, pill, grey) =>
    `<div class="w-head">${esc(title)}${pill ? ` <span class="pill${grey ? " grey" : ""}">${esc(pill)}</span>` : ""}</div>`;

  const WIDGETS = {
    clock: {
      every: 1000,
      async render(w, box) {
        const d = new Date();
        box.innerHTML = `${head("Hoy")}<div class="big">${d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}</div>
          <div class="sub">${cap(d.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" }))}</div>`;
      },
    },
    claude_plan: {
      every: 60000,
      wide: true,
      async render(w, box) {
        const d = await api(dataUrl("claude_plan", w.host));
        if (!d.ok) { box.innerHTML = `${head("✳ Plan Claude")}<div class="err">${esc(d.error)}</div>`; return; }
        const plan = d.plan ? cap(d.plan) : "";
        let bars = "";
        if (d.five_hour) bars += meter("Sesión · 5 h", d.five_hour.pct, untilText(d.five_hour.resets_at));
        if (d.seven_day) bars += meter("Semanal", d.seven_day.pct, untilText(d.seven_day.resets_at));
        if (d.seven_day_opus) bars += meter("Semanal Opus", d.seven_day_opus.pct);
        box.innerHTML = `${head("✳ Plan Claude", d.stale ? "sin actualizar" : plan, d.stale)}<div class="duo">${bars}</div>`;
      },
    },
    spotify: {
      every: 3000,
      wide: true,
      async render(w, box) {
        box.id = "sp-card";
        box.dataset.size = w.size || "";
        await refreshSpotify();
      },
    },
    claude_code: {
      every: 60000,
      async render(w, box) {
        const d = await api(dataUrl("claude_code", w.host));
        box.innerHTML = `${head("Claude Code hoy")}<div class="big">${fmtTok(d.total || 0)}</div>
          <div class="sub">tokens · ${d.messages || 0} respuestas</div>`;
      },
    },
    system: {
      every: 5000,
      async render(w, box) {
        const d = await api(dataUrl("system", w.host));
        box.innerHTML = `${head(w.title || w.host || "Sistema", d.temp ? `${d.temp} °C` : "", true)}
          <div class="duo">${meter("CPU", d.cpu)}${meter("RAM", d.ram)}</div>`;
      },
    },
  };

  const timers = [];
  function renderWidgets() {
    timers.forEach(clearInterval);
    timers.length = 0;
    const box = $("#widgets");
    box.innerHTML = "";
    const pg = DECK.deck.pages[page] || {};
    for (const w of pg.widgets || DECK.deck.widgets || []) {
      const def = WIDGETS[w.type];
      if (!def) continue;
      const card = el("div", "widget" + (def.wide && w.size !== "mini" ? " wide" : ""));
      box.appendChild(card);
      const tick = async () => {
        if (w.host && HOSTS[w.host] && !HOSTS[w.host].online) {
          card.innerHTML = `${head(w.title || w.type)}<div class="err">${esc(w.host)} sin conexión</div>`;
          return;
        }
        try { await def.render(w, card); }
        catch (e) { card.innerHTML = `${head(w.title || w.type)}<div class="err">${esc(e.message)}</div>`; }
      };
      tick();
      timers.push(setInterval(tick, w.every || def.every));
    }
  }

  // ------------------------------------------------------------ ajustes
  $("#btn-full").onclick = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
  };
  const bridge = () => window.DeckPadAndroid && typeof window.DeckPadAndroid.openSettings !== "undefined";
  $("#btn-settings").onclick = () => {
    if (bridge()) {
      try { window.DeckPadAndroid.openSettings(); return; } catch (e) { /* menú web de reserva */ }
    }
    $("#settings").hidden = false;
  };
  $("#set-close").onclick = () => { $("#settings").hidden = true; };
  $("#set-reload").onclick = () => { location.reload(true); };
  $("#set-pin").onclick = () => {
    $("#settings").hidden = true;
    localStorage.removeItem("deckpad_token");
    TOKEN = "";
    showLogin();
  };
  // Diagnóstico: el PC registra qué navegador usa la tableta y si detecta la app
  function reportClient() {
    try {
      api("/api/client-info", { method: "POST", body: JSON.stringify({
        ua: navigator.userAgent, bridge: typeof window.DeckPadAndroid,
        bridge_ok: !!bridge(), w: window.innerWidth, h: window.innerHeight }) }).catch(() => {});
    } catch (e) { /* sin importancia */ }
  }
  if (window.DeckPadAndroid) $("#btn-full").hidden = true;
  // En Android pero fuera de la app (Chrome normal: sin «; wv)» en el user-agent) -> avisar
  if (/Android/.test(navigator.userAgent) && !/; wv\)/.test(navigator.userAgent) && !bridge()) {
    $("#inchrome").hidden = false;
  }

  // ------------------------------------------------------------ arranque
  async function boot() {
    if (!TOKEN) return showLogin();
    try {
      DECK = await api("/api/deck");
    } catch (e) {
      toast(e.message, true);
      return;
    }
    document.title = DECK.deck.title || "DeckPad";
    await refreshHosts();
    renderTabs();
    renderGrid();
    renderWidgets();
    window.__deckpadBooted = true;
    reportClient();
  }
  setInterval(refreshHosts, 10000);
  // recarga la config si vuelves a la app (p.ej. tras editar config.json)
  document.addEventListener("visibilitychange", () => { if (!document.hidden && TOKEN) boot(); });
  boot();
})();
