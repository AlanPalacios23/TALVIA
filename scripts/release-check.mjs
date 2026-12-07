import {lstatSync,readFileSync} from 'node:fs';
import {version,revision} from '../release.mjs';
import {evidenceTemplate,evaluateEvidence} from '../release-evidence.mjs';
try{
 const [mode,scope,file,...extra]=process.argv.slice(2);
 if(extra.length||!['template','check'].includes(mode)||mode==='template'&&file||mode==='check'&&!file)throw Error('Uso no válido');
 const expected={version,revision,scope};
 if(mode==='template'){console.log(JSON.stringify(evidenceTemplate(expected),null,2));}
 else{
  const s=lstatSync(file);if(!s.isFile()||s.size>32768||(s.mode&0o077)!==0)throw Error('Archivo privado requerido');
  const manifest=JSON.parse(readFileSync(file,'utf8')),result=evaluateEvidence(manifest,expected);
  console.log(JSON.stringify(result,null,2));
  if(!result.ok)process.exitCode=1;
 }
}catch{console.error('FAIL: manifiesto, revisión o argumentos inválidos. No se publica ninguna versión.');process.exitCode=1;}
