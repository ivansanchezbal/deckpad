// Se ejecuta en las páginas de YouTube: cada segundo informa del vídeo y del segundo actual.
(function () {
  function videoId() {
    const u = new URL(location.href);
    if (u.pathname === "/watch") return u.searchParams.get("v");
    const m = u.pathname.match(/^\/(shorts|live)\/([\w-]{6,})/);
    return m ? m[2] : null;
  }

  function player() {
    return document.querySelector("video.html5-main-video") || document.querySelector("video");
  }

  function run(cmd) {
    const v = player();
    if (!v) return;
    if (cmd.action === "pause") v.pause();
    if (cmd.action === "seek") {
      v.currentTime = cmd.time;
      if (cmd.play) v.play().catch(() => {});
    }
  }

  function tick() {
    const id = videoId();
    const v = player();
    const state = id && v
      ? { videoId: id, time: v.currentTime, paused: v.paused, title: document.title.replace(/ - YouTube$/, "") }
      : { videoId: null };
    try {
      chrome.runtime.sendMessage({ type: "yt-state", state }, (resp) => {
        if (chrome.runtime.lastError || !resp) return;
        (resp.cmds || []).forEach(run);
      });
    } catch (e) {
      // la extensión se ha recargado: esta pestaña dejará de informar hasta recargarla
    }
  }

  setInterval(tick, 1000);
})();
