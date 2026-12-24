(() => {
  const toggle=document.getElementById('search-toggle');
  const panel=document.getElementById('monitor-search');
  const input=document.getElementById('q');
  const close=document.getElementById('search-close');
  const collapse=(focus=false)=>{
    if(panel.hidden)return;
    panel.hidden=true;
    toggle.setAttribute('aria-expanded','false');
    if(input.value) {
      input.value='';
      input.dispatchEvent(new Event('input',{bubbles:true}));
    }
    window.dispatchEvent(new Event('resize'));
    if(focus)toggle.focus();
  };
  toggle.addEventListener('click',()=>{
    if(!panel.hidden) return collapse(true);
    panel.hidden=false;
    toggle.setAttribute('aria-expanded','true');
    input.focus();
    window.dispatchEvent(new Event('resize'));
  });
  close.addEventListener('click',()=>collapse(true));
  panel.addEventListener('keydown',e=>{
    if(e.key==='Escape'){e.preventDefault();collapse(true);}
  });
  window.addEventListener('hashchange',()=>collapse());
})();
