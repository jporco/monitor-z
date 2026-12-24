(() => {
  const page=document.getElementById('devices-page'), cards=document.getElementById('devices-cards'), count=document.getElementById('devices-count');
  const kinds=['Terminais','Servidores e NAS','Impressoras','Rede','Outros computadores','Somente IP ou nome genérico'];
  const labels={up:'Online',down:'Sem resposta',unknown:'Sem dados'};
  const fmt=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
  const el=(tag,text,cls)=>Object.assign(document.createElement(tag),{textContent:text||'',className:cls||''});
  let rows=[],pending=false;
  function paint(){
    cards.replaceChildren();
    for(const [i,kind] of kinds.entries()){
      const matches=rows.filter(r=>r.kind===kind);
      if(!matches.length)continue;
      const section=el('section','','sul-group'), grid=el('div','','sul-grid');
      section.dataset.kind=i;
      section.append(el('h2',kind+' · '+matches.length),grid);
      for(const r of matches){
        const node=el('article','','sul-device');node.dataset.status=r.status;
        const title=el('strong',r.name), state=el('small',labels[r.status],'sul-state');
        const last=el('small',r.last?'Últ. online '+fmt.format(r.last*1000).replace(',',''):'Últ. online —','sul-last');
        node.title=r.name+' · '+labels[r.status]+(r.probe?' ('+r.probe+')':'')+' · '+(r.last?last.textContent:'Sem resposta registrada no histórico consultado');
        node.append(title,state);
        if(!r.nameIsIp){
          const ip=r.lastIp||r.registeredIp;
          const ipText=r.lastIp?'Últ. IP '+ip:(ip?'IP cad. '+ip:'Sem IP registrado');
          const line=el('small',ipText,'sul-last sul-ip');
          line.style.overflowWrap='anywhere';
          const observed=r.lastIpAt?'IP confirmado '+fmt.format(r.lastIpAt*1000).replace(',',''):'Sem data de confirmação do IP';
          line.title=ipText+' · '+observed;
          node.title+=' · '+line.title;
          node.append(line);
          if(r.lastIpAt && r.lastIpAt!==r.last)
            node.append(el('small',observed.replace('IP confirmado ','IP em '),'sul-last'));
        }
        node.append(last);grid.append(node);
      }
      cards.append(section);
    }
  }
  async function refresh(){
    if(location.hash!=='#devices'||pending)return;
    pending=true;
    try{
      const r=await fetch('api.php?action=devices',{cache:'no-store',signal:AbortSignal.timeout(20000)});
      const j=await r.json();if(!r.ok||!j.ok||!Array.isArray(j.rows))throw Error();
      rows=j.rows; paint();
      count.textContent=rows.length+' cadastrados · '+rows.filter(x=>x.status==='up').length+' online · '+rows.filter(x=>x.status==='down').length+' sem resposta · '+rows.filter(x=>x.status==='unknown').length+' sem dados';
    }catch{
      rows=rows.map(r=>({...r,status:'unknown'}));paint();count.textContent='Sem dados recentes do Zabbix';
    }finally{pending=false;}
  }
  window.addEventListener('hashchange',refresh);setInterval(refresh,45000);refresh();
})();
