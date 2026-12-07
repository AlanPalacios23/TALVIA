import test from 'node:test';import assert from 'node:assert/strict';import {brand,brandFor,updateBrand} from '../scripts/bot-brand.mjs';
test('brand applies only to the configured bot and verifies default and Spanish metadata',async()=>{
 const calls=[],saved=new Map();const opts={token:'123:fixture_token_not_real_1234',username:'FixtureBot',fetcher:async(url,o)=>{const method=url.split('/').at(-1),b=JSON.parse(o.body);calls.push(method);assert.equal(o.redirect,'error');let result;
 if(method==='getMe')result={is_bot:true,username:'FixtureBot'};else{const key=method.slice(5),field=({Name:'name',Description:'description',ShortDescription:'short_description'})[key];const id=b.language_code+key;if(method.startsWith('set')){saved.set(id,b[field]);result=true;}else result={[field]:saved.get(id)||''};}return Response.json({ok:true,result});}};
 assert.equal((await updateBrand(opts)).verified,false);assert.ok(!calls.some(x=>x.startsWith('set')));
 assert.equal((await updateBrand({...opts,apply:true})).verified,true);assert.equal(calls.filter(x=>x.startsWith('set')).length,6);
 await assert.rejects(updateBrand({...opts,username:'OtherBot',apply:true}),/Identidad/);
 assert.ok(brand.description.length<=512&&brand.short_description.length<=120&&brand.name.length<=64);
});

test('public beta description reflects test-only scope and fits Telegram limits',()=>{
 const open=brandFor(true);assert.match(open.description,/Beta abierta de pruebas/);assert.match(open.description,/ficticios/);assert.doesNotMatch(open.description,/piloto privado/);assert.ok(open.description.length<=512);assert.equal(brandFor(false),brand);
});
