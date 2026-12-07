import {test} from 'node:test';import assert from 'node:assert/strict';import {cleanSuggestion,extractPdf,suggestCv,fetchCv,suggestCvLocally,readCvLocally} from '../cv-analysis.mjs';
test('propuesta CV solo campos permitidos y límites',()=>{assert.deepEqual(cleanSuggestion({education:' Test ',skills:'X',name:'ignored',admin:true}),{education:'Test',experience:'',skills:'X'});assert.equal(cleanSuggestion({skills:'x'.repeat(2500)}).skills.length,2000);assert.throws(()=>cleanSuggestion({name:'X'}));});
test('PDF no válido rechazado antes de invocar parser',async()=>{await assert.rejects(extractPdf(Buffer.from('not PDF')));});
test('Ollama simulado genera propuesta sin aceptar privilegios',async()=>{const settings={enabled:true,url:'http://127.0.0.1:11434',model:'test'};const fetcher=async(url,o)=>{assert.equal(url,'http://127.0.0.1:11434/api/chat');assert.equal(o.redirect,'error');return {ok:true,json:async()=>({message:{content:JSON.stringify({education:'Ficticio',admin:true})}})};};assert.deepEqual(await suggestCv('CV ficticio',{settings,fetcher}),{education:'Ficticio',experience:'',skills:''});await assert.rejects(suggestCv('x',{settings:{...settings,enabled:false},fetcher}));});
test('descarga rechaza rutas Telegram no autorizadas',async()=>{let calls=0;await assert.rejects(fetchCv('fake','fake',async()=>{calls++;return {ok:true,json:async()=>({ok:true,result:{file_path:'../../etc/passwd'}})};}));assert.equal(calls,1);});

test('local CV extraction separates facts and excludes contact details within employment and third-party references',()=>{
 const text='Nombre ficticio\nContacto\ncorreo@example.com\nExperiencia profesional\nProyecto Python y SQL\nTeléfono: 3312345678\nEducación: Ingeniería de Software\nHabilidades técnicas\nPostgreSQL\nIdiomas\nEspañol\nReferencias\nPersona ficticia';
 assert.deepEqual(suggestCvLocally(text),{education:'Ingeniería de Software',experience:'Proyecto Python y SQL',skills:'PostgreSQL',contact:'correo@example.com',languages:'Español'});
 assert.throws(()=>suggestCvLocally('Texto sin campos\nReferencias\nPersona ficticia'),/Sin datos extraíbles/);
});
test('local PDF reader requires scan before extraction and blocks unsafe or empty documents',async()=>{
 const bytes=Buffer.from('%PDF-1.4\n%%EOF\n');let events=[];
 await assert.rejects(readCvLocally(bytes,{extract:async()=>{assert.fail('must scan');}}),/Escáner requerido/);
 await assert.rejects(readCvLocally(bytes,{scan:async()=>{throw Error('blocked');},extract:async()=>{assert.fail('must not extract');}}),/blocked/);
 assert.deepEqual(await readCvLocally(bytes,{scan:async b=>{assert.equal(b,bytes);events.push('scan');},extract:async()=>{events.push('extract');return 'Skills: SQL';}}),{skills:'SQL'});
 assert.deepEqual(events,['scan','extract']);
});

test('CV maps fourteen independent profile fields without inventing absent values',()=>{
 const text=['Nombre completo: Candidato Ficticio','Ciudad y estado: Tala, Jalisco','Puesto o especialidad: Desarrollador','Correo: candidato@example.com','Educación: Ingeniería de Software','Experiencia profesional','Proyecto ficticio','Habilidades técnicas: Python, SQL','Expectativa salarial: 18000 MXN/mes','Modalidad preferida: Remoto','Habilidades blandas: Comunicación','Idiomas: Inglés B2','Disponibilidad: Inmediata','Certificaciones: SQL, Entidad ficticia, 2026','Referencias profesionales','Supervisor directo','Nombre de tercero','Teléfono: 3312345678'].join('\n');
 const result=suggestCvLocally(text);
 assert.deepEqual(result,{name:'Candidato Ficticio',city:'Tala, Jalisco',headline:'Desarrollador',education:'Ingeniería de Software',experience:'Proyecto ficticio',skills:'Python, SQL',salary:'18000 MXN/mes',modality:'Remoto',contact:'candidato@example.com',softSkills:'Comunicación',languages:'Inglés B2',availability:'Inmediata',certifications:'SQL, Entidad ficticia, 2026',references:'Supervisor directo'});
 assert.deepEqual(suggestCvLocally('Idiomas: Inglés B2'),{languages:'Inglés B2'});
 assert.deepEqual(suggestCvLocally('Experiencia\nProyecto de SQL\nCorreo: otro@example.com\nEducación\nIngeniería'),{experience:'Proyecto de SQL',education:'Ingeniería'});
});
test('generated TALVIA header is recognized without treating an unlabeled generic title as a name',()=>{
 assert.deepEqual(suggestCvLocally('TALVIA | PERFIL PROFESIONAL\nCandidato ficticio\nDesarrollo de software\nEducación\nIngeniería'),{name:'Candidato ficticio',headline:'Desarrollo de software',education:'Ingeniería'});
 assert.deepEqual(suggestCvLocally('Currículum\nDesarrollo de software\nEducación\nIngeniería'),{education:'Ingeniería'});
});
test('local CV recognizes bullet-prefixed headings and full-width separators without mixing fields',()=>{
 const text='• Nombre completo： Candidato ficticio\n- Educación: Ingeniería\n● Habilidades técnicas： SQL\n• Idiomas\nInglés B2\n• Contacto\n- candidato@example.com\n• Referencias\n- Supervisor directo\n- tercero@example.com';
 assert.deepEqual(suggestCvLocally(text),{name:'Candidato ficticio',education:'Ingeniería',skills:'SQL',contact:'candidato@example.com',languages:'Inglés B2',references:'Supervisor directo'});
});
test('local CV supports CR-only documents, explicit dash labels and common bilingual headings',()=>{
 const text='Full name — Candidato ficticio\rAcademic qualifications: Ingeniería\rProfessional background — Proyecto SQL\rTechnical competencies: Python\rLicenses and certifications: Curso SQL\rLanguages: English B2';
 assert.deepEqual(suggestCvLocally(text),{name:'Candidato ficticio',education:'Ingeniería',experience:'Proyecto SQL',skills:'Python',languages:'English B2',certifications:'Curso SQL'});
});
test('CV preserves original punctuation within extracted professional evidence',()=>{
 assert.deepEqual(suggestCvLocally('Experiencia — 2022 – 2025: Desarrollo de API\nEducación: Ingeniería — Especialidad: Software'),{experience:'2022 – 2025: Desarrollo de API',education:'Ingeniería — Especialidad: Software'});
});
test('explicit project sections retain candidate evidence without representing it as employment',()=>{
 assert.deepEqual(suggestCvLocally('Experiencia laboral: Técnico ficticio\nProyectos personales\nAPI de inventario\nCorreo: tercero@example.com\nHabilidades: SQL'),{experience:'Técnico ficticio\nProyecto declarado: API de inventario',skills:'SQL'});
});
test('ignored bilingual personal and summary headings terminate previous professional sections',()=>{
 assert.deepEqual(suggestCvLocally('Skills: SQL\nPersonal details\nPrivate street fixture\nDate of birth: fictitious\nProfessional summary\nUnclassified text\nEducation: Engineering\nMarital status: fictitious\nLanguages: English'),{skills:'SQL',education:'Engineering',languages:'English'});
});
test('Genia and legacy TALVIA PDF headers and footers preserve identity and keep metadata out of profile fields',()=>{
 for(const brand of ['Genia','TALVIA']){
  const text=[brand+' | PERFIL PROFESIONAL','Candidato ficticio','Desarrollo de software','Ubicación','Tala, Jalisco','Experiencia profesional','Proyecto ficticio con Python','Datos declarados | Piloto '+brand+' | 1/2',brand+' | PERFIL PROFESIONAL','Educación','Ingeniería de Software','Certificaciones declaradas','Certificación ficticia SQL','Habilidades técnicas','SQL y PostgreSQL','Habilidades blandas','Comunicación','Idiomas','Inglés B2','Disponibilidad','Inmediata','Datos declarados | Piloto '+brand+' | 2/2'].join('\n');
  assert.deepEqual(suggestCvLocally(text),{name:'Candidato ficticio',headline:'Desarrollo de software',city:'Tala, Jalisco',experience:'Proyecto ficticio con Python',education:'Ingeniería de Software',certifications:'Certificación ficticia SQL',skills:'SQL y PostgreSQL',softSkills:'Comunicación',languages:'Inglés B2',availability:'Inmediata'});
 }
});
