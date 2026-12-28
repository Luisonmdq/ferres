// Dos temas: "moderno" (claro) y "noche". La elección queda guardada en el celular.
(function(){
  let tema=null;try{tema=localStorage.getItem('ferre-tema')}catch(e){}
  if(!tema)tema=matchMedia('(prefers-color-scheme: dark)').matches?'noche':'moderno';
  const botones=[];
  function poner(t){
    tema=t;document.documentElement.dataset.tema=t;
    const m=document.querySelector('meta[name=theme-color]');if(m)m.content=t==='noche'?'#0b0f14':'#f3f6fb';
    botones.forEach(f=>f());
  }
  function elegir(t){try{localStorage.setItem('ferre-tema',t)}catch(e){}poner(t)}
  const boton=(texto,f,c)=>{const b=document.createElement('button');b.type='button';b.textContent=texto;b.className=c||'';b.onclick=f;return b};
  poner(tema);
  document.addEventListener('DOMContentLoaded',()=>{
    // selector en la pantalla principal
    const caja=document.createElement('div');caja.id='temas';caja.setAttribute('role','group');caja.setAttribute('aria-label','Tema');
    [['moderno','☀️ Moderno'],['noche','🌙 Noche']].forEach(([t,n])=>{
      const b=boton(n,()=>elegir(t));caja.append(b);
      botones.push(()=>{b.classList.toggle('on',tema===t);b.setAttribute('aria-pressed',tema===t)});
    });
    document.body.prepend(caja);
    // botón redondo mientras navegás
    const r=boton('',()=>elegir(tema==='noche'?'moderno':'noche'));r.id='tema-nav';
    botones.push(()=>{r.textContent=tema==='noche'?'☀️':'🌙';r.setAttribute('aria-label',tema==='noche'?'Cambiar a moderno':'Cambiar a noche')});
    document.body.append(r);
    poner(tema);
  });
})();
