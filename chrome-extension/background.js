// Reenvía al agente DeckPad (en este mismo PC) el estado del vídeo de cada pestaña de YouTube
// y devuelve a la pestaña las órdenes pendientes (pausar, saltar a un segundo y reproducir).
const AGENT = "http://127.0.0.1:8765";

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.type !== "yt-state") return;
  const tab = sender.tab ? String(sender.tab.id) : "0";
  fetch(AGENT + "/api/yt/ext", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tab, state: msg.state }),
  })
    .then((r) => r.json())
    .then((j) => sendResponse(j))
    .catch(() => sendResponse({ cmds: [] }));   // agente apagado: no pasa nada
  return true; // respuesta asíncrona
});
