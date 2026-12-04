// Diagnostic only: compare synthetic reference audio against its transcript.
function words(text){
 return String(text??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().match(/[a-z0-9]+/g)||[];
}
export function roundtripQuality(reference,transcript){
 const expected=words(reference),actual=words(transcript);
 if(!expected.length||!actual.length)return {score:0,pass:false};
 // Word-level edit distance penalizes omissions, substitutions and hallucinated additions.
 let prev=Array.from({length:actual.length+1},(_,i)=>i);
 for(let i=1;i<=expected.length;i++){
  const next=[i];for(let j=1;j<=actual.length;j++)next[j]=Math.min(prev[j]+1,next[j-1]+1,prev[j-1]+Number(expected[i-1]!==actual[j-1]));prev=next;
 }
 const score=Math.max(0,1-prev[actual.length]/expected.length);
 return {score,pass:score>=0.75};
}
