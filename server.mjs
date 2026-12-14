import {reactionTypes} from './dist/reaction-types.mjs';
import {broadcasts} from './broadcasts.mjs';
import {liveBoard,esportsBoard} from './live.mjs';
import {handleCompanion} from './companion-server.mjs';
import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createVenueRoomHandler} from './venue-rooms.mjs';
const root=fileURLToPath(new URL('./dist/',import.meta.url));
const handleVenueRoom=createVenueRoomHandler();
const clients=new Map(), counts=new Map();
function broadcast(event,data){for(const res of clients.values())res.write('event: '+event+'\ndata: '+JSON.stringify(data)+'\n\n')}
const server=http.createServer(async(req,res)=>{
const url=new URL(req.url,'http://localhost');
if(url.pathname==='/arena-broadcasts'){
  const games=await broadcasts();
  res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify({games}));return;
}
if(url.pathname==='/arena-schedule'||url.pathname==='/arena-live'||url.pathname==='/arena-esports'){
  const board=await (url.pathname==='/arena-esports'?esportsBoard():liveBoard(url.pathname==='/arena-schedule'));
  res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(board));return;
}
if(url.pathname==='/arena-mode'){res.setHeader('X-Venue-Rooms','1');res.end('shared');return}
if(url.pathname==='/arena-companion')return handleCompanion(req,res);
if(handleVenueRoom(req,res,url))return;
// Legacy single-file viewer. New clients use room-scoped events only.
if(url.pathname==='/arena-events'){
res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store'});const key=Symbol();clients.set(key,res);broadcast('audience',clients.size);
const timer=setInterval(()=>res.write(': heartbeat\n\n'),20000);
res.on('close',()=>{clearInterval(timer);clients.delete(key);broadcast('audience',clients.size)});return}
if(['/arena-react','/arena-chat'].includes(url.pathname)&&req.method==='POST'){
if(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host){res.writeHead(403).end();return}
if(url.pathname==='/arena-chat'){const message=(url.searchParams.get('message')||'').trim().slice(0,120);if(message)broadcast('chat',{message,voice:url.searchParams.get('voice')==='1'?'1':'0',id:url.searchParams.get('id')?.slice(0,64)});res.writeHead(204).end();return}
const type=url.searchParams.get('type');if(!reactionTypes.has(type)){res.writeHead(400).end();return}
const ip=req.socket.remoteAddress;if(!counts.has(ip)){counts.set(ip,true);setTimeout(()=>counts.delete(ip),300);broadcast('reaction',{type,team:(url.searchParams.get('team')||'').slice(0,40),faction:url.searchParams.get('faction')==='t'?'t':'ct',jersey:/^#[0-9a-f]{6}$/i.test(url.searchParams.get('jersey'))?url.searchParams.get('jersey'):null,seat:Math.min(47,Math.max(0,Number(url.searchParams.get('seat'))||0)),id:url.searchParams.get('id')?.slice(0,64)})}res.writeHead(204).end();return}
try{const file=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));if(!file.startsWith(root))throw Error();const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.mp3':'audio/mpeg','.gltf':'model/gltf+json','.bin':'application/octet-stream','.png':'image/png','.jpg':'image/jpeg','.json':'application/json'};if(req.method==='HEAD'){const info=await stat(file);res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Length':info.size}).end();return}const data=await readFile(file);res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(data)}catch{res.writeHead(404).end()}
});server.listen(Number(process.env.PORT)||4173,process.env.HOST||'127.0.0.1',()=>console.log('Arena running on port '+server.address().port));
