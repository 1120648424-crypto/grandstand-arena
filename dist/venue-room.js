export function createVenueRoom({update, receive}) {
  const availability = ()=>fetch(new URL('./arena-mode', import.meta.url),{cache:'no-store'})
    .then(response => response.ok && response.headers.get('X-Venue-Rooms') === '1')
    .catch(() => false);
  let stream;
  let session;
  let revision = 0;
  let state,moveSeq=0;

  function publish(status, selection, members = {}) {
    state = {status, ...selection, selfId: null, players: [], ...members};
    update(state);
  }

  async function join({theme, capacity, scope='default', platform, roomId,hostKey}) {
    const attempt = ++revision;
    stream?.close();
    session = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
    const selection = {theme, capacity, scope};
    publish('connecting', selection);
    const available = await availability();
    if (attempt !== revision) return;
    if (!available) {
      publish('local', selection);
      return;
    }

    const url = new URL('./arena-room/events', import.meta.url);
    url.search = new URLSearchParams({...selection, session,...(hostKey?{hostKey}:{}),...(platform&&roomId?{platform,roomId}:{})});
    const connection = new EventSource(url);
    stream = connection;
    connection.addEventListener('room', event => {
      if (attempt === revision) publish('joined', selection, JSON.parse(event.data));
    });
    connection.addEventListener('full', () => {
      connection.close();
      if (attempt === revision) publish('full', selection);
    });
    connection.onerror = () => {
      if (attempt === revision && state.status !== 'full') publish('connecting', selection);
    };
    for (const type of ['move', 'chat', 'voiceNote', 'reaction', 'game','fan']) {
      connection.addEventListener(type, event => {
        if (attempt !== revision || state.status !== 'joined') return;
        const data = JSON.parse(event.data);
        if(type==='chat'||type==='voiceNote'||type==='game'||type==='fan'||data.id!==state.selfId)receive(type,data);
      });
    }
  }

  async function action(type, fields = {}) {
    if (state?.status === 'local') return type==='voiceNote'?503:204;
    if (state?.status !== 'joined') return 503;
    const attempt = revision;
    if(type==='move')fields={...fields,seq:++moveSeq};
    const {theme, capacity, scope, selfId} = state;
    const url = new URL('./arena-room/action', import.meta.url);
    let query=fields,body;
    if(type==='voiceNote'){
      query={label:fields.label||''};
      body=fields.blob;
    }else if(type==='fan'){
      query={};
      body=JSON.stringify(fields);
    }
    url.search = new URLSearchParams({...query, theme, capacity, scope, session, selfId, action: type});
    try {
      const response = await fetch(url, {method: 'POST',body});
      return attempt === revision && selfId === state?.selfId ? response.status : 503;
    } catch {
      return 503;
    }
  }

  function leave(){
    revision++;
    stream?.close();stream=undefined;
    session=undefined;state=undefined;
  }
  return {join, action, leave};
}
