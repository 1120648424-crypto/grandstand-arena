import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createVault} from '../companion-keychain.mjs';

test('keychain survives reopening, local mode, and explicit removal',
  {skip:process.env.ARENA_KEYCHAIN_TEST!=='1'}, async t=>{
    const name='com.grandstand.arena.test.'+randomUUID();
    const store=createVault(name);
    t.after(()=>store.remove());
    assert.equal(await store.read(),null);
    const key='sk-'+randomUUID();
    await store.save(key,true);
    assert.deepEqual(await createVault(name).read(),{key,cloud:true});
    await store.save(key,false);
    assert.deepEqual(await createVault(name).read(),{key,cloud:false});
    await store.remove();
    assert.equal(await createVault(name).read(),null);
  });
