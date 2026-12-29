import fs from 'node:fs/promises';import {equals} from '@future-agi/agent-learning-kit/local';
const rows=[...JSON.parse(await fs.readFile('evidence/test-results.json','utf8')),...JSON.parse(await fs.readFile('evidence/audio-alignment-result.json','utf8'))];
const results=rows.map(r=>({name:r.name,expected:r.expected,actual:r.actual,...equals(r.actual,{expected:r.expected,caseSensitive:true})}));
const pass=results.filter(r=>r.passed).length;const actual={metric:'Future AGI Agent Learning Kit local equals',source:'actual test outputs, not an LLM judge',pass,total:results.length,results};await fs.writeFile('evidence/alk-evaluation.json',JSON.stringify(actual,null,2)+'\n');console.log(JSON.stringify(actual,null,2));if(pass!==results.length)process.exitCode=1;
