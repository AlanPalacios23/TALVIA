import {loadLocalEnv} from '../config.mjs';
import {resumePdf} from '../resume.mjs';
import {requirePdfScan} from '../pdf-scan.mjs';
import {readCvLocally} from '../cv-analysis.mjs';
try{
 loadLocalEnv();
 const bytes=resumePdf({name:'Candidato ficticio',headline:'Desarrollo de software',education:'Ingeniería de Software',experience:'Proyecto ficticio con Python',skills:'SQL y PostgreSQL',city:'Tala, Jalisco',softSkills:'Comunicación',languages:'Inglés B2',availability:'Inmediata',certifications:'Certificación ficticia SQL'});
 const result=await readCvLocally(bytes,{scan:b=>requirePdfScan(b,{env:{PDF_SCAN_ENABLED:'true'}})});
 const expected={name:'Candidato ficticio',headline:'Desarrollo de software',city:'Tala, Jalisco',education:'Ingeniería de Software',experience:'Proyecto ficticio con Python',skills:'SQL y PostgreSQL',softSkills:'Comunicación',languages:'Inglés B2',availability:'Inmediata',certifications:'Certificación ficticia SQL'};
 const mismatches=Object.keys(expected).filter(k=>result[k]!==expected[k]);
 if(mismatches.length){console.error('Campos ficticios no coincidentes: '+mismatches.join(', '));throw Error('Campos de prueba no reconocidos');}
 console.log('PASS: PDF ficticio escaneado, texto extraído y diez campos reconocidos sin IA externa');
}catch(e){console.error('FAIL: diagnóstico CV — '+(['Escáner no disponible','Documento bloqueado','Sin datos extraíbles','Campos de prueba no reconocidos','PDF sin texto; OCR pendiente'].includes(e.message)?e.message:e.code==='ENOENT'?'Dependencia o archivo no disponible':'Revisa dependencias y escáner local'));process.exitCode=1;}
