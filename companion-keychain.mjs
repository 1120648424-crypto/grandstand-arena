import {knownProvider} from './dist/model-providers.mjs';
import {spawn} from 'node:child_process';

function security(args,input=''){
  return new Promise((resolve,reject)=>{
    const child=spawn('/usr/bin/security',args,{stdio:['pipe','pipe','ignore'],timeout:20000});
    let output='';
    child.stdout.on('data',chunk=>{output+=chunk;});
    child.on('error',reject);
    child.stdin.on('error',reject);
    child.on('close',code=>{
      if(code===0)resolve(output.trim());
      else if(code===44&&args[0]!=='-i')resolve('');
      else reject(Error('Keychain unavailable'));
    });
    child.stdin.end(input);
  });
}

export const validKey=(key,id='deepseek')=>knownProvider(id)&&typeof key==='string'&&
 (id==='gemini'?/^[A-Za-z0-9_.-]{16,256}$/:/^sk-[A-Za-z0-9_-]{10,256}$/).test(key);

// One atomic keychain record. Old on:sk-... entries still work without migration.
export function decodeSettings(value){
  const [mode,...fields]=value.split(':');
  if(mode==='v2'){
    const [selected,enabled,...entries]=fields;
    if(!knownProvider(selected)||!['on','off'].includes(enabled)||entries.length%2)throw Error('Invalid settings');
    const keys={};
    for(let i=0;i<entries.length;i+=2){
      if(!validKey(entries[i+1],entries[i]))throw Error('Invalid stored key');
      keys[entries[i]]=entries[i+1];
    }
    if(!keys[selected])throw Error('Missing provider');
    return {key:keys[selected],provider:selected,cloud:enabled==='on',keys};
  }
  if(fields.length!==1||!validKey(fields[0])||!['on','off'].includes(mode))throw Error('Invalid keychain item');
  return {key:fields[0],cloud:mode==='on'};
}

// Store the provider preference with the secret so turning off cloud mode survives restarts.
export function createVault(service='com.grandstand.arena.DeepSeek'){
  if(!/^[A-Za-z0-9.-]+$/.test(service))throw Error('Invalid keychain service');
  const identity=['-a','arena-companion','-s',service];
  async function read(){
    const value=await security(['find-generic-password',...identity,'-w']);
    if(!value)return null;
    return decodeSettings(value);
  }
  return {
    read,
    async save(key,cloud,provider='deepseek',keys){
      if(!validKey(key,provider))throw Error('Invalid key');
      if(keys&&(keys[provider]!==key||Object.entries(keys).some(([id,k])=>!validKey(k,id))))throw Error('Invalid keys');
      const data=keys?['v2',provider,cloud?'on':'off',...Object.entries(keys).flat()].join(':'):(cloud?'on:':'off:')+key;
      // Feed the command via stdin so the secret never appears in process arguments.
      const command=['add-generic-password',...identity,'-U','-w',data];
      await security(['-i'],command.join(' ')+'\n');
      const stored=await read();
      if(stored?.key!==key||stored.cloud!==cloud||(keys&&JSON.stringify(stored.keys)!==JSON.stringify(keys)))throw Error('Keychain write failed');
    },
    async remove(){
      await security(['delete-generic-password',...identity]);
    }
  };
}
