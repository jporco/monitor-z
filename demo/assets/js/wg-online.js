"use strict";

(() => {
  const card = document.querySelector("#wg-online");
  const list = document.querySelector("#wg-online-names");
  const compact = document.querySelector("#wg-online-compact");
  const compactNames = document.querySelector("#wg-online-compact-names");
  if (!card || !list || !compact || !compactNames) return;
  let loading = false;
  function hide() {
    card.hidden = compact.hidden = true;
    list.replaceChildren();
    compactNames.replaceChildren();
    compact.removeAttribute("title");
  }
  async function refresh() {
    if (loading || document.hidden) return;
    loading = true;
    try {
      const res = await fetch("wg-online.php", {
        cache: "no-store",
        credentials: "omit",
        signal: AbortSignal.timeout(4000)
      });
      if (!res.ok) throw new Error("monitor unavailable");
      const data = await res.json();
      const peers = Array.isArray(data.active) ? data.active.filter(x => typeof x === "string" && x) : [];
      if (!peers.length) {
        hide();
        return;
      }
      const shown = peers.join(" · ");
      const useCompact = peers.length <= 2;
      const names = useCompact ? compactNames : list;
      const value = useCompact ? "WG - " + shown : shown;
      if (names.textContent !== value) names.textContent = value;
      if (useCompact) compact.title = value;
      else compact.removeAttribute("title");
      compact.hidden = !useCompact;
      card.hidden = useCompact;
    } catch {
      hide();
    } finally {
      loading = false;
    }
  }
  setInterval(refresh, 15000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
  refresh();
})();
