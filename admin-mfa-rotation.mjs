// Local operator recovery, never exposed through HTTP or Telegram.
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {openSync,closeSync,writeFileSync,readFileSync,renameSync,unlinkSync,fsyncSync,constants} from 'node:fs';
import {join} from 'node:path';
import {privateMfaDir,readAdminKey,validAdminId,totp,mfaDir} from './admin-mfa.mjs';
export function prepareRotation(id,{dir=mfaDir(),clock=Date.now,generate=()=>randomBytes(20)}={}){
 if(!validAdminId(id))throw Error('Administrador inválido');
 privateMfaDir(dir);const current=readAdminKey(id,dir),key=generate();if(!Buffer.isBuffer(key)||key.length!==20||timingSafeEqual(current,key))throw Error('Clave nueva inválida');
 const target=join(dir,String(id)+'.key'),lock=target+'.rotate.lock',temp=target+'.'+randomBytes(12).toString('hex')+'.tmp';
 let fd=openSync(lock,constants.O_CREAT|constants.O_EXCL|constants.O_WRONLY,0o600),closed=false,staged=false,attempts=0;
 const deadline=clock()+300000;
 function cleanup(){if(closed)return;closed=true;try{if(staged)unlinkSync(temp);}finally{try{closeSync(fd);}finally{unlinkSync(lock);current.fill(0);key.fill(0);}}}
 return {
  secret(){if(closed||clock()>=deadline)throw Error('Rotación vencida');return Buffer.from(key);},
  cancel:cleanup,
  commit(code){if(closed)return false;if(clock()>=deadline||++attempts>5){cleanup();return false;}if(typeof code!=='string'||!/^\d{6}$/.test(code))return false;
   const step=Math.floor(clock()/30000);if(!Number.isSafeInteger(step)||step<1)return false;
   let match=false;for(const s of [step-1,step,step+1])match=timingSafeEqual(Buffer.from(totp(key,s)),Buffer.from(code))||match;if(!match)return false;
   try{if(!timingSafeEqual(readAdminKey(id,dir),current))throw Error('Clave activa modificada');
    const out=openSync(temp,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL,0o600);staged=true;try{writeFileSync(out,key);fsyncSync(out);}finally{closeSync(out);}
    renameSync(temp,target);staged=false;const folder=openSync(dir,constants.O_RDONLY|constants.O_DIRECTORY);try{fsyncSync(folder);}finally{closeSync(folder);}return true;
   }finally{cleanup();}
  }
 };
}
