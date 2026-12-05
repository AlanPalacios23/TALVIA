import net from 'node:net';
export const PDF_SCAN_MAX=10*1024*1024;
export const pdfScanEnabled=(env=process.env)=>env.PDF_SCAN_ENABLED==='true';
const localSocket='/run/clamav/clamd.ctl';
export async function scanPdf(bytes,{socketPath=localSocket,timeout=15000,connect=net.createConnection}={}){
 if(!Buffer.isBuffer(bytes)||bytes.length<8||bytes.length>PDF_SCAN_MAX||bytes.subarray(0,5).toString()!=='%PDF-')throw Error('PDF inválido');
 return new Promise((resolve,reject)=>{
  let socket,done=false,response=Buffer.alloc(0);
  const timer=setTimeout(()=>finish(Error('Escáner no disponible')),timeout);timer.unref();
  function finish(error,result){if(done)return;done=true;clearTimeout(timer);socket?.destroy();if(error)reject(error);else resolve(result);}
  try{socket=connect({path:socketPath});socket.once('error',()=>finish(Error('Escáner no disponible')));socket.once('close',()=>finish(Error('Respuesta incompleta del escáner')));
   socket.on('data',chunk=>{if(done)return;if(response.length+chunk.length>4096)return finish(Error('Respuesta inválida del escáner'));response=Buffer.concat([response,chunk]);const end=response.indexOf(0);if(end<0)return;if(end!==response.length-1)return finish(Error('Respuesta inválida del escáner'));const msg=response.subarray(0,end).toString('utf8');if(msg==='stream: OK')return finish(null,{status:'clean'});if(/^stream: .{1,512} FOUND$/.test(msg))return finish(null,{status:'blocked'});return finish(Error('Escáner no confirmó el resultado'));});
   socket.once('connect',()=>{if(done)return;try{socket.write('zINSTREAM\0');for(let off=0;off<bytes.length;off+=65536){const part=bytes.subarray(off,off+65536),header=Buffer.alloc(4);header.writeUInt32BE(part.length);socket.write(header);socket.write(part);}socket.write(Buffer.alloc(4));}catch{finish(Error('Escáner no disponible'));}});
  }catch{finish(Error('Escáner no disponible'));}
 });
}
let busy=false;
export async function requirePdfScan(bytes,{env=process.env,scan=scanPdf}={}){
 if(!pdfScanEnabled(env))throw Error('Revisión segura de PDF deshabilitada');
 if(busy)throw Error('Escáner ocupado');busy=true;
 try{const result=await scan(bytes);if(result?.status!=='clean')throw Error('Documento bloqueado');return true;}finally{busy=false;}
}
