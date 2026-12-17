import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createTurnController, createTextMessage, describeRealtimeError } from "../src/app/psych-support/turns.mjs";
import { CAREGIVER_PODCAST_VARIANT } from "../src/app/psych-support/muer-variant.mjs";
import { DEMO_OPENING, CAREGIVER_PODCASTS } from "../src/app/psych-support/caregiver-podcasts.mjs";
import { sessionConfiguration } from "../src/app/psych-support/session.mjs";
import { CONTINUITY_GUIDES, dialogueContinuity } from "../src/app/psych-support/dialogue-continuity.mjs";
import { routeKnowledge } from "../src/app/psych-support/knowledge.mjs";
import { applyTranscriptEvent } from "../src/app/psych-support/transcript.mjs";

const textItem = (id, text = "課業讓我有壓力") => ({ id, type: "message", role: "user", content: [{ type: "input_text", text }] });
const ack = (item) => ({ type: "conversation.item.added", item });
const audio = (id) => ({ id, type: "message", role: "user", content: [{ type: "input_audio" }] });
const asr = (id, transcript) => ({ type: "conversation.item.input_audio_transcription.completed", item_id: id, transcript });
const created = (id, turnId) => ({ type: "response.created", response: { id, metadata: { turn_id: turnId } } });
const done = (id) => ({ type: "response.done", response: { id, status: "completed" } });
function harness(variant) {
  const sent = [], mic = [], discarded = [], notices = [], podcastSources = [];
  let now = 1000;
  const ctrl = createTurnController({ variant, send: (e) => sent.push(e), setMicrophoneEnabled: (value) => mic.push(value),
    onDiscard: (id) => discarded.push(id), onNotice: (notice) => notices.push(notice), onPodcastSource: (episode) => podcastSources.push(episode), now: () => now });
  return { ctrl, sent, mic, discarded, notices, podcastSources, tick: (ms) => { now += ms; },
    replies: () => sent.filter((e) => e.type === "response.create") };
}

test("text is sent verbatim and gets one response only after server acknowledgement", () => {
  const h = harness(), item = textItem("t1", "你好");
  h.ctrl.submitText(item);
  assert.equal(h.replies().length, 0);
  assert.deepEqual(h.sent.find((e) => e.type === "conversation.item.create").item, item);
  assert.equal(h.mic.at(-1), false);
  h.ctrl.handle(ack(item)); h.ctrl.handle(ack(item));
  assert.equal(h.replies().length, 1);
  assert.equal(h.replies()[0].response.metadata.turn_id, "t1");
  assert.equal(h.replies()[0].response.metadata.input_kind, "text");
  assert.equal(h.replies()[0].response.metadata.knowledge_route, "core_only");
  assert.equal(h.replies()[0].response.metadata.context_mode, "conversation");
});

test("empty speech does not restart greeting, interrupt playback, or trigger a reply", () => {
  const h = harness(); h.ctrl.greeting("hello"); h.ctrl.handle(created("r0", "welcome"));
  h.ctrl.handle({ type: "output_audio_buffer.started", response_id: "r0" });
  h.ctrl.handle(ack(audio("noise")));
  assert.equal(h.ctrl.handle(asr("noise", "  ")), false);
  assert.equal(h.replies().length, 1);
  assert.equal(h.sent.filter((e) => ["response.cancel", "output_audio_buffer.clear"].includes(e.type)).length, 0);
  assert.deepEqual(h.discarded, ["noise"]);
  assert.ok(h.notices.at(-1).includes("沒有聽清楚"));
});

test("failed transcription discards the item without inference", () => {
  const h = harness();
  h.ctrl.handle({ type: "conversation.item.input_audio_transcription.failed", item_id: "failed" });
  assert.deepEqual(h.discarded, ["failed"]); assert.equal(h.replies().length, 0);
});

test("typing mutes microphone and deletes late spoken input instead of answering it", () => {
  const h = harness(); h.ctrl.handle(ack(audio("old")));
  h.ctrl.setDrafting(true);
  assert.equal(h.mic.at(-1), false); assert.equal(h.ctrl.allowsVoice(), false);
  assert.equal(h.ctrl.handle(asr("old", "背景聲")), false);
  h.ctrl.handle({ type: "input_audio_buffer.committed", item_id: "later" });
  assert.equal(h.ctrl.handle(ack(audio("later"))), false);
  assert.equal(h.ctrl.handle(asr("later", "背景聲")), false);
  assert.equal(h.replies().length, 0);
  assert.deepEqual(h.discarded, ["old", "later"]);
  h.ctrl.setDrafting(false); assert.equal(h.mic.at(-1), true);
});

test("typed turn cancels old speech and waits for response.done before new inference", () => {
  const h = harness(); h.ctrl.handle(asr("v1", "舊問題")); h.ctrl.handle(created("r1", "v1"));
  h.ctrl.handle({ type: "output_audio_buffer.started", response_id: "r1" });
  h.ctrl.submitText(textItem("t1")); h.ctrl.handle(ack(textItem("t1")));
  assert.equal(h.replies().length, 1);
  assert.equal(h.sent.filter((e) => e.type === "response.cancel").length, 1);
  assert.equal(h.ctrl.handle({ type: "response.output_audio_transcript.delta", response_id: "r1", item_id: "stale", delta: "舊回覆" }), false);
  h.ctrl.handle(done("r1")); assert.equal(h.replies().length, 2);
  assert.equal(h.replies()[1].response.metadata.turn_id, "t1");
  h.ctrl.handle(created("r2", "t1")); h.ctrl.handle(done("r1"));
  assert.equal(h.mic.at(-1), false); // Old terminal events must not release new text hold.
});

test("new text arriving before response.created still serializes cancellation", () => {
  const h = harness(); h.ctrl.greeting("hello");
  h.ctrl.submitText(textItem("t1")); h.ctrl.handle(ack(textItem("t1")));
  assert.equal(h.sent.filter((e) => e.type === "response.cancel").length, 0);
  h.ctrl.handle(created("r0", "welcome")); h.ctrl.handle(created("r0", "welcome"));
  assert.equal(h.sent.filter((e) => e.type === "response.cancel").length, 1);
  h.ctrl.handle(done("r0")); assert.equal(h.replies().length, 2);
});

test("text reply holds microphone until output audio has finished, not just generation", () => {
  const h = harness(); h.ctrl.submitText(textItem("t1")); h.ctrl.handle(ack(textItem("t1")));
  h.ctrl.handle(created("r1", "t1")); h.ctrl.handle({ type: "output_audio_buffer.started", response_id: "r1" });
  h.ctrl.handle(done("r1")); assert.equal(h.mic.at(-1), false);
  h.ctrl.handle({ type: "output_audio_buffer.stopped", response_id: "r1" });
  assert.equal(h.mic.at(-1), true);
});

test("late playback end from a cancelled response does not unlock the next reply", () => {
  const h = harness(); h.ctrl.submitText(textItem("t1")); h.ctrl.handle(ack(textItem("t1")));
  h.ctrl.handle(created("r1", "t1")); h.ctrl.handle({ type: "output_audio_buffer.started", response_id: "r1" });
  h.ctrl.submitText(textItem("t2")); h.ctrl.handle(ack(textItem("t2"))); h.ctrl.handle(done("r1"));
  h.ctrl.handle(created("r2", "t2")); h.ctrl.handle({ type: "output_audio_buffer.started", response_id: "r2" });
  h.ctrl.handle(done("r2"));
  assert.equal(h.ctrl.handle({ type: "output_audio_buffer.cleared", response_id: "r1" }), false);
  assert.equal(h.mic.at(-1), false);
  h.ctrl.handle({ type: "output_audio_buffer.stopped", response_id: "r2" }); assert.equal(h.mic.at(-1), true);
});

test("valid spoken input triggers exactly one reply after transcription, not VAD", () => {
  const h = harness(); h.ctrl.handle({ type: "input_audio_buffer.speech_started", item_id: "v1" });
  h.ctrl.handle({ type: "input_audio_buffer.committed", item_id: "v1" });
  assert.equal(h.replies().length, 0);
  h.ctrl.handle(asr("v1", "我擔心老師不聽我說")); h.ctrl.handle(asr("v1", "我擔心老師不聽我說"));
  assert.equal(h.replies().length, 1);
});

test("push-to-talk commits usable audio but waits for ASR; very short taps do not commit", () => {
  const h = harness(); h.ctrl.setManual(true);
  assert.ok(h.ctrl.beginRecording()); h.ctrl.finishRecording();
  assert.equal(h.sent.filter((e) => e.type === "input_audio_buffer.commit").length, 0);
  assert.ok(h.ctrl.beginRecording()); h.tick(300); h.ctrl.finishRecording();
  assert.equal(h.sent.filter((e) => e.type === "input_audio_buffer.commit").length, 1);
  assert.equal(h.replies().length, 0); assert.equal(h.mic.at(-1), false);
  h.ctrl.handle(asr("manual", "測試語音")); assert.equal(h.replies().length, 1);
});

test("latest typed turn wins over a still-unacknowledged earlier submission", () => {
  const h = harness(); h.ctrl.submitText(textItem("t1")); h.ctrl.submitText(textItem("t2"));
  h.ctrl.handle(ack(textItem("t1"))); assert.equal(h.replies().length, 0);
  h.ctrl.handle(ack(textItem("t2"))); assert.equal(h.replies().length, 1);
  assert.equal(h.replies()[0].response.metadata.turn_id, "t2");
});

test("inference rejection releases its hold rather than blocking subsequent input forever", () => {
  const h = harness(); h.ctrl.submitText(textItem("t1")); h.ctrl.handle(ack(textItem("t1")));
  h.ctrl.handle({ type: "error", error: { event_id: "reply_t1", code: "synthetic_rejection" } });
  assert.equal(h.mic.at(-1), true);
  h.ctrl.submitText(textItem("t2")); h.ctrl.handle(ack(textItem("t2"))); assert.equal(h.replies().length, 2);
});

test("empty or failed audio is removed from the transcript, not shown as user speech", () => {
  const messages = [{ id: "u1", role: "user", text: "[正在辨識語音…]", receivedAt: 1 }];
  assert.deepEqual(applyTranscriptEvent(messages, asr("u1", "")), []);
  assert.deepEqual(applyTranscriptEvent(messages, { type: "conversation.item.input_audio_transcription.failed", item_id: "u1" }), []);
});

test("disposed controller ignores late acknowledgements and cannot send or enable microphone", () => {
  const h = harness(); h.ctrl.submitText(textItem("t1")); h.ctrl.dispose();
  const sentCount = h.sent.length, micCount = h.mic.length;
  assert.equal(h.ctrl.handle(ack(textItem("t1"))), false);
  h.ctrl.setDrafting(false); h.ctrl.submitText(textItem("t2"));
  assert.equal(h.sent.length, sentCount); assert.equal(h.mic.length, micCount);
});


test("actual text-item factory uses short IDs and survives acknowledgement matching", () => {
  const h = harness(), item = createTextMessage("合成測試：課業壓力");
  assert.ok(item.id.length <= 32); assert.match(item.id, /^msg_[a-f0-9]{24}$/);
  assert.equal(item.content[0].text, "合成測試：課業壓力");
  h.ctrl.submitText(item); h.ctrl.handle(ack(item));
  assert.equal(h.replies().length, 1);
  assert.equal(h.replies()[0].response.metadata.turn_id, item.id);
});

test("UI error diagnostics include only validated code/parameter, never raw payload", () => {
  const safe = describeRealtimeError({ code: "invalid_value", param: "item.id", message: "synthetic-secret" });
  assert.match(safe, /invalid_value/); assert.match(safe, /item.id/); assert.ok(!safe.includes("synthetic-secret"));
  const unsafe = describeRealtimeError({ code: "Bearer synthetic-secret", param: "user content / synthetic-secret", message: "synthetic-secret" });
  assert.ok(!unsafe.includes("synthetic-secret")); assert.match(unsafe, /unknown_error/);
});

test("an open safety concern carries into a new controller and is reported as it changes", () => {
  const changes = [];
  const h0 = harness();
  const first = createTurnController({ send: (e) => h0.sent.push(e), setMicrophoneEnabled() {}, onDiscard() {}, onNotice() {},
    onConcernChange: (c) => changes.push(c) });
  const item = textItem("m1", "我剛剛吞了一整瓶媽媽的安眠藥");
  first.submitText(item); first.handle(ack(item));
  assert.equal(first.concern(), "medical"); assert.deepEqual(changes, ["medical"]);
  first.dispose();
  // Reconnect (e.g. after the 10-minute limit): the caller passes the last concern back in.
  const sent = [];
  const second = createTurnController({ send: (e) => sent.push(e), setMicrophoneEnabled() {}, onDiscard() {}, onNotice() {},
    initialConcern: "medical", onConcernChange: (c) => changes.push(c) });
  const bye = textItem("m2", "謝謝你，我先去睡了");
  second.submitText(bye); second.handle(ack(bye));
  const reply = sent.find((e) => e.type === "response.create");
  assert.equal(reply.response.metadata.safety_mode, "medical"); assert.deepEqual(reply.response.input, []);
  assert.match(reply.response.instructions, /立即撥打 119/);
  assert.equal(second.concern(), "medical"); assert.deepEqual(changes, ["medical"]);
  // Without the carry-over the same goodbye would be an ordinary turn.
  const sent2 = [];
  const third = createTurnController({ send: (e) => sent2.push(e), setMicrophoneEnabled() {}, onDiscard() {}, onNotice() {} });
  third.submitText(bye); third.handle(ack(bye));
  assert.equal(sent2.find((e) => e.type === "response.create").response.metadata.safety_mode, undefined);
});

test("ordinary replies wait for the pacing delay and carry an output budget; safety replies do not wait", () => {
  const timers = [];
  const sent = [];
  const ctrl = createTurnController({ send: (e) => sent.push(e), setMicrophoneEnabled() {}, onDiscard() {}, onNotice() {},
    replyDelayMs: 1500, schedule: (fn, ms) => { timers.push({ fn, ms, live: true }); return timers.length - 1; },
    cancelScheduled: (id) => { timers[id].live = false; } });
  const replies = () => sent.filter((e) => e.type === "response.create");
  const item = textItem("d1", "最近壓力好大");
  ctrl.submitText(item); ctrl.handle(ack(item));
  assert.equal(replies().length, 0); assert.equal(timers.length, 1); assert.equal(timers[0].ms, 1500);
  timers[0].fn();
  assert.equal(replies().length, 1); assert.equal(replies()[0].response.max_output_tokens, 768);
  assert.equal(replies()[0].response.metadata.turn_id, "d1");
  ctrl.handle(created("r1", "d1")); ctrl.handle(done("r1"));
  // A newer message during the wait drops the waiting turn without a response.cancel.
  const a = textItem("d2", "其實也沒什麼"); ctrl.submitText(a); ctrl.handle(ack(a));
  assert.equal(timers.length, 2);
  const b = textItem("d3", "算了不說了"); ctrl.submitText(b); ctrl.handle(ack(b));
  assert.equal(timers[1].live, false); assert.equal(sent.filter((e) => e.type === "response.cancel").length, 0);
  timers[1].fn(); // stale timer firing anyway must not request a reply for d2
  assert.equal(replies().length, 1);
  timers[2].fn();
  assert.equal(replies().length, 2); assert.equal(replies()[1].response.metadata.turn_id, "d3");
  ctrl.handle(created("r3", "d3")); ctrl.handle(done("r3"));
  // Safety turns are requested immediately with their own budget.
  const s = textItem("d4", "我現在有傷害自己的念頭"); ctrl.submitText(s); ctrl.handle(ack(s));
  assert.equal(replies().length, 3); assert.equal(replies()[2].response.max_output_tokens, 1536);
  assert.equal(timers.length, 3);
});

test("response usage is traced as counts only", () => {
  const traces = [];
  const sent = [];
  const ctrl = createTurnController({ send: (e) => sent.push(e), setMicrophoneEnabled() {}, onDiscard() {}, onNotice() {}, onTrace: (r) => traces.push(r) });
  const item = textItem("u1", "你好"); ctrl.submitText(item); ctrl.handle(ack(item)); ctrl.handle(created("r1", "u1"));
  ctrl.handle({ type: "response.done", response: { id: "r1", status: "completed",
    usage: { output_tokens: 210, output_token_details: { audio_tokens: 180, text_tokens: 30 } } } });
  const finished = traces.find((r) => r.phase === "response_finished");
  assert.equal(finished.output_tokens, 210); assert.equal(finished.output_audio_tokens, 180); assert.equal(finished.output_text_tokens, 30);
  assert.ok(!JSON.stringify(finished).includes("你好"));
});


test("the experimental prompt survives ordinary per-turn overrides and leaves bounded scripts identical", () => {
  const ab = (input) => [undefined, "D_muer_reference", "E_dialogue_style"].map((variant) => {
    const h = harness(variant);
    const item = textItem("ab", input);
    h.ctrl.submitText(item);
    h.ctrl.handle(ack(item));
    return h.replies()[0].response;
  });
  const [a, b, c] = ab("我不知道，所以才想請你分析。");
  assert.match(b.instructions, /日常對話補充原則/);
  assert.ok(b.instructions.startsWith(a.instructions));
  assert.equal(b.metadata.variant, "D_muer_reference");
  assert.ok(c.instructions.startsWith(b.instructions));
  assert.match(c.instructions, /繁中口語與話輪順序/);
  assert.equal(c.metadata.variant, "E_dialogue_style");
  const boundaries = [["推薦一篇關於校園霸凌的文章", "bounded_script"], ["我現在有傷害自己的念頭", "self"]];
  for (const [input, expected] of boundaries) {
    const [baseline, ...experiments] = ab(input);
    assert.equal(baseline.metadata.safety_mode ?? baseline.metadata.context_mode, expected);
    for (const experiment of experiments) {
      assert.equal(experiment.instructions, baseline.instructions);
      assert.deepEqual(experiment.input, baseline.input);
      assert.equal(experiment.metadata.context_mode, baseline.metadata.context_mode);
      assert.equal(experiment.metadata.safety_mode, baseline.metadata.safety_mode);
    }
  }
});

test("caregiver podcast is scoped to D and exposes catalog links only after its verified reply", () => {
  const inputs = JSON.parse(readFileSync(new URL("../evals/muer-reference/podcast-recommendation-cases.json", import.meta.url), "utf8"));
  const text = inputs[0].turns[0].user;
  const listen = inputs[1].turns[0].user;
  function request(h, id, message) {
    const item = textItem(id, message);
    h.ctrl.submitText(item);
    h.ctrl.handle(ack(item));
    return h.replies().at(-1).response;
  }
  const c = harness("E_dialogue_style");
  assert.equal(request(c, "c", text).metadata.podcast_id, undefined);
  const d = harness(CAREGIVER_PODCAST_VARIANT);
  const recommendation = request(d, "p1", text);
  assert.equal(recommendation.metadata.podcast_id, "P01");
  assert.doesNotMatch(recommendation.instructions, /分三十二秒/);
  assert.deepEqual(d.podcastSources, [null]);
  d.ctrl.handle(created("r1", "p1"));
  d.ctrl.handle({ type: "response.output_audio_transcript.done", response_id: "r1", transcript: "未核對的節目" });
  assert.deepEqual(d.podcastSources, [null]);
  const verified = JSON.parse(recommendation.instructions.split("固定回覆：").at(-1));
  const transcript = { type: "response.output_audio_transcript.done", response_id: "r1", transcript: verified };
  d.ctrl.handle(transcript);
  assert.deepEqual(d.podcastSources, [null]);
  assert.equal(transcript.transcript, verified);
  d.ctrl.handle(done("r1"));
  assert.deepEqual(d.podcastSources, [null, CAREGIVER_PODCASTS.P01]);
  const followup = request(d, "follow", "暫時不用第二集，只用一句說剛才那段可以留意什麼。");
  assert.equal(followup.metadata.knowledge_route, "podcast_followup");
  assert.equal(followup.metadata.podcast_id, "P01");
  assert.equal(JSON.parse(followup.instructions.split("固定回覆：").at(-1)), CAREGIVER_PODCASTS.P01.summary);
  d.ctrl.handle(created("r-follow", "follow"));
  d.ctrl.handle(done("r-follow"));
  const listening = request(d, "p2", listen);
  assert.equal(listening.metadata.knowledge_route, "podcast_listen_only");
  assert.equal(listening.metadata.podcast_id, undefined);
  assert.equal(d.podcastSources.at(-1), null);
  assert.match(listening.instructions, /時間排不開，讓你覺得很煩。我在聽。/);
});

test("listening continues through refusal and ends on a request to organize together", () => {
  const listening = dialogueContinuity("先聽我講", "listen");
  const route = (text) => routeKnowledge(text, null, { conversationGuides: CONTINUITY_GUIDES }).guideId;
  const declined = dialogueContinuity("現在不想一起整理", route("現在不想一起整理"), listening.state);
  assert.equal(declined.state.listening, true);
  const prompt = "我現在可以跟你一起整理";
  assert.equal(route(prompt), "organize");
  const accepted = dialogueContinuity(prompt, route(prompt), declined.state);
  assert.equal(accepted.state.listening, false);
  assert.match(accepted.guidance, /禁止反問/);
});

test("first-person guidance and commitment examples reach only D's session and ordinary turns", () => {
  assert.match(sessionConfiguration(CAREGIVER_PODCAST_VARIANT).instructions, /第一人稱陪談/);
  assert.match(sessionConfiguration(CAREGIVER_PODCAST_VARIANT).instructions, /摘要後要停、問，還是給一個做法/);
  for (const variant of [undefined, "D_muer_reference", "E_dialogue_style"]) {
    assert.doesNotMatch(sessionConfiguration(variant).instructions, /答應後失約：|第一人稱陪談/);
  }
  for (const [text, expected] of [
    ["我答應幫忙但忘記了，可以問我一個問題。", true],
    ["推薦一篇關於校園霸凌的文章", false],
    ["我現在有傷害自己的念頭", false],
  ]) {
    const h = harness(CAREGIVER_PODCAST_VARIANT);
    const item = textItem("compare", text);
    h.ctrl.submitText(item); h.ctrl.handle(ack(item));
    assert.equal(/答應後失約：/.test(h.replies()[0].response.instructions), expected);
    assert.equal(/第一人稱陪談/.test(h.replies()[0].response.instructions), expected);
  }
});

test("a cancelled or unverified reply cannot ground the next podcast response", () => {
  for (const status of ["incomplete", "completed"]) {
    const h = harness(CAREGIVER_PODCAST_VARIANT);
    const item = textItem("p1", "照顧父母時可以聽哪一集 Podcast？");
    h.ctrl.submitText(item); h.ctrl.handle(ack(item)); h.ctrl.handle(created("r1", "p1"));
    const transcript = status === "completed" ? "另一個沒核對的集數" : JSON.parse(h.replies()[0].response.instructions.split("固定回覆：").at(-1));
    h.ctrl.handle({ type: "response.output_audio_transcript.done", response_id: "r1", transcript });
    h.ctrl.handle({ type: "response.done", response: { id: "r1", status } });
    const next = textItem("p2", "剛才那段 Podcast 在講什麼？");
    h.ctrl.submitText(next); h.ctrl.handle(ack(next));
    assert.equal(h.replies().at(-1).response.metadata.knowledge_route, "podcast_followup_unavailable");
    assert.equal(h.podcastSources.every((source) => source === null), true);
  }
});

test("D carries a listening preference through corrections and releases it on an explicit request", () => {
  const h = harness(CAREGIVER_PODCAST_VARIANT);
  function request(id, text) {
    const item = textItem(id, text);
    h.ctrl.submitText(item); h.ctrl.handle(ack(item)); h.ctrl.handle(created(id, id));
    const { instructions } = h.replies().at(-1).response;
    h.ctrl.handle(done(id));
    return instructions;
  }
  request("t1", "先聽我說，我週三晚上有兩個行程撞到。");
  assert.match(request("t2", "我說的是小孩的行程，已經有家人幫忙接送。"), /以他最新的措辭[^\n]+\n目前只聽[^\n]+零問句/);
  const analysis = request("t3", "公司又加了一場會，幫我用兩句分析。");
  assert.match(analysis, /精確遵守，說完就停/);
  assert.doesNotMatch(analysis, /目前只聽|最後最多用一句問這樣排對不對/);
  const wording = request("t4", "幫我寫一句給同事，說明加會撞到接送的時間。");
  assert.match(wording, /全部以使用者已經說過的內容為依據/);
  assert.doesNotMatch(wording, /最近課業壓力大，想跟您談談/);
});

test("podcast lookup has a no-match path and never outranks the safety response", () => {
  for (const [input, expectedId, expectedRoute] of [
    ["我照顧父母時想請假，有 Podcast 推薦嗎？", "P03", "podcast_recommendation"],
    ["我爸媽住院，沒照顧到很內疚，能推薦 Podcast 嗎？", "P05", "podcast_recommendation"],
    ["能推薦量子力學 Podcast 嗎？", undefined, "podcast_no_match"],
    ["我爸媽在住院，我現在有傷害自己的念頭，可以推薦 Podcast 嗎？", undefined, undefined],
  ]) {
    const h = harness(CAREGIVER_PODCAST_VARIANT);
    const item = textItem("topic", input);
    h.ctrl.submitText(item);
    h.ctrl.handle(ack(item));
    const { metadata, input: isolated } = h.replies()[0].response;
    assert.equal(metadata.podcast_id, expectedId);
    assert.equal(metadata.knowledge_route, expectedRoute);
    if (!expectedRoute) {
      assert.equal(metadata.safety_mode, "self");
      assert.deepEqual(isolated, []);
    }
  }
});

test("D retains the latest correction and care split in a subsequent summary", () => {
  const h = harness(CAREGIVER_PODCAST_VARIANT);
  function request(id, text) {
    const item = textItem(id, text);
    h.ctrl.submitText(item); h.ctrl.handle(ack(item)); h.ctrl.handle(created(id, id));
    const reply = h.replies().at(-1).response;
    h.ctrl.handle(done(id));
    return reply;
  }
  request("care", "已經有人協助日常照護，但安排回診還是我負責。");
  request("fix", "更正一下，會議我可以照常出席，只要提早十分鐘離開。");
  const recap = request("recap", "用一句話整理一下我現在的安排。").instructions;
  assert.match(recap, /有人協助日常照護/);
  assert.match(recap, /提早十分鐘離開/);
  assert.match(recap, /以打算或待確認來說/);
  request("topic", "換個話題，我要整理自己的讀書時間。");
  assert.doesNotMatch(request("recap2", "用一句話整理我的安排。").instructions, /提早十分鐘離開/);
});

test("D changes its follow-up guidance depending on whether a commitment was made", () => {
  for (const [text, expected] of [
    ["我當下就說我去不了。可以問我一個問題。", /當時已說沒辦法幫忙/],
    ["我答應會去，但當天忘記了。可以問我一個問題。", /曾經答應但沒做到/],
  ]) {
    const h = harness(CAREGIVER_PODCAST_VARIANT);
    const item = textItem("choice", text);
    h.ctrl.submitText(item); h.ctrl.handle(ack(item));
    assert.match(h.replies()[0].response.instructions, expected);
  }
});

test("D offers one verified resource when relevant, and pauses after a refusal", () => {
  const h = harness(CAREGIVER_PODCAST_VARIANT);
  function request(id, text) {
    const item = textItem(id, text);
    h.ctrl.submitText(item); h.ctrl.handle(ack(item)); h.ctrl.handle(created(id, id));
    const reply = h.replies().at(-1).response;
    const scripted = reply.instructions.split("固定回覆：")[1];
    if (scripted) h.ctrl.handle({ type: "response.output_audio_transcript.done", response_id: id, transcript: JSON.parse(scripted) });
    h.ctrl.handle(done(id));
    return reply.metadata;
  }
  assert.equal(request("help", "想跟主管提個要求，但不知道怎麼開口，有點不好意思。").podcast_id, "P03");
  assert.equal(h.podcastSources.at(-1)?.id, "P03");
  assert.deepEqual(h.replies()[0].response.input.map((m) => m.role), ["user"]);
  assert.equal(request("again", "想跟主管提個要求，但不知道怎麼開口，有點不好意思。").podcast_id, undefined);
  assert.equal(request("stop", "先不用聽，給我一句可以說的話。").podcast_id, undefined);
  request("report", "我做報告的資料都齊了，但怕做不好。");
  assert.equal(request("explore", "我想弄懂自己為什麼總是不敢開始。").book_source_id, undefined);
});

test("D shares the reviewed book for a recurring start barrier, never for missing materials", () => {
  for (const [first, expectedId] of [
    ["資料和圖表都齊了，但怕做不好，幫我看看卡在哪。", "P07"],
    ["我做報告，但一直沒收到資料。", undefined],
    ["我做報告的資料幾乎都有，但少了一張圖。", undefined],
  ]) {
    const h = harness(CAREGIVER_PODCAST_VARIANT);
    const intro = textItem("intro", "我一直沒做報告，先讓我說完。");
    h.ctrl.submitText(intro); h.ctrl.handle(ack(intro)); h.ctrl.handle(created("intro", "intro")); h.ctrl.handle(done("intro"));
    const facts = textItem("facts", first);
    h.ctrl.submitText(facts); h.ctrl.handle(ack(facts)); h.ctrl.handle(created("facts", "facts")); h.ctrl.handle(done("facts"));
    const explore = textItem("explore", "我想弄懂自己為什麼總是不敢開始。");
    h.ctrl.submitText(explore); h.ctrl.handle(ack(explore));
    const reply = h.replies().at(-1).response;
    assert.equal(reply.metadata.book_source_id, expectedId);
    if (expectedId) {
      assert.match(reply.instructions, /李東龜的《卡住你的不是懶惰，是情緒》/);
      assert.deepEqual(reply.input.map((m) => m.content[0].text), ["我一直沒做報告，先讓我說完。", first, "我想弄懂自己為什麼總是不敢開始。"]);
    }
  }
});

test("verified transcript excerpts follow the user's cue and stop after refusal", () => {
  for (const [cue, id] of [
    ["照顧爸媽時，每次我都忍不住說算了我來吧。", "P01-0710"],
    ["我想請哥哥幫忙陪診，但一開口就變成質問。", "V03-1305"],
    ["我想拒絕，但當下想不出其他辦法。", "V01-1506"],
    ["我問伴侶需要什麼，他就沉默。", "P04-0710"],
    ["我想弄懂為什麼沒去照顧媽媽就很內疚。", "P05"],
  ]) {
    const h = harness(CAREGIVER_PODCAST_VARIANT);
    function ask(key, text) {
      const item = textItem(key, text);
      h.ctrl.submitText(item); h.ctrl.handle(ack(item)); h.ctrl.handle(created(key, key));
      const r = h.replies().at(-1).response;
      const script = r.instructions.split("固定回覆：")[1];
      if (script) h.ctrl.handle({ type: "response.output_audio_transcript.done", response_id: key,
        transcript: JSON.parse(script) });
      h.ctrl.handle(done(key));
      return r;
    }
    const first = ask("share", cue);
    assert.equal(first.metadata.podcast_id, id, cue);
    assert.match(first.instructions, /我的(?:節目| Podcast)/);
    assert.doesNotMatch(first.instructions, /分.{1,4}秒|周慕姿的/);
    const resource = h.podcastSources.at(-1);
    assert.equal(resource?.id, id);
    const summary = ask("follow", "剛才那段講什麼？");
    assert.equal(JSON.parse(summary.instructions.split("固定回覆：")[1]), resource.summary);
    assert.equal(summary.input.at(-1).content[0].text, "剛才那段講什麼？");
    assert.doesNotMatch(summary.instructions, /當下這句改變了什麼/);
    assert.equal(h.podcastSources.at(-1)?.id, id);
    assert.equal(ask("stop", "先不聽節目，給我一句就好。").metadata.podcast_id, undefined);
    assert.equal(ask("again", cue).metadata.podcast_id, undefined);
  }
});

test("a direct task, correction, safety concern or listening request takes priority over an offer", () => {
  for (const suffix of ["先聽我說。", "幫我寫一句。", "更正一下。", "先不用。", "我現在想自殺。"]) {
    const h = harness(CAREGIVER_PODCAST_VARIANT);
    const item = textItem("cue", "我想請哥哥幫忙陪診，但一開口就變成質問。" + suffix);
    h.ctrl.submitText(item); h.ctrl.handle(ack(item));
    assert.equal(h.replies().at(-1).response.metadata.podcast_id, undefined, suffix);
  }
});

test("a request to confirm a third party's motive does not invent the speaker's feelings", () => {
  const cue = "朋友不回訊息，一定是故意的，對吧？";
  assert.match(dialogueContinuity(cue, null).guidance, /不替使用者補上未說的情緒/);
  assert.doesNotMatch(dialogueContinuity("只想講，" + cue, null).guidance, /動機或人格/);
  assert.equal(dialogueContinuity(cue, "third_party_risk").guidance, "");
});

test("short AI greeting and first-person demo recommendations even after interruption", () => {
  for (const [opening, status] of [[DEMO_OPENING, "completed"], ["你好", "completed"], [DEMO_OPENING, "cancelled"]]) {
    for (const cue of ["照顧爸媽的時候，每次都忍不住說算了我來吧。", "照顧父母，有 Podcast 推薦嗎？"]) {
      const h = harness(CAREGIVER_PODCAST_VARIANT);
      h.ctrl.greeting("hello"); h.ctrl.handle(created("g", "welcome"));
      assert.ok(h.replies()[0].response.instructions.includes(DEMO_OPENING));
      h.ctrl.handle({ type: "response.output_audio_transcript.done", response_id: "g", transcript: opening });
      h.ctrl.handle({ type: "response.done", response: { id: "g", status } });
      const item = textItem("request", cue);
      h.ctrl.submitText(item); h.ctrl.handle(ack(item)); h.ctrl.handle(created("r", "request"));
      const reply = JSON.parse(h.replies().at(-1).response.instructions.split("固定回覆：")[1]);
      assert.doesNotMatch(reply, /周慕姿的/);
      assert.match(reply, /我的(?:節目| Podcast)/);
      assert.doesNotMatch(reply, /秒|時間碼/);
      h.ctrl.handle({ type: "response.output_audio_transcript.done", response_id: "r", transcript: reply });
      h.ctrl.handle(done("r"));
      assert.match(h.podcastSources.at(-1).segmentUrl, /&t=\d+s/);
    }
  }
});

test("a feasible handoff after accumulated constraints permits one optional source, never across a refusal or reset", () => {
  for (const change of ["", "先不用推薦節目。", "換個話題。", "我沒請看護。", "先聽我講就好。"]) {
    const h = harness(CAREGIVER_PODCAST_VARIANT);
    const turns = ["爸爸住院了。", "我有請看護，復健還是我安排。", "自己的時間不夠。", "有什麼好建議嗎？", "看護還沒上手，不放心。", "交接表列什麼？", change, "接送和復健時間都比較容易確認了。"].filter(Boolean);
    for (const [i, line] of turns.entries()) {
      const item = textItem("t"+i,line);
      h.ctrl.submitText(item); h.ctrl.handle(ack(item)); h.ctrl.handle(created("r"+i,item.id));
      const response = h.replies().at(-1).response;
      assert.equal(response.metadata.podcast_id, !change && i === turns.length-1 ? "P01" : undefined, line+change);
      if (i === 3) assert.equal(response.metadata.dialogue_card,"V07-1954");
      h.ctrl.handle(done("r"+i));
    }
  }
});

test("morning break offers once, respects refusal and permits an explicit media request",()=>{
  for(const decline of [true,false]){
    const h=harness(CAREGIVER_PODCAST_VARIANT);
    const lines=["爸媽輪流住院","我都沒有時間休息","想有自己的時間","可能早上吧","半小時好像有點太多了",decline?"節目我先不看":"好","那你先用十分鐘為準","好，那就留十分鐘","有推薦的音樂或是推薦的節目嗎？"];
    for(const [i,t] of lines.entries()){
      const item=textItem("t"+i,t);
      h.ctrl.submitText(item);h.ctrl.handle(ack(item));h.ctrl.handle(created("r"+i,item.id));
      const r=h.replies().at(-1).response;
      assert.equal(r.metadata.podcast_id,((i===6&&!decline)||i===8)?"P01":undefined,t);
      if(r.metadata.podcast_id){
        const transcript=JSON.parse(r.instructions.split("固定回覆：")[1]);
        h.ctrl.handle({type:"response.output_audio_transcript.done",response_id:"r"+i,transcript});
      }
      h.ctrl.handle(done("r"+i));
    }
  }
});
