(() => {
  const $ = (id) => document.getElementById(id);

  const ICO = {
    sun: '<path d="M12 5.2V2.8M12 21.2v-2.4M5.2 12H2.8M21.2 12h-2.4M6.4 6.4 4.7 4.7M19.3 19.3l-1.7-1.7M6.4 17.6l-1.7 1.7M19.3 4.7l-1.7 1.7M12 16.2a4.2 4.2 0 1 0 0-8.4 4.2 4.2 0 0 0 0 8.4Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
    cloud: '<path d="M7.5 18a4.5 4.5 0 0 1-.4-9 6 6 0 0 1 11.4 1.6A3.8 3.8 0 0 1 17.5 18Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
    fog: '<path d="M4 10h16M5 14h14M6 18h12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
    rain: '<path d="M7.5 15a4.5 4.5 0 0 1-.4-9 6 6 0 0 1 11.4 1.6A3.8 3.8 0 0 1 17.5 15Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M9 18v2M12 17v3M15 18v2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
    snow: '<path d="M7.5 15a4.5 4.5 0 0 1-.4-9 6 6 0 0 1 11.4 1.6A3.8 3.8 0 0 1 17.5 15Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M9 18.5h.01M12 17.5h.01M15 18.5h.01" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
    storm: '<path d="M7.5 14a4.5 4.5 0 0 1-.4-9 6 6 0 0 1 11.4 1.6A3.8 3.8 0 0 1 17.5 14Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="m11 14 2 3h-2l2 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
  };

  function fmtRate(n) {
    return Number(n).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  async function loadWeather() {
    const el = $("wx");
    const temp = $("wx-temp");
    const icoEl = $("wx-ico");
    if (!el || !temp || !icoEl) return;
    try {
      const r = await fetch("api.php?action=weather", { cache: "no-store", signal: AbortSignal.timeout(10000) });
      const j = await r.json();
      if (!j.ok) throw new Error("wx");
      const path = ICO[j.icon] || ICO.cloud;
      icoEl.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
      setText(temp, j.temp + "°");
      const tip = [j.place, j.label, j.tmin != null && j.tmax != null ? j.tmin + "°/" + j.tmax + "°" : ""]
        .filter(Boolean).join(" · ");
      el.title = tip;
    } catch {
      setText(temp, "—°");
      el.title = "tempo: fail";
    }
  }

  async function loadDollar() {
    try {
      const r = await fetch("api.php?action=dollar", { cache: "no-store", signal: AbortSignal.timeout(10000) });
      const j = await r.json();
      if (!j.ok || !Number.isFinite(Number(j.bid))) throw new Error("fx");
      setText($("fx-value"), "R$ " + fmtRate(j.bid));
    } catch { setText($("fx-value"), "—"); }
  }
  // Only animate real changes; frequent polling leaves stable text untouched.
  const pendingText = new WeakMap();
  function setText(el, value) {
    value = String(value || "...");
    if (el.dataset.target === value) return;
    el.dataset.target = value;
    clearTimeout(pendingText.get(el));
    el.classList.add("changing");
    pendingText.set(el, setTimeout(() => {
      el.textContent = value;
      el.classList.remove("changing");
    }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 220));
  }
  const TRACK_GRACE = 30000;
  let karaokeSample = null, bobDelay = 0, delayMeasured = false;
  function updateKaraoke(j, now) {
    const k=j.karaoke, key=k?.track?.key;
    if (j.playing !== true || !key) { karaokeSample=null; return; }
    const previous=karaokeSample;
    const same=previous?.key===key && previous.station===j.title;
    const x=same?previous:{key,station:j.title,track:k.track,lastSeen:now};
    const clock = Number.isFinite(k.position_ms) ? k.position_ms :
      (j.track_position_reliable === true && Number.isFinite(j.track_position_ms) &&
       Number.isFinite(j.track_position_age_ms) && j.track_position_age_ms>=0 && j.track_position_age_ms<=4000 ?
       j.track_position_ms+j.track_position_age_ms : NaN);
    const bob=j.track_position_source==="radio_bob_airtime";
    const duration=j.track_duration_ms;
    if (!same && bob && previous?.station===j.title && previous.bob && Number.isFinite(previous.durationMs) &&
        Number.isFinite(clock) && clock>=0 && clock<=30000 && now-previous.lastSeen<=12000) {
      const airtimeEnd=previous.rawStart+previous.durationMs;
      const airtimeStart=now-clock;
      if (Math.abs(airtimeStart-airtimeEnd)<=20000) {
        const observed=Math.max(0, Math.min(25000, (previous.lastSeen+now)/2-airtimeStart));
        bobDelay=delayMeasured? bobDelay*0.65+observed*0.35 : observed;
        delayMeasured=true;
      }
    }
    x.lastSeen=now;
    if (Array.isArray(k.lines) && k.lines.length) x.lines=k.lines;
    if (Number.isFinite(duration) && duration>0) x.durationMs=duration;
    if (Number.isFinite(clock) && clock>=0) {
      const rawStart=now-clock;
      const nextStart=rawStart+(bob?bobDelay:0);
      // Do not rewind on small timestamp jitter from independently polled sources.
      if (!Number.isFinite(x.start) || Math.abs(x.start-nextStart)>1500) x.start=nextStart;
      x.bob=bob; x.lastClock=now;
      x.rawStart=rawStart;
    }
    karaokeSample=x;
    if (!x.lines && Number.isFinite(x.durationMs)) null;
  }
  function renderKaraoke() {
    const pane=$("radio-karaoke"), line=$("radio-karaoke-line");
    if (!pane || !line) return;
    const x=karaokeSample, now=performance.now();
    let text="", fromOnline=false;
    if (x && now-x.lastSeen<=TRACK_GRACE && (Number.isFinite(x.durationMs) || now-x.lastClock<=60000) && Number.isFinite(x.start)) {
      const online=x.lines?null:null;
      const lines=x.lines || online?.lines;
      const position=now-x.start;
      if (lines?.length && position>=0 && (x.durationMs==null || position<x.durationMs)) {
        let low=0,high=lines.length;
        while(low<high) {
          const mid=(low+high)>>>1;
          if(lines[mid].at_ms<=position) low=mid+1; else high=mid;
        }
        text=(low && lines[low-1].text)||"";
        fromOnline=Boolean(online);
      }
    }
    if (line.textContent!==text) line.textContent=text;
    if (pane.hidden !== !text) pane.hidden=!text;
    if (fromOnline && text) { if(line.title !== "Fonte das letras: LRCLIB") line.title="Fonte das letras: LRCLIB"; }
    else if (line.hasAttribute("title")) line.removeAttribute("title");
  }
  let lastRadioSuccess = 0;
  async function loadRadio() {
    let failed=false;
    try {
      const r = await fetch("api.php?action=radio", { cache: "no-store", signal: AbortSignal.timeout(8000) });
      const j = await r.json();
      if (!j.ok) throw new Error("radio");
      lastRadioSuccess = Date.now();
      updateKaraoke(j, performance.now());
      renderKaraoke();
      $("radio-info").title = "Informações complementares";
      const title = j.title && !/^(sem reprodução|faixa sem título)$/i.test(j.title) ? j.title : "";
      setText($("radio-title"), title ? (j.source ? j.source + " · " : "") + title : "...");
      setText($("radio-detail"), j.detail || "...");
      setText($("radio-volume"), j.muted ? "MUDO" : (j.volume == null ? "..." : "Vol. " + j.volume + "%"));
    } catch {
      failed=true;
      renderKaraoke();
      if (lastRadioSuccess && Date.now() - lastRadioSuccess < 60000) {
        $("radio-info").title = "Atualização temporariamente indisponível";
        const volume = $("radio-volume");
        const current = volume.dataset.target || volume.textContent;
        if (!current.endsWith(" · ...")) setText(volume, current + " · ...");
        return;
      }
      $("radio-info").title = "Informações da rádio indisponíveis";
      setText($("radio-title"), "...");
      setText($("radio-detail"), "...");
      setText($("radio-volume"), "...");
    } finally {
      setTimeout(loadRadio, failed ? 1800 : 3800);
    }
  }
  function bind() {
    loadWeather(); loadDollar(); loadRadio();
    setInterval(loadWeather, 900000); setInterval(loadDollar, 900000);
    setInterval(renderKaraoke, 180);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bind);
  } else {
    bind();
  }
})();
