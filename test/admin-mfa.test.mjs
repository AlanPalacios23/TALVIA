import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {openAdminMfa,totp,base32} from '../admin-mfa.mjs';
const key=Buffer.from('12345678901234567890');
test('TOTP matches RFC 6238 SHA1 reference vectors',()=>{
 for(const [time,code] of [[59,'94287082'],[1111111109,'07081804'],[1111111111,'14050471'],[1234567890,'89005924'],[2000000000,'69279037'],[20000000000,'65353130']])assert.equal(totp(key,Math.floor(time/30),8),code);
 assert.equal(base32(Buffer.from('foobar')),'MZXW6YTBOI');
});
test('admin step-up binds token to account generation, init data and key; replay persists across reopen',()=>{
 const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE users(id TEXT PRIMARY KEY)');let now=1800000000000,currentKey=key,allowed=true;
 const opts={clock:()=>now,keyFor:()=>currentKey,eligible:(id,g)=>allowed&&String(id)==='5'&&g==='generation'};
 try{const a=openAdminMfa(db,opts),code=totp(key,Math.floor(now/30000));assert.equal(a.unlock(4,'generation',code,'init'),null);const s=a.unlock(5,'generation',code,'init');assert.ok(s);assert.equal(a.check(5,'generation',s.token,'init'),true);assert.equal(a.check(5,'old',s.token,'init'),false);assert.equal(a.check(5,'generation',s.token,'other'),false);assert.equal(a.check(5,'generation','0'.repeat(64),'init'),false);
 const reopened=openAdminMfa(db,opts);assert.equal(reopened.unlock(5,'generation',code,'init'),null);assert.equal(reopened.check(5,'generation',s.token,'init'),false);
 currentKey=Buffer.alloc(20,7);assert.equal(a.check(5,'generation',s.token,'init'),false);currentKey=key;allowed=false;assert.equal(a.check(5,'generation',s.token,'init'),false);allowed=true;now+=300001;assert.equal(a.check(5,'generation',s.token,'init'),false);
 }finally{db.close();}
});
test('five wrong OTP attempts persist; document grants are scoped and consumed once',()=>{
 const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE users(id TEXT PRIMARY KEY)');let now=1800000000000;const opts={clock:()=>now,keyFor:()=>key,eligible:(id,g)=>String(id)==='5'&&g==='g'};const ref='12345678-1234-1234-1234-123456789abc';
 try{let a=openAdminMfa(db,opts);const step=Math.floor(now/30000),bad=Array.from({length:10},(_,i)=>String(i).repeat(6)).find(x=>![step-1,step,step+1].some(t=>totp(key,t)===x));for(let i=0;i<5;i++)assert.equal(a.unlock(5,'g',bad,'init'),null);a=openAdminMfa(db,opts);assert.equal(a.unlock(5,'g',totp(key,step),'init'),null);now+=300001;const s=a.unlock(5,'g',totp(key,Math.floor(now/30000)),'init');assert.ok(s);
 assert.equal(a.grantDocument(5,'g',s.token,'init',ref,2),true);const b=openAdminMfa(db,opts);assert.equal(b.consumeDocument(5,'g',ref,1),false);assert.equal(b.consumeDocument(5,'g',ref,2),true);assert.equal(b.consumeDocument(5,'g',ref,2),false);
 assert.equal(a.grantDocument(5,'g',s.token,'init',ref,2),true);now+=60001;assert.equal(b.consumeDocument(5,'g',ref,2),false);a.lock(5,'g');assert.equal(a.check(5,'g',s.token,'init'),false);
 }finally{db.close();}
});
