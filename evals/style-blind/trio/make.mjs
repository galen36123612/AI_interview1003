import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {randomInt,randomBytes,createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const file=p=>readFileSync(new URL(p,import.meta.url),'utf8');
export const study=JSON.parse(file('study.json')), examples=JSON.parse(file('examples.json'));
export function build(data=examples){
 const order=study.profiles.map(p=>p.id);
 const n=study.questions.length;
 if(order.length!==3||n!==12||order.some(id=>data[id]?.length!==n))throw Error('輪次不一致');
 for(let i=2;i>0;i--){const j=randomInt(i+1);[order[i],order[j]]=[order[j],order[i]]}
 const rows=study.questions.map((q,i)=>[q,...order.map(id=>data[id][i])]);
 const leak=/周慕姿|蘇絢慧|胡展誥|podcast|youtube|我的書|節目|https?:|《|〈|PR[0-9]|[<>]/i;
 if(rows.flat().some(s=>typeof s!=='string'||!s.trim()||leak.test(s)))throw Error('空白或身分線索');
 const code=randomBytes(4).toString('hex');
 const html=file('review.tpl').replaceAll('CODE_ID',code).replace('ROWS_JSON',JSON.stringify(rows));
 const key={code,sha256:createHash('sha256').update(html).digest('hex'),answers:Object.fromEntries(order.map((id,i)=>['ABC'[i],study.profiles.find(p=>p.id===id).name]))};
 return {html,key};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const out=process.argv[2];
 if(!out)throw Error('node make.mjs NEW_DIRECTORY');
 const {html,key}=build();
 mkdirSync(out,{mode:0o700});
 writeFileSync(join(out,'review.html'),html);
 writeFileSync(join(out,'key.json'),JSON.stringify(key,null,2),{mode:0o600});
}
