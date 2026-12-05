import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('.',import.meta.url));
export const version=JSON.parse(readFileSync(new URL('./package.json',import.meta.url),'utf8')).version;
export function releaseRevision({run=execFileSync,cwd=root}={}){
 try{const value=run('git',['rev-parse','--verify','HEAD'],{cwd,encoding:'utf8',timeout:3000,stdio:['ignore','pipe','ignore']}).trim();return /^[a-f0-9]{40}$/.test(value)?value:null;}catch{return null;}
}
export const revision=releaseRevision();
export function matchesRelease(value,expected=revision){return typeof expected==='string'&&/^[a-f0-9]{40}$/.test(expected)&&value?.version===version&&value.revision===expected;}
