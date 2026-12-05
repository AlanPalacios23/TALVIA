import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {scanPdf,requirePdfScan} from '../pdf-scan.mjs';
const bytes=Buffer.from('%PDF-1.4\nsynthetic fixture\n%%EOF\n');
async function fixture(reply,fn){const dir=mkdtempSync(join(tmpdir(),'talvia-scan-'));const socketPath=join(dir,'scan.sock');const connections=new Set();let received;
 const server=net.createServer(s=>{connections.add(s);s.on('close',()=>connections.delete(s));s.on('error',()=>{});let buffer=Buffer.alloc(0);s.on('data',data=>{buffer=Buffer.concat([buffer,data]);if(buffer.length<10)return;assert.equal(buffer.subarray(0,10).toString(),'zINSTREAM\0');let off=10,chunks=[];while(off+4<=buffer.length){const n=buffer.readUInt32BE(off);off+=4;if(!n){received=Buffer.concat(chunks);if(reply!==null)s.end(reply);return;}if(off+n>buffer.length)return;chunks.push(buffer.subarray(off,off+n));off+=n;}});});
 try{await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(socketPath,resolve);});await fn(socketPath,()=>received);}finally{for(const s of connections)s.destroy();await new Promise(r=>server.close(r));rmSync(dir,{recursive:true,force:true});}}
test('local scanner streams exact PDF and accepts only explicit clean reply',()=>fixture('stream: OK\0',async(path,get)=>{assert.deepEqual(await scanPdf(bytes,{socketPath:path}),{status:'clean'});assert.deepEqual(get(),bytes);}));
test('local scanner rejects detections, errors, incomplete replies and timeout',async()=>{await fixture('stream: Synthetic-Test FOUND\0',async path=>assert.deepEqual(await scanPdf(bytes,{socketPath:path}),{status:'blocked'}));for(const response of ['stream: limit exceeded ERROR\0','stream: OK','stream: OK\0extra'])await fixture(response,async path=>assert.rejects(scanPdf(bytes,{socketPath:path})));await fixture(null,async path=>assert.rejects(scanPdf(bytes,{socketPath:path,timeout:50})));await assert.rejects(scanPdf(Buffer.from('not PDF')));});
test('PDF scan policy fails closed and releases one bounded slot',async()=>{const env={PDF_SCAN_ENABLED:'true'};await assert.rejects(requirePdfScan(bytes,{env:{},scan:async()=>({status:'clean'})}));await assert.rejects(requirePdfScan(bytes,{env,scan:async()=>({status:'blocked'})}));let finish;const running=requirePdfScan(bytes,{env,scan:()=>new Promise(r=>finish=r)});await assert.rejects(requirePdfScan(bytes,{env,scan:async()=>({status:'clean'})}));finish({status:'clean'});assert.equal(await running,true);assert.equal(await requirePdfScan(bytes,{env,scan:async()=>({status:'clean'})}),true);});
