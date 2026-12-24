(() => {
  const $ = (id) => document.getElementById(id);
  let data = null;
  let fetchedAt = 0;
  // Preserve unchanged DOM and its measured layout across telemetry polls.
  const htmlCache = new WeakMap();
  let markupVersion = 0;
  function writeHtml(el, html) {
    if (htmlCache.get(el) === html) return;
    el.innerHTML = html;
    htmlCache.set(el, html);
    markupVersion++;
  }

  function tick() {
    $("clock").textContent = new Date().toLocaleTimeString("pt-BR", { hour12: false });
    if (fetchedAt) {
      const s = Math.round((Date.now() - fetchedAt) / 1000);
      $("age").textContent = s < 5 ? "agora" : s + "s";
    }
  }

  const label = window.MonLabel;

  function match(qval, ...parts) {
    if (!qval) return true;
    const n = qval.toLowerCase();
    return parts.some((p) => (String(p || "").toLowerCase().includes(n) || label(p).toLowerCase().includes(n)));
  }

  function esc(s) {
    return label(s).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  function tileHtml(x) {
    const n = x.clients == null ? "" : " | " + esc(String(x.clients));
    const tip = esc(x.name + " · " + (x.reason || x.status) + (x.clients == null ? "" : " · " + x.clients + " clientes"));
    return `<div class="tile ${x.status}" title="${tip}">${esc(x.displayName ?? x.name)}${n}</div>`;
  }

  function countLab(list) {
    const down = list.filter((x) => x.status === "down").length;
    const chk = list.filter((x) => x.status === "check").length;
    let lab = String(list.length);
    if (down || chk) {
      lab = (down ? down + " down" : "") + (down && chk ? " / " : "") + (chk ? chk + " check" : "") + " / " + list.length;
    }
    return lab;
  }

  function omadaClient(site) {
    return String(site || "")
      .replace(/\s*-\s*APs\s*Omada$/i, "")
      .replace(/\s*-\s*Omada$/i, "")
      .replace(/\s*-\s*OMADA$/i, "")
      .trim() || "Omada";
  }

  function tiles(el, items, nId) {
    const qval = $("q").value.trim();
    const rank = { down: 0, check: 1, unknown: 2, up: 3 };
    const list = items.filter((x) => match(qval, x.name, x.full, x.site, x.reason))
      .sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9));
    $(nId).textContent = countLab(list);
    const display = list;
    writeHtml(el, display.map(tileHtml).join("") || `<div class="empty">nenhum</div>`);
  }

  function omadaCards(el, items, nId) {
    const qval = $("q").value.trim();
    const rank = { down: 0, check: 1, unknown: 2, up: 3 };
    const list = items.filter((x) => match(qval, x.name, x.full, x.site, x.reason));
    $(nId).textContent = countLab(list);
    const groups = {};
    list.forEach((x) => {
      const k = omadaClient(x.site);
      (groups[k] || (groups[k] = [])).push(x);
    });
    const groupRank = (rows) => {
      let best = 9;
      let downs = 0;
      rows.forEach((x) => {
        const r = rank[x.status] ?? 9;
        if (r < best) best = r;
        if (x.status === "down") downs++;
      });
      return [best, -downs];
    };
    const names = Object.keys(groups).sort((a, b) => {
      const [ra, da] = groupRank(groups[a]);
      const [rb, db] = groupRank(groups[b]);
      return ra - rb || da - db;
    });
    writeHtml(el, names.length
      ? names.map((name) => {
        const rows = groups[name].slice().sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9));
        return `<section class="omada-group"><h3 class="office">${esc(name)}</h3>
          <div class="tiles omada-tiles">${rows.map(tileHtml).join("")}</div></section>`;
      }).join("")
      : `<div class="empty">nenhum</div>`);
  }

  function diskOfficeName(name) {
    return name;
  }

  function diskStacks(rows, count = 3) {
    const groups = [];
    const byOffice = new Map();
    for (const disk of rows) {
      const name = disk.office || "";
      if (!byOffice.has(name)) {
        const group = { name, disks: [] };
        byOffice.set(name, group);
        groups.push(group);
      }
      byOffice.get(name).disks.push(disk);
    }

    const columns = Array.from({length:count},()=>[]);
    const heights = columns.map(()=>0);
    const preferred = /^(?:Unidade Alfa|Unidade Beta)$/i;
    const add = (index, group) => {
      columns[index].push(group);
      heights[index] += 1 + group.disks.length + new Set(group.disks.map(d=>d.disk_section).filter(Boolean)).size;
    };
    const fixed = groups.filter(g=>preferred.test(g.name));
    fixed.sort((a,b)=>(parseInt(a.name,10)||4)-(parseInt(b.name,10)||4));
    for (const group of fixed) add(0,group);
    const rest=groups.filter(g=>!preferred.test(g.name)).sort((a,b)=>b.disks.length-a.disks.length);
    for (const group of rest) {
      const col = heights.indexOf(Math.min(...heights));
      add(col,group);
    }
    for (const col of columns) {
      const start = col === columns[0] ? fixed.length : 0;
      const sorted=col.slice(start).sort((a,b)=>a.name.localeCompare(b.name,"pt-BR"));
      col.splice(start,col.length-start,...sorted);
    }
    return columns.filter(column=>column.length);
  }

  function diskSampleLabel(ts) {
    return new Intl.DateTimeFormat("pt-BR", { timeZone:"America/Sao_Paulo", day:"2-digit", month:"2-digit", hour:"2-digit", minute:"2-digit" }).format(new Date(ts * 1000));
  }

  function diskSize(bytes) {
    const n = Number(bytes);
    if (!Number.isFinite(n)) return "";
    const unit = n >= 1024 ** 4 ? 4 : 3;
    return (n / 1024 ** unit).toLocaleString("pt-BR", { maximumFractionDigits:1 }) + (unit === 4 ? " TiB" : " GiB");
  }

  function diskCard(d, repeatedHost = false) {
    if (d.health_label) {
      const health = d.level === "crit" ? "crit" : "";
      return `<div class="disk ${health}" title="${esc(d.full)} · ${esc(d.host)} · ${esc(diskSize(d.capacity_bytes))} · ${esc(d.health_label)}"><div class="meta"><span class="host">${esc(d.host)}</span><span class="fs">${esc(diskSize(d.capacity_bytes))}</span><span class="pct">${esc(d.health_label)}</span></div></div>`;
    }
    const value = typeof d.pct === "number" || (typeof d.pct === "string" && /^\d+(?:\.\d+)?$/.test(d.pct)) ? Number(d.pct) : NaN;
    const unknown = d.nodata || d.sample_kind === "manual" || !Number.isFinite(value);
    const manual = d.sample_kind === "manual" && Number(d.sample_ts) > 0;
    const cls = unknown ? "nodata" : (["warn", "crit"].includes(d.level) ? d.level : "");
    const pct = unknown ? "—" : value + "%";
    const width = unknown ? 0 : Math.max(0, Math.min(100, value));
    const silos = /probaj[eé].*silos/i.test(d.full || "");
    const mount = d.fs && (d.fs !== d.host || silos || repeatedHost) ? `<span class="fs" title="${esc(d.fs)}">${esc(d.fs)}</span>` : "";
    const observed = d.sample_kind === "zabbix" && Number(d.sample_ts) > 0;
    const detail = manual ? " · Sem coleta automática no Zabbix" : observed ? ` · ${diskSize(d.free_bytes)} livres de ${diskSize(d.total_bytes)} · ${manual ? "leitura manual" : "Zabbix"} ${diskSampleLabel(d.sample_ts)}` : "";
    return `<div class="disk ${cls}${manual ? " disk-manual" : ""}" title="${esc(d.full || d.host)} · ${esc(d.fs || "")} · ${pct}${esc(detail)}">
      <div class="meta"><span class="host">${repeatedHost ? "" : esc(silos ? "Serv. Silos" : d.host)}</span>${mount}<span class="pct">${pct}</span></div>
      <div class="bar" aria-hidden="true"><i style="width:${width}%"></i></div></div>`;
  }

  function diskGroupBody(rows) {
    const bySection = new Map();
    for (const disk of rows) { const key = disk.disk_section || ""; if (!bySection.has(key)) bySection.set(key,[]); bySection.get(key).push(disk); }
    let lastSection = "", lastMachine = "";
    return [...bySection.values()].flat().map(d => {
      const section = (d.disk_section || "").replace(/^M[aá]quinas? virtua(?:is|l)(?:\s*[·–—-]\s*)?/iu, text => text.trim().match(/[·–—-]$/u) ? "VM - " : "VM");
      const heading = section && section !== lastSection
        ? `<h4 class="disk-section-title">${esc(section)}</h4>` : "";
      const machine = JSON.stringify([section,d.full || d.host,d.host]);
      const repeats = !heading && machine === lastMachine && d.fs && d.fs !== d.host;
      lastSection = section;
      lastMachine = machine;
      return heading + diskCard(d,repeats);
    }).join("");
  }

  const eventDate = new Intl.DateTimeFormat("pt-BR", {timeZone:"America/Sao_Paulo", day:"2-digit", month:"2-digit"});
  const dayKey = new Intl.DateTimeFormat("en-CA", {timeZone:"America/Sao_Paulo", year:"numeric", month:"2-digit", day:"2-digit"});
  function eventDay(date, now) {
    const parts = Object.fromEntries(dayKey.formatToParts(now).map(({type,value})=>[type,value]));
    const today = dayKey.format(now);
    const yesterday = dayKey.format(new Date(Date.UTC(+parts.year,+parts.month-1,+parts.day-1,12)));
    const key = dayKey.format(date);
    return key === today ? "today" : key === yesterday ? "yesterday" : key < yesterday ? "older" : "future";
  }
  const eventTime = new Intl.DateTimeFormat("pt-BR", {timeZone:"America/Sao_Paulo", hour:"2-digit", minute:"2-digit", hourCycle:"h23"});
  function eventText(p) {
    const name = String(p.name || "").trim();
    let detail = String(p.opdata || "").trim();
    let text = name;
    if (/^Sucesso no backup:/i.test(name)) return "Backup verificado";
    if (/^Windows: descrição do SO alterada$/i.test(name) || /Proxmox: acesso SSH\/Web \(login OK\)/i.test(name)) return "";
    if (/^Windows: "GoogleUpdater/i.test(name)) return "";
    if (/^ICMP: perda alta de pacotes$/i.test(name)) {
      const n = detail.match(/Loss:\s*([\d.]+)\s*%/i);
      return n ? "Perda de pacotes: " + Math.round(+n[1]) + "%" : "Perda alta de pacotes";
    }
    if (/High swap space usage/i.test(name)) {
      const n = detail.match(/Free:\s*([\d.]+)\s*%/i);
      return n ? "Pouca memória swap livre: " + Math.round(+n[1]) + "%" : "Pouca memória swap livre";
    }
    if (/^Agente Zabbix sem dados/i.test(name)) return "Sem dados do agente Zabbix";
    if (/^Backup diario$/i.test(name)) text = "Alerta de backup diário";
    if (/^Backup completo$/i.test(name)) text = "Alerta de backup completo";
    if (/^Linux: Interface .*velocidade reduzida/i.test(name)) {
      text = name.replace(/^Linux: Interface (.*?): Ethernet com velocidade reduzida/i, "Velocidade reduzida em $1");
      detail = detail.replace(/^Current reported speed:\s*/i, "");
    }
    detail = detail.replace(/^Current value:\s*/i, "");
    if (/^(?:\*UNKNOWN\*|[-–—]+)$/i.test(detail) || detail === name ||
        /^(?:Deu Algo errado!|\d{4}-\d\d-\d\d [\d:]+\s*\.{3})$/i.test(detail)) detail = "";
    return detail ? text + " · " + detail : text;
  }

  function renderTimeline(q) {
    const target = $("prob"), panel = target.parentElement;
    const now = new Date();
    const connectivity = data.connectivity || [];
    const activeProblems = new Set(data.problems || []);
    const rows = [...activeProblems, ...(data.recoveries || []), ...connectivity].flatMap(p => {
      if (connectivity.length && p.synthetic && /^(?:Firewall|AP) offline$/i.test(p.name || "")) return [];
      const text = eventText(p);
      return text && match(q, p.host, p.name, p.opdata, text) ? [{p,text}] : [];
    }).sort((a,b) => (Number(!a.p.clock || !!a.p.clock_estimated) - Number(!b.p.clock || !!b.p.clock_estimated))
      || ((b.p.clock || 0) - (a.p.clock || 0)));
    writeHtml(target, rows.length ? rows.map(({p,text}) => {
      const ok = p.recovered || p.ok || p.severity === 0 || /^Backup verificado$/i.test(text);
      const tone = ok ? "good" : p.severity >= 4 ? "critical" : p.severity >= 2 ? "warning" : "info";
      const date = p.clock && !p.clock_estimated ? new Date(p.clock * 1000) : null;
      const stamp = date ? `<time datetime="${date.toISOString()}" class="event-day" data-day="${eventDay(date,now)}" title="${p.observed ? "Detecção pelo monitor" : "Horário do Zabbix"}">${p.observed ? "~" : ""}${eventDate.format(date)} ${eventTime.format(date)}</time>` : `<span class="event-day event-time-unknown">Sem horário</span>`;
      return `<li class="event-entry" data-active="${activeProblems.has(p) ? "1" : "0"}" data-tone="${tone}"><span class="event-content">${stamp} <strong>${esc(p.host || "Monitor")}</strong><span class="event-description">${p.recovered ? '<b class="event-resolved">Resolvido</b> ' : ""}${esc(text)}</span></span></li>`;
    }).join("") : '<li class="empty">Nenhum evento pra mostrar</li>');
    panel.scrollTop = 0;
  }

  function fitTimeline() {
    const list = $("prob"), panel = list.parentElement;
    const rows = [...list.querySelectorAll(".event-entry")];
    if (!panel.clientHeight || !panel.clientWidth) return;
    // A single newest-first timeline, read left-to-right then next row.
    const put=n=>rows.forEach((row,i)=>{row.hidden=i>=n;});
    let low=0, high=rows.length;
    while(low<high) {
      const mid=Math.ceil((low+high)/2);
      put(mid);
      if (list.getBoundingClientRect().height <= panel.clientHeight+1) low=mid;
      else high=mid-1;
    }
    put(low);
    const active=rows.filter(row=>row.dataset.active==="1").length;
    $("n-prob").textContent=low+" de "+rows.length+" eventos · "+active+" ativos";
  }

  function render() {
    if (!data) return;
    const version = markupVersion;
    const scrollAreas = [...document.querySelectorAll(".table-wrap, .dev-row > .panel > .tiles, .omada-list, .bk-list, .disks")];
    const scrollPositions = scrollAreas.map(el => el.scrollTop);
    const qval = $("q").value.trim();
    renderTimeline(qval);
    tiles($("fw"), data.firewalls, "n-fw");
    tiles($("aps"), data.aps, "n-ap");
    const legacy = data.legacy;
    const legacyDevices = Array.isArray(legacy?.devices) ? legacy.devices : [];
    writeHtml($("legacy-devices"), legacyDevices
      .filter(x => match(qval, x.name, x.reason, "UniFi"))
      .map(x => tileHtml({...x, status: ["up", "down", "unknown"].includes(x.status) ? x.status : "unknown"})).join(""));
    if (legacy?.ok && Array.isArray(legacy.aps) && (Date.now()/1000 - legacy.ts) <= 360 && legacy.ts <= Date.now()/1000 + 20) {
      tiles($("legacy-aps"), legacy.aps, "n-legacy");
    } else {
      $("n-legacy").textContent = "sem dados";
      writeHtml($("legacy-aps"), '<div class="empty">Coleta UniFi indisponível</div>');
    }
    omadaCards($("omada"), data.omada, "n-om");
    const florAps = Array.isArray(data.standalone_aps) ? data.standalone_aps : [];
    tiles($("flor-aps"), florAps.map(x => {
      if (data.stale || (x.last != null && Date.now() / 1000 - x.last > 180)) {
        return { ...x, status: "unknown", reason: x.full + " · Sem leitura ARP atual" };
      }
      return x;
    }), "n-flor-ap");
    const bkAlpha = (a, b) => {
      const h = String(a.host || "").localeCompare(String(b.host || ""), "pt-BR", { sensitivity: "base" });
      if (h !== 0) return h;
      return String(a.name || "").localeCompare(String(b.name || ""), "pt-BR", { sensitivity: "base" });
    };
    const backupClient = item => {
      const raw = String(item.host || "");
      const normalized = raw.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
      const id = String(item.hostid ?? "");
      // Use the host that produced the result, not the backup type or client heading.
      const hostLabel = label(raw);
      // The host id remains part of the job identity even if two hosts share a client heading.
      const client = hostLabel.split(/\s+[-·]\s+(?:Serv\.|Servidor)\s+/iu)[0];
      const part = client === hostLabel ? "" : /secund/.test(normalized) ? "S" : /princip/.test(normalized) ? "P" : hostLabel.slice(client.length).replace(/^\s+[-·]\s+/,"");
      return {key:client.toLowerCase() || String(item.hostid || item.eventid),name:client || hostLabel,part};
    };
    const bks = (data.backups || []).filter((p) => match(qval, backupClient(p).name, p.host, p.name, p.opdata, p.display?.type, p.display?.source, p.display?.destination, p.display?.detail))
      .slice().sort(bkAlpha);
    const statusLabels = {ok:"Concluído", fail:"Falhou", partial:"Parcial", running:"Em andamento", unknown:"Sem confirmação", observed:"Arquivo localizado", deduced:"Concluído (deduzido)"};
    const success = p => p.display ? p.display.status === "ok" : p.ok === true;
    const uniqueBackups = new Map();
    for (const item of bks) {
      const d = item.display || {};
      const key = JSON.stringify([String(item.hostid || item.host || item.eventid), item.job || d.type || item.name || item.eventid, d.source || "", d.destination || ""]);
      const old = uniqueBackups.get(key);
      const rank = status => ({ok:4,fail:3,partial:2,running:1,observed:0,deduced:0,unknown:-1}[status] ?? -1);
      if (!old || (d.clock || item.clock || 0) > (old.display?.clock || old.clock || 0)
        || (d.clock || item.clock || 0) === (old.display?.clock || old.clock || 0) && rank(d.status) > rank(old.display?.status)) uniqueBackups.set(key,item);
    }
    const byClient = items => {
      const groups = new Map();
      for (const item of items) {
        const key=backupClient(item).key;
        if (!groups.has(key)) groups.set(key,[]);
        groups.get(key).push(item);
      }
      return [...groups.values()].flat();
    };
    const good = byClient([...uniqueBackups.values()].filter(success));
    const inferred=p=>p.display?.status==="deduced" && p.display?.evidence==="stable_inventory" && Number.isSafeInteger(p.display?.clock) && p.display.clock>0;
    // Historical successes are separate from current-cycle failures and awaiting jobs.
    const completedKey = p => {
      const d=p.display||{};
      const dest=["Pasta local Nuvem","Interno · Nuvem"].includes(d.destination) ? "Nuvem" : d.destination||"";
      const type=d.type && d.type!=="Tipo não identificado" ? d.type : p.job||d.type||"";
      return JSON.stringify([String(p.hostid||""),type,dest,d.source||""]);
    };
    const completed = new Map();
    const dayKey = new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"});
    const today = dayKey.format(new Date());
    for(const p of [...(data.backup_successes||[]),...good]){
      if(!success(p)||!Number.isSafeInteger(p.display?.clock)||p.display.clock<=0) continue;
      if(!match(qval, backupClient(p).name, p.host, p.name, p.opdata, p.display?.type, p.display?.source, p.display?.destination, p.display?.detail)) continue;
      const k=completedKey(p),old=completed.get(k);
      if(!old||p.display.clock>old.display.clock)completed.set(k,p);
    }
    const displayCompleted=new Map(completed);
    for(const p of [...(data.backup_deductions||[]),...[...uniqueBackups.values()].filter(inferred)]){
      if(!inferred(p)||!match(qval,backupClient(p).name,p.host,p.name,p.opdata,p.display?.type,p.display?.source,p.display?.destination,p.display?.detail))continue;
      const k=completedKey(p),old=displayCompleted.get(k);
      // Exact log confirmations win ties. Deductions remain distinct and cannot resolve failures.
      if(!old||p.display.clock>old.display.clock)displayCompleted.set(k,p);
    }
    const sortedSuccess=[...displayCompleted.values()].sort(bkAlpha);
    const completedToday=byClient(sortedSuccess.filter(p=>dayKey.format(new Date(p.display.clock*1000))===today));
    const completedPrevious=byClient(sortedSuccess.filter(p=>dayKey.format(new Date(p.display.clock*1000))!==today));
    const failure = p => p.display?.status === "fail" || (p.display?.status === "partial" && p.display?.clock>0);
    const failureMap=new Map();
    for(const p of [...(data.backup_failures||[]),...[...uniqueBackups.values()].filter(failure)]){
      if(!failure(p)||!match(qval, backupClient(p).name,p.host,p.name,p.opdata,p.display?.type,p.display?.source,p.display?.destination,p.display?.detail))continue;
      const k=completedKey(p),old=failureMap.get(k),at=p.display?.clock||0;
      const solved=completed.get(k);
      if(at>0 && solved && solved.display.clock>at)continue;
      if(!old||at>(old.display?.clock||0))failureMap.set(k,p);
    }
    const failed=byClient([...failureMap.values()].sort(bkAlpha));
    const failuresToday=byClient(failed.filter(p=>p.display?.clock>0 && dayKey.format(new Date(p.display.clock*1000))===today));
    const failuresPrevious=byClient(failed.filter(p=>!(p.display?.clock>0 && dayKey.format(new Date(p.display.clock*1000))===today)));
    const pendingKind = p => {
      const d=p.display||{}, st=d.status||"unknown", label=d.statusLabel||"";
      if(st==="running" || ["Sem término","Aguardando Nuvem","Aguardando horário","Aguardando dedução"].includes(label)) return "waiting";
      if(label==="Não configurado" || label==="Origem sem log") return "configure";
      if(label==="Sem log" && d.destination==="Nuvem") return "ask";
      return "verify";
    };
    // An approved deduction already shown in Concluídos does not need a second
    // missing-log/awaiting row. Match the exact host, job type, destination and source.
    // A truly new execution with recorded start and real failures stay visible.
    const deducedShown=new Map([...displayCompleted.entries()].filter(([key,p])=>inferred(p)));
    const unresolved = [...uniqueBackups.values()].filter(p => {
      if(success(p)||failure(p)||inferred(p))return false;
      const prior=deducedShown.get(completedKey(p));
      if(!prior)return true;
      const d=p.display||{};
      return (d.status==="running"||d.statusLabel==="Sem término") && Number(d.clock||0)>Number(prior.display.clock||0);
    });
    const waiting=byClient(unresolved.filter(p=>pendingKind(p)==="waiting"));
    const attention=unresolved.filter(p=>pendingKind(p)!=="waiting");
    const bkDate = new Intl.DateTimeFormat("pt-BR", {timeZone:"America/Sao_Paulo",day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit"});
    const bkHistoricDate=new Intl.DateTimeFormat("pt-BR", {timeZone:"America/Sao_Paulo",day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit"});
    $("n-bk").textContent = String(good.length + failed.length + attention.length + waiting.length);
    $("n-bk-wait").textContent = String(waiting.length);
    $("n-bk-fail").textContent = String(failed.length);
    $("n-bk-attention").textContent = String(attention.length);
    $("n-bk-success").textContent = String(completedToday.length + completedPrevious.length);
    function backupRows(items, grouped = false) {
      let previousHost = null;
      return items.length ? items.map(p => {
        const d = p.display || {type:"",destination:"",status:p.ok ? "ok" : "unknown",clock:p.clock,dateLabel:"Registro",detail:p.name};
        const state = Object.hasOwn(statusLabels,d.status) ? d.status : "unknown";
        const rawLabel = typeof d.statusLabel === "string" && d.statusLabel ? d.statusLabel : statusLabels[state];
        const absence = ["Sem log","Sem registro atual","Arquivo sem conclusão","Origem sem log","Sem confirmação","Arquivo localizado","Deduzido"];
        const notConfigured = pendingKind(p)==="configure";
        const displayLabel = notConfigured ? "Não configurado" : absence.includes(rawLabel) ? "Sem informação" : rawLabel;
        const date = !["Sem informação","Não configurado"].includes(displayLabel) && Number.isSafeInteger(d.clock) && d.clock > 0 ? (["ok","fail","partial","deduced"].includes(state) && dayKey.format(new Date(d.clock*1000))!==today ? bkHistoricDate : bkDate).format(new Date(d.clock*1000)).replace(", ", " ") : "";
        const client = backupClient(p);
        const host = client.name;
        const note = d.detail || p.opdata || "";
        const showNote = note && !success(p) && !inferred(p) && !["Sem informação","Não configurado","Sem término","Aguardando Nuvem"].includes(displayLabel);
        const datePrefix = state === "deduced" ? "≈ " : state === "ok" || state === "fail" || state === "partial" ? "" : state === "running" || displayLabel === "Sem término" ? "Início " : "";
        const dest = d.destination === "Destino não confirmado" ? "" : ({"Pasta local Nuvem":"Nuvem local","Interno · Nuvem":"Nuvem interno"}[d.destination] || d.destination || "");
        const type = d.type === "Tipo não identificado" ? "" : [d.type, d.source].filter(Boolean).join(" · ");
        const hostKey = client.key;
        const repeatedHost = grouped && hostKey === previousHost;
        previousHost = hostKey;
        const metaResult = grouped ? `<span class="bk-result is-${state}">${esc(state==="deduced" && inferred(p) ? "Deduzido" : displayLabel)}</span>` : "";
        return `<div class="bk-entry bk-state-${state}${repeatedHost ? " bk-continuation" : ""}${state === "ok" && d.destination === "HD externo" ? " bk-external-ok" : ""}" title="${esc([hostKey.startsWith("titulos:") ? host : p.host,displayLabel,note,date ? "(" + date + ")" : ""].filter(Boolean).join(" · "))}">
          ${repeatedHost ? "" : `<div class="bk-heading"><span class="bk-host">${esc(host)}</span>${grouped ? "" : `<span class="bk-result is-${state}">${esc(displayLabel)}</span>`}</div>`}
          <div class="bk-meta">${client.part ? `<span class="bk-dest">${esc(client.part)}</span>` : ""}${dest ? `<span class="bk-dest">${esc(dest)}</span>` : ""}${type ? `<span class="bk-type">${esc(type)}</span>` : ""}${metaResult ? "<span class=\"bk-separator\">:</span>"+metaResult : ""}${date ? `<time class="bk-age" datetime="${new Date(d.clock*1000).toISOString()}">(${esc(datePrefix+date)})</time>` : ""}</div>
          ${showNote ? `<div class="bk-note">${esc(note)}</div>` : ""}
        </div>`;
      }).join("") : `<div class="empty">Nenhum backup</div>`;
    }
    writeHtml($("bk-fail"),
      '<h3 class="bk-subheading bk-failed-today">Hoje · '+failuresToday.length+'</h3>'+backupRows(failuresToday,true)+
      '<h3 class="bk-subheading bk-failed-previous">Últimas não resolvidas · '+failuresPrevious.length+'</h3>'+backupRows(failuresPrevious,true));
    const pendingGroups=[["configure","Configurar"],["ask","Perguntar ao Erick"],["verify","Verificar registro"]];
    writeHtml($("bk-attention"), pendingGroups.map(([k,t])=>{
      const rows=byClient(attention.filter(p=>pendingKind(p)===k));
      return rows.length ? `<h3 class="bk-subheading">${esc(t)} · ${rows.length}</h3>`+backupRows(rows,true) : "";
    }).join("") || '<div class="empty">Sem pendências</div>');
    writeHtml($("bk-wait"), backupRows(waiting,true));
    document.querySelector(".backup-pair").style.setProperty("--bk-fail-height",
      Math.round(Math.max(24,Math.min(46,100*(failed.length+1)/(failed.length+attention.length+2))))+"%");
    writeHtml($("bk-success"),
      '<h3 class="bk-subheading bk-completed-today">Hoje · '+completedToday.length+'</h3>'+backupRows(completedToday,true)+
      '<h3 class="bk-subheading bk-completed-previous">Últimos concluídos · '+completedPrevious.length+'</h3>'+backupRows(completedPrevious,true));
    const disks = (data.disks || []).filter((d) => match(qval, d.host, d.full, d.fs, d.office, d.disk_section));
    $("n-disk").textContent = String(disks.filter(d => d.sample_kind !== "unavailable").length);
    lastDiskRows = disks;
    renderDisks(disks);
    if (markupVersion !== version) {
      scrollAreas.forEach((el, i) => { el.scrollTop = el.matches(".table-wrap, .bk-list") ? 0 : scrollPositions[i]; });
      scheduleFit();
      window.dispatchEvent(new Event("mon-layout-data"));
    }
  }

  let lastDiskRows = [];
  let lastDiskColumns = 0;
  function diskColumnCount(el) {
    const width = el.clientWidth;
    return width >= 390 ? 3 : width >= 235 ? 2 : 1;
  }
  function renderDisks(disks, count = diskColumnCount($("disks"))) {
    const el = $("disks");
    const scroll = el.scrollTop;
    lastDiskColumns = count;
    el.style.setProperty("--disk-columns",count);
    writeHtml(el, disks.length
      ? diskStacks(disks, count).map(stack => `<div class="disk-stack">${stack.map(group =>
          `<section class="disk-group">${group.name ? `<h3 class="office" title="${esc(group.name)}">${esc(diskOfficeName(group.name))}</h3>` : ""}
          ${diskGroupBody(group.disks)}</section>`).join("")}</div>`).join("")
      : `<div class="empty">nenhum</div>`);
    el.scrollTop = scroll;
  }

  let overviewPending = false;
  async function load() {
    if (overviewPending) return;
    overviewPending = true;
    try {
      const r = await fetch("api.php?action=overview", { cache: "no-store", signal: AbortSignal.timeout(12000) });
      const j = await r.json();
      if (!j.ok) throw new Error("fail");
      data = j;
      fetchedAt = Date.now();
      render();
      if (window.MonAlert) window.MonAlert.watch(j);
    } catch {
      $("age").textContent = data ? "api lenta" : "erro api";
    } finally { overviewPending = false; }
  }

  // Compact content only as much as needed, within readable limits.
  const fixedTiles = [$("fw"), $("aps"), $("legacy-aps")];
  const fitAreas = [...document.querySelectorAll(".omada-list, .disks, .bk-list:not(#bk-fail):not(#bk-success)")];
  function fitTiles(el) {
    const w = el.clientWidth, h = el.clientHeight;
    const cards = [...el.querySelectorAll(".tile")];
    if (!w || !h || !cards.length) return;
    if (el.id === "legacy-aps") {
      for (let font = 11; font >= 8.5; font -= .5) {
        el.style.setProperty("--legacy-font", font + "px");
        if (el.scrollHeight <= h + 1) break;
      }
      return;
    }
    const context = fitTiles.context ??= document.createElement("canvas").getContext("2d");
    const family = getComputedStyle(cards[0]).fontFamily;
    if (el.id === "fw") {
      // Size each label to its own name and measure how the rows actually wrap.
      cards.forEach(card => card.style.removeProperty("--fw-card-font"));
      for (let font = 13; font >= 7.5; font -= .5) {
        context.font = "600 " + font + "px " + family;
        const line = Math.ceil(font * 1.13) + 2;
        let rows = 1, used = 0;
        for (const card of cards) {
          const width = Math.min(w, Math.ceil(context.measureText(card.textContent).width) + 10);
          if (used && used + width + 1 > w) { rows++; used = 0; }
          used += width + (used ? 1 : 0);
        }
        el.style.setProperty("--tile-font", font + "px");
        el.style.setProperty("--tile-height", line + "px");
        if (rows * (line + 1) - 1 <= h && el.scrollHeight <= h + 1) break;
      }
      const font = parseFloat(el.style.getPropertyValue("--tile-font"));
      context.font = "600 " + font + "px " + family;
      for (const card of cards) {
        const text = context.measureText(card.textContent).width;
        if (text + 10 > w) card.style.setProperty("--fw-card-font", Math.max(7.5, Math.floor(font * (w - 11) / text * 10) / 10) + "px");
      }
      el.scrollTop = 0;
      return;
    }
    const maxCols = Math.min(cards.length, Math.max(1, Math.floor(w / (el.id === "aps" ? 42 : 71))));
    let best = null;
    for (let font = 13; font >= 8; font -= .5) {
      context.font = "600 " + font + "px " + family;
      const names = cards.map(c => context.measureText(c.textContent).width);
      for (let cols = 1; cols <= maxCols; cols++) {
        const rows = Math.ceil(cards.length / cols);
        const line = Math.min(24, Math.floor((h - (rows - 1)) / rows));
        if (line < Math.ceil(font * 1.10) + 2) continue;
        const width = (w - (cols - 1)) / cols - 8;
        const clipped = names.reduce((n, v) => n + Math.max(0, 1 - width / Math.max(v, 1)), 0);
        const score = font * 1.4 - clipped * 2 - cols * .05;
        if (!best || score > best.score) best = {font, cols, line, score};
      }
    }
    if (!best) {
      const rows = Math.ceil(cards.length / maxCols);
      best = {font: 8, cols: maxCols, line: Math.max(8, Math.floor((h - (rows - 1)) / rows))};
    }
    el.style.setProperty("--tile-columns", best.cols);
    el.style.setProperty("--tile-font", best.font + "px");
    el.style.setProperty("--tile-height", best.line + "px");
    el.scrollTop = 0;
  }

  const compactIds=["aps","legacy-aps","omada","bk-fail","bk-attention","bk-wait","bk-success","disks","fw"];
  let compactKey="";
  function showBoardDetail(el,title) {
    const dialog=$("board-detail-dialog"), content=$("board-detail-content");
    $("board-detail-title").textContent=title;
    const clone=el.cloneNode(true);
    clone.removeAttribute("id");clone.removeAttribute("style");
    clone.querySelectorAll("[hidden]").forEach(n=>n.hidden=false);
    content.replaceChildren(clone);
    dialog.showModal();
  }
  $("event-history").addEventListener("click",()=>showBoardDetail($("prob"),"Problemas e eventos"));
  function compactBoard(){
    if(innerWidth<=1100){document.querySelector(".layout").style.removeProperty("grid-template-rows");return;}
    if(!document.querySelector(".layout").clientWidth)return;
    const areas=compactIds.map($), r=document.querySelector(".layout").getBoundingClientRect();
    const key=[markupVersion,Math.round(r.width),Math.round(r.height),Math.round(r.top)].join(":");
    if(key===compactKey)return;
    compactKey=key;
    const board=document.querySelector(".layout"), lower=board.querySelector(".network-bottom");
    // Give the upper operational boards first claim to vertical space. On a
    // change, start from the responsive default and return any unused space.
    board.style.removeProperty("grid-template-rows");
    areas.forEach(area=>area.style.removeProperty("zoom"));
    const upper=areas.filter(area=>area.id!=="fw");
    const shortage=()=>Math.max(0,...upper.map(area=>area.scrollHeight-area.clientHeight));
    for(let n=0;n<3;n++){
      const missing=shortage();
      if(missing<=2)break;
      const height=lower.getBoundingClientRect().height;
      const fwHeight=lower.firstElementChild.getBoundingClientRect().height;
      const minimum=Math.max(76,fwHeight+45);
      const next=Math.max(minimum,height-missing-5);
      if(next>=height-1)break;
      board.style.setProperty("grid-template-rows","minmax(0,1fr) "+Math.round(next)+"px","important");
    }
    for(const area of areas){
      const overflow=()=>area.scrollHeight>area.clientHeight+2||area.scrollWidth>area.clientWidth+2;
      for(const z of [.96,.92,.88]){
        if(!overflow())break;
        area.style.zoom=z;
      }
      const panel=area.closest(".panel"), heading=panel?.querySelector(":scope > h2");
      if(!heading)continue;
      let b=heading.querySelector(".board-overflow");
      if(overflow()){
        if(!b){b=document.createElement("button");b.className="theme board-overflow";b.type="button";b.textContent="Ver todos";b.addEventListener("click",()=>showBoardDetail(area,heading.firstChild.textContent.trim()));heading.append(b);}
      }else b?.remove();
    }
  }
  let fitFrame = 0;
  function scheduleFit() {
    if (fitFrame) cancelAnimationFrame(fitFrame);
    fitFrame = requestAnimationFrame(() => {
      fitFrame = 0;
      if (window.innerWidth<=1100) fixedTiles.forEach(fitTiles);
      compactBoard();
      fitTimeline();
      if (window.innerWidth<=1100) fitAreas.forEach(el => {
        el.classList.remove("fit-1", "fit-2", "fit-3");
        for (let level = 1; level <= 3 && el.scrollHeight > el.clientHeight + 1; level++) {
          el.classList.remove("fit-1", "fit-2", "fit-3");
          el.classList.add("fit-" + level);
        }
        if (el.scrollHeight <= el.clientHeight + 1) el.scrollTop = 0;
      });
    });
  }
  const sizeObserver = new ResizeObserver(entries => {
    const el = $("disks");
    if (entries.some(entry => entry.target === el)) {
      const count = diskColumnCount(el);
      if (count !== lastDiskColumns && lastDiskRows.length) renderDisks(lastDiskRows,count);
    }
    scheduleFit();
  });
  [...fitAreas, ...fixedTiles, $("prob").parentElement].forEach(el => sizeObserver.observe(el));
  function themeLabel() {
    const t = document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
    $("theme").textContent = t === "light" ? "claro" : "escuro";
  }
  $("theme").addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "light" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("mon-theme", next);
    themeLabel();
  });

  $("q").addEventListener("input", render);
  $("snd").addEventListener("click", () => window.MonAlert && window.MonAlert.toggle());
  $("snd-test").addEventListener("click", () => window.MonAlert && window.MonAlert.test());
  $("vol").addEventListener("input", (e) => window.MonAlert && window.MonAlert.setVol(+e.target.value));
  if (window.MonAlert) window.MonAlert.ui();
  themeLabel();
  setInterval(tick, 1000);
  setInterval(load, 20000);
  tick();
  load();
})();
