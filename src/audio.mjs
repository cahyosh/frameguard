import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {command,probe,loudness,sha} from './media.mjs';

const target='I=-15:TP=-2:LRA=11';
const digest=s=>createHash('sha256').update(s).digest('hex');
export async function videoProof(file){
  const copied=await command('ffmpeg',['-v','error','-xerror','-nostdin','-i',file,'-map','0:v:0','-c:v','copy','-f','streamhash','-hash','sha256','-']);
  const decoded=await command('ffmpeg',['-v','error','-xerror','-nostdin','-i',file,'-map','0:v:0','-c:v','rawvideo','-threads','1','-f','streamhash','-hash','sha256','-']);
  const packet=await command('ffprobe',['-v','error','-select_streams','v:0','-show_packets','-show_entries','packet=pts_time,dts_time,duration_time,size,flags','-of','csv=p=0',file]);
  const parse=x=>{const m=x.match(/SHA256=([0-9a-f]{64})/i);if(!m)throw Error('Video stream verification failed');return m[1];};
  return {encodedSha256:parse(copied.stdout),decodedSha256:parse(decoded.stdout),packetTimelineSha256:digest(packet.stdout),packetCount:packet.stdout.trim().split('\n').filter(Boolean).length};
}
async function audioTimeline(file,media){
  const p=await command('ffprobe',['-v','error','-select_streams','a:0','-show_frames','-show_entries','frame=best_effort_timestamp_time,nb_samples','-of','json',file]);
  const frames=JSON.parse(p.stdout).frames??[],sr=media.audioSampleRate;
  let samples=0;
  if(!frames.length||!sr)throw Error('Audio frame timing is unmeasured');
  for(const f of frames){
    const t=Number(f.best_effort_timestamp_time),n=Number(f.nb_samples);
    if(!Number.isFinite(t)||!Number.isSafeInteger(n)||n<1||Math.abs(t-samples/sr)>2/sr)throw Error('Non-contiguous input/output audio timeline; human review required');
    samples+=n;
  }
  const nominal=Math.round(media.audioDuration*sr);
  if(samples<nominal||samples-nominal>1024)throw Error('Decoded audio length differs from nominal except AAC end padding');
  return {sampleRate:sr,frameCount:frames.length,decodedSamples:samples,nominalSamples:nominal,continuous:true};
}
function normalizeStats(stderr){
  const start=stderr.lastIndexOf('{'),end=stderr.lastIndexOf('}');
  if(start<0||end<=start)throw Error('Missing first-pass loudnorm statistics');
  const data=JSON.parse(stderr.slice(start,end+1));
  const keys=['input_i','input_tp','input_lra','input_thresh','target_offset'];
  if(keys.some(k=>typeof data[k]!=='string'||!Number.isFinite(Number(data[k]))))throw Error('Nonfinite first-pass loudnorm statistics');
  return Object.fromEntries(keys.map(k=>[k,Number(data[k])]));
}
export async function validateNormalized(source,candidate){
  const [before,after,bProof,aProof,audio]=await Promise.all([probe(source),probe(candidate),videoProof(source),videoProof(candidate),loudness(candidate)]);
  if(JSON.stringify(bProof)!==JSON.stringify(aProof))throw Error('Audio candidate altered video bitstream, decoded frames or packet timestamps');
  for(const k of ['width','height','fps','frames','codec','videoStreams','audioStreams','otherStreams','audioCodec','audioChannels','audioSampleRate','videoStart','videoDuration'])if(before[k]!==after[k])throw Error('Audio candidate altered protected media property: '+k);
  if(after.audioDuration===null||Math.abs(before.audioDuration-after.audioDuration)>0.025||Math.abs(before.audioStart-after.audioStart)>0.001||Math.abs(before.duration-after.duration)>Math.max(0.025,1/before.fps))throw Error('Audio candidate changed synchronization/duration');
  const bTimeline=await audioTimeline(source,before),aTimeline=await audioTimeline(candidate,after);if(bTimeline.nominalSamples!==aTimeline.nominalSamples)throw Error('Audio nominal sample count changed');
  if(audio.integratedLUFS===null||audio.truePeakDb===null||audio.integratedLUFS< -18||audio.integratedLUFS> -12||audio.truePeakDb> -1)throw Error('Audio candidate failed post-normalization loudness gate');
  await command('ffmpeg',['-v','error','-xerror','-nostdin','-i',candidate,'-map','0:v:0','-map','0:a:0','-f','null','-']);
  return {beforeVideo:bProof,afterVideo:aProof,videoBytesAndTimelineUnchanged:true,beforeAudioTimeline:bTimeline,afterAudioTimeline:aTimeline,media:after,audio,decode:'PASS'};
}
export async function normalizeAudio(source,outDir,media){
  const srcHash=await sha(source);await audioTimeline(source,media);
  const first=await command('ffmpeg',['-v','info','-nostdin','-i',source,'-map','0:a:0','-vn','-af','loudnorm='+target+':print_format=json','-f','null','-']);
  const m=normalizeStats(first.stderr);
  if(m.input_i<=-69)throw Error('No measurable signal to normalize');
  const filter='loudnorm='+target+':measured_I='+m.input_i+':measured_TP='+m.input_tp+':measured_LRA='+m.input_lra+':measured_thresh='+m.input_thresh+':offset='+m.target_offset+':linear=true:print_format=summary,aresample='+media.audioSampleRate+',atrim=end_sample='+Math.round(media.audioDuration*media.audioSampleRate)+',asetpts=N/SR/TB';
  const name='audio.normalized.mp4',dest=path.join(outDir,name),tmp=path.join(outDir,'audio.normalized.tmp-'+process.pid+'.mp4');
  // Explicit unique output, never source. "-n" prevents FFmpeg replacing an existing path.
  try{
    await command('ffmpeg',['-n','-v','error','-xerror','-nostdin','-i',source,'-map','0:v:0','-map','0:a:0','-c:v','copy','-c:a','aac','-b:a','192k','-ar',String(media.audioSampleRate),'-af',filter,'-movflags','+faststart',tmp],120000);
    const proof=await validateNormalized(source,tmp);
    if(await sha(source)!==srcHash)throw Error('Source changed during normalization');
    const candidateHash=await sha(tmp);
    await fs.rename(tmp,dest);
    return {candidate:name,candidateHash,firstPass:m,targets:{integratedLUFS:-15,truePeakDb:-2,lra:11},proof};
  }finally{await fs.rm(tmp,{force:true});}
}
