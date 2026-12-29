import fs from 'node:fs/promises';
import path from 'node:path';
import {AgentWorkflowRunner,createOmega,tool,toolStep,inputStep,outputStep,defineWorkflow} from '@future-agi/omega-core';
import {safe,sha,atomic,json,validateBrief,inspect,parseSrt,srtIssues,formatSrt,command} from './media.mjs';
import {choose,permitted,guard} from './decision.mjs';
import {normalizeAudio,validateNormalized} from './audio.mjs';

const revision='frameguard-qc-v2';
const captionAction=c=>['TRIM_CAPTION_OVERLAP','REPAIR_CAPTIONS_AND_AUDIO'].includes(c);
const audioAction=c=>['NORMALIZE_AUDIO','REPAIR_CAPTIONS_AND_AUDIO'].includes(c);
const audioCode=c=>['LOUDNESS_RANGE','PEAK_TOO_HIGH'].includes(c);
const countable=['measure','decision','repair','verify'];
function fixedCues(cues){
  const fixed=cues.map(c=>({...c}));
  for(let n=0;n<fixed.length-1;n++)if(fixed[n].end>fixed[n+1].start){
    if(fixed[n+1].start-fixed[n].start<300)throw Error('Unsafe caption trim; request human review');
    fixed[n].end=fixed[n+1].start;
  }
  return fixed;
}
export async function runProject(root,options={}){
  const real=await fs.realpath(root),out=path.join(real,'.frameguard');
  await fs.mkdir(out,{recursive:true});
  if(await fs.realpath(out)!==out)throw Error('Unsafe output folder');
  const cp=path.join(out,'checkpoint.json'),trace=path.join(out,'trace.jsonl');
  const briefPath=await safe(real,'brief.json');
  const brief=validateBrief(JSON.parse(await fs.readFile(briefPath,'utf8')));
  const input={briefHash:await sha(briefPath),workflowRevision:revision};
  if(options.crashAt&&!countable.includes(options.crashAt))throw Error('Unknown fault injection step');
  const log=async(kind,fields={})=>fs.appendFile(trace,JSON.stringify({kind,time:new Date().toISOString(),...fields})+'\n');
  const read=async name=>JSON.parse(await fs.readFile(path.join(out,name),'utf8'));
  const write=async(name,value)=>atomic(path.join(out,name),json(value));
  const admitted=async()=>read('intake.json');
  const sourcePaths=async()=>({video:await safe(real,brief.video),srt:await safe(real,brief.captions)});
  async function assertSource(){
    const {video,srt}=await sourcePaths(),a=await admitted();
    if(await sha(briefPath)!==a.briefHash||await sha(video)!==a.videoHash||await sha(srt)!==a.srtHash||a.briefHash!==input.briefHash)throw Error('Source or brief changed since intake');
    return {video,srt};
  }
  function makeTool(name,execute){return tool({name,description:'FrameGuard '+name,inputSchema:{},execute:async()=>{
    await log('tool.start',{name});
    if(options.crashAt===name){await log('fault.injected',{at:name});process.kill(process.pid,'SIGKILL');}
    const result=await execute();
    await log('tool.end',{name});
    return result;
  }});}
  const intake=makeTool('intake',async()=>{
    const {video,srt}=await sourcePaths(),record={briefHash:input.briefHash,videoHash:await sha(video),srtHash:await sha(srt)};
    await write('intake.json',record);return record;
  });
  const measure=makeTool('measure',async()=>{
    await assertSource();const i=await inspect(real,brief),a=await admitted();
    if(i.videoSha256!==a.videoHash||i.captionSha256!==a.srtHash)throw Error('Source changed since intake');
    await write('inspection.json',i);return i;
  });
  const decision=makeTool('decision',async()=>{
    await assertSource();const d=await choose(await read('inspection.json'),brief);await write('decision.json',d);return d;
  });
  const repair=makeTool('repair',async()=>{
    const {video,srt}=await assertSource(),i=await read('inspection.json'),d=await read('decision.json');
    const choice=guard(d.choice,permitted(i,brief)),result={choice,repaired:false,captionRepaired:false,audioRepaired:false};
    try{
      if(captionAction(choice)){
        const fixed=fixedCues(parseSrt(await fs.readFile(srt,'utf8')));
        if(srtIssues(fixed,Math.round(i.media.duration*1000)).length)throw Error('Caption candidate did not pass QC');
        const name='captions.fixed.srt',file=path.join(out,name);await atomic(file,formatSrt(fixed));
        Object.assign(result,{captionRepaired:true,candidate:name,candidateHash:await sha(file)});
      }
      if(audioAction(choice)){
        result.audio=await normalizeAudio(video,out,i.media);result.audioRepaired=true;
      }
      await assertSource();
      result.repaired=result.captionRepaired||result.audioRepaired;
    }catch(e){
      // All-or-nothing authorization: even a successful first candidate is not accepted
      // when the other requested repair fails. Original media are unchanged.
      result.failure=String(e.message??e);result.repaired=false;
      result.captionRepaired=false;result.audioRepaired=false;
      await fs.rm(path.join(out,'captions.fixed.srt'),{force:true});
      await fs.rm(path.join(out,'audio.normalized.mp4'),{force:true});
      delete result.candidate;delete result.candidateHash;delete result.audio;
    }
    await write('repair.json',result);return result;
  });
  const verify=makeTool('verify',async()=>{
    const {video,srt}=await assertSource(),i=await inspect(real,brief),r=await read('repair.json'),a=await admitted();
    if(i.videoSha256!==a.videoHash||i.captionSha256!==a.srtHash)throw Error('Source changed while verifying');
    await command('ffmpeg',['-v','error','-xerror','-nostdin','-i',video,'-f','null','-']);
    let remaining=[...i.issues],audioCandidate=null;
    if(r.failure)remaining.push({code:'REPAIR_REJECTED',reason:r.failure});
    if(r.repaired){
      if(!permitted(i,brief).includes(r.choice)||r.captionRepaired!==captionAction(r.choice)||r.audioRepaired!==audioAction(r.choice))throw Error('Repair exceeds approved action set');
      if(r.captionRepaired){
        if(r.candidate!=='captions.fixed.srt')throw Error('Unexpected candidate path');
        const f=await safe(out,r.candidate);
        if(await sha(f)!==r.candidateHash)throw Error('Candidate hash changed');
        const original=parseSrt(await fs.readFile(srt,'utf8')),expected=fixedCues(original),modified=parseSrt(await fs.readFile(f,'utf8'));
        if(expected.length!==modified.length||expected.some((c,j)=>c.text!==modified[j]?.text||c.start!==modified[j]?.start||c.end!==modified[j]?.end))throw Error('Candidate exceeds allowed caption trim scope');
        remaining=[...remaining.filter(x=>x.code!=='CAPTION_OVERLAP'),...srtIssues(modified,Math.round(i.media.duration*1000))];
      }
      if(r.audioRepaired){
        if(r.audio?.candidate!=='audio.normalized.mp4')throw Error('Unexpected audio candidate path');
        const f=await safe(out,r.audio.candidate);
        if(await sha(f)!==r.audio.candidateHash)throw Error('Audio candidate hash changed');
        audioCandidate=await validateNormalized(video,f);
        remaining=remaining.filter(x=>!audioCode(x.code));
      }
    }
    await assertSource();
    const result={status:remaining.length?'BLOCKED':'TECH_PASS_NEEDS_HUMAN_REVIEW',remaining,measurements:{...i.media,...i.audio},sourceVideoSha256:i.videoSha256,sourceCaptionSha256:i.captionSha256,repair:r,audioCandidate,visualQc:'NOT REVIEWED',lipSyncQc:'NOT REVIEWED',publish:'NOT AUTHORIZED',decode:'PASS',credits:'no external paid calls by this program'};
    await write('QC.json',result);
    await atomic(path.join(out,'STATE.md'),'# FrameGuard state\n\nStatus: '+result.status+'\nVideo SHA256: '+result.sourceVideoSha256+'\nCaption SHA256: '+result.sourceCaptionSha256+'\nNext: '+(remaining.length?'Correct listed defects before review.':'Human creative, caption/VO and reference review; never publish automatically.')+'\n');
    return result;
  });
  const tools=[intake,measure,decision,repair,verify];
  const graph=defineWorkflow({id:revision,name:'FrameGuard creator QC',steps:[inputStep(),...tools.map(t=>toolStep(t.name,t,{arguments:{}})),outputStep('result',{inputFrom:'nodes.verify.content'})]});
  const app=createOmega({tools}),runner=new AgentWorkflowRunner({runtime:app.runtime,journal:false,onEvent:async(e)=>{
    await log(e.kind,{nodeId:e.nodeId??null});
    if(e.kind==='workflow.checkpointed')await atomic(cp,json(e.checkpoint));
  }});
  let result;
  if(options.resume){
    const checkpoint=JSON.parse(await fs.readFile(cp,'utf8'));
    if(checkpoint.state.input.workflowRevision!==revision)throw Error('Checkpoint version incompatible; start a new project directory');
    if(checkpoint.state.input.briefHash!==input.briefHash)throw Error('Brief changed; start a new run');
    const saved=await fs.readFile(path.join(out,'intake.json'),'utf8').then(JSON.parse).catch(()=>null);
    if(saved){
      const {video,srt}=await sourcePaths();
      if(await sha(video)!==saved.videoHash||await sha(srt)!==saved.srtHash)throw Error('Source changed; new run required');
    }
    result=await runner.resume(graph.workflow,{input},{checkpoint});
  }else{
    try{await fs.access(cp);throw Error('Checkpoint exists; use resume or new project');}catch(e){if(e.code!=='ENOENT')throw e;}
    result=await runner.run(graph.workflow,{input});
  }
  if(result.status!=='succeeded')await atomic(path.join(out,'STATE.md'),'# FrameGuard state\n\nStatus: BLOCKED\nWorkflow status: '+result.status+'\nCheck run.json; do not publish.\n');
  await write('run.json',{status:result.status,output:result.output,steps:result.steps.map(s=>({nodeId:s.nodeId,status:s.status,error:s.error??null}))});
  return result;
}
