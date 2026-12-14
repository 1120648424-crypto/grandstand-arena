import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {configure,cloudReply} from '../deepseek.mjs';
import {decodeSettings} from '../companion-keychain.mjs';
import {providers} from '../dist/model-providers.mjs';

test('each provider uses its own URL, model and saved key; deletes are independent',async t=>{
 let record=decodeSettings('on:sk-original-test-key');
 const store={
  async read(){return record;},
  async save(key,cloud,provider,keys){record={key,cloud,provider,keys};},
  async remove(){record=null;}
 };
 async function change(action,provider,key){
  const result=await configure({},{action,provider,key},(status,data)=>({status,data}),store);
  assert.doesNotMatch(JSON.stringify(result),/test-key/);
  return result;
 }
 const hosts={openai:'api.openai.com',qwen:'dashscope.aliyuncs.com',gemini:'generativelanguage.googleapis.com'};
 const calls=[];
 let status=200;
 t.mock.method(globalThis,'fetch',async (url,options)=>{
  calls.push({host:new URL(url).host,key:options.headers.Authorization,body:JSON.parse(options.body)});
  return status===200?Response.json({choices:[{message:{content:'{"index":0,"reason":"争夺榜首"}'}}]}):new Response('',{status});
 });
 const res=new EventEmitter();
 const prompt={context:'观众',intent:'pick',schedule:['明天的比赛'],messages:[{role:'user',content:'推荐哪场？'}]};
 for(const [id,host] of Object.entries(hosts)){
  const key=(id==='gemini'?'AIza':'sk-')+id+'-test-key-123';
  const {data}=await change('connect',id,key);
  assert.equal(data.provider,id);
  assert.ok(data.savedProviders.includes('deepseek'));
  assert.equal(calls.at(-1).host,host);
  assert.equal(calls.at(-1).key,'Bearer '+key);
  assert.equal(calls.at(-1).body.model,providers[id].model);
  assert.deepEqual(await cloudReply(record.key,prompt,res,id),{provider:id,index:0,reason:'争夺榜首'});
  assert.match(calls.at(-1).body.messages[1].content,/明天的比赛/);
 }
 status=401;
 assert.equal((await change('connect','qwen','sk-bad-test-key')).status,401);
 assert.equal(record.provider,'gemini');
 assert.deepEqual(await cloudReply(record.key,prompt,res,'gemini'),{fallback:'密钥失效'});
 assert.equal((await change('connect','unknown','sk-xyz-test-key')).status,400);
 assert.equal(calls.length,8);
 await change('delete','qwen');
 assert.equal(record.provider,'gemini');
 assert.equal(record.keys.qwen,undefined);
 assert.equal(record.cloud,true);
 await change('delete','gemini');
 assert.equal(record.cloud,false);
 await change('resume','openai');
 assert.equal(record.key,'sk-openai-test-key-123');
 await change('resume','deepseek');
 assert.equal(record.key,'sk-original-test-key');
 assert.equal(calls.length,8);
});
