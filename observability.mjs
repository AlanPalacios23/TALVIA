import {mkdirSync,writeFileSync,renameSync,readFileSync,statfsSync} from 'node:fs';
import {monitorEventLoopDelay} from 'node:perf_hooks';
import {freemem,totalmem,loadavg} from 'node:os';
import {join} from 'node:path';
const latencyBounds=[5,10,25,50,100,250,500,1000,2500,5000,10000,30000];
export function metrics(clock=Date.now){
 const start=clock();let total=0,sum=0,active=0,peak=0,aborted=0;const status={},buckets=Array(latencyBounds.length+1).fill(0);
 function record(code,ms){const elapsed=Number.isFinite(ms)?Math.max(0,ms):0;total++;sum+=elapsed;const key=Number.isInteger(code)&&code>=100&&code<=599?Math.floor(code/100)+'xx':'other';status[key]=(status[key]||0)+1;const index=latencyBounds.findIndex(n=>elapsed<=n);buckets[index<0?latencyBounds.length:index]++;}
 function percentile(p){if(!total)return null;let n=0;for(let i=0;i<buckets.length;i++){n+=buckets[i];if(n>=Math.ceil(total*p))return latencyBounds[i]??null;}return null;}
 return {record,begin(){active++;peak=Math.max(peak,active);let done=false;return (code,ms)=>{if(done)return;done=true;active--;if(code===null){aborted++;return;}record(code,ms);};},snapshot(){return {uptimeSeconds:Math.max(0,Math.floor((clock()-start)/1000)),requests:total,meanMs:total?Math.round(sum/total):0,status:{...status},active,peak,aborted,p95UpperMs:percentile(.95),p99UpperMs:percentile(.99)};}};
}
export function resourceMonitor(dir,{clock=Date.now,interval=5000}={}){
 const histogram=monitorEventLoopDelay({resolution:20});histogram.enable();let sample=null,lastCpu=process.cpuUsage(),lastAt=clock();
 const mib=n=>Math.round(n/1048576);
 function collect(){const now=clock(),cpu=process.cpuUsage(lastCpu),elapsed=now-lastAt;lastCpu=process.cpuUsage();lastAt=now;const m=process.memoryUsage();let disk=null;try{const s=statfsSync(dir);disk={freeMiB:mib(s.bavail*s.bsize),totalMiB:mib(s.blocks*s.bsize)};}catch{}const delay=histogram.count?Math.round(histogram.percentile(95)/1e6):null;histogram.reset();sample={sampledAt:now,process:{rssMiB:mib(m.rss),heapUsedMiB:mib(m.heapUsed),cpuPercent:elapsed>0?Math.round((cpu.user+cpu.system)/(elapsed*10)):null,eventLoopP95Ms:delay},host:{freeRamMiB:mib(freemem()),totalRamMiB:mib(totalmem()),load1:Number(loadavg()[0].toFixed(2)),disk}};}
 collect();const timer=setInterval(collect,interval);timer.unref();return {snapshot:()=>sample,close(){clearInterval(timer);histogram.disable();}};
}
export function heartbeat(dir,now=Date.now(),revision=null){
 mkdirSync(dir,{recursive:true,mode:0o700});const path=join(dir,'bot-heartbeat.json'),temp=path+'.tmp';
 writeFileSync(temp,JSON.stringify({at:now,...(revision?{revision}:{})}),{mode:0o600});renameSync(temp,path);
}
export function botHealth(dir,now=Date.now(),expectedRevision=null){
 try{const {at,revision}=JSON.parse(readFileSync(join(dir,'bot-heartbeat.json'),'utf8'));const age=Math.floor((now-at)/1000);return {online:Number.isFinite(age)&&age>=0&&age<=90&&(!expectedRevision||revision===expectedRevision),ageSeconds:Number.isFinite(age)&&age>=0?age:null};}catch{return {online:false,ageSeconds:null};}
}
