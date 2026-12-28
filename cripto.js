// Cifrado de la lista (AES-GCM, clave derivada con PBKDF2). La clave no se guarda en ningún archivo.
const b64=u=>{let s='';new Uint8Array(u).forEach(b=>s+=String.fromCharCode(b));return btoa(s)};
const des64=t=>Uint8Array.from(atob(t),c=>c.charCodeAt(0));
async function derivar(clave,sal){
  const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(clave.normalize()),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt:sal,iterations:600000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function cifrar(texto,clave){
  const sal=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const datos=await crypto.subtle.encrypt({name:'AES-GCM',iv},await derivar(clave,sal),new TextEncoder().encode(texto));
  return JSON.stringify({v:1,sal:b64(sal),iv:b64(iv),datos:b64(datos)});
}
const abrir=async(caja,llave)=>new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:des64(caja.iv)},llave,des64(caja.datos)));
