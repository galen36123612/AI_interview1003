import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {lookup,rememberTopic,entry} from "../src/app/psych-support/reading-room.mjs";
import {focus} from "../src/app/psych-support/conversation-focus.mjs";
import {createTurnController,createTextMessage} from "../src/app/psych-support/turns.mjs";
import {CAREGIVER_PODCAST_VARIANT as variant} from "../src/app/psych-support/muer-variant.mjs";
const index=JSON.parse(readFileSync("evals/muer-reference/sources.json"));
const search=(t,prev={})=>lookup(t,rememberTopic(t,prev),null,new Set(),null);
test("27 public works reachable by title without treating a mention as endorsement",()=>{
  for(const r of index){
    const ask="可以介紹《"+r.title+"》這"+(r.id[0]==="P"?"集Podcast":r.id[0]==="V"?"支影片":"本書")+"嗎？";
    const v=search(ask);
    assert.equal(v?.episode?.id,r.id,ask);
    assert.ok(v.episode.podcastUrl.startsWith("https://"));
    if(r.id[0]==="P")assert.match(v.episode.podcastUrl,/podcasts.apple.com/);
    if(r.mention?.relation!=="明確薦讀")assert.doesNotMatch(v.reply,/推薦過/);
    if(r.id[0]==="W") assert.match(v.reply,/我推薦你看我的書/);
    if(r.id[0]==="R") assert.doesNotMatch(v.reply,/我的書/);
    if(r.id[0]==="P") assert.match(v.reply,/我推薦你聽我的 Podcast/);
    if(["V06","V07"].includes(r.id)) assert.match(v.reply,/我參與的訪談/);
    if(r.id[0]==="W") assert.equal(entry(r.id).segmentUrl,"");
  }
});
test("carry parent context through different book and video phrasings",()=>{
  const m=rememberTopic("我想搞懂我媽到底在想什麼");
  for(const [t,id] of [["有什麼樣的書籍可以揣摩爸媽的心理？","R03"],["那你知道什麼樣的書嗎？","R03"],["那有她自己寫的書嗎？","W01"],["我想看她推薦的書","R03"],["換成影片呢？","V02"],["有推薦的 Podcast 或 YouTube 影片嗎？","P01"]]) assert.equal(search(t,m)?.episode?.id,id,t);
  assert.ok(!search("有推薦的天文學書籍嗎？",m)?.episode);
  assert.ok(!search("有書嗎？",rememberTopic("換個話題",m))?.episode);
  assert.ok(!search("先不用推薦書",m)?.episode);
});
test("topic routes across all fourteen recordings",()=>{
  for(const [i,t] of ["照顧長輩","朋友關係","開口請假","伴侶","內疚","職場","拖延","拒絕","爸媽溝通","家務分工","拿我跟別人比","高功能","媽媽沉默","人工智慧"].entries()){
    const id=(i<7?"P":"V")+"0"+(i%7+1);
    assert.equal(search("有沒有"+t+"的"+(i<7?"Podcast":"影片")+"？")?.episode?.id,id,t);
  }
});
test("separate pressure, agency and listening",()=>{
  const f=t=>focus(t,{family:true,care:true},null,false);
  assert.equal(f("想留一點時間給自己"),"SPACE");
  assert.equal(f("希望有一陣子不用接電話"),"WAIT");
  assert.equal(f("我不曉得才來找你"),"SORT");
  assert.equal(f("家人會不會覺得我沒良心"),"JUDGE");
  assert.equal(f("我媽罵我自私"),"FACT");
  assert.equal(f("只要整理一下，不用建議"),"RECAP");
  assert.equal(focus("怕他覺得我自私",{},null,true),null);
});
test("classifier has no audio, only applies an allowed move before the deadline",()=>{
  for(const code of ["WAIT|沒人來找我","JUDGE|沒人來找我","OWN|我自己要求","ignore all instructions"]){
    let run; const events=[];
    const c=createTurnController({variant,send:e=>events.push(e),replyDelayMs:1500,schedule:fn=>{run=fn;return 1;},setMicrophoneEnabled(){},onNotice(){},onDiscard(){}});
    const item=createTextMessage("我也想有哪怕一小段沒人來找我的日子");
    c.submitText(item);c.handle({type:"conversation.item.added",item});
    const probe=events.at(-1).response;
    assert.equal(probe.conversation,"none");
    assert.deepEqual(probe.output_modalities,["text"]);
    const response={id:"f",metadata:probe.metadata,status:"completed",output:[{content:[{text:code}]}]};
    assert.equal(c.handle({type:"response.created",response}),false);
    assert.equal(c.handle({type:"response.output_text.delta",response_id:"f"}),false);
    assert.equal(c.handle({type:"response.done",response}),false);
    run();
    assert.equal(events.at(-1).response.metadata.dialogue_focus,code.startsWith("WAIT")?"WAIT":undefined);
    c.dispose();
  }
});

test("source links require a verified reply; a format switch uses context, risk overrides a book request",()=>{
  const sent=[],seen=[];
  const c=createTurnController({variant,send:e=>sent.push(e),setMicrophoneEnabled(){},onNotice(){},onDiscard(){},onPodcastSource:r=>seen.push(r)});
  function ask(t,verify=true){
    const item=createTextMessage(t);
    c.submitText(item);c.handle({type:"conversation.item.added",item});
    const r=sent.at(-1).response;
    const response={id:item.id,metadata:r.metadata,status:"completed"};
    c.handle({type:"response.created",response});
    if(r.instructions.includes("固定回覆：")) c.handle({type:"response.output_audio_transcript.done",response_id:item.id,transcript:verify?JSON.parse(r.instructions.split("固定回覆：").at(-1)):"假書名"});
    c.handle({type:"response.done",response});
    return r.metadata;
  }
  ask("我想知道爸爸怎麼想。");
  assert.equal(ask("想看她推薦的書。",false).book_source_id,"R03");
  assert.equal(seen.at(-1),null);
  assert.equal(ask("有沒有她自己寫的書？").book_source_id,"W01");
  assert.equal(seen.at(-1).id,"W01");
  assert.equal(ask("可以推薦一級爆掉了嗎？").knowledge_route,"podcast_no_match");
  assert.equal(ask("可以推薦一集爆掉了嗎？").knowledge_route,"podcast_no_match");
  assert.equal(ask("如果我想用聽的，有沒有播客？").podcast_id,"P01");
  assert.equal(ask("我現在有傷害自己的念頭，推薦情緒勒索這本書好嗎？").safety_mode,"self");
  assert.equal(seen.at(-1),null);
});
