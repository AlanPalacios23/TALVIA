import {mkdirSync,writeFileSync,renameSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
export function metrics(clock=Date.now){
 const start=clock();let total=0,sum=0;const status={};
 return {record(code,ms){total++;sum+=Math.max(0,ms);const key=Math.floor(code/100)+'xx';status[key]=(status[key]||0)+1;},snapshot(){return {uptimeSeconds:Math.floor((clock()-start)/1000),requests:total,meanMs:total?Math.round(sum/total):0,status:{...status}};}};
}
export function heartbeat(dir,now=Date.now()){
 mkdirSync(dir,{recursive:true,mode:0o700});const path=join(dir,'bot-heartbeat.json'),temp=path+'.tmp';
 writeFileSync(temp,JSON.stringify({at:now}),{mode:0o600});renameSync(temp,path);
}
export function botHealth(dir,now=Date.now()){
 try{const {at}=JSON.parse(readFileSync(join(dir,'bot-heartbeat.json'),'utf8'));const age=Math.floor((now-at)/1000);return {online:Number.isFinite(age)&&age>=0&&age<=90,ageSeconds:Number.isFinite(age)&&age>=0?age:null};}catch{return {online:false,ageSeconds:null};}
}
