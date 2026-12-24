(() => {
  const $ = id => document.getElementById(id);
  const page = $('server-page'), toggle = $('mon-view-toggle'), outages = $('server-outages');
  const el = (tag, text, cls) => {
    const n = document.createElement(tag); n.textContent = window.MonLabel(text);
    if (cls) n.className = cls;
    return n;
  };
  const dateFormat=new Intl.DateTimeFormat('pt-BR', {dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'});
  const when = n => n ? dateFormat.format(n*1000) : '—';
  const stamp = (n,prefix='') => {
    if(!n) return el('span','Sem dados recentes','mon-fact-muted');
    const t=el('time',"("+when(n)+")",'mon-fact-time');
    t.dateTime=new Date(n*1000).toISOString();
    return t;
  };
  const updateNames={available:'disponíveis',clear:'em dia',unknown:'sem dados'};
  let fitFrame;
  function fitBoard() {
    cancelAnimationFrame(fitFrame);
    fitFrame=requestAnimationFrame(() => {
      if (page.hidden) return;
      delete page.dataset.density;
      if (page.getBoundingClientRect().bottom > window.innerHeight) page.dataset.density='compact';
    });
  }
  window.addEventListener('resize',fitBoard,{passive:true});
  function setView() {
    const active = location.hash === '#servidores', sul = location.hash === '#devices';
    page.hidden = !active;
    $('devices-page').hidden = !sul;
    document.body.classList.toggle('mon-servers-active', active || sul);
    toggle.textContent = (active ? 'Dispositivos' : sul ? 'Monitor' : 'Serv.') + ' · Q';
    fitBoard();
  }
  function flip() { location.hash = location.hash === '#servidores' ? 'devices' : location.hash === '#devices' ? '' : 'servidores'; }
  toggle.addEventListener('click',flip);
  window.addEventListener('hashchange',setView);
  window.addEventListener('keydown',e => {
    if (document.querySelector('dialog[open]') || e.defaultPrevented || e.repeat || e.isComposing || e.ctrlKey || e.altKey || e.metaKey || e.key.toLowerCase() !== 'q' || e.target.closest?.('input,textarea,select,[contenteditable]')) return;
    e.preventDefault(); flip();
  });
  const labels={up:'Online',warn:'Online • atenção',down:'Sem contato recente no monitoramento',unknown:'Sem dados recentes'};
  const order={down:0,warn:1,unknown:2,up:3};
  function paint(rows) {
    const cards=$('server-cards'), list=$('server-outage-list');
    cards.replaceChildren(); list.replaceChildren();
    // Exact same rows and status as the server cards. Do not count unknown as down.
    const downRows=rows.filter(r=>r.status==='down');
    for(const r of downRows) {
      const mini=el('span',r.client+' · '+r.label);
      mini.title='Sem contato recente'+(r.last?' · Último dado: '+when(r.last):'');
      list.append(mini);
    }
    $('server-outage-heading').textContent='Serv. sem conexão ('+downRows.length+')';
    outages.hidden=downRows.length===0;
    const groups = new Map();
    for (const r of rows) {
      if (groups.has(r.client)) continue;
      const section=el('section',''), grid=el('div','','mon-server-grid');
      section.append(el('h2',r.client),grid); cards.append(section);
      groups.set(r.client,grid);
    }
    for (const r of [...rows].sort((a,b)=>order[a.status]-order[b.status])) {
      const card=el('article','', 'mon-server-card');
      card.dataset.status=r.status;
      const head=el('h3',r.label);
      const stateText=r.probe==='icmp' && r.status==='up' ? 'Responde ao ping' : labels[r.status];
      const dot=el('span','','mon-state-dot');
      dot.title=stateText;dot.setAttribute('role','img');dot.setAttribute('aria-label',stateText);
      head.prepend(dot);card.append(head);
      const facts=el('dl','','mon-server-facts');
      const fact=(k,v,kind='')=>{
        const value=el('dd','','mon-fact-value');
        if(kind)value.classList.add('mon-fact-'+kind);
        value.append(v);value.title=k+': '+value.textContent;
        facts.append(el('dt',k),value);return value;
      };
      const source=r.os||'';
      const win=source.match(/^(Windows .+?) (?:[0-9]+\.[^ ]+ )?(Build .+)$/);
      const pve=source.match(/^(Proxmox VE) (\S+)$/);
      const osName=win?.[1]||pve?.[1]||source;
      const version=pve?.[2];
      const system=el('span',osName||'Aguardando coleta',osName?'mon-fact-os':'mon-fact-muted');
      if(version)system.append(el('span',version,'mon-version'));
      fact('Sistema',system);
      if(win || r.winVersion) {
        const parts=[r.winVersion?'Versão '+r.winVersion:null,win?.[2]].filter(Boolean);
        fact('Versão do Windows',el('span',parts.join(' · '),'mon-version'));
      }
      if(r.kernel || r.label.startsWith('Proxmox') || r.label==='Servidor Proxmox')
        fact('Kernel',r.kernel?el('span',r.kernel,'mon-version'):el('span','Aguardando coleta','mon-fact-muted'));
      if(r.label==='Servidor Proxmox')fact('Synology (NAS)',r.vm||'Sem dados recentes');
      if(r.probe!=='icmp') {
        const winUpdate=r.updateSource==='windows';
        const aptFresh=r.cache>0 && Date.now()/1000-r.cache<=86400;
        const winStale=winUpdate && r.cache>0 && Date.now()/1000-r.cache>108000;
        const installNewer=winUpdate && r.cache>0 && r.lastInstall?.time>=r.cache &&
          ['installed','partial_or_failed','manual_required','no_updates','reboot_pending'].includes(r.lastInstall?.state);
        let state='unknown', caption='Sem dados recentes';
        if(r.patches!=null) {
          if (!winUpdate && !aptFresh) caption=r.patches+' no cache APT (antigo)';
          else if(winStale || installNewer) {
            caption=r.patches===0?'0 na última busca':r.patches+' na última busca';
            state=r.patches>0?'available':'unknown';
          }
          else if(r.patches===0) {state='clear';caption='Em dia';}
          else {state='available';caption=r.patches===1?'1 disponível':r.patches+' disponíveis';}
        }
        const status=el('span',caption,'mon-update-status');
        status.dataset.update=state;
        status.title='Atualizações: '+updateNames[state];
        const value=fact('Atualizações',status,'updates');
        if(winUpdate && (!r.installTarget || r.installAllowed===false)){
          const why={managed:'Simulado · administrado por terceiros',readonly:'Somente monitoramento',pending:'Simulado · configuração pendente','search-only':'Simulado · somente consulta',waiting:'Simulado · aguardando',enabled:'Demonstração · ações desativadas'};
          const msg=why[r.wuSetup];
          if(msg)value.append(el('span',msg,'mon-fact-muted'));
        }
        if(r.cache) value.append(stamp(r.cache,winUpdate?'Busca: ':'Consulta: '));
        if(winStale || installNewer) status.title='Último resultado do Windows Update; não é uma consulta ao vivo.';
        if (winUpdate) {
          for(const caption of ['Buscar','Instalar']){
            const button=el('button',caption,'mon-install-button');
            button.type='button';button.disabled=true;
            button.title='Demonstração: sem acesso a servidores reais';
            value.append(button);
          }
        }
      }
      const job=r.lastInstall;
      const jobLabel={starting:'Preparando instalação',running:'Instalação em andamento',installed:'Instalação concluída',partial_or_failed:'Instalação parcial ou com falha',manual_required:'Há patches que exigem ação manual',error:'Falha na instalação',reboot_pending:'Reinício pendente'};
      if(job?.time && (jobLabel[job.state] || job.reboot)) {
        const text=job.reboot?'Reinício pendente':jobLabel[job.state];
        const value=fact('Instalação',el('span',text,'mon-job-state'));
        value.append(document.createTextNode(' '),stamp(job.time));
      }
      fact('Último contato',stamp(r.last));
      card.append(facts);
      const warnings=(r.warnings||[]).filter(w=>!['Atualizações do Windows disponíveis','Atualizações disponíveis no cache APT'].includes(w));
      if(warnings.length){
        const ul=el('ul','','mon-server-warnings');
        ul.append(...warnings.map(w=>el('li',w)));
        card.append(ul);
      }
      groups.get(r.client).append(card);
    }
    fitBoard();
  }
  let lastRows=[];
  async function refresh(){
    const feed=$('server-feed');
    try {
      const r=await fetch('api.php?action=servers',{cache:'no-store',signal:AbortSignal.timeout(15000)});
      const j=await r.json();
      if(!r.ok || !j.ok || !Array.isArray(j.rows))throw Error('dados');
      lastRows=j.rows;paint(lastRows);
      feed.textContent='Última consulta: '+when(Date.now()/1000);
    } catch {
      paint(lastRows.map(r=>({...r,status:'unknown',patches:null,vm:null,lastInstall:null,installTarget:null,warnings:[]})));
      feed.textContent='Sem dados recentes do Zabbix';
    } finally {setTimeout(refresh,45000);}
  }
  setView();refresh();
})();
