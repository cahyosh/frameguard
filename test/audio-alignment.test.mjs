import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {command,json,sha} from '../src/media.mjs';
import {runProject} from '../src/workflow.mjs';

function onsets(file){
  const result=spawnSync('ffmpeg',['-v','error','-nostdin','-i',file,'-map','0:a:0','-f','s16le','-ac','1','-ar','48000','-'],{maxBuffer:4*1024*1024});
  if(result.status!==0)throw Error(result.stderr.toString());
  const b=result.stdout,window=240,rms=[];
  for(let n=0;n+2*window<=b.length;n+=2*window){
    let ss=0;for(let i=n;i<n+2*window;i+=2){const y=b.readInt16LE(i);ss+=y*y;}rms.push(Math.sqrt(ss/window));
  }
  const level=Math.max(...rms)*.12;
  return rms.flatMap((x,n)=>x>=level&&(n===0||rms[n-1]<level)?[n*5]:[]).filter(ms=>ms>=100);
}

test('pulse onset timing stays within 10 ms during two-pass normalization',async()=>{
  const p=await fs.mkdtemp(path.join(os.tmpdir(),'fg2-pulses-'));
  try{
    const clip=path.join(p,'clip.mp4'),srt=path.join(p,'captions.srt');
    const tones='aevalsrc=0.04*sin(2*PI*550*t)*(between(t\\,0.5\\,1)+between(t\\,2\\,2.5)):s=48000:d=4';
    await command('ffmpeg',['-v','error','-nostdin','-y','-f','lavfi','-i','testsrc2=size=240x400:rate=25:duration=4','-f','lavfi','-i',tones,'-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest',clip]);
    const profile={engine:'synthetic-pulses',rig:'none',grade:'none',material:'none'};
    await fs.writeFile(srt,'1\n00:00:00,500 --> 00:00:01,000\nPulse 1\n\n2\n00:00:02,000 --> 00:00:02,500\nPulse 2\n');
    await fs.writeFile(path.join(p,'brief.json'),json({video:'clip.mp4',captions:'captions.srt',expected:{width:240,height:400,fps:25,duration:4},previewProfile:profile,finalProfile:profile,allowAudioNormalize:true,allowCaptionTrim:false,approvedVideoSha256:await sha(clip)}));
    const result=await runProject(p);assert.equal(result.status,'succeeded');assert.equal(result.output.status,'TECH_PASS_NEEDS_HUMAN_REVIEW');assert(result.output.audioCandidate.videoBytesAndTimelineUnchanged);
    const original=onsets(clip),candidate=onsets(path.join(p,'.frameguard/audio.normalized.mp4'));
    assert.equal(original.length,2);assert.equal(candidate.length,2);
    const drift=original.map((ms,i)=>Math.abs(ms-candidate[i]));
    assert(drift.every(x=>x<=10));const testResult={name:'two synthetic pulse onset drift <= 10ms',expected:'TECH_PASS_NEEDS_HUMAN_REVIEW',actual:result.output.status,originalOnsetMs:original,candidateOnsetMs:candidate,absoluteDriftMs:drift,windowMs:5};
    await fs.writeFile('evidence/audio-alignment-result.json',json([testResult]));
    await fs.copyFile(path.join(p,'.frameguard/QC.json'),'evidence/audio-alignment-QC.json');
    console.log(JSON.stringify(testResult));
  }finally{await fs.rm(p,{recursive:true,force:true});}
});
