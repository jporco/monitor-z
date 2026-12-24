(() => {
  const board = document.getElementById('external-hds');
  const notice = document.getElementById('external-hds-status');
  if (!board || !notice) return;
  const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const legend = 'Retirada na janela · linha amarela: sai com backup confirmado · card amarelo sem linha: sai sem confirmação de backup · vermelho: HD desconectado · cinza: sem dados ou fora da janela';
  const states = new Set(['up', 'down', 'check', 'unknown']);
  let rows = [];
  let timer;
  let pending = false;
  let available = false;
  let lastHtml = null;
  function render() {
    clearTimeout(timer);
    const now = performance.now();
    let nextExpiry = Infinity;
    const html = rows.map(x => {
      const overdue = available && x.completeDeadline;
      const ready = available && !overdue && x.readyUntil > now;
      if (ready) nextExpiry = Math.min(nextExpiry, x.readyUntil);
      const base = !available ? 'unknown' : x.status === 'up' && !ready ? 'check' : x.status;
      const reason = !available ? 'Sem conexão com a fonte de dados' :
        ready ? x.reason + ' · Retirada na janela com backup confirmado.' :
        (base === 'check' ? x.reason + ' · Retirada na janela sem confirmação de backup.' : x.reason);
      const css = base + (ready ? ' eject-ready' : '') + (overdue ? ' hd-complete-deadline' : '');
      const displayName = window.MonLabel(x.name);
      return `<span class="tile ${css}" data-hd="${esc(x.name)}" tabindex="0" title="${esc(reason)}" aria-label="${esc(displayName + ': ' + reason)}">${esc(displayName)}</span>`;
    }).join('');
    if (html !== lastHtml) { board.innerHTML = html; lastHtml = html; }
    notice.textContent = !available ? 'Dados indisponíveis · retirada na janela sem confirmação de backup' : legend;
    if (nextExpiry < Infinity) timer = setTimeout(render, nextExpiry - now + 1);
  }
  async function update() {
    if (pending) return;
    pending = true;
    const sentAt = performance.now();
    try {
      const response = await fetch('api.php?action=hds', { cache: 'no-store', signal: AbortSignal.timeout(12000) });
      const data = await response.json();
      if (!response.ok || !data.ok || !Array.isArray(data.hds)) throw new Error('unavailable');
      const server = Number.isSafeInteger(data.ts) ? data.ts : 0;
      rows = data.hds.filter(x => x && typeof x.name === 'string').map(x => {
        const status = x.expected_absent === true ? 'unknown' : states.has(x.status) ? x.status : 'unknown';
        const checked = x.eject_checked_at;
        const until = x.eject_ready_until;
        // Agenda não equivale à confirmação de cópia e desmontagem.
        const fresh = status === 'up' && x.eject_ready === true && server > 0 &&
          Number.isSafeInteger(checked) && Number.isSafeInteger(until) &&
          checked <= server && server - checked < 60 && until > server && until - checked <= 60;
        return {name:x.name, status, completeDeadline:x.complete_deadline === true, reason:String(x.reason ?? ''), readyUntil:fresh ? sentAt + (until-server) * 1000 : 0};
      });
      available = true;
    } catch {
      available = false;
    } finally {
      pending = false;
      render();
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { render(); update(); }
  });
  document.addEventListener("monitor-hd-schedule-saved", update);
  update();
  setInterval(update, 20000);
})();
