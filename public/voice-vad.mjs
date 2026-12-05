// Energy-based end-of-turn detection, not a classifier of speech or people.
export function createSilenceDetector({threshold=0.025,minActiveMs=250,silenceMs=1500,maxGapMs=250}={}){
 let last=null,active=0,quiet=0,heard=false,ended=false;
 return {sample(rms,now){if(ended)return true;if(!Number.isFinite(rms)||rms<0||!Number.isFinite(now))return false;const dt=last===null?0:Math.max(0,now-last);last=now;if(dt>maxGapMs){active=0;quiet=0;return false;}if(rms>=threshold){active+=dt;quiet=0;if(active>=minActiveMs)heard=true;}else{active=0;if(heard)quiet+=dt;}if(heard&&quiet>=silenceMs)ended=true;return ended;},get heard(){return heard;}};
}
export function rmsLevel(samples){if(!samples?.length)return 0;let energy=0;for(const v of samples){if(!Number.isFinite(v))return 0;energy+=v*v;}return Math.sqrt(energy/samples.length);}

 // Local activity trigger for optional playback interruption, not semantic VAD.
export function createInterruptionDetector({threshold=.08,minActiveMs=400,maxGapMs=250}={}){
 let last=null,active=0,triggered=false;
 return {sample(rms,now){if(triggered)return true;if(!Number.isFinite(rms)||rms<0||!Number.isFinite(now))return false;const dt=last===null?0:Math.max(0,now-last);last=now;if(dt>maxGapMs||rms<threshold){active=0;return false;}active+=dt;if(active>=minActiveMs)triggered=true;return triggered;}};
}
