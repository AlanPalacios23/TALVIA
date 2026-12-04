export function createLimiter({limit=60,windowMs=60000,maxKeys=2048,clock=Date.now}={}){
 const buckets=new Map();
 return function take(key){
  const now=clock();let b=buckets.get(key);
  if(!b||now>=b.until){
   if(!b&&buckets.size>=maxKeys){for(const [k,v] of buckets)if(now>=v.until)buckets.delete(k);if(buckets.size>=maxKeys)return {ok:false,retry:Math.ceil(windowMs/1000)};}
   b={count:0,until:now+windowMs};buckets.set(key,b);
  }
  if(b.count>=limit)return {ok:false,retry:Math.max(1,Math.ceil((b.until-now)/1000))};
  b.count++;return {ok:true,retry:0};
 };
}
