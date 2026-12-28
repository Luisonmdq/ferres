// Instalación como aplicación y actualización automática.
// Para publicar una versión nueva: cambiar el número de version.txt.
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');
let version=null;
const pie=document.body.appendChild(el('div',{className:'mu',id:'version'}));
async function revisar(){
  try{
    const v=(await fetch('version.txt',{cache:'no-store'}).then(r=>r.ok?r.text():Promise.reject())).trim();
    pie.textContent='Versión '+v;
    if(version&&v!==version&&!navegando)location.reload();
    version=version||v;
  }catch(e){} // sin conexión: se sigue con lo guardado
}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')revisar()});
revisar();
