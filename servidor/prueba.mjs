// Prueba automática del servidor. Con el servidor encendido: npm run prueba:red
import assert from 'node:assert';
import { lerpAngulo, muestrear, vistaDesde } from '../src/red/interpolacion.js';
import { HZ, MAX_JUGADORES } from '../src/red/protocolo.js';
const U=process.env.U??'ws://localhost:8787/red', esp=ms=>new Promise(r=>setTimeout(r,ms));
async function cli(saludo){const ws=new WebSocket(U);const m=[];ws.onmessage=e=>m.push(JSON.parse(e.data));await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});ws.send(JSON.stringify(saludo));await esp(150);return{ws,m,ult:t=>m.filter(x=>x.t===t).at(-1),env:o=>ws.send(JSON.stringify(o))}}
assert(Math.abs(lerpAngulo(3.1,-3.1,.5))>3.1);
assert.equal(muestrear([{ms:0,x:0,y:0,z:0,a:0},{ms:50,x:1,y:0,z:0,a:0}],25).x,.5);
// mira a -z: cámara delante, a su izquierda, detrás y a su derecha
assert.deepEqual([[0,-1],[-1,0],[0,1],[1,0]].map(([x,z])=>vistaDesde(x,z,0)),[0,2,4,6]);
const a=await cli({t:'crear',modo:'coop',nombre:'A'}); const sala=a.ult('bienvenida').sala;
const b=await cli({t:'unir',sala:sala.toLowerCase(),nombre:'B'});
assert.equal(b.ult('bienvenida').jugadores.length,2); assert.equal(a.ult('entra').nombre,'B');
let x=2; for(let i=0;i<30;i++){x+=5.2/HZ;a.env({t:'estado',x,y:0,z:5,a:0});await esp(1000/HZ)}
await esp(120); assert(!a.ult('corregir'),'corrección falsa'); assert(Math.abs(b.ult('foto').j.find(j=>j[0]===1)[1]-x)<.01);
a.env({t:'estado',x:45,y:0,z:5,a:0}); await esp(100); assert(a.ult('corregir'),'teletransporte aceptado');
a.env({t:'estado',x:null,y:0,z:5,a:0}); a.ws.send('basura');
b.env({t:'estado',x:0,y:0,z:5,a:0}); await esp(100); assert(b.ult('corregir'),'pared aceptada');
const c=await cli({t:'unir',sala:'ZZZZZ'}); assert.equal(c.ult('error').texto,'Esa sala no existe');
const resto=await Promise.all(Array.from({length:MAX_JUGADORES-2},()=>cli({t:'unir',sala})));assert.equal(new Set(resto.at(-1).ult('bienvenida').jugadores.map(j=>j.color)).size,MAX_JUGADORES,'colores repetidos');const f=await cli({t:'unir',sala});assert.equal(f.ult('error').texto,'La sala está llena');
assert((await (await fetch(U.replace('ws','http').replace('/red','/estado'))).json()).jugadores>=MAX_JUGADORES); b.ws.close(); await esp(150); assert.equal(a.ult('sale').id,2);
const h=U.replace('ws','http').replace('/red',''); assert([400,404].includes((await fetch(h+'/..%2fpackage.json')).status)); // 400: lo para Cloudflare
assert.equal(a.ult('bienvenida').mapa,'estacion');
const s=await cli({t:'crear',modo:'duelo',mapa:'salon'}),s2=await cli({t:'unir',sala:s.ult('bienvenida').sala});
assert.equal(s2.ult('bienvenida').mapa,'salon');
assert.equal((await cli({t:'crear',modo:'coop',mapa:'nada'})).ult('error').texto,'Mapa desconocido');
// color pedido: se respeta si está libre; ocupado o inválido, el primero que quede
const k=await cli({t:'crear',modo:'duelo',color:6}),ks=k.ult('bienvenida').sala,suyo=w=>{const m=w.ult('bienvenida');return m.jugadores.find(j=>j.id===m.id).color};
assert.equal(suyo(k),6); const pedidos=[]; for(const color of [6,9,99,-1,'2',1.5]) pedidos.push(suyo(await cli({t:'unir',sala:ks,color})));
assert.deepEqual(pedidos,[0,9,1,2,3,4]);
console.log('TODO OK',sala); process.exit(0);
