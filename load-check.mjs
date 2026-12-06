// Explicit, bounded, read-only diagnostic. Never sends credentials or calls external providers.
const routes=[['/health',200],['/ready',200],['/api/me',401]];
export function loadOptions(args=[]){
 const result={waves:12,concurrency:16,intervalMs:250};
 for(const arg of args){
  const match=arg.match(/^--(waves|concurrency|interval-ms)=(\d+)$/);
  if(!match)throw Error('Argumento no válido');
  result[match[1]==='interval-ms'?'intervalMs':match[1]]=Number(match[2]);
 }
 if(!Number.isSafeInteger(result.waves)||result.waves<1||result.waves>60||!Number.isSafeInteger(result.concurrency)||result.concurrency<1||result.concurrency>32||!Number.isSafeInteger(result.intervalMs)||result.intervalMs<100||result.intervalMs>1000)throw Error('Límites de carga excedidos');
 return result;
}
export async function loadCheck({port=18220,waves=12,concurrency=16,intervalMs=250,fetcher=fetch,wait=ms=>new Promise(r=>setTimeout(r,ms)),clock=()=>performance.now(),expectedRelease=null,maxP95Ms=null}={}){
 if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Puerto local inválido');
 loadOptions(['--waves='+waves,'--concurrency='+concurrency,'--interval-ms='+intervalMs]);
 if(expectedRelease!==null&&(!/^[a-f0-9]{40}$/.test(expectedRelease?.revision||'')||typeof expectedRelease?.version!=='string'||!expectedRelease.version))throw Error('Revisión esperada inválida');
 if(maxP95Ms!==null&&(!Number.isSafeInteger(maxP95Ms)||maxP95Ms<1||maxP95Ms>5000))throw Error('Umbral P95 inválido');
 const base='http://127.0.0.1:'+port,latencies=[];let failed=0,total=0;
 const started=clock();
 for(let wave=0;wave<waves;wave++){
  await Promise.all(Array.from({length:concurrency},async(_,i)=>{
   const [path,expected]=routes[(wave*concurrency+i)%routes.length],start=clock();total++;
   try{
    const signal=AbortSignal.timeout(5000),r=await fetcher(base+path,{method:'GET',redirect:'error',cache:'no-store',signal});
    const j=await r.json();signal.throwIfAborted();
    if(r.status!==expected||(path==='/health'&&j?.ok!==true)||(path==='/ready'&&j?.ready!==true)||(expectedRelease&&path!=='/api/me'&&(j?.version!==expectedRelease.version||j?.revision!==expectedRelease.revision)))failed++;
   }catch{failed++;}
   finally{latencies.push(Math.max(0,clock()-start));}
  }));
  // Stop immediately after a failing wave; never sustain pressure on an unhealthy service.
  if(failed)break;
  if(wave+1<waves)await wait(intervalMs);
 }
 latencies.sort((a,b)=>a-b);
 const percentile=p=>Math.round(latencies[Math.max(0,Math.ceil(latencies.length*p)-1)]||0);
 const p95Ms=percentile(.95),latencyPassed=maxP95Ms===null||p95Ms<=maxP95Ms;
 return {ok:failed===0&&latencyPassed,total,failed,p50Ms:percentile(.5),p95Ms,maxMs:percentile(1),elapsedMs:Math.round(Math.max(0,clock()-started)),...(expectedRelease?{version:expectedRelease.version,revision:expectedRelease.revision}:{}),...(maxP95Ms!==null?{maxP95Ms,latencyPassed}:{})};
}
