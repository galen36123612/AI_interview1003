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
  const pick = (listening,paused,shared) => proactiveResourceTurn(accepted,[],{route:"core_only"},listening,paused,new Set(shared),c.state,c.ready);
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

import { psychVariant, psychSessionEndpoint, CAREGIVER_PODCAST_VARIANT, BASELINE_VARIANT } from "../src/app/psych-support/muer-variant.mjs";
import { caregiverPodcastTurn, DEMO_OPENING } from "../src/app/psych-support/caregiver-podcasts.mjs";
test("only the targeted preview defaults to caregiver mode, with a short AI greeting",()=>{
  const root = "https://preview.example/";
  assert.equal(psychVariant(root,true),CAREGIVER_PODCAST_VARIANT);
  assert.equal(psychSessionEndpoint(root,true),"/api/session?variant=caregiver-podcasts");
  assert.equal(psychVariant(root,false),BASELINE_VARIANT);
  assert.equal(psychSessionEndpoint(root+"?variant=muer",true),"/api/session?variant=muer");
  assert.equal(psychVariant(root+"?variant=baseline",true),BASELINE_VARIANT);
  assert.equal(DEMO_OPENING,"嗨，我是 AI 心理支持助手。今天想聊什麼？");
});
const morning = ["爸媽都生病，輪流住院","我都沒有時間可以休息","我想要自己有自己的時間","可能早上吧","我沒什麼想法，所以才來問你","對","我也不知道，所以我才來問你","半小時太多了，少一點"];
test("wait for a chosen break, not negotiations, unrelated tasks or listening",()=>{
  const plan = "好，那你先用十分鐘為準";
  assert.ok(run(...morning,plan).restPlan);
  for(const text of ["半小時太多","那就十分鐘嗎？","就留十分鐘開會","不要，十分鐘也太多"]) assert.ok(!run(...morning,text).restPlan);
  assert.ok(!run(...morning,"換個話題",plan).restPlan);
  assert.ok(!cardTurn(plan,null,run(...morning).state,true).restPlan);
  assert.equal(run("我爸媽會不會覺得我不太孝順？").id,"P02-1052");
});
test("generic media questions inherit the current context, specific unrelated ones do not",()=>{
  const ask=t=>caregiverPodcastTurn(t,null,null,run(...morning).state);
  for(const t of ["這本建議還不錯,那有推薦的音樂或是推薦的節目嗎?","我不知道，有推薦的Podcast或是YouTube影片嗎？","有推薦的 YouTube 影片嗎？"]) assert.equal(ask(t).episode?.id,"P01");
  assert.equal(ask("有推薦的音樂嗎？"),null);
  assert.equal(ask("有推薦的天文學Podcast嗎？").route,"podcast_no_match");
  assert.equal(caregiverPodcastTurn("有推薦的節目嗎？",null,null,run(...morning,"換個話題").state).route,"podcast_no_match");
});
