// Mapa de OpenStreetMap, posición y recorrido por las calles
const SERVICIO='https://router.project-osrm.org/route/v1/driving/'; // gratuito, sin garantías
const PROXIMAS=5;      // paradas que se dibujan por delante
const DESVIO=60;       // metros fuera de la línea para recalcular
const ESPERA=10000;    // milisegundos mínimos entre pedidos
const COLORES=['#d32f2f','#1a63d6','#1d8e3c','#8e24aa'];

const map=L.map('map').setView([-37.9855,-57.5584],13);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(map);
const marcas=L.layerGroup().addTo(map);
let linea=null,miPunto=null,pos=null,vigia=null,navegando=false,ultimo=0,clave='',pantalla=null,reintento=null;

const coord=id=>{const m=/^(-?\d+\.\d+),(-?\d+\.\d+)$/.exec(point(id));return m?[+m[1],+m[2]]:null};
const pendientes=()=>S.routes[cur].ids.filter(i=>!get(i).vis&&coord(i)).slice(0,PROXIMAS);
const aviso=t=>{estado.textContent=t};

function drawMap(){
  marcas.clearLayers();
  S.routes.forEach((r,ri)=>{
    if(ri!==cur&&!todos.checked)return;
    r.ids.forEach((id,n)=>{
      const c=coord(id);if(!c)return;
      const f=get(id);
      const m=L.circleMarker(c,{radius:9,weight:2,color:'#fff',fillOpacity:1,fillColor:f.vis?'#888':COLORES[ri%4]}).addTo(marcas);
      m.bindTooltip(String(n+1));
      m.bindPopup(()=>{
        const d=el('div',{className:'pop'},el('b',{textContent:(n+1)+'. '+f.n}),el('div',{textContent:f.dir}));
        const v=el('button',{textContent:f.vis?'Desmarcar visitada':'✔ Visitada'});
        v.onclick=()=>{set(id,'vis',!f.vis);map.closePopup();draw();if(navegando)calcular(true)};
        const ficha=el('button',{textContent:'Ver ficha'});
        ficha.onclick=()=>{cur=ri;open.add(id);draw();setTimeout(()=>list.children[n].scrollIntoView({behavior:'smooth'}),50)};
        d.append(v,ficha,link('Ir con Google Maps',maps([id])));
        if(f.tel)d.append(link('Llamar '+f.tel,'tel:'+f.tel.replace(/[^\d+]/g,'')));
        return d;
      });
    });
  });
  if(navegando&&pendientes().join()!==clave)calcular(true);
}

async function calcular(forzar){
  if(!pos)return;
  const falta=ESPERA-(Date.now()-ultimo);
  if(falta>0){clearTimeout(reintento);reintento=setTimeout(()=>navegando&&(forzar||!linea||desvio(pos)>DESVIO)&&calcular(forzar),falta);return}
  const ids=pendientes();
  clave=ids.join();
  if(linea){linea.remove();linea=null}
  if(!ids.length){aviso('No quedan paradas pendientes en este recorrido.');return}
  ultimo=Date.now();
  const puntos=[pos,...ids.map(coord)].map(p=>p[1]+','+p[0]).join(';');
  try{
    const r=await fetch(SERVICIO+puntos+'?overview=full&geometries=geojson').then(x=>x.json());
    if(r.code!=='Ok')throw new Error(r.code);
    if(!navegando||ids.join()!==clave)return;
    if(linea)linea.remove();
    linea=L.polyline(r.routes[0].geometry.coordinates.map(c=>[c[1],c[0]]),{color:'#1a63d6',weight:6,opacity:.7}).addTo(map);
    aviso('Próxima: '+get(ids[0]).n+' ('+get(ids[0]).dir+') · '+(r.routes[0].legs[0].distance/1000).toFixed(1)+' km');
  }catch(e){
    clave='';
    aviso('No se pudo calcular el camino. Se reintenta solo; si sigue, usá Google Maps.');
  }
}

// distancia en metros de un punto a la línea dibujada
function desvio(p){
  const k=111320,kx=k*Math.cos(p[0]*Math.PI/180),pts=linea.getLatLngs();
  let min=Infinity;
  for(let i=1;i<pts.length;i++){
    const ax=(pts[i-1].lng-p[1])*kx,ay=(pts[i-1].lat-p[0])*k;
    const dx=(pts[i].lng-p[1])*kx-ax,dy=(pts[i].lat-p[0])*k-ay;
    const t=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/(dx*dx+dy*dy||1)));
    min=Math.min(min,Math.hypot(ax+t*dx,ay+t*dy));
  }
  return min;
}

function ubicar(){
  if(vigia!==null)return;
  if(!navigator.geolocation){aviso('Este navegador no da la ubicación.');return}
  vigia=navigator.geolocation.watchPosition(g=>{
    const primera=!pos;
    pos=[g.coords.latitude,g.coords.longitude];
    if(!miPunto)miPunto=L.circleMarker(pos,{radius:10,color:'#000',weight:3,fillColor:'#ffd600',fillOpacity:1}).addTo(map);
    miPunto.setLatLng(pos);
    if(navegando){map.setView(pos,Math.max(map.getZoom(),16));if(!linea||desvio(pos)>DESVIO)calcular(false)}
    else if(primera)map.setView(pos,15);
  },e=>{
    // un corte de señal no detiene el seguimiento; la falta de permiso sí
    if(e.code===1){navigator.geolocation.clearWatch(vigia);vigia=null;aviso('Falta el permiso de ubicación.')}
    else aviso('Sin señal de ubicación por ahora…');
  },{enableHighAccuracy:true,maximumAge:2000});
}

async function pantallaEncendida(){try{pantalla=await navigator.wakeLock.request('screen')}catch(e){}}
document.addEventListener('visibilitychange',()=>{if(navegando&&document.visibilityState==='visible')pantallaEncendida()});

nav.onclick=()=>{
  navegando=!navegando;
  nav.textContent=navegando?'■ Terminar':'▶ Iniciar recorrido';
  if(navegando){aviso('Buscando tu ubicación…');ubicar();pantallaEncendida();calcular(true)}
  else{if(linea){linea.remove();linea=null}clave='';if(pantalla)pantalla.release();aviso('')}
};
yo.onclick=()=>{ubicar();if(pos)map.setView(pos,16)};
todos.onchange=drawMap;
drawMap();
