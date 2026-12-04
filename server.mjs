import http from 'node:http'; import {readFile} from 'node:fs/promises'; import {verifyInitData,isAdmin,isPilot,cleanProfile,cleanCompany,PRIVACY_VERSION} from './core.mjs'; import {openStore} from './store.mjs';
const token=process.env.BOT_TOKEN; if(!token)throw Error('Falta BOT_TOKEN'); const store=openStore();
function reply(res,status,data){res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});res.end(JSON.stringify(data));}
async function body(req){let chunks=[],size=0;for await(const x of req){size+=x.length;if(size>24000)throw Error('Solicitud demasiado grande');chunks.push(x);}return JSON.parse(Buffer.concat(chunks).toString()||'{}');}
const files={'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/style.css':['style.css','text/css']};
http.createServer(async(req,res)=>{try{
 const path=new URL(req.url,'http://localhost').pathname;
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' https://telegram.org; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'");
 if(req.method==='GET'&&path==='/health')return reply(res,200,{ok:true,version:'0.1.3'});
 if(req.method==='GET'&&files[path]){const [name,type]=files[path];const content=await readFile(new URL('./public/'+name,import.meta.url));res.writeHead(200,{'content-type':type+'; charset=utf-8','cache-control':'no-store'});return res.end(content);}
 if(!path.startsWith('/api/'))return reply(res,404,{error:'No encontrado'});
 let user;try{user=verifyInitData(req.headers['x-telegram-init-data'],token);}catch{return reply(res,401,{error:'Abre la Mini App desde Telegram o vuelve a abrirla.'});}
 const id=user.id; if(!isPilot(id))return reply(res,403,{error:'Piloto cerrado. Contacta al administrador para acceder.'}); const current=store.get(id); const admin=isAdmin(id);
 if(req.method==='GET'&&path==='/api/me')return reply(res,200,{consented:current?.consent===PRIVACY_VERSION,profile:current?.profile||{},company:current?.company||null,cv:current?.cv?{name:current.cv.name,size:current.cv.size,status:current.cv.status}:null,admin,displayName:user.first_name||''});
 if(req.method==='POST'&&path==='/api/consent'){const p=await body(req);if(p.accept!==true)return reply(res,400,{error:'Se requiere aceptación explícita'});store.consent(id,PRIVACY_VERSION);return reply(res,200,{ok:true});}
 if(req.method==='DELETE'&&path==='/api/me'){store.remove(id);return reply(res,200,{ok:true});}
 if(current?.consent!==PRIVACY_VERSION)return reply(res,403,{error:'Acepta el aviso de privacidad primero'});
 if(req.method==='PUT'&&path==='/api/profile'){store.profile(id,cleanProfile(await body(req)));return reply(res,200,{ok:true});}
 if(req.method==='PUT'&&path==='/api/company'){store.company(id,{...cleanCompany(await body(req)),status:'pending'});return reply(res,200,{ok:true});}
 if(req.method==='GET'&&path==='/api/admin'){if(!admin)return reply(res,403,{error:'Sin permisos'});return reply(res,200,store.counts());}
 return reply(res,404,{error:'No encontrado'});
 }catch(e){if(res.headersSent){res.destroy();return;}return reply(res,e?.code?.startsWith('SQLITE')||e?.code==='ERR_SQLITE_ERROR'?503:400,{error:'Solicitud inválida o no disponible'});}}).listen(Number(process.env.PORT||18220),'127.0.0.1',function(){console.log('Mini App local iniciada en puerto '+this.address().port);});
