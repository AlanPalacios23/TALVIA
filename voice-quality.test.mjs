import test from 'node:test';
import assert from 'node:assert/strict';
import {roundtripQuality} from './voice-quality.mjs';

test('ignores accents, casing and punctuation in synthetic transcript',()=>{
 assert.deepEqual(roundtripQuality('¿Cuál era tu responsabilidad?','CUAL era tu responsabilidad.'),{score:1,pass:true});
});
test('allows a limited error, rejects unrelated or empty output',()=>{
 assert.deepEqual(roundtripQuality('uno dos tres cuatro','uno dos tres cinco'),{score:0.75,pass:true});
 for(const s of ['', 'cinco seis siete ocho', 'uno'])assert.equal(roundtripQuality('uno dos tres cuatro',s).pass,false);
});
test('penalizes hallucinated additions and repetition',()=>{
 assert.equal(roundtripQuality('uno dos tres cuatro','uno dos tres cuatro cinco seis').pass,false);
 assert.equal(roundtripQuality('uno dos tres cuatro','uno uno uno uno').pass,false);
});
