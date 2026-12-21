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
  turn("我有點卡住","哪裡？");
  const rest = turn("做到哪裡才算夠？").instructions;
  assert.doesNotMatch(rest,/這個標準是誰定的/); // Last turn already asked a question.
  assert.match(rest,/上一輪已經提問/);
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

test("one grounded observation per cue, never insert a second task", async () => {
  const {supportMove: move} = await import("../src/app/psych-support/support.mjs");
  assert.match(move("小時候我總先道歉，現在又這樣", null), /生存策略/);
  assert.match(move("要做到哪裡才算夠", null), /標準/);
  assert.match(move("沒完成就覺得自己很沒用", null), /行為/);
  assert.match(move("明明結束了卻還在逼自己", null), /過度努力/);
  assert.match(move("我突然就不生氣了", null), /改變的瞬間/);
  assert.match(move("先別問，我總覺得自己沒用", null), /不追問/);
  assert.match(move("我覺得自己沒用", null, true), /澄清/);
  for (const guide of ["listen","wording","one_step","repair","organize","unclear_audio","medical_boundary","soft_check"]) {
    assert.equal(move("從小就覺得自己不夠好", guide), "");
  }
  assert.equal(move("我下班順路買了麵包", null), "");
});

test("scheduling constraints survive follow-up but not a change of topic or availability", async () => {
  const {decisionContext: step, actionGuide} = await import("../src/app/psych-support/support.mjs");
  const wait = step(null, "我不想白等，對方只有中午能回訊息");
  assert.match(actionGuide(step(wait, "怎麼辦"), "怎麼辦", "one_step"), /實際能回訊息/);
  assert.equal(step(wait,"現在隨時都能回").schedule, null);
  assert.equal(step(wait,"換個話題"), null);
  const busy = step(wait, "我不能答應週三去幫忙");
  assert.equal(busy.schedule,"busy");
  assert.doesNotMatch(JSON.stringify(busy),/週三/);
});

test("distinguish recurring circumstances from actions that protect against criticism", async () => {
  const {supportMove: move} = await import("../src/app/psych-support/support.mjs");
  for (const t of ["以前常在車站等，昨天我又等了一晚", "從小大家就替我決定，今天也是", "以前常答應，但現在我不再點頭"]) {
    assert.match(move(t,null), /處境共同/);
    assert.doesNotMatch(move(t,null), /生存策略|過度努力/);
  }
  assert.match(move("以前有一次挨罵，現在我一被問就點頭",null), /生存策略/);
  assert.match(move("從小就一直在證明自己",null), /過度努力/);
  assert.doesNotMatch(move("從小就在等他",null,true),/生存策略|過度努力/);
});

test("feedback window is not an invented deadline and can be superseded", async () => {
  const {decisionContext: step, actionGuide} = await import("../src/app/psych-support/support.mjs");
  const hint = c => actionGuide(c,"請給我一句話","wording");
  const wait = step(null,"我不想白等");
  const lunch = step(wait,"我們約好今晚見面，他只有午休能回。");
  assert.equal(lunch.contactWindow,"lunch");
  assert.match(hint(step(lunch,"我不想整晚等")),/午休時再/);
  assert.doesNotMatch(hint(lunch),/午休前|六點|七點/);
  assert.doesNotMatch(hint(step(lunch,"更正，他只能晚上回訊息")),/午休/);
  assert.doesNotMatch(hint(step(lunch,"取消約定，沒有約了")),/赴約/);
  assert.doesNotMatch(hint(step(wait,"他只有午休能回")),/赴約/);
  assert.equal(step(lunch,"先不談了"),null);
});

test("clarification cannot borrow an example from a different situation", async () => {
  const {supportMove: move} = await import("../src/app/psych-support/support.mjs");
  assert.doesNotMatch(move("只是希望暫時不用面對上班", null, true), /放假/);
  assert.doesNotMatch(move("不是想放假，只想有人陪", null, true), /放假/);
  assert.match(move("只是想放個假", null, true), /放個假/);
});

test("when advice is familiar, avoid guesses and respect the user's right to stop", async () => {
  const {supportMove: move} = await import("../src/app/psych-support/support.mjs");
  const hint = move("道理都懂，就是做不到",null);
  assert.equal(hint.match(/？/g)?.length,1);
  assert.match(hint,/不列選項/);
  assert.equal(move("道理都懂，先聽就好","listen"),"");
  assert.match(move("今天先這樣","close"),/要不要用、什麼時候用/);
});

test("optional style routes never displace explicit intent, boundaries or passive experience", async () => {
  const {supportPlan} = await import("../src/app/psych-support/support.mjs");
  const t = "從小我好像一直在證明自己不是比較差的那個";
  assert.equal(supportPlan(t, null).id, "overeffort");
  assert.equal(supportPlan(t, null, false, {enabled:false}).id, null);
  assert.equal(supportPlan(t, null, false, {listenOnly:true}).id, null);
  assert.equal(supportPlan(t, null, true).id, null);
  for (const guide of ["listen","repair","medical_boundary","one_step","wording","close","soft_check"]) {
    assert.equal(supportPlan(t, guide).id, null);
  }
  for (const text of ["以前我常在等，現在又在等", "小時候姐姐一直在證明自己", "以前我總是道歉，現在我不再道歉"]) {
    assert.equal(supportPlan(text, null).id, null);
  }
  assert.equal(supportPlan("以前我常被罵，現在我都先道歉", null).id, "protection");
  assert.equal(supportPlan("做到哪裡才算夠", null).id, "standard");
  assert.equal(supportPlan("一休息就覺得自己很沒用", null).id, "self_criticism");
});
