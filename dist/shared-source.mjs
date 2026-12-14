import {livePlatform,normalizeLiveRoom} from './room-entry.mjs';

// Only known players and direct media are embedded. Other pages require a click.
export function sharedSource(input){
 if(typeof input!=='string'||input.length>2048)return null;
 let url;
 try{url=new URL(input.trim());}catch{return null;}
 if(url.protocol!=='https:'||url.username||url.password||url.port)return null;
 const {hostname:host,pathname:path,href}=url;
 const live=livePlatform(href);
 if(live==='cctv')return {kind:'external',id:href,href,host};
 if(live)return {kind:live,id:normalizeLiveRoom(live,href),href,host};
 const youTube=host==='youtu.be'?path.slice(1):['youtube.com','www.youtube.com','m.youtube.com'].includes(host)?
  url.searchParams.get('v')||path.match(/^\/(?:live|embed|shorts)\/([-\w]+)/)?.[1]:null;
 if(/^[-\w]{11}$/.test(youTube||''))return {kind:'youtube',id:youTube,href,host};
 const bv=host==='www.bilibili.com'&&path.match(/^\/video\/(BV[a-zA-Z0-9]{10})(?:\/|$)/)?.[1];
 if(bv)return {kind:'bvideo',id:bv,href,host};
 if(['www.twitch.tv','twitch.tv'].includes(host)&&/^\/\w{1,32}\/?$/.test(path))
  return {kind:'twitch',id:path.split('/')[1],href,host};
 return {kind:/\.(mp4|webm|m3u8|m4v|mov|ogg)$/i.test(path)?'video':'external',id:href,href,host};
}
