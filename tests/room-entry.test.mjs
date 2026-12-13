import assert from 'node:assert/strict';
import test from 'node:test';
import {livePlatform, normalizeLiveRoom, parseRoomEntry} from '../dist/room-entry.mjs';

test('normalizes room numbers and official links to the same room', () => {
  for (const [platform, host, id] of [
    ['huya', 'www.huya.com', '660000'],
    ['bili', 'live.bilibili.com', '6'],
    ['douyin', 'live.douyin.com', 'channel_123'],
    ['douyu', 'www.douyu.com', '9999'],
  ]) {
    assert.equal(livePlatform(`https://${host}/${id}?from=share`),platform);
    assert.equal(normalizeLiveRoom(platform, `  ${id}  `), id);
    assert.equal(normalizeLiveRoom(platform, `https://${host}/${id}/?from=share`), id);
  }
});

test('rejects empty, oversized and mismatched live sources before connecting', () => {
  for (const input of ['', 'bad room', 'x'.repeat(65), 'https://www.huya.com/', 'https://www.huya.com/123/456', 'https://evil.test/123', 'http://www.huya.com/123', 'https://live.bilibili.com/123']) {
    assert.equal(normalizeLiveRoom('huya', input), null, input);
  }
  assert.equal(normalizeLiveRoom('unknown', '123'), null);
});

test('restores invitation, theme and capacity while validating URL parameters', () => {
  assert.deepEqual(parseRoomEntry({mode:'guest',room:' abc123 ',theme:'football',capacity:'16'}),
    {mode:'guest',room:'ABC123',theme:'football',capacity:16});
  assert.equal(parseRoomEntry({mode:'guest',room:'bad room'}), null);
  assert.equal(parseRoomEntry({mode:'public',platform:'invalid',roomId:'123'}), null);
  assert.equal(parseRoomEntry({mode:'admin',room:'ABC123'}), null);
  const entry=parseRoomEntry({mode:'public',platform:'huya',roomId:'https://www.huya.com/660000',theme:'invalid',capacity:500});
  assert.deepEqual(entry,{mode:'public',platform:'huya',roomId:'660000',theme:'esports',capacity:6});
});

test('only complete official links can override a platform selection', () => {
  for(const value of ['1234','https://www.huya.com.example.com/123','https://user@live.bilibili.com/1',
    'https://live.douyin.com:8443/1','https://www.douyu.com/','http://www.huya.com/123']){
    assert.equal(livePlatform(value),null,value);
  }
});
