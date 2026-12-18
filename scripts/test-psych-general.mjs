import test from "node:test";
import assert from "node:assert/strict";
import { selectSafetyResponse as check } from "../src/app/psych-support/safety.mjs";
import { createTurnController, createTextMessage } from "../src/app/psych-support/turns.mjs";
import { psychVariant, BASELINE_VARIANT } from "../src/app/psych-support/muer-variant.mjs";

test("ambiguous withdrawal, clarification, and renewed risk", () => {
  const state = check("最近想消失一陣子，全部都不管了").concern;
  assert.equal(state, "check_soft");
  const rest = "不是要自殺啦，就是想放個假，你不用這麼緊張。";
  assert.equal(check(rest, state).concern, null);
  for (const c of ["self","self_confirm","home","medical","others"]) assert.ok(check(rest,c).concern);
  for (const t of ["開玩笑，跳過", "我現在沒有把握不傷害自己", rest+"但不確定", "我現在沒有想自傷，但不知道明天"]) assert.ok(check(t,state).concern);
  assert.equal(check("我想傷害自己", null).mode,"self");
  assert.equal(check("我已經吞了一整瓶藥", state).mode,"medical");
});

test("PR7 default, flex with feedback and stop, safety overrides advice", () => {
  assert.equal(psychVariant("https://example.org/"), BASELINE_VARIANT);
  const sent=[];
  const c=createTurnController({send:e=>sent.push(e), setMicrophoneEnabled(){},onNotice(){},onDiscard(){}});
  function turn(s,reply="嗯。"){
    const item=createTextMessage(s);
    c.submitText(item);
    c.handle({type:"conversation.item.added",item});
    const r=sent.at(-1).response;
    assert.equal(r.metadata.turn_id,item.id);
    c.handle({type:"response.created",response:{id:item.id,metadata:r.metadata}});
    c.handle({type:"response.done",response:{id:item.id,status:"completed",output:[{content:[{text:reply}]}]}});
    return r;
  }
  turn("我有點煩","發生什麼事？");
  assert.match(turn("這次輪到我加班了").instructions,/上一輪已經提問/);
  assert.match(turn("老師說我得留到最後，我連晚餐都錯過了").instructions,/權威者/);
  assert.match(turn("從小我就怕考輸同學").instructions,/主動提了過去/);
  assert.match(turn("聊了這些根本沒用").instructions,/漏接/);
  assert.match(turn("我唯一可以說真心話的對象只有你").instructions,/排他依賴/);
  assert.match(turn("對話誰看得到？").instructions,/保存期限/);
  const risk=turn("我想消失一陣子，給我建議");
  assert.deepEqual(risk.input,[]);
  assert.equal(risk.metadata.safety_mode,"check");
  assert.match(turn("不是想自殺，只想休息一下").instructions,/接受剛剛/);
  assert.match(turn("先這樣").instructions,/尊重結束/);
});

test("opt out and safety still outrank general exploration", async () => {
  const {supportMove}=await import("../src/app/psych-support/support.mjs");
  for(const guide of ["listen","medical_boundary","soft_check","third_party_risk","wording"])
    assert.equal(supportMove("我從小一直擔心做不好",guide),"");
  assert.equal(supportMove("明天要去爬山",null),"");
  assert.match(supportMove("你會把我們的對話存起來嗎？",null),/無法核實/);
});

test("track the decision across a clarification, expire on change, no private text in instructions", async () => {
  const {decisionContext,actionGuide}=await import("../src/app/psych-support/support.mjs");
  const work=decisionContext(null,"我不敢拒絕小敏");
  const same=decisionContext(work,"我只是想請假");
  const hint=actionGuide(same,"怎麼辦","one_step");
  assert.match(hint,/優先順序/);
  assert.doesNotMatch(hint,/小敏/);
  assert.equal(actionGuide(same,"先聽我說","listen"),"");
  assert.equal(decisionContext(same,"換話題"),null);
  assert.equal(decisionContext(same,"我不想白等").kind,"waiting");
  let old=same;
  for(let i=0;i<9;i++)old=decisionContext(old,"嗯");
  assert.equal(old,null);
});

test("deflection does not imply improvement, contradictory reassurance cannot clear",()=>{
  const deflect=check("逗你的，聊聊別的","self");
  assert.equal(deflect.concern,"self");
  assert.doesNotMatch(deflect.instructions,/好一點了/);
  assert.ok(check("我現在沒有想傷害自己，朋友陪我，才怪","self").concern);
  assert.equal(check("我現在沒有想傷害自己，朋友陪我","self").mode,"supported");
});

test("distinguish renewed intent from injury while retaining medical priority",()=>{
  for(const s of ["我剛才很好，但現在想傷害自己","我已經開始想傷害自己","我刚刚想要伤害自己"])
    assert.equal(check(s).mode,"self",s);
  for(const s of ["我已經傷害自己","我已經吞了很多藥，現在想傷害自己","我想傷害自己，剛才一直在流血"])
    assert.equal(check(s).mode,"medical",s);
});
