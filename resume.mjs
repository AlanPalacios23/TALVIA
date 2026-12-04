import {cleanProfile} from './core.mjs';
// Small deterministic PDF generator, no external services, no stored output.
const extra=new Map([...('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ')].map((c,i)=>[c,[128,130,131,132,133,134,135,136,137,138,139,140,142,145,146,147,148,149,150,151,152,153,154,155,156,158,159][i]]));
function hex(text){const bytes=[];for(const c of text.normalize('NFC')){const n=c.codePointAt(0);if(n>=32&&n<=126||n>=160&&n<=255)bytes.push(n);else if(extra.has(c))bytes.push(extra.get(c));else throw Error('El CV contiene caracteres no compatibles con el PDF. Revisa emojis o símbolos en tu perfil.');}return Buffer.from(bytes).toString('hex');}
function wrap(text,max=55){const lines=[];for(const para of text.normalize('NFC').replace(/\r\n?/g,'\n').replace(/\t/g,' ').split('\n')){let line='';for(const word of para.trim().split(/\s+/)){for(const chunk of word.match(new RegExp('.{1,'+max+'}','gu'))||[]){if(line.length+chunk.length+1>max){lines.push(line);line='';}line+=(line?' ':'')+chunk;}}if(line)lines.push(line);}return lines;}
export function resumePdf(profile,{contact=false}={}){
 const p=cleanProfile(profile);if(!p.name||!p.headline)throw Error('Completa nombre y puesto antes de generar el CV.');
 const pages=[];let ops=[],y=0;
 function newPage(){if(ops.length)pages.push(ops.join('\n'));ops=['0.09 0.16 0.28 rg','0 784 595 58 re f'];y=805;line('TALVIA | PERFIL PROFESIONAL',11,true,'1 1 1',48);y=752;}
 function line(t,size=10,bold=false,color='0.10 0.15 0.24',x=48){ops.push(color+' rg BT /'+(bold?'F2':'F1')+' '+size+' Tf 1 0 0 1 '+x+' '+y+' Tm <'+hex(t)+'> Tj ET');y-=size+5;}
 function section(title,text){if(!text.trim())return;const lines=wrap(text);if(y<112)newPage();y-=10;line(title,12,true,'0.12 0.30 0.55');for(const l of lines){if(y<65)newPage();line(l,10);}}
 newPage();for(const l of wrap(p.name,25))line(l,19,true);for(const l of wrap(p.headline,40))line(l,12,true);
 section('Ubicación',p.city);if(contact)section('Contacto profesional',p.contact);
 for(const [title,k] of [['Experiencia profesional','experience'],['Educación','education'],['Certificaciones declaradas','certifications'],['Habilidades técnicas','skills'],['Habilidades blandas','softSkills'],['Idiomas','languages'],['Disponibilidad','availability']])section(title,p[k]);
 pages.push(ops.join('\n'));const objects=['<< /Type /Catalog /Pages 2 0 R >>','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];const kids=[];
 for(const [i,content] of pages.entries()){const page=objects.length+1,stream=page+1;kids.push(page+' 0 R');const footer='0.4 0.4 0.4 rg BT /F1 9 Tf 1 0 0 1 48 35 Tm <'+hex('Datos declarados | Piloto TALVIA | '+(i+1)+'/'+pages.length)+'> Tj ET';const body=content+'\n'+footer+'\n';objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+stream+' 0 R >>','<< /Length '+Buffer.byteLength(body)+' >>\nstream\n'+body+'endstream');}
 objects[1]='<< /Type /Pages /Kids ['+kids.join(' ')+'] /Count '+pages.length+' >>';let pdf='%PDF-1.4\n',offsets=[0];for(const [i,obj] of objects.entries()){offsets.push(Buffer.byteLength(pdf));pdf+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';}const xref=Buffer.byteLength(pdf);pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';return Buffer.from(pdf);
}
