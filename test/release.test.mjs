import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {releaseRevision,matchesRelease,version} from '../release.mjs';
import {heartbeat,botHealth} from '../observability.mjs';
test('release checks reject same-version stale commits and unavailable revision',()=>{
 const a='a'.repeat(40),b='b'.repeat(40);
 assert.equal(releaseRevision({run:()=>a+'\n'}),a);
 assert.equal(releaseRevision({run:()=> 'bad'}),null);
 assert.equal(releaseRevision({run:()=>{throw Error('no git');}}),null);
 assert.equal(matchesRelease({version,revision:a},a),true);
 assert.equal(matchesRelease({version,revision:b},a),false);
 assert.equal(matchesRelease({version},a),false);
 assert.equal(matchesRelease({version,revision:null},null),false);
 const dir=mkdtempSync(join(tmpdir(),'talvia-release-'));try{heartbeat(dir,1000,a);assert.equal(botHealth(dir,2000,a).online,true);assert.equal(botHealth(dir,2000,b).online,false);heartbeat(dir,2000);assert.equal(botHealth(dir,3000,a).online,false);}finally{rmSync(dir,{recursive:true,force:true});}
});
