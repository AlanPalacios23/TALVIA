import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {initKey,encryptedSnapshot} from '../encrypted-backup.mjs';
import {rehearseUpgrade,fingerprints,assertPreserved} from '../upgrade-rehearsal.mjs';
import {checkFlags} from '../scripts/upgrade-check.mjs';
test('encrypted migration rehearsal preserves legacy source and verifies idempotent initialization',()=>{
 const root=mkdtempSync(join(tmpdir(),'talvia-upgrade-test-')),data=join(root,'data'),backups=join(root,'backups'),key=join(root,'key');mkdirSync(data,{mode:0o700});
 try{const file=join(data,'recruitment.db'),db=new DatabaseSync(file);db.exec("CREATE TABLE users(id TEXT PRIMARY KEY,consent TEXT,profile TEXT NOT NULL DEFAULT '{}',company TEXT,cv TEXT,updated TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP); INSERT INTO users(id,consent,profile) VALUES('1','0.1','{}')");db.close();initKey(key);
 const before=readFileSync(file),archive=encryptedSnapshot(data,backups,key),encrypted=readFileSync(archive);assert.deepEqual(rehearseUpgrade(archive,key),{ok:true,passes:2});assert.deepEqual(readFileSync(file),before);assert.deepEqual(readFileSync(archive),encrypted);
 const wrong=join(root,'wrong');initKey(wrong);assert.throws(()=>rehearseUpgrade(archive,wrong));
 }finally{rmSync(root,{recursive:true,force:true});}
});
test('controlled upgrade refuses experimental voice flags',()=>{
 assert.doesNotThrow(()=>checkFlags({VOICE_LIVE_ENABLED:'false',VOICE_COACH_TTS_ENABLED:'false'}));
 for(const key of ['VOICE_LIVE_ENABLED','VOICE_COACH_TTS_ENABLED','AI_ENABLED','TALVIA_GROQ_ENABLED','EXTERNAL_ALERTS_ENABLED'])assert.throws(()=>checkFlags({[key]:'true'}));
});

test('migration fingerprints reject same-count modifications and preserve typed values with added columns',()=>{
 const db=new DatabaseSync(':memory:');try{db.exec("CREATE TABLE sample(id INTEGER PRIMARY KEY,value TEXT,data BLOB); INSERT INTO sample VALUES(9007199254740993,'ficticio',x'00FF'); INSERT INTO sample VALUES(2,'otro',NULL)");const before=fingerprints(db);
 db.exec("ALTER TABLE sample ADD COLUMN extra TEXT DEFAULT 'new'");assert.doesNotThrow(()=>assertPreserved(db,before));
 db.exec("UPDATE sample SET value='changed' WHERE id=2");assert.throws(()=>assertPreserved(db,before),/Contenido de tabla modificado/);
 }finally{db.close();}
});
