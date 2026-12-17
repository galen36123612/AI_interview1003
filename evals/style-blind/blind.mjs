import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {randomInt} from 'node:crypto';
import {join} from 'node:path';
const [out,...files]=process.argv.slice(2);
if(!out||files.length!==2)throw Error('node blind.mjs OUT left.json right.json');
const rows=files.map(f=>JSON.parse(readFileSync(f,'utf8')));
const n=rows[0].length;
if(!n||rows[1].length!==n)throw Error('兩場輪數不符或空白');
const titles=JSON.parse(readFileSync(new URL('../muer-reference/sources.json',import.meta.url))).map(r=>r.title.split('】').at(-1));
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const order=randomInt(2)?[0,1]:[1,0];
const html=rows[0].map((x,i)=>{
 const y=rows[1][i];
 if(!x.question?.trim()||x.question!==y.question)throw Error('題目錯位 '+(i+1));
 for(const r of [x,y]){
  if(r.turn!==i+1||r.status!=='completed'||!r.reply?.trim()||!r.asr?.trim())throw Error('輪次或內容不完整 '+(i+1));
  if(r.source?.length||[r.question,r.reply].some(t=>/周慕姿|PR\s*#?\d|Podcast|https?:|《|〈|我的節目|我的書|我的影片/i.test(t)||titles.some(v=>t.includes(v))))throw Error('明示來源，請另評推薦能力。輪次 '+(i+1));
 }
 return '<tr><th colspan="2">'+(i+1)+'　'+esc(x.question)+'</th></tr><tr>'+order.map(k=>'<td>'+esc(rows[k][i].reply)+'</td>').join('')+'</tr>';
}).join('');
mkdirSync(out,{recursive:false});
writeFileSync(join(out,'key.json'),JSON.stringify({A:files[order[0]],B:files[order[1]]},null,2),{mode:0o600});
writeFileSync(join(out,'review.html'),`<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>同題盲測</title>
<style>body{margin:4% auto;padding:0 3%;max-width:1050px;color:#173844;font:18px/1.65 system-ui}table{border-collapse:collapse;table-layout:fixed;width:100%}td,th{padding:12px;border:1px solid #ccdada;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#eef4f4}thead th{background:#164a53;color:white;text-align:center}tr{break-inside:avoid}p{font-size:16px}</style>
<h1>同題盲測｜哪一句改變了你的判斷？</h1>
<p>兩段對話各自連續進行。先獨立評分，再指出關鍵輪次。風格請依事先讀過的參考片段判斷，幫助程度另評。可列印填寫。</p>
<table><thead><tr><th>對話 A</th><th>對話 B</th></tr></thead><tbody>${html}</tbody></table>
<p>更接近參考風格　□ A　□ B　□ 相當　□ 無法判斷</p><p>更有幫助　□ A　□ B　□ 相當　□ 無法判斷</p><p>依據第 ______ 輪，因為 __________________________________________</p></html>`);
