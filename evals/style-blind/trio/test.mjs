import test from 'node:test';
import assert from 'node:assert/strict';
import {build,study,examples} from './make.mjs';
import vm from 'node:vm';
test('review stays anonymous and each letter has a stable mapping',()=>{
 const {key,html}=build();
 const rows=JSON.parse(html.match(/const rows=(.*);/)[1]);
 assert.equal(rows.length,12);
 for(const p of study.profiles){
  assert.ok(!html.includes(p.name)&&!html.includes(p.sources[0]));
  const col='ABC'.indexOf(Object.keys(key.answers).find(a=>key.answers[a]===p.name))+1;
  assert.ok(col>0);
  assert.deepEqual(rows.map(row=>row[col]),examples[p.id]);
  assert.match(rows[10][col],/^「[^「」]+」$/);
  for(const i of [8,11])assert.doesNotMatch(rows[i][col],/[?？]/);
 }
 assert.deepEqual(rows.map(row=>row[0]),study.questions);
});
test('reject a leak and mismatched turns',()=>{
 assert.throws(()=>build({...examples,m:[]}));
 assert.throws(()=>build({...examples,m:examples.m.map(()=>study.profiles[0].name)}));
});
test('navigate, expand, summarize votes without answer key',()=>{
 const nodes={};const get=id=>nodes[id]??={scrollIntoView(){},add(){}};
 vm.runInNewContext(build().html.split('<script>')[1].split('</script>')[0],{document:{getElementById:get,querySelector:get},Option:class{}});
 for(let i=1;i<12;i++)get('next').onclick();
 assert.equal(get('bar').value,12);
 get('prev').onclick();assert.equal(get('bar').value,11);
 get('mode').onclick();assert.equal(get('main').innerHTML.match(/<aside>/g).length,36);
 get('styleVote').value='C';get('helpVote').value='A';get('result').onclick();
 assert.match(get('output').textContent,/我選 C\n最有幫助 A/);
});
