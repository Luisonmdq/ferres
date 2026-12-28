// Pide la clave si existe datos.cif; si no, carga la lista sin clave.
(async()=>{
  const cargar=src=>new Promise((ok,mal)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=mal;document.body.appendChild(s)});
  const resto=async()=>{for(const f of ['dictado.js','app.js','mapa.js','actualizar.js'])await cargar(f)};

  let caja=null;
  try{const r=await fetch('datos.cif',{cache:'no-store'});if(r.ok)caja=await r.json()}catch(e){}
  if(!caja){await cargar('datos.js');return resto()}

  // "Recordar": se guarda la llave (no la clave escrita) solo en este celular
  const base=()=>new Promise((ok,mal)=>{const p=indexedDB.open('ferres-llave',1);p.onupgradeneeded=()=>p.result.createObjectStore('k');p.onsuccess=()=>ok(p.result);p.onerror=mal});
  const guardado=async(modo,f)=>{const db=await base();return new Promise((ok,mal)=>{const p=f(db.transaction('k',modo).objectStore('k'));p.onsuccess=()=>ok(p.result);p.onerror=mal})};

  document.body.classList.add('cerrado');
  const caratula=document.createElement('form');
  caratula.id='candado';
  caratula.innerHTML='<h2>Recorridos</h2><label>Clave<input type="password" id="cand-clave" autocomplete="current-password" required></label><label class="rec"><input type="checkbox" id="cand-rec" checked> Recordar en este celular</label><button>Entrar</button><div role="status" id="cand-msg"></div>';
  document.body.appendChild(caratula);
  const q=s=>caratula.querySelector(s);

  async function entrar(llave){
    const texto=await abrir(caja,llave); // falla si la clave no es correcta
    const s=document.createElement('script');s.textContent=texto;document.body.appendChild(s);
    caratula.remove();document.body.classList.remove('cerrado');
    await resto();
    const salir=document.createElement('button');
    salir.type='button';salir.textContent='🔒 Cerrar y olvidar la clave';
    salir.onclick=async()=>{try{await guardado('readwrite',o=>o.delete('llave'))}catch(e){}location.reload()};
    document.body.appendChild(salir);
  }

  try{const g=await guardado('readonly',o=>o.get('llave'));if(g&&g.sal===caja.sal)return await entrar(g.llave)}catch(e){}
  caratula.onsubmit=async e=>{
    e.preventDefault();
    q('#cand-msg').textContent='Comprobando…';
    try{
      const llave=await derivar(q('#cand-clave').value,des64(caja.sal));
      await abrir(caja,llave);
      if(q('#cand-rec').checked)try{await guardado('readwrite',o=>o.put({sal:caja.sal,llave},'llave'))}catch(e){}
      await entrar(llave);
    }catch(e){q('#cand-msg').textContent='Clave incorrecta.'}
  };
})();
