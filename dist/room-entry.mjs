import {VENUE_THEMES, DEFAULT_THEME} from './venue-themes.mjs';
import {ROOM_CAPACITIES} from './venue-layout.mjs';

const platformHosts = {
  cctv: 'tv.cctv.com',
  huya: 'www.huya.com',
  bili: 'live.bilibili.com',
  douyin: 'live.douyin.com',
  douyu: 'www.douyu.com',
};

// Only switch platforms for a complete, recognized official link.
export function livePlatform(value) {
  try {
    const url = new URL(value);
    const platform = Object.keys(platformHosts).find(key => platformHosts[key] === url.hostname);
    return platform && normalizeLiveRoom(platform, value) ? platform : null;
  } catch { return null; }
}

export function normalizeLiveRoom(platform, value) {
  if (!Object.hasOwn(platformHosts, platform)) return null;
  let roomId = String(value ?? '').trim();
  if (!/^[\w-]{1,64}$/.test(roomId)) {
    try {
      const url = new URL(roomId);
      if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hostname !== platformHosts[platform]) return null;
      const parts = url.pathname.split('/').filter(Boolean);
      if(platform==='cctv'&&parts[0]==='live')parts.shift();
      if (parts.length !== 1) return null;
      roomId = parts[0];
    } catch { return null; }
  }
  if(platform==='cctv')return ['cctv5','cctv5plus'].includes(roomId)?roomId:null;
  return /^[\w-]{1,64}$/.test(roomId) ? roomId : null;
}

export function parseRoomEntry(value) {
  if (!value || !['host', 'guest', 'public'].includes(value.mode)) return null;
  const entry = {mode: value.mode};
  if (entry.mode !== 'public') {
    entry.room = String(value.room ?? '').trim().toUpperCase();
    if (!/^[A-Z0-9]{4,16}$/.test(entry.room)) return null;
  }
  if (entry.mode !== 'guest') {
    entry.platform = value.platform;
    entry.roomId = normalizeLiveRoom(entry.platform, value.roomId);
    if (!entry.roomId) return null;
  }
  entry.theme = Object.hasOwn(VENUE_THEMES, value.theme) ? value.theme : DEFAULT_THEME;
  entry.capacity = ROOM_CAPACITIES.includes(Number(value.capacity)) ? Number(value.capacity) : ROOM_CAPACITIES[0];
  return entry;
}
