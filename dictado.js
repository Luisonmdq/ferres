// Dictado: pasa lo que decís a texto y lo agrega a la nota. Usa el reconocimiento de voz del navegador.
const Voz=window.SpeechRecognition||window.webkitSpeechRecognition;
let dictando=null;
function microfono(campo){
  const b=document.createElement('button');
  b.type='button';b.className='mic';
  const aviso=document.createElement('small');aviso.setAttribute('role','status');
  const caja=document.createElement('div');caja.className='dictado';caja.append(b,aviso);
  if(!Voz){aviso.textContent='Este navegador no permite dictar acá: usá el micrófono del teclado.';b.hidden=true;return caja}
  const quieto='🎤 Dictar';b.textContent=quieto;
  b.onclick=()=>{
    if(dictando){const otro=dictando.boton===b;dictando.r.stop();if(otro)return;}
    const r=new Voz();r.lang='es-AR';r.interimResults=false;r.continuous=false;
    r.onresult=e=>{
      const dicho=[...e.results].map(x=>x[0].transcript).join(' ').trim();if(!dicho)return;
      campo.value=(campo.value.trim()?campo.value.trim()+'. ':'')+dicho[0].toUpperCase()+dicho.slice(1);
      campo.dispatchEvent(new Event('input')); // lo guarda igual que si lo escribieras
      aviso.textContent='Guardado.';
    };
    r.onerror=e=>{aviso.textContent={'not-allowed':'Falta permitir el micrófono.','network':'Sin internet no se puede dictar.','no-speech':'No escuché nada, probá de nuevo.','audio-capture':'No se encontró el micrófono.'}[e.error]||'No se pudo dictar, probá de nuevo.'};
    r.onend=()=>{b.textContent=quieto;b.classList.remove('oyendo');if(dictando&&dictando.r===r)dictando=null};
    try{r.start()}catch(e){aviso.textContent='Probá de nuevo en un segundo.';return}
    dictando={r,boton:b};b.textContent='⏹ Escuchando…';b.classList.add('oyendo');aviso.textContent='';
  };
  return caja;
}
