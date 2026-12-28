// Mapa de OpenStreetMap, posición, recorrido por las calles y modo navegación
const SERVICIO='https://router.project-osrm.org/route/v1/driving/'; // gratuito, sin garantías
const PROXIMAS=5;      // paradas que se dibujan por delante
const DESVIO=60;       // metros fuera de la línea para recalcular
const ESPERA=10000;    // milisegundos mínimos entre recálculos por desvío
const LLEGADA=60;      // metros para considerar que llegaste
const COLORES=['#d32f2f','#1a63d6','#1d8e3c','#8e24aa'];

const map=L.map('map',{rotate:true,rotateControl:false,touchRotate:false,shiftKeyRotate:false,bearing:0}).setView([-37.9855,-57.5584],13);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(map);
const marcas=L.layerGroup().addTo(map);
let linea=null,miPunto=null,pos=null,rumbo=null,velocidad=0,vigia=null,navegando=false,siguiendo=true,ultimo=0,clave='',pantalla=null,reintento=null,ruta=null;
const saltadas=new Set();
// true: el mapa gira y lo que tenés adelante queda arriba; false: norte arriba
let girar=true;try{girar=localStorage.getItem('ferre-girar')!=='no'}catch(e){}

// carteles que se ven sobre el mapa mientras navegás
const giro=el('div',{id:'giro',role:'status'});
const destino=el('div',{id:'destino'});
const boton=(t,f,c)=>{const b=el('button',{type:'button',textContent:t,className:c||''});b.onclick=f;return b};
const barra=el('div',{id:'barra'},destino,el('div',{className:'fila'},
  mantener(boton('✔ Ya fui, siguiente',null,'ok'),()=>avanzar(true)),
  boton('Saltar',()=>avanzar(false))),
  el('div',{className:'fila'},
  boton('Centrar',()=>volver()),
  boton('',()=>{girar=!girar;try{localStorage.setItem('ferre-girar',girar?'si':'no')}catch(e){}orientar()},'orientacion'),
  boton('Google Maps',()=>{const id=pendientes()[0];if(id)window.open(maps([id]),'_blank')}),
  boton('Salir',()=>terminar())));
document.body.append(giro,barra);

const coord=id=>{const m=/^(-?\d+\.\d+),(-?\d+\.\d+)$/.exec(point(id));return m?[+m[1],+m[2]]:null};
const pendientes=()=>S.routes[cur].ids.filter(i=>!get(i).vis&&!get(i).no&&!get(i).noex&&!saltadas.has(i)&&coord(i)).slice(0,PROXIMAS);
const aviso=t=>{estado.textContent=t;if(navegando&&!ruta)giro.textContent=t};
const metros=m=>m<1000?Math.max(10,Math.round(m/10)*10)+' m':(m/1000).toFixed(1)+' km';

function drawMap(){
  marcas.clearLayers();
  S.routes.forEach((r,ri)=>{
    if(ri!==cur&&!todos.checked)return;
    r.ids.forEach((id,n)=>{
      const c=coord(id);if(!c)return;
      const f=get(id);
      if(f.noex||(f.no&&!f.vis))return; // no existe o desmarcada: no se muestra
      const m=L.circleMarker(c,{radius:9,weight:2,color:'#fff',fillOpacity:1,fillColor:f.vis?'#888':COLORES[ri%4]}).addTo(marcas);
      m.bindTooltip(String(n+1));
      m.bindPopup(()=>{
        const d=el('div',{className:'pop'},el('b',{textContent:(n+1)+'. '+f.n}),el('div',{textContent:f.dir}));
        if(f.notas)d.append(el('div',{textContent:'📝 '+f.notas}));
        const v=mantener(boton(f.vis?'Desmarcar visitada':'✔ Ya fui',null),()=>{set(id,'vis',!get(id).vis);map.closePopup();draw()});
        const ficha=boton('Ver ficha',()=>{terminar();cur=ri;open.add(id);draw();setTimeout(()=>list.children[n].scrollIntoView({behavior:'smooth'}),50)});
        d.append(v,ficha,link('Ir con Google Maps',maps([id])),boton('❌ No existe',()=>{noExiste(id,true);map.closePopup();if(navegando)limpiar();draw()},'borrar'));
        if(f.tel)d.append(link('Llamar '+f.tel,'tel:'+f.tel.replace(/[^\d+]/g,'')));
        return d;
      });
    });
  });
  if(navegando&&pendientes().join()!==clave)calcular(true);
}

// marca la próxima como visitada, o la deja para después, y pasa a la siguiente
function avanzar(visitada){
  const id=pendientes()[0];if(!id)return;
  if(visitada)set(id,'vis',true);else saltadas.add(id);
  limpiar();siguiendo=true;
  giro.textContent='Calculando la siguiente…';
  draw(); // vuelve a dibujar y recalcula
}

function limpiar(){if(linea){linea.remove();linea=null}ruta=null;clave='';destino.textContent='☰ Ver lista de ferreterías'}

async function calcular(forzar){
  if(!pos){aviso('Buscando tu ubicación…');return}
  const falta=(forzar?1500:ESPERA)-(Date.now()-ultimo);
  if(falta>0){clearTimeout(reintento);reintento=setTimeout(()=>navegando&&(forzar||!linea||desvio(pos)>DESVIO)&&calcular(forzar),falta);return}
  const ids=pendientes();
  clave=ids.join();
  if(!ids.length){limpiar();aviso('No quedan paradas pendientes en este recorrido.');return}
  ultimo=Date.now();
  const puntos=[pos,...ids.map(coord)].map(p=>p[1]+','+p[0]).join(';');
  const base=SERVICIO+puntos+'?overview=full&geometries=geojson&steps=true';
  const pedir=u=>fetch(u).then(x=>x.json()).then(x=>{if(x.code!=='Ok')throw new Error(x.code);return x.routes[0]});
  try{
    let r;
    // en movimiento, pide que el camino salga hacia donde vas
    if(rumbo!==null&&velocidad>3)r=await pedir(base+'&bearings='+Math.round(rumbo)+',60'+';'.repeat(ids.length)).catch(()=>pedir(base));
    else r=await pedir(base);
    if(!navegando||ids.join()!==clave)return;
    if(linea)linea.remove();
    linea=L.polyline(r.geometry.coordinates.map(c=>[c[1],c[0]]),{className:'ruta',weight:7,opacity:.8}).addTo(map);
    ruta={id:ids[0],tramo:r.legs[0]};
    orientar();
    guiar();
  }catch(e){
    clave='';
    aviso('No se pudo calcular el camino. Se reintenta solo; si sigue, usá Google Maps.');
  }
}

// punto de la línea más cercano: distancia a la línea y metros recorridos sobre ella
function proyectar(p,hasta){
  const k=111320,kx=k*Math.cos(p[0]*Math.PI/180),pts=linea.getLatLngs();
  let min=Infinity,av=0,acum=0;
  for(let i=1;i<pts.length&&acum<=hasta;i++){
    const ax=(pts[i-1].lng-p[1])*kx,ay=(pts[i-1].lat-p[0])*k;
    const dx=(pts[i].lng-p[1])*kx-ax,dy=(pts[i].lat-p[0])*k-ay;
    const t=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/(dx*dx+dy*dy||1)));
    const d=Math.hypot(ax+t*dx,ay+t*dy),largo=Math.hypot(dx,dy);
    if(d<min){min=d;av=acum+t*largo}
    acum+=largo;
  }
  return {d:min,av};
}
const desvio=p=>proyectar(p,Infinity).d;

function maniobra(s){
  const m=s.maneuver,calle=s.name?' en '+s.name:'';
  const lado={left:'a la izquierda',right:'a la derecha','slight left':'levemente a la izquierda','slight right':'levemente a la derecha','sharp left':'cerrado a la izquierda','sharp right':'cerrado a la derecha'}[m.modifier];
  if(m.type==='arrive')return '🏁 llegás a la ferretería';
  if(m.type==='roundabout'||m.type==='rotary')return '⟳ en la rotonda, salida '+(m.exit||1)+calle;
  if(m.modifier==='uturn')return '↶ pegá la vuelta'+calle;
  if(lado)return (m.modifier.includes('left')?'⬅ ':'➡ ')+'doblá '+lado+calle;
  return '⬆ seguí derecho'+calle;
}

// Orientación: sobre la ruta manda la dirección de la calle (el GPS que tiembla no mueve el mapa);
// fuera de la ruta, el rumbo del GPS. El giro se hace de a poco.
const EN_RUTA=40,MIRAR=30;      // metros
const MARGEN=4,MARGEN_GPS=20;   // grados que se ignoran
let dirVista=null,dirMeta=null,cuadro=null,antes=0;
const vuelta=a=>((a%360)+540)%360-180; // diferencia más corta entre dos rumbos

function puntoEn(m){
  const pts=linea.getLatLngs();
  for(let i=1;i<pts.length;i++){
    const d=map.distance(pts[i-1],pts[i]);
    if(d>0&&m<=d){const t=m/d;return [pts[i-1].lat+(pts[i].lat-pts[i-1].lat)*t,pts[i-1].lng+(pts[i].lng-pts[i-1].lng)*t]}
    m-=d;
  }
  const u=pts[pts.length-1];return [u.lat,u.lng];
}
function rumboEntre(a,b){
  const g=Math.PI/180;
  return (Math.atan2((b[1]-a[1])*Math.cos(a[0]*g),b[0]-a[0])/g+360)%360;
}
function direccion(){
  if(navegando&&linea&&pos){
    const p=proyectar(pos,ruta?ruta.tramo.distance+200:Infinity);
    if(p.d<EN_RUTA){
      const a=puntoEn(p.av),b=puntoEn(p.av+MIRAR);
      if(map.distance(a,b)>3)return {d:rumboEntre(a,b),margen:MARGEN};
    }
  }
  return rumbo!==null&&velocidad>3?{d:rumbo,margen:MARGEN_GPS}:null;
}

function aplicar(){
  if(map.setBearing){
    const b=navegando&&girar&&dirVista!==null?(360-dirVista)%360:0;
    if(Math.abs(vuelta(b-map.getBearing()))>.1)map.setBearing(b);
  }
  const f=miPunto&&miPunto.getElement()&&miPunto.getElement().firstChild;
  if(f&&dirVista!==null&&f.className==='yo-flecha')f.style.transform='rotate('+(dirVista+(map.getBearing?map.getBearing():0))+'deg)';
}
function animar(t){
  const paso=1-Math.exp(-Math.min(t-antes,100)/350),falta=vuelta(dirMeta-dirVista);
  antes=t;
  dirVista=Math.abs(falta)<.5?dirMeta:(dirVista+falta*paso+360)%360;
  aplicar();
  cuadro=dirVista===dirMeta?null:requestAnimationFrame(animar);
}
// gira el mapa según la opción elegida
function orientar(){
  barra.querySelector('.orientacion').textContent=girar?'Norte arriba':'Girar mapa';
  const o=direccion();
  if(o){
    if(dirVista===null){dirVista=dirMeta=o.d;if(miPunto)miPunto.setIcon(flecha())}
    else if(Math.abs(vuelta(o.d-dirMeta))>o.margen)dirMeta=o.d;
  }
  aplicar();
  if(cuadro===null&&dirVista!==dirMeta){antes=performance.now();cuadro=requestAnimationFrame(animar)}
}

// actualiza los carteles según dónde estás
function guiar(){
  if(!ruta||!pos||!linea)return;
  const f=get(ruta.id),c=coord(ruta.id);
  if(!c)return;
  const {av}=proyectar(pos,ruta.tramo.distance+200);
  let ini=0,paso=null;
  for(const s of ruta.tramo.steps){if(ini>av+10){paso=s;break}ini+=s.distance}
  const recto=map.distance(pos,c),llegaste=recto<LLEGADA;
  giro.textContent=llegaste?'🏁 Llegaste':paso?'En '+metros(ini-av)+': '+maniobra(paso):'🏁 Estás llegando';
  destino.replaceChildren(el('b',{textContent:'☰ '+f.n}),el('div',{textContent:f.dir+' · '+metros(Math.max(recto,ruta.tramo.distance-av))}),
    f.notas?el('div',{className:'nota',textContent:'📝 '+f.notas}):'');
  estado.textContent='Próxima: '+f.n+' ('+f.dir+')';
}

function flecha(){
  const g=dirVista===null?'<div class="yo-punto"></div>':'<div class="yo-flecha"></div>';
  return L.divIcon({className:'yo',html:g,iconSize:[34,34],iconAnchor:[17,17]});
}

function ubicar(){
  if(vigia!==null)return;
  if(!navigator.geolocation){aviso('Este navegador no da la ubicación.');return}
  vigia=navigator.geolocation.watchPosition(g=>{
    const primera=!pos;
    pos=[g.coords.latitude,g.coords.longitude];
    velocidad=g.coords.speed||0;
    if(velocidad>1&&Number.isFinite(g.coords.heading))rumbo=g.coords.heading;
    if(!miPunto)miPunto=L.marker(pos,{icon:flecha(),zIndexOffset:1000}).addTo(map);
    miPunto.setLatLng(pos);
    orientar();
    if(navegando){
      if(siguiendo)map.setView(pos,Math.max(map.getZoom(),17));
      if(!linea||desvio(pos)>DESVIO)calcular(false);else guiar();
    }else if(primera)map.setView(pos,15);
  },e=>{
    // un corte de señal no detiene el seguimiento; la falta de permiso sí
    if(e.code===1){navigator.geolocation.clearWatch(vigia);vigia=null;aviso('Falta el permiso de ubicación.')}
    else aviso('Sin señal de ubicación por ahora…');
  },{enableHighAccuracy:true,maximumAge:2000});
}

async function pantallaEncendida(){try{pantalla=await navigator.wakeLock.request('screen')}catch(e){}}
document.addEventListener('visibilitychange',()=>{if(navegando&&document.visibilityState==='visible')pantallaEncendida()});

function iniciar(){
  navegando=true;siguiendo=true;frenar();
  document.body.classList.add('nav');
  map.closePopup();map.invalidateSize();
  giro.textContent='Buscando tu ubicación…';
  if(pos)map.setView(pos,17);
  ubicar();pantallaEncendida();orientar();calcular(true);
}
function terminar(){
  if(!navegando)return;
  navegando=false;saltadas.clear();frenar();clearTimeout(reintento);limpiar();
  document.body.classList.remove('nav');
  orientar();
  map.invalidateSize();
  if(pantalla)pantalla.release();
  estado.textContent='';
}

// lista para elegir a cuáles ir
const buscar=el('input',{type:'search',placeholder:'Buscar por nombre o calle',ariaLabel:'Buscar'});
const cuenta=el('div',{className:'mu'}),filas=el('div',{id:'filas'});
const panel=el('div',{id:'panel',role:'dialog',ariaLabel:'Elegir ferreterías'},
  el('div',{className:'fila'},el('b',{id:'titulo'}),boton('Listo',()=>cerrarLista(),'ok')),
  buscar,
  el('div',{className:'fila'},boton('Marcar todas',()=>todas(false)),boton('Desmarcar todas',()=>todas(true))),
  cuenta,filas);
document.body.append(panel);

const escribiendo=new Set(); // filas con el detalle abierto
// devuelve los puntos que se habían eliminado con la versión anterior
function recuperar(){const x=S.removed.pop();if(x){S.routes[x.r].ids.push(x.id);save();pintar()}}
function todas(no){S.routes[cur].ids.forEach(id=>{if(!get(id).vis)set(id,'no',no)});pintar()}

function pintar(){
  const r=S.routes[cur],q=buscar.value.trim().toLowerCase();
  panel.querySelector('#titulo').textContent=r.n;
  cuenta.textContent='Vas a ir a '+r.ids.filter(i=>!get(i).vis&&!get(i).no&&!get(i).noex).length+' de '+r.ids.length+' · ya fuiste a '+r.ids.filter(i=>get(i).vis).length+' · compraron '+r.ids.filter(i=>get(i).compro&&!get(i).noex).length+' · no existen '+r.ids.filter(i=>get(i).noex).length;
  filas.replaceChildren(...r.ids.map((id,n)=>{
    const f=get(id);
    if(q&&!(f.n+' '+f.dir+' '+(f.notas||'')).toLowerCase().includes(q))return '';
    const ir=el('input',{type:'checkbox',checked:!f.vis&&!f.no&&!f.noex,disabled:!!f.noex});
    ir.onchange=()=>{set(id,'no',!ir.checked);if(ir.checked){set(id,'vis',false);saltadas.delete(id)}pintar()};
    const fui=mantener(boton(f.vis?'✔ Fui':'Ya fui',null,f.vis?'si':''),()=>{set(id,'vis',!get(id).vis);pintar()});
    const nota=el('small',{className:'nota',textContent:f.notas?'📝 '+f.notas:''});
    const texto=el('textarea',{value:f.notas||'',rows:2,placeholder:'Escribí un detalle',ariaLabel:'Detalle de '+f.n,hidden:!escribiendo.has(id)});
    texto.oninput=()=>{set(id,'notas',texto.value);nota.textContent=texto.value?'📝 '+texto.value:''};
    const voz=microfono(texto);voz.hidden=texto.hidden;
    const lapiz=boton('✎ Nota',()=>{
      texto.hidden=!texto.hidden;voz.hidden=texto.hidden;
      if(texto.hidden)escribiendo.delete(id);else{escribiendo.add(id);if(!Voz)texto.focus()} // con dictado no se abre el teclado solo
    });
    const compro=el('input',{type:'checkbox',checked:!!f.compro&&!f.noex,disabled:!!f.noex});
    compro.onchange=()=>{set(id,'compro',compro.checked);pintar()};
    ir.ariaLabel='Ir a '+f.n;
    return el('div',{className:'item'+(f.vis||f.no||f.noex?' done':'')+(f.noex?' noex':'')},
      el('label',{className:'cab'},ir,el('span',{},el('b',{textContent:(n+1)+'. '+f.n}),' ',el('small',{textContent:f.dir+(f.noex?' · ❌ No existe':coord(id)?'':' · sin ubicación en el mapa')}),nota)),
      el('div',{className:'acciones'},el('label',{className:'compro'},compro,'Compró'),fui,lapiz,
        boton(f.noex?'Sí existe':'No existe',()=>{noExiste(id,!f.noex);pintar()},'borrar')),
      texto,voz);
  }));
  if(S.removed.length)filas.append(boton('↩ Recuperar la última eliminada ('+S.removed.length+')',recuperar));
}
buscar.oninput=pintar;

function abrirLista(){buscar.value='';document.body.classList.add('lista');pintar();filas.scrollTop=0}
function cerrarLista(){
  document.body.classList.remove('lista');
  if(navegando){limpiar();giro.textContent=pendientes().length?'Calculando el camino…':'No quedan paradas marcadas en este recorrido.'}
  draw();
}
destino.onclick=abrirLista;
destino.setAttribute('role','button');destino.tabIndex=0;
elegir.onclick=abrirLista;

// Si movés el mapa, vuelve despacio a donde estás cuando pasan 5 segundos sin tocar nada
const VOLVER=5000,VIAJE=1800; // milisegundos de espera y de movimiento
let regreso=null,viaje=null,globo=false;
function frenar(){clearTimeout(regreso);cancelAnimationFrame(viaje);viaje=null;map.options.zoomSnap=1}
function soltar(){siguiendo=false;frenar()}
function esperar(){clearTimeout(regreso);regreso=setTimeout(volver,VOLVER)}
function volver(){
  if(!navegando||!pos)return;
  // con un punto abierto o la lista en pantalla, seguís mirando
  if(globo||document.body.classList.contains('lista'))return esperar();
  frenar();
  const c=map.getCenter(),z=map.getZoom(),inicio=performance.now();
  map.options.zoomSnap=0;
  const paso=t=>{
    const k=Math.min(Math.max((t-inicio)/VIAJE,0),1),e=k<.5?2*k*k:1-(2-2*k)**2/2; // arranca y frena suave
    map.setView([c.lat+(pos[0]-c.lat)*e,c.lng+(pos[1]-c.lng)*e],z+(17-z)*e,{animate:false});
    if(k<1)viaje=requestAnimationFrame(paso);
    else{viaje=null;map.options.zoomSnap=1;siguiendo=true;orientar()}
  };
  viaje=requestAnimationFrame(paso);
}
map.on('popupopen',()=>{globo=true});
map.on('popupclose',()=>{globo=false});
barra.addEventListener('pointerdown',()=>{if(!siguiendo&&!viaje)esperar()},true);
const lienzo=map.getContainer();
['touchstart','mousedown'].forEach(t=>lienzo.addEventListener(t,soltar,{capture:true,passive:true}));
['touchend','touchcancel'].forEach(t=>lienzo.addEventListener(t,e=>{if(!e.touches.length)esperar()},{capture:true,passive:true}));
window.addEventListener('mouseup',()=>{if(!siguiendo)esperar()},true);
lienzo.addEventListener('wheel',()=>{soltar();esperar()},{capture:true,passive:true});
nav.onclick=iniciar;
yo.onclick=()=>{ubicar();if(pos)map.setView(pos,16)};
todos.onchange=drawMap;
drawMap();
