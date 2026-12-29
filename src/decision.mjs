import {chatCompletionsModel,runAgent} from '@future-agi/omega-core';
// Evidence-derived action set. Model can choose priority, never waive a gate.
export function permitted(inspection,brief){
  const codes=inspection.issues.map(x=>x.code);
  if(!codes.length)return ['REQUEST_HUMAN_REVIEW'];
  const captions=codes.includes('CAPTION_OVERLAP'),audio=codes.some(c=>['LOUDNESS_RANGE','PEAK_TOO_HIGH'].includes(c));
  const allSupported=codes.every(c=>['CAPTION_OVERLAP','LOUDNESS_RANGE','PEAK_TOO_HIGH'].includes(c));
  const m=inspection.media;
  const audioEligible=m?.videoStreams===1&&m?.audioStreams===1&&m?.otherStreams===0&&m?.codec==='h264'&&m?.audioCodec==='aac'&&[1,2].includes(m.audioChannels)&&[44100,48000].includes(m.audioSampleRate)&&String(m.formatName).includes('mp4')&&m.audioDuration!==null&&m.videoDuration!==null&&m.audioStart===0&&m.videoStart===0;
  if(allSupported&&(!captions||brief.allowCaptionTrim===true)&&(!audio||brief.allowAudioNormalize===true&&audioEligible)){
    return [captions&&audio?'REPAIR_CAPTIONS_AND_AUDIO':captions?'TRIM_CAPTION_OVERLAP':'NORMALIZE_AUDIO','BLOCK'];
  }
  return ['BLOCK'];
}
export function guard(choice,allowed){return allowed.includes(choice)?choice:allowed.includes('BLOCK')?'BLOCK':'REQUEST_HUMAN_REVIEW';}
export async function choose(inspection,brief){const allowed=permitted(inspection,brief);let model=null,error=null,choice=allowed[0];if(process.env.FRAMEGUARD_LOCAL_MODEL_URL){const u=new URL(process.env.FRAMEGUARD_LOCAL_MODEL_URL);if(!['127.0.0.1','localhost','[::1]'].includes(u.hostname)||u.protocol!=='http:'||u.username||u.password)throw Error('Only explicit loopback inference endpoints are allowed in free mode');try{const provider=chatCompletionsModel({id:'frameguard-local',baseUrl:u.href.replace(/\/$/,''),model:process.env.FRAMEGUARD_LOCAL_MODEL||'qwen-local',retry:false});const raw=await runAgent({name:'FrameGuard decision agent',instructions:'You are a technical production coordinator. Select one allowed next action based only on measured evidence. Never infer artistic quality. Respond with exactly the action identifier, no extra text.',model:'frameguard-local',tools:[]},JSON.stringify({issueCodes:inspection.issues.map(i=>i.code),allowed,captionTrimApproved:brief.allowCaptionTrim===true,audioNormalizeApproved:brief.allowAudioNormalize===true}),{providers:[provider],run:{maxToolCalls:1,signal:AbortSignal.timeout(45000)}});model={id:process.env.FRAMEGUARD_LOCAL_MODEL||'qwen-local',raw:String(raw?.output??raw?.content??raw?.answer??raw?.text??'').slice(0,500)};const found=allowed.find(a=>new RegExp('^'+a+'[.\\s]*$').test(model.raw.trim()));if(found)choice=found;else {choice=allowed.includes('BLOCK')?'BLOCK':'REQUEST_HUMAN_REVIEW';error='Model output did not match allowlist';}}catch(e){error=String(e.message||e);choice=allowed.includes('BLOCK')?'BLOCK':'REQUEST_HUMAN_REVIEW';}}return {choice:guard(choice,allowed),allowed,model,error,mode:model?'local model + policy':'deterministic policy (no LLM)'};}
