import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url)));
test('three contrasting pairs with known source cards',()=>{
 const ids=read('../muer-reference/dialogue-cards.json').map(x=>x.id);
 const cases=read('cases.json');
 assert.equal(cases.length,3);
 for(const c of cases){
  assert.ok(c.sources.every(k=>ids.includes(k)));
  assert.equal(c.start.length,3);
  assert.equal(c.branches.length,2);
  const [a,b]=c.branches;
  assert.equal(a.length,3);
  assert.notEqual(a[0],b[0]);
  assert.deepEqual(a.slice(1),b.slice(1));
 }
});
const row={turn:1,question:'你好',asr:'你好',reply:'<你好>',status:'completed'};
function run(changes){
 const d=mkdtempSync(join(tmpdir(),'style-'));
 const f=['PR3','PR6'].map(s=>join(d,s+'.json'));
 [row,{...row,reply:'嗨',...changes}].forEach((r,i)=>writeFileSync(f[i],JSON.stringify([r])));
 const out=join(d,'out');
 const result=spawnSync(process.execPath,[fileURLToPath(new URL('blind.mjs',import.meta.url)),out,...f]);
 return {result,out,f};
}
test('review has only escaped, anonymized dialogue; key kept separately',()=>{
 const {result,out,f}=run({});
 assert.equal(result.status,0);
 const page=readFileSync(join(out,'review.html'),'utf8');
 assert.match(page,/&lt;你好&gt;/);
 assert.doesNotMatch(page,/PR3|PR6|key.json/);
 const key=JSON.parse(readFileSync(join(out,'key.json')));
 assert.deepEqual(Object.values(key).sort(),f);
 assert.equal(page.indexOf('&lt;你好&gt;')<page.indexOf('嗨'),key.A===f[0]);
});
test('reject mismatches, missing speech, cancelled replies and identity cues',()=>{
 for(const c of [{question:'不同題'},{asr:''},{status:'cancelled'},{reply:'我的 Podcast'},{reply:'情緒勒索'},{source:[{}]}])assert.equal(run(c).result.status,1);
});
