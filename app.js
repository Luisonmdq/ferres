// Lista, fichas, pedidos y copia de seguridad
const KEY='ferre-mdp-v1';
const fresh=()=>({v:3,routes:D.routes.map(r=>({n:r.n,ids:r.ids.slice()})),edits:{},extra:{},removed:[]});
const START='-37.98552,-57.55840';
function reorder(s){const rank={};D.routes.forEach(r=>r.ids.forEach((id,i)=>rank[id]=i));
s.routes.forEach(r=>{let last=-1;const key=new Map(r.ids.map(id=>{if(id in rank)last=rank[id];return [id,id in rank?last:last+.5]}));r.ids.sort((a,b)=>key.get(a)-key.get(b))});s.v=3;return s}
function upgrade(s){if(s.v===3)return s;if(s.v===2)return reorder(JSON.parse(JSON.stringify(s)));const out=fresh(),gone=new Set((s.removed||[]).map(x=>x.id));out.edits=s.edits||{};out.extra=s.extra||{};
out.routes.forEach((r,i)=>{r.ids=r.ids.filter(id=>!gone.has(id));(s.routes[i]?s.routes[i].ids:[]).forEach(id=>{if(out.extra[id])r.ids.push(id)})});
out.removed=(s.removed||[]).map(x=>({id:x.id,r:Math.max(0,out.routes.findIndex((r,i)=>D.routes[i].ids.includes(x.id)))}));return out}
let S=fresh(),cur=0,open=new Set(),canSave=true;
try{const s=JSON.parse(localStorage.getItem(KEY));if(s&&s.routes){S=upgrade(s);if(S!==s)localStorage.setItem(KEY,JSON.stringify(S))}}catch(e){canSave=false}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){msg.textContent='No se pudo guardar en este navegador.'}};
// "No existe" queda anotado por local y también por nombre y dirección, para reconocerlo si se vuelve a cargar
const huella=f=>(f.n+'|'+f.dir).normalize('NFD').replace(/[^a-z0-9|]/gi,'').toLowerCase();
const get=id=>{const f=Object.assign({},D.base[id]||S.extra[id],S.edits[id]);if(S.noex&&S.noex[huella(f)])f.noex=true;return f};
const noExiste=(id,si)=>{const h=huella(get(id));S.noex=S.noex||{};if(si)S.noex[h]=true;else delete S.noex[h];set(id,'noex',si)};
const set=(id,k,v)=>{(S.edits[id]=S.edits[id]||{})[k]=v;save()};
const el=(t,p={},...c)=>{const e=Object.assign(document.createElement(t),p);e.append(...c);return e};
const point=id=>{const f=get(id),b=D.base[id];return b&&f.dir===b.dir?b.ll:f.dir+', Mar del Plata, Argentina'};
const link=(txt,href,cls='btn')=>el('a',{href,target:'_blank',rel:'noopener',className:cls,textContent:txt});
const maps=(ids,from)=>{const p=ids.map(point),d=p.pop();return 'https://www.google.com/maps/dir/?api=1&travelmode=driving'+(from?'&origin='+from:'')+'&destination='+encodeURIComponent(d)+(p.length?'&waypoints='+encodeURIComponent(p.join('|')):'')};
function drawLinks(){
 const r=S.routes[cur],pend=r.ids.filter(i=>!get(i).vis&&!get(i).no&&!get(i).noex),cierran=r.ids.filter(i=>get(i).noex).length,fuera=r.ids.filter(i=>get(i).no&&!get(i).vis&&!get(i).noex).length;links.replaceChildren(el('p',{className:'mu',textContent:pend.length+' pendientes de '+r.ids.length+(fuera?' ('+fuera+' sin marcar para ir)':'')+(cierran?' ('+cierran+' no existen)':'')+'. Se empieza en Libertad y San Juan. Una vez que marcás visitadas, sale desde donde estás.'}));
 for(let i=0;i<pend.length;i+=10){const t=pend.slice(i,i+10);links.append(link('Tramo '+(i/10+1)+': '+get(t[0]).n+' → '+get(t[t.length-1]).n,maps(t,!i&&!r.ids.some(x=>get(x).vis)?START:''),'btn go'))}
 links.append(link('Volver a Libertad y San Juan','https://www.google.com/maps/dir/?api=1&travelmode=driving&destination='+START));
}
function field(id,k,label,type){const i=el(type==='area'?'textarea':'input',{value:get(id)[k]||''});if(type==='tel')i.inputMode='tel';i.oninput=()=>{set(id,k,i.value);if(k==='dir')drawLinks()};if(k==='tel'||k==='wa')i.onchange=draw;const l=el('label',{},label,i);return type==='area'?el('div',{},l,microfono(i)):l}
const waNum=s=>{let n=s.replace(/\D/g,'').replace(/^54 ?9?/,'').replace(/^0/,'').replace(/^22315/,'223').replace(/^15/,'223');if(n.length===7)n='223'+n;return '549'+n};
// Para marcar o desmarcar "Ya fui" hay que mantener apretado 2 segundos (evita toques sin querer)
const APRETAR=2000;
let cartelito=null,borrarCartel=null;
function avisar(t){
  if(!cartelito){cartelito=el('div',{id:'cartelito',role:'status'});document.body.append(cartelito)}
  cartelito.textContent=t;cartelito.hidden=false;
  clearTimeout(borrarCartel);borrarCartel=setTimeout(()=>{cartelito.hidden=true},1800);
}
function mantener(e,accion){
  let reloj=null,x=0,y=0;
  const soltar=()=>{clearTimeout(reloj);reloj=null;e.classList.remove('apretando')};
  const empezar=()=>{soltar();e.classList.add('apretando');reloj=setTimeout(()=>{soltar();if(navigator.vibrate)navigator.vibrate(60);accion()},APRETAR)};
  const corto=()=>{if(reloj)avisar('Mantené apretado 2 segundos');soltar()};
  e.classList.add('mantener');
  e.addEventListener('pointerdown',v=>{if(v.button)return;x=v.clientX;y=v.clientY;empezar()});
  e.addEventListener('pointerup',corto);
  ['pointercancel','pointerleave','blur'].forEach(t=>e.addEventListener(t,soltar));
  e.addEventListener('pointermove',v=>{if(reloj&&Math.hypot(v.clientX-x,v.clientY-y)>12)soltar()}); // estabas deslizando
  e.addEventListener('keydown',v=>{if((v.key===' '||v.key==='Enter')&&!v.repeat){v.preventDefault();empezar()}});
  e.addEventListener('keyup',v=>{if(v.key===' '||v.key==='Enter'){v.preventDefault();corto()}});
  e.addEventListener('click',v=>v.preventDefault()); // un toque solo no cambia nada
  e.addEventListener('contextmenu',v=>v.preventDefault());
  return e;
}
function card(id,n){
 const f=get(id),r=S.routes[cur];
 const chk=el('input',{type:'checkbox',checked:!!f.vis,ariaLabel:'Visitada '+f.n});
 mantener(chk,()=>{set(id,'vis',!get(id).vis);draw()});
 const d=el('details',{open:open.has(id)},el('summary',{},el('b',{textContent:n+'. '+f.n}),el('br'),el('small',{textContent:f.dir+(f.noex?' · ❌ No existe':'')})));
 d.ontoggle=()=>{d.open?open.add(id):open.delete(id)};
 const row=el('div',{className:'row'});
 if(f.tel)row.append(link('Llamar','tel:'+f.tel.replace(/[^\d+]/g,'')));
 if(f.wa)row.append(link('WhatsApp','https://wa.me/'+waNum(f.wa)));
 row.append(link('Ir solo acá',maps([id])));
 d.append(row,field(id,'dir','Dirección'),field(id,'contacto','Contacto'),field(id,'tel','Teléfono','tel'),field(id,'wa','WhatsApp','tel'),field(id,'notas','Notas','area'));
 const ped=f.ped||[];
 const pd=el('details',{},el('summary',{textContent:'Pedidos ('+ped.length+')'}));pd.open=open.has(id+'p');pd.ontoggle=()=>{pd.open?open.add(id+'p'):open.delete(id+'p')};
 ped.forEach((p,i)=>{const x=el('button',{textContent:'Borrar',type:'button'});x.onclick=()=>{set(id,'ped',ped.filter((_,j)=>j!==i));draw()};pd.append(el('div',{className:'row'},el('span',{textContent:p.f+' · '+p.c+' × '+p.p}),x))});
 const pp=el('input',{placeholder:'Producto'}),pc=el('input',{placeholder:'Cantidad'}),pa=el('button',{textContent:'Cargar pedido'});
 pa.onclick=()=>{if(!pp.value.trim())return;set(id,'ped',ped.concat({p:pp.value.trim(),c:pc.value.trim()||'1',f:new Date().toLocaleDateString('es-AR')}));draw()};
 pd.append(pp,pc,pa);
 if(f.wa&&ped.length)pd.append(link('Enviar pedido por WhatsApp','https://wa.me/'+waNum(f.wa)+'?text='+encodeURIComponent('Pedido:\n'+ped.map(p=>p.c+' × '+p.p).join('\n'))));
 d.append(pd);
 const move=s=>{const i=r.ids.indexOf(id),j=i+s;if(j<0||j>=r.ids.length)return;[r.ids[i],r.ids[j]]=[r.ids[j],r.ids[i]];save();draw()};
 const up=el('button',{textContent:'↑ Subir'}),dn=el('button',{textContent:'↓ Bajar'}),sel=el('select',{ariaLabel:'Recorrido'},...S.routes.map((x,i)=>el('option',{value:i,textContent:x.n,selected:i===cur}))),del=el('button',{textContent:f.noex?'Sí existe':'❌ No existe'});
 up.onclick=()=>move(-1);dn.onclick=()=>move(1);
 sel.onchange=()=>{r.ids.splice(r.ids.indexOf(id),1);S.routes[sel.value].ids.push(id);save();draw()};
 del.onclick=()=>{noExiste(id,!f.noex);draw()};
 d.append(el('div',{className:'row'},up,dn,del),el('label',{},'Pasar a otro recorrido',sel));
 const cm=el('input',{type:'checkbox',checked:!!f.compro&&!f.noex,disabled:!!f.noex});
 cm.onchange=()=>{set(id,'compro',cm.checked);draw()};
 return el('div',{className:'st'+(f.vis||f.no||f.noex?' done':'')+(f.noex?' noex':'')},chk,d,el('label',{className:'compro'},cm,'Compró'));
}
function fillAfter(){const ids=S.routes[ar.value].ids;ap.replaceChildren(el('option',{value:-1,textContent:'Al principio'}),...ids.map((i,k)=>el('option',{value:k,textContent:(k+1)+'. '+get(i).n})));ap.value=ids.length-1}
function draw(){
 setTimeout(()=>window.drawMap&&drawMap());
 tabs.replaceChildren(...S.routes.map((r,i)=>{const b=el('button',{textContent:r.n+' ('+r.ids.length+')',className:i===cur?'on':''});b.onclick=()=>{cur=i;ar.value=i;draw()};return b}));
 drawLinks();
 list.replaceChildren(...S.routes[cur].ids.map((id,i)=>card(id,i+1)));
 if(S.removed.length){const u=el('button',{textContent:'Recuperar la última eliminada ('+S.removed.length+')',className:'btn'});u.onclick=()=>{const x=S.removed.pop();S.routes[x.r].ids.push(x.id);save();draw()};list.append(u)}
 const v=ar.value||cur;ar.replaceChildren(...S.routes.map((r,i)=>el('option',{value:i,textContent:r.n})));ar.value=v;fillAfter();
}
ar.onchange=fillAfter;
add.onsubmit=e=>{e.preventDefault();const id='x'+Date.now();S.extra[id]={n:an.value.trim(),dir:ad.value.trim(),tel:at.value.trim()};cur=+ar.value;S.routes[cur].ids.splice(+ap.value+1,0,id);save();add.reset();ar.value=cur;draw()};
cp.onclick=async()=>{bk.value=JSON.stringify(S);bk.select();try{await navigator.clipboard.writeText(bk.value);msg.textContent='Copiado.'}catch(e){msg.textContent='Mantené apretado el texto y copialo.'}};
rs.onclick=()=>{try{const s=JSON.parse(bk.value);if(!s.routes.every(r=>Array.isArray(r.ids)))throw 0;S=upgrade(s);cur=0;save();draw();msg.textContent='Restaurado.'}catch(e){msg.textContent='Ese texto no es una copia válida.'}};
draw();
if(!canSave)msg.textContent='Este navegador no permite guardar datos.';
