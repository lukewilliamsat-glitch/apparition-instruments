import {readFileSync,readdirSync} from 'node:fs';
const read=p=>readFileSync(p,'utf8');
export const setup=[read('fixture.sql'),...readdirSync('fixture').sort().map(n=>read('fixture/'+n).trim()+';'),read('eligibility.sql'),read('candidate.sql'),read('seed.sql').replace('EXAMPLE',read('example.json'))];
