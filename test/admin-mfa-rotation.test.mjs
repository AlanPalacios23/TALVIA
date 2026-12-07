import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,chmodSync,symlinkSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {readAdminKey,totp,openAdminMfa} from '../admin-mfa.mjs';
import {prepareRotation} from '../admin-mfa-rotation.mjs';
import {DatabaseSync} from 'node:sqlite';
test('local MFA rotation requires valid new authenticator and invalidates old sessions and document grants',()=>{
 const dir=mkdtempSync(join(tmpdir(),'talvia-mfa-rotate-')),path=join(dir,'5.key'),old=Buffer.alloc(20,1),fresh=Buffer.alloc(20,2);let now=1800000000000,rotation;const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE users(id TEXT PRIMARY KEY)');
 try{writeFileSync(path,old,{mode:0o600});const opts={clock:()=>now,keyFor:id=>readAdminKey(id,dir),eligible:(id,g)=>String(id)==='5'&&g==='g'};const a=openAdminMfa(db,opts),session=a.unlock(5,'g',totp(old,Math.floor(now/30000)),'init');assert.ok(session);
 const ref='12345678-1234-1234-1234-123456789abc';assert.equal(a.grantDocument(5,'g',session.token,'init',ref,1),true);
 rotation=prepareRotation(5,{dir,clock:()=>now,generate:()=>Buffer.from(fresh)});assert.deepEqual(rotation.secret(),fresh);assert.throws(()=>prepareRotation(5,{dir,generate:()=>Buffer.alloc(20,3)}));assert.equal(rotation.commit('invalid'),false);assert.deepEqual(readFileSync(path),old);
 assert.equal(rotation.commit(totp(fresh,Math.floor(now/30000))),true);assert.deepEqual(readAdminKey(5,dir),fresh);assert.equal(a.check(5,'g',session.token,'init'),false);assert.equal(a.consumeDocument(5,'g',ref,1),false);
 now+=60000;assert.ok(a.unlock(5,'g',totp(fresh,Math.floor(now/30000)),'init'));
 }finally{rotation?.cancel();db.close();rmSync(dir,{recursive:true,force:true});}
});
test('rotation cancellation and expiration leave the current key unchanged; insecure paths fail closed',()=>{
 const dir=mkdtempSync(join(tmpdir(),'talvia-mfa-private-')),path=join(dir,'5.key'),old=Buffer.alloc(20,4);let now=1800000000000,rotation;
 try{writeFileSync(path,old,{mode:0o600});rotation=prepareRotation(5,{dir,clock:()=>now});rotation.cancel();assert.deepEqual(readAdminKey(5,dir),old);
 rotation=prepareRotation(5,{dir,clock:()=>now});now+=300001;assert.equal(rotation.commit('123456'),false);assert.deepEqual(readAdminKey(5,dir),old);
 chmodSync(dir,0o755);assert.throws(()=>readAdminKey(5,dir));chmodSync(dir,0o700);chmodSync(path,0o644);assert.throws(()=>readAdminKey(5,dir));chmodSync(path,0o600);
 symlinkSync(path,join(dir,'6.key'));assert.throws(()=>readAdminKey(6,dir));unlinkSync(join(dir,'6.key'));
 }finally{rotation?.cancel();rmSync(dir,{recursive:true,force:true});}
});
