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

export const validKey=key=>/^sk-[A-Za-z0-9_-]{10,160}$/.test(key);

// Store the provider preference with the secret so turning off cloud mode survives restarts.
export function createVault(service='com.grandstand.arena.DeepSeek'){
  if(!/^[A-Za-z0-9.-]+$/.test(service))throw Error('Invalid keychain service');
  const identity=['-a','arena-companion','-s',service];
  async function read(){
    const value=await security(['find-generic-password',...identity,'-w']);
    if(!value)return null;
    const [mode,key]=value.split(':');
    if(!validKey(key)||!['on','off'].includes(mode))throw Error('Invalid keychain item');
    return {key,cloud:mode==='on'};
  }
  return {
    read,
    async save(key,cloud){
      if(!validKey(key))throw Error('Invalid key');
      // Feed the command via stdin so the secret never appears in process arguments.
      const command=['add-generic-password',...identity,'-U','-w',(cloud?'on:':'off:')+key];
      await security(['-i'],command.join(' ')+'\n');
      const stored=await read();
      if(stored?.key!==key||stored.cloud!==cloud)throw Error('Keychain write failed');
    },
    async remove(){
      await security(['delete-generic-password',...identity]);
    }
  };
}
