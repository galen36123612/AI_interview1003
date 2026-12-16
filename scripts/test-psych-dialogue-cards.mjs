import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { cardTurn, moves } from "../src/app/psych-support/dialogue-cards.mjs";
import { proactiveResourceTurn } from "../src/app/psych-support/caregiver-podcasts.mjs";
const prefix = ["爸爸最近住院", "請了看護，復健還是我在安排", "每天都沒時間", "接送應該可以", "還沒上手，我不放心", "交接表列什麼"];
const accepted = "復健跟接送的時間，比較容易確認了";
const run = (...lines) => lines.reduce((c,t) => cardTurn(t,null,c.state),{});
test("all source IDs accounted for, no evaluation answers needed online",()=>{
  const cards = JSON.parse(readFileSync("evals/muer-reference/dialogue-cards.json"));
  assert.deepEqual(moves.map(x=>x[0]).sort(),cards.map(c=>c.id).sort());
});
test("carry a real constraint beyond the last two turns and wait for a workable step",()=>{
  const c = run(...prefix,accepted);
  assert.ok(c.ready);
  const pick = (listening,paused,shared) => proactiveResourceTurn(accepted,[],{route:"core_only"},listening,paused,new Set(shared),true,c.state,c.ready);
  assert.equal(pick(false,false).episode.id,"P01");
  assert.equal(pick(true,false),null);
  assert.equal(pick(false,true),null);
  assert.equal(pick(false,false,["P03"]),null);
  assert.ok(!run(...prefix).ready);
});
test("do not carry readiness across refusal, correction, medical concerns, topic switch or lost help",()=>{
  for(const text of ["但接送還是不放心","媽媽還在痛","換個話題","我沒說我需要休息","我沒請看護","時間夠了","不要清單了"]) {
    assert.ok(!run(...prefix,text,accepted).ready,text);
  }
  assert.ok(!run(...prefix, "接送看起來比較容易，但我不放心").ready);
  assert.deepEqual(cardTurn(accepted,"medical_boundary",run(...prefix).state).state,{});
});
test("the same concern leads to different moves; listening suppresses probing",()=>{
  assert.equal(run("我不放心，看護還沒上手").id,"P07-3309");
  assert.equal(run("我不放心，怕被說不孝").id,"P02-1052");
  assert.equal(run("我不放心，這是我的責任").id,"P05-0816");
  assert.equal(cardTurn("我不放心，怕被說不孝",null,{},true).guidance,"");
});
