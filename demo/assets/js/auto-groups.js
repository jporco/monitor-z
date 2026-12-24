(() => {
  for (const cfg of [
    { id:"server-cards", query:".mon-server-card", normal:148, compact:125, tight:112 },
    { id:"devices-cards", query:".sul-device", normal:111, compact:96, tight:86 }
  ]) {
    const root=document.getElementById(cfg.id);
    if(!root)continue;
    const page=root.parentElement;
    let dragged="",order=[],frame=0;
    function fit(){
      frame=0;
      if(page.hidden||!root.clientWidth)return;
      const groups=[...root.children].filter(n=>n.tagName==="SECTION");
      if(!groups.length)return;
      root.classList.add("auto-card-grid","mon-packed-grid");
      const wide=root.clientWidth>=720;
      for(const g of groups){
        g.hidden=false;
        const h=g.querySelector("h2");
        if(!h)continue;
        const key=h.textContent.replace(/\s+[·]\s+\d+$/,"");
        g.dataset.layoutKey=key;
        if(!h.draggable){h.draggable=true;h.title="Arraste para mover este quadro até o próximo F5";}
        const idx=order.indexOf(key);
        g.style.order=idx>=0?idx:order.length;
      }
      if(!wide){
        root.dataset.pack="mobile";
        for(const g of groups){g.style.removeProperty("--group-span");g.style.removeProperty("--card-columns");g.style.removeProperty("--group-height");}
        return;
      }
      const width=root.clientWidth;
      const gutter=width<1100?2:4;
      const track=(width-23*4)/24;
      const available=window.innerHeight-root.getBoundingClientRect().top-6;
      const descriptors=groups.map((g,index)=>({g,index,n:g.querySelectorAll(cfg.query).length,warnings:[...g.querySelectorAll(".mon-server-warnings")].map(x=>x.textContent.length)}));
      const pack=(tiles,sort)=>{
        const rows=[],placed=[];
        const ordered=tiles.slice().sort(sort);
        for(const tile of ordered){
          const w=tile.span,h=tile.height;let found=null;
          for(let y=0;!found;y++){
            for(let x=0;x+w<=24;x++){
              const m=((1<<w)-1)<<x;let blocked=false;
              for(let t=y;t<y+h;t++)if((rows[t]||0)&m){blocked=true;break;}
              if(blocked)continue;
              for(let t=y;t<y+h;t++)rows[t]=(rows[t]||0)|m;
              found={...tile,x,y};break;
            }
          }
          placed.push(found);
        }
        return {height:rows.length,placed};
      };
      let best=null;
      const densityOrder=["normal","compact","tight"];
      for(const density of densityOrder){
        root.dataset.pack=density;
        const min=cfg[density]-(cfg.id==="server-cards"&&density==="tight"&&width<1100?4:0);
        for(const variant of [0,1,2]){
          const tiles=descriptors.map(({g,index,n,warnings})=>{
            let cols;
            if(cfg.id==="server-cards"){
              const max=Math.max(1,Math.floor((width*(variant===2?.47:.63))/min));
              cols=Math.min(n,max);
              if(variant===2&&n>=4)cols=Math.min(cols,Math.ceil(n/2));
            }else cols=Math.min(n,Math.max(1,Math.ceil(n/Math.max(1,Math.ceil(n/(variant===2?13:10))))));
            let extra=0;
            if(cfg.id==="server-cards"&&variant!==0&&warnings.length)
              extra=Math.min(95,Math.max(...warnings)*.43)*(variant===2?.65:1);
            const span=Math.min(24,Math.max(2,Math.ceil((cols*min+(cols-1)*3+10+4+extra)/(track+4))));
            return {g,index,span,cols};
          });
          for(const t of tiles){
            t.g.style.setProperty("--group-span",t.span);
            t.g.style.setProperty("--card-columns",t.cols);
            t.g.style.setProperty("--group-height",1);
            t.g.style.setProperty("--group-x",1);
            t.g.style.setProperty("--group-y",1);
          }
          for(const t of tiles)t.height=Math.ceil(t.g.getBoundingClientRect().height)+gutter+1;
          const manual=(a,b)=>(Number(a.g.style.order)||0)-(Number(b.g.style.order)||0)||a.index-b.index;
          const sorts=order.length?[manual]:[
            manual,
            (a,b)=>b.height-a.height||b.span-a.span,
            (a,b)=>b.height*b.span-a.height*a.span||b.height-a.height,
            (a,b)=>b.span-a.span||b.height-a.height
          ];
          for(const sort of sorts){
            const trial=pack(tiles,sort);
            if(!best||trial.height<best.height)best={...trial,density};
          }
        }
        if(best&&best.height<=available+1)break;
      }
      if(best){
        root.dataset.pack=best.density;
        const apply=placed=>{
          for(const t of placed){
            t.g.style.setProperty("--group-span",t.span);
            t.g.style.setProperty("--card-columns",t.cols);
            t.g.style.setProperty("--group-height",t.height);
            t.g.style.setProperty("--group-x",t.x+1);
            t.g.style.setProperty("--group-y",t.y+1);
          }
        };
        apply(best.placed);
        // A vertical scrollbar or a media-query boundary can slightly change
        // final widths. Repack using the resulting natural heights, so even
        // those edge cases cannot overlap.
        const measured=best.placed.map((t,i)=>({...t,height:Math.ceil(t.g.getBoundingClientRect().height)+gutter,seq:i}));
        if(measured.some((t,i)=>t.height!==best.placed[i].height)) {
          const corrected=pack(measured,(a,b)=>a.seq-b.seq);
          apply(corrected.placed);
        }
      }
    }
    function request(){if(!frame)frame=requestAnimationFrame(fit);}
    const observer=new MutationObserver(request);
    observer.observe(root,{childList:true});
    observer.observe(page,{attributes:true,attributeFilter:["hidden"]});
    window.addEventListener("resize",request,{passive:true});
    window.addEventListener("hashchange",request);
    document.fonts?.ready.then(request);
    root.addEventListener("dragstart",e=>{
      const h=e.target.closest("h2"),group=h?.closest("section[data-layout-key]");
      if(!group)return;
      dragged=group.dataset.layoutKey;e.dataTransfer.setData("text/plain",dragged);e.dataTransfer.effectAllowed="move";
    });
    root.addEventListener("dragover",e=>{if(dragged&&e.target.closest("section[data-layout-key]"))e.preventDefault();});
    root.addEventListener("drop",e=>{
      const target=e.target.closest("section[data-layout-key]")?.dataset.layoutKey;
      if(!target||!dragged||target===dragged)return;
      e.preventDefault();
      const keys=[...root.children].map(g=>g.dataset.layoutKey).filter(Boolean);
      order=[...order.filter(k=>keys.includes(k)),...keys.filter(k=>!order.includes(k))].filter(k=>k!==dragged);
      order.splice(order.indexOf(target),0,dragged);dragged="";request();
    });
    root.addEventListener("dragend",()=>{dragged="";});
    request();
  }
})();
