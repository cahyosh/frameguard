import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import readline from 'node:readline/promises';
import {fixture} from '../test/fixture.mjs';

const base=fileURLToPath(new URL('./cli.mjs',import.meta.url));
const allowedKinds={
  combined:{gain:0.4,overlap:true,consent:true,audioConsent:true},
  audio:{gain:0.4,overlap:false,consent:false,audioConsent:true},
  caption:{gain:2.5,overlap:true,consent:true,audioConsent:false},
  clean:{gain:2.5,overlap:false,consent:false,audioConsent:false},
  blocked:{gain:0.4,overlap:true,consent:true,audioConsent:false}
};
const stages=['intake','measure','decision','repair','verify'];
const [action='menu',dir,arg]=process.argv.slice(2);
const root=dir?path.resolve(dir):null;
function usage(){console.log('FrameGuard Judge Console (local, no paid API)\nUsage: node src/judge.mjs prepare|run|crash|resume|inspect|menu <project-dir> [combined|audio|caption|clean|blocked or measure|decision|repair|verify]\nPrepare creates a new synthetic fixture; external MP4/SRT/brief projects can use run directly. Crash kills the child runner, not this console. No automatic publish.');}
async function prepare(kind='combined'){
  if(!Object.hasOwn(allowedKinds,kind))throw Error('Unknown synthetic fixture kind');
  // Never overwrite an external project.
  await fs.mkdir(root,{recursive:false});
  await fixture(root,allowedKinds[kind]);
  console.log('Created synthetic '+kind+' fixture. Inspect brief.json; repair consent is explicit.');
}
async function inspect(){
  const out=path.join(root,'.frameguard');
  const read=async(name)=>fs.readFile(path.join(out,name),'utf8').then(JSON.parse).catch(()=>null);
  const trace=await fs.readFile(path.join(out,'trace.jsonl'),'utf8').then(s=>s.trim().split('\n').filter(Boolean).map(x=>JSON.parse(x))).catch(()=>[]);
  const counts=Object.fromEntries(stages.map(s=>[s,{start:trace.filter(e=>e.kind==='tool.start'&&e.name===s).length,end:trace.filter(e=>e.kind==='tool.end'&&e.name===s).length}]));
  const cp=await read('checkpoint.json'),decision=await read('decision.json'),repair=await read('repair.json'),qc=await read('QC.json'),run=await read('run.json');
  console.log(JSON.stringify({checkpointPresent:!!cp,faults:trace.filter(e=>e.kind==='fault.injected').map(e=>e.at),counts,decision,repair,workflowStatus:run?.status??'NOT COMPLETE',qc:qc??'NOT VERIFIED — do not publish',authorization:'NO AUTOMATIC PUBLISH'},null,2));
}
function launch(command,crashAt){
  if(crashAt&&!['measure','decision','repair','verify'].includes(crashAt))throw Error('Invalid interruption point');
  const env={...process.env};delete env.FRAMEGUARD_CRASH_AT;
  if(crashAt)env.FRAMEGUARD_CRASH_AT=crashAt;
  const r=spawnSync(process.execPath,[base,command,root],{env,stdio:'inherit'});
  if(r.signal)console.log('Child signal: '+r.signal+'; resume from existing checkpoint.');
  if(r.error)throw r.error;
  return r.signal==='SIGKILL'&&crashAt?0:(r.status??1);
}
async function execute(a,b){
  if(a==='prepare')await prepare(b);
  else if(a==='inspect')await inspect();
  else if(a==='run'||a==='resume')return launch(a);
  else if(a==='crash')return launch('run',b??'verify');
  else throw Error('Unknown command');
  return 0;
}
try{
  if(!root){usage();process.exitCode=2;}
  else if(action==='menu'){
    usage();const rl=readline.createInterface({input:process.stdin,output:process.stdout});
    try{for(;;){const s=await rl.question('\nCommands: prepare [kind], run, crash [step], resume, inspect, quit > ');
      const [a,b]=s.trim().split(/\s+/);if(!a||a==='quit')break;
      try{const code=await execute(a,b);if(code)console.error('Command returned '+code);}
      catch(e){console.error(String(e.message??e));}}}
    finally{rl.close();}
  }else process.exitCode=await execute(action,arg);
}catch(e){console.error(String(e.message??e));process.exitCode=1;}
