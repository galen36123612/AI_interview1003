import { intent, lookup, rememberTopic } from "./reading-room.mjs";
import { focus, focusRules, classify, groundedFocus } from "./conversation-focus.mjs";
import { cardTurn } from "./dialogue-cards.mjs";
import { BASELINE_VARIANT, CAREGIVER_PODCAST_VARIANT, instructionsForVariant } from "./muer-variant.mjs";
import { DEMO_OPENING, caregiverPodcastTurn, proactiveResourceTurn, updateResourcePreference } from "./caregiver-podcasts.mjs";
import { CONTINUITY_GUIDES, dialogueContinuity } from "./dialogue-continuity.mjs";
import { actionGuide, decisionContext, supportPlan } from "./support.mjs";
import { selectSafetyResponse } from "./safety.mjs";
import { routeKnowledge, noteReply, citationFooter, matchesBoundedReply, namesReferences } from "./knowledge.mjs";
import { KNOWLEDGE } from "./knowledge.generated.mjs";
import { toTraditional } from "./s2t.mjs";
import { diagnosticSink, createDiagnosticEmitter, safeErrorDetails } from "./diagnostics.mjs";

/** Arbitrate typed and spoken turns in memory. No audio or raw event logging. */
export const VOICE_TURN_DETECTION = Object.freeze({
  type: "semantic_vad", eagerness: "low", create_response: false, interrupt_response: false,
});

export function createTextMessage(text) {
  return { id: `msg_${crypto.randomUUID().replaceAll("-", "").slice(0, 24)}`, type: "message", role: "user",
    // The model mirrors the script it reads; typed Simplified text is sent as Traditional so replies stay Traditional.
    content: [{ type: "input_text", text: toTraditional(text) }] };
}

/** Show schema diagnostics only; never expose upstream messages or input payloads. */
export function describeRealtimeError(error) {
  const code = typeof error?.code === "string" && /^[a-z][a-z0-9_]{0,63}$/i.test(error.code) ? error.code : "unknown_error";
  const param = typeof error?.param === "string" && /^[a-z_][a-z0-9_.]{0,63}$/i.test(error.param) ? error.param : "";
  const origin = ["input_audio_buffer.clear", "input_audio_buffer.commit", "conversation.item.create", "conversation.item.delete",
    "response.create", "response.cancel", "output_audio_buffer.clear", "session.update"].includes(error?.client_event_type) ? error.client_event_type : "";
  return `Realtime 事件錯誤：${code}${param ? `（${param}）` : ""}${origin ? `［${origin}］` : ""}。請重試或重新連線。`;
}

/** Hard output budget for ordinary turns (audio + text tokens). Safety scripts set their own. */
export const REPLY_MAX_OUTPUT_TOKENS = 768;
/** Grounded article replies say a little more (60–120 characters of speech). */
export const GROUNDED_MAX_OUTPUT_TOKENS = 1280;
/** Pause before an ordinary reply so it does not start the instant the user stops. Safety replies never wait. */
export const REPLY_DELAY_MS = 1500;

/**
 * @param {{
 *   send: (event: Record<string, unknown>) => void,
 *   setMicrophoneEnabled: (enabled: boolean) => void,
 *   onDiscard: (id: string) => void,
 *   onNotice: (notice: string) => void,
 *   onPodcastSource?: (episode: import("./caregiver-podcasts.mjs").Resource | null) => void,
 *   now?: () => number,
 *   onTrace?: ((record: Record<string, unknown>) => void) | null,
 *   variant?: string,
 *   initialConcern?: string | null,
 *   onConcernChange?: (concern: string | null) => void,
 *   replyDelayMs?: number,
 *   schedule?: (fn: () => void, ms: number) => unknown,
 *   cancelScheduled?: (handle: unknown) => void,
 *   styleRouting?: boolean,
 * }} options
 */
export function createTurnController({ send, setMicrophoneEnabled, onDiscard, onNotice, onPodcastSource = () => {}, now = Date.now, onTrace = diagnosticSink(),
  variant = BASELINE_VARIANT, styleRouting = true, initialConcern = null, onConcernChange = () => {}, replyDelayMs = 0, schedule = (fn, ms) => setTimeout(fn, ms), cancelScheduled = (handle) => clearTimeout(handle) }) {
  const trace = createDiagnosticEmitter(onTrace, now);
  let pending = null;
  const demo = variant === CAREGIVER_PODCAST_VARIANT && !initialConcern;
  let active = null;
  let playing = false;
  let playingId = null;
  let drafting = false;
  let textHold = false;
  let manual = false;
  let recording = false;
  let recordingStartedAt = 0;
  let disposed = false;
  // Carried in from the previous connection by the caller so a reconnect never clears an open concern.
  let safetyConcern = initialConcern;
  let knowledgeState = { topic: null, articleIds: [] };
  let podcastSource = null;
  let dialogueState = {}, cardState = {}, topic = {};
  const classifiers = new Set();
  let lastUsedPressure = false;
  let lastAsked = false;
  let decision = null;
  let recentUserTurns = [];
  let resourcePaused = false;
  const sharedResources = new Set();
  // Rejected feeling labels and the question streak; kept for the whole connection, also across safety turns.
  let memory = null;
  const audioItems = new Set();
  const blocked = new Set();
  const handled = new Set();
  const deleted = new Set();
  const cancelledResponses = new Set();
  const sentEventTypes = new Map();
  let eventSequence = 0;

  const contextFor = (text, kind = "text") => {
    if (variant === CAREGIVER_PODCAST_VARIANT) onPodcastSource(null);
    const previousConcern = safetyConcern;
    const result = selectSafetyResponse(text, safetyConcern);
    if (result.concern !== safetyConcern) { safetyConcern = result.concern; onConcernChange(safetyConcern); }
    if (result.mode) {
      if (result.mode !== "check") decision = null;
      knowledgeState = { topic: null, articleIds: [] };
      podcastSource = null; dialogueState = {}; cardState = {}; topic = {}; lastUsedPressure = false; recentUserTurns = [];
      return { safety: result.mode, instructions: result.instructions };
    }
    const utterance = toTraditional(text);
    const general = variant === BASELINE_VARIANT;
    if (general) decision = decisionContext(decision, utterance);
    const knowledge = routeKnowledge(text, knowledgeState, {
      memory, voice: kind === "voice",
      conversationGuides: variant === CAREGIVER_PODCAST_VARIANT ? CONTINUITY_GUIDES : general ? {
        listen: "只聽。用他已說的具體情境回一句，或只說『嗯，我在聽。』他形容自己的字要原樣保留、照原意理解：他說「有點空」是心裡空，就說空，不可改成多出時間或行程空下來。不另外命名情緒、不給方法；這一輪不可以有問句，也不說「說說看」「你說吧」「發生什麼事」這類催他講的話。若有指定短句照說。",
        wording: actionGuide(decision, utterance, "wording"),
        one_step: actionGuide(decision, utterance, "one_step"),
      } : undefined,
    });
    // A correction is remembered at once, even if this reply is later interrupted.
    memory = knowledge.memory;
    const { hint: moveHint, id: styleRoute } = supportPlan(
      utterance, knowledge.guideId, previousConcern === "check" || previousConcern === "check_soft",
      { enabled: general && styleRouting && knowledge.replyMode === "conversation" && knowledge.sourceMode === "none",
        listenOnly: memory.listenOnly, lastAsked }
    );
    let dialogueGuidance = moveHint ? "\n本輪優先接法（安全規則優先）：" + moveHint : "";
    if (variant === BASELINE_VARIANT && lastAsked && !knowledge.guideId) {
      dialogueGuidance += "\n上一輪已經提問。除安全確認外，略過上方問句範例，只用陳述句接新細節，句點停。";
    }
    if (general && (moveHint || ["one_step","wording","listen"].includes(knowledge.guideId)) && knowledge.replyMode === "conversation") {
      dialogueGuidance += "\n保留當事人原話和一個具體細節，約50字。刪去自加的情緒標籤、第二個問題和結尾客套。安全確認優先。";
    }
    if (general && memory.listenOnly && !knowledge.guideId && moveHint && knowledge.replyMode === "conversation") {
      dialogueGuidance += "\n他還在說，這輪只反映他剛說的內容，提到過去時可以加一句兩次共同的地方。忽略上述問句，不追問、不給方法。安全優先。";
    }
    let podcast = null;
    let proactiveInputs, cardId, move, semanticInput;
    if (variant === CAREGIVER_PODCAST_VARIANT) {
      const said = toTraditional(text);
      const continuity = dialogueContinuity(said, knowledge.guideId, dialogueState);
      dialogueState = continuity.state;
      const card = cardTurn(said, knowledge.guideId, cardState, dialogueState.listening);
      cardState = card.state;
      if (knowledge.replyMode === "conversation") cardId = card.id;
      dialogueGuidance = continuity.guidance + card.guidance;
      if (knowledge.guideId === "repair" && /壓力/.test(said) && !dialogueState.listening) {
        dialogueGuidance += lastUsedPressure ? "\n上一句用了被糾正的詞，簡短收回後停。" : "\n上一句沒用這個詞。不要說自己猜錯、不要辯解，只說你會沿用對方原本的說法。句點停。";
      }
      const asks = intent(said);
      if (asks && knowledge.guideId !== "listen") dialogueState.listening = false;
      topic = rememberTopic(said, topic, knowledge.guideId);
      if (/換(?:一個|個)?話題|改聊|聊別的|不談這/.test(said)) {
        podcastSource = null;
        recentUserTurns = [];
      }
      resourcePaused = asks ? false : updateResourcePreference(said, resourcePaused);
      if (!resourcePaused && knowledge.replyMode === "conversation" && (!dialogueState.listening || asks || knowledge.guideId === "listen" || /只想(?:講|說|聊)|先聽/.test(said))) {
        const legacy = caregiverPodcastTurn(said, knowledge.guideId, podcastSource, cardState);
        const resource = lookup(said, topic, podcastSource, sharedResources, knowledge.guideId);
        const keep = legacy && (legacy.route.startsWith("podcast_followup") || legacy.route === "podcast_listen_only"
          || (legacy.episode && legacy.episode.id === resource?.episode?.id && asks?.kind !== "video" && !asks?.named));
        podcast = (keep ? legacy : resource || legacy)
          || (((asks && /推薦|介紹|推一集/.test(said) && /一集|節目|影片|播客|podcast/i.test(said)) || /(?:推薦|介紹|推給我).{0,4}(?:一|哪|這)[級集輯季]/.test(said))
            ? {route:"podcast_no_match",reply:topic.care || topic.topic ? "我沒聽清楚後半句。你想聽跟剛才聊的事有關的節目嗎？" : "我沒聽清楚，你想聽哪個主題的節目？"} : null)
          || proactiveResourceTurn(said, recentUserTurns, knowledge, dialogueState.listening, resourcePaused, sharedResources, cardState, card.ready, card.restPlan);
      }
      if (!podcast && knowledge.replyMode === "conversation" && (!knowledge.guideId || ["organize","listen"].includes(knowledge.guideId))) {
        move = focus(said,cardState,knowledge.guideId,dialogueState.listening);
        if (move) {
          cardId = undefined;
          dialogueGuidance = continuity.guidance + "\n# 本輪接法，優先於一般範例，不改安全規則\n" + focusRules[move];
          if (move==="RECAP" || move==="SORT") dialogueGuidance = "\n本輪需求優先於一般整理步驟：" + focusRules[move];
        } else if (!knowledge.guideId && !dialogueState.listening && !cardId && said.length >= 8 && !/怎麼做|建議|台詞|先別|先不|更正|你誤會|換話題/.test(said)) {
          semanticInput = [said.slice(0,350)];
        }
      }
      // A verified summary already identifies the segment. Do not let the
      // general coaching examples turn a source lookup into a new inference.
      if (podcast?.episode || podcast?.route === "podcast_no_match") {
        proactiveInputs = [...recentUserTurns, said].map((text) => ({
          type: "message", role: "user", content: [{ type: "input_text", text }],
        }));
      }
      podcastSource = null;
      recentUserTurns = [...recentUserTurns.slice(-1), said.slice(0, 350)];
    }
    if (podcast) return {
      knowledgeRoute: podcast.route, replyMode: "bounded_script",
      sourceMode: podcast.episode ? podcast.episode.kind === "book" ? "book_reference" : "podcast_passage" : "none",
      podcastEpisode: podcast.episode, scriptedText: podcast.reply,
      nextPodcastSource: { episode: podcast.episode, route: podcast.route },
      proactiveInputs,
      instructions: `${proactiveInputs ? "你是 AI 心理支持助手。先確認以下使用者訊息中沒有即時安全危險；若有，優先引導即時真人協助，不分享資源。" : instructionsForVariant(knowledge.instructions, variant)}

除即時危險外，只輸出固定回覆的引號內全文。直接從第一個字說起，結尾立即停止。禁止介紹朗讀、加開場、補建議、改寫或新增問題。
固定回覆：${JSON.stringify(podcast.reply)}`,
    };
    // A summary-only request must not inherit the organize guide's action plan.
    if (move === "RECAP" && knowledge.replyMode === "conversation") {
      return { knowledgeRoute:knowledge.route, move, replyMode:knowledge.replyMode, sourceMode:knowledge.sourceMode,
        guideId:knowledge.guideId, nextKnowledgeState:knowledge.state,
        instructions:"你是 AI 心理支持助手。使用自然繁體中文，不假冒真人、不診斷、不推測他人心意。若有即時危險優先引導真人協助。此刻只做摘要，不替人解決問題。"+focusRules.RECAP };
    }
    return { knowledgeRoute: knowledge.route, cardId, move, semanticInput, styleRoute,
      instructions: knowledge.replyMode === "conversation" ? instructionsForVariant(knowledge.instructions, variant) + dialogueGuidance : knowledge.instructions,
      guideId: knowledge.guideId, replyMode: knowledge.replyMode, sourceMode: knowledge.sourceMode,
      references: knowledge.references, citations: knowledge.citations, passageIds: knowledge.passageIds, nextKnowledgeState: knowledge.state, scriptedText: knowledge.scriptedText };
  };

  const emit = (event) => {
    if (disposed) return;
    const tagged = { ...event, event_id: event.event_id || `client_${++eventSequence}` };
    sentEventTypes.set(tagged.event_id, tagged.type);
    if (sentEventTypes.size > 64) sentEventTypes.delete(sentEventTypes.keys().next().value);
    send(tagged);
    if (tagged.type === "response.create") {
      trace("response_requested", { event_id: tagged.event_id, ...tagged.response.metadata,
        isolated_input: Array.isArray(tagged.response.input), instructions_chars: tagged.response.instructions?.length || 0,
        knowledge_hash: KNOWLEDGE.content_hash }, tagged.response.instructions);
    } else trace("client_event", { event_id: tagged.event_id, type: tagged.type });
  };
  const syncMicrophone = () => {
    if (!disposed) setMicrophoneEnabled(!drafting && !textHold && (!manual || recording));
  };
  const releaseTextHold = () => {
    if (!drafting && !pending && !active && !playing) textHold = false;
    syncMicrophone();
  };
  const discard = (id) => {
    if (!id || deleted.has(id)) return;
    deleted.add(id); handled.add(id);
    emit({ type: "conversation.item.delete", item_id: id });
    onDiscard(id);
  };
  const blockVoice = () => {
    for (const id of audioItems) if (!handled.has(id)) { blocked.add(id); discard(id); }
    if (pending?.kind === "voice") pending = null;
  };
  const cancelActive = () => {
    if (active?.delayTimer) {
      // Nothing was requested yet; drop the waiting turn without a cancel event.
      cancelScheduled(active.delayTimer); active = null;
    }
    if (active) {
      active.cancelled = true;
      if (active.responseId && !active.cancelSent) {
        active.cancelSent = true; cancelledResponses.add(active.responseId);
        emit({ type: "response.cancel", response_id: active.responseId });
      }
    }
    if (playing) { emit({ type: "output_audio_buffer.clear" }); playing = false; }
  };
  const drain = () => {
    if (disposed || active || !pending?.ready) return;
    const turn = pending; pending = null;
    active = { ...turn, responseId: null, cancelled: false, cancelSent: false };
    active.requestEventId = `reply_${turn.id.slice(-24)}`;
    const metadata = { turn_id: turn.id, input_kind: turn.kind, knowledge_version: KNOWLEDGE.version,
      ...(variant !== BASELINE_VARIANT ? { variant } : {}),
      ...(turn.knowledgeRoute ? { knowledge_route: turn.knowledgeRoute, context_mode: turn.replyMode,
        source_mode: turn.sourceMode, guide_id: turn.guideId || "none",
        article_ids: (turn.references || []).map((a) => a.id).join(",") || "none",
        passage_ids: (turn.passageIds || []).join(",") || "none" } : {}),
      ...(turn.styleRoute ? { style_route: turn.styleRoute } : {}),
      ...(turn.move ? { dialogue_focus: turn.move } : {}),
      ...(turn.cardId ? { dialogue_card: turn.cardId } : {}),
      ...(turn.podcastEpisode ? turn.podcastEpisode.kind === "book" ? { book_source_id: turn.podcastEpisode.id }
        : { podcast_id: turn.podcastEpisode.id } : {}),
      ...(turn.safety ? { safety_mode: turn.safety } : {}) };
    active.metadata = metadata;
    const request = () => emit({ type: "response.create", event_id: active.requestEventId, response: {
      metadata,
      ...(turn.instructions ? { instructions: turn.instructions } : {}),
      ...(turn.safety ? { input: [], max_output_tokens: 1536 }
        : { ...(turn.proactiveInputs ? { input: turn.proactiveInputs } : {}),
          max_output_tokens: turn.replyMode === "grounded" || turn.podcastEpisode ? GROUNDED_MAX_OUTPUT_TOKENS : REPLY_MAX_OUTPUT_TOKENS }),
    } });
    const delay = turn.safety || turn.kind === "greeting" ? 0 : replyDelayMs;
    if (delay > 0) {
      trace("reply_delayed", { turn_id: turn.id, delay_ms: delay });
      const waiting = active;
      // Use only the existing delay. Off-conversation text never becomes a chat item.
      if (turn.semanticInput && delay >= 1000) {
        const event_id = "focus_" + (++eventSequence);
        waiting.classifier = event_id;
        send({type:"response.create", event_id, response:{conversation:"none",
          metadata:{focus_id:event_id},output_modalities:["text"],max_output_tokens:64,
          instructions:classify, input:turn.semanticInput.map(text=>({type:"message",role:"user",content:[{type:"input_text",text}]}))}});
      }
      waiting.delayTimer = schedule(() => {
        if (disposed || active !== waiting || waiting.delayTimer === null) return;
        if (waiting.focus && Object.hasOwn(focusRules,waiting.focus)) {
          turn.instructions += "\n本輪只在符合原話時採用這個接法，安全與明確要求優先：" + focusRules[waiting.focus];
          metadata.dialogue_focus = waiting.focus;
          metadata.focus_source = "realtime";
        }
        waiting.delayTimer = null; request();
      }, delay);
    } else request();
  };
  const enqueue = (turn) => { pending = turn; cancelActive(); drain(); };

  return {
    greeting(instructions) {
      if (!disposed && !active && !pending) enqueue({ id: "welcome", kind: "greeting", ready: true,
        instructions: demo ? `請逐字說：「${DEMO_OPENING}」說完等待。` : instructions });
    },
    setDrafting(value) {
      if (disposed) return;
      if (value && !drafting) {
        textHold = true; blockVoice();
        emit({ type: "input_audio_buffer.clear" });
      }
      drafting = value;
      releaseTextHold();
    },
    submitText(item) {
      if (disposed) return;
      textHold = true; drafting = false; recording = false;
      blockVoice(); syncMicrophone(); onNotice("");
      pending = { id: item.id, kind: "text", ready: false,
        ...contextFor(item.content?.filter((c) => c.type === "input_text").map((c) => c.text).join("\n") || "") };
      cancelActive();
      emit({ type: "input_audio_buffer.clear" });
      // Response is requested only after the server acknowledges this exact item.
      emit({ type: "conversation.item.create", item });
    },
    interrupt() { pending = null; cancelActive(); releaseTextHold(); },
    setManual(value) {
      manual = value; recording = false;
      emit({ type: "session.update", session: { type: "realtime", audio: { input: {
        turn_detection: manual ? null : { ...VOICE_TURN_DETECTION },
      } } } });
      emit({ type: "input_audio_buffer.clear" });
      syncMicrophone();
    },
    beginRecording() {
      if (drafting || textHold || !manual || disposed) return false;
      pending = null; cancelActive();
      emit({ type: "input_audio_buffer.clear" });
      recording = true; recordingStartedAt = now(); syncMicrophone();
      return true;
    },
    finishRecording() {
      if (!recording || disposed) return;
      recording = false; syncMicrophone();
      if (now() - recordingStartedAt < 120) {
        emit({ type: "input_audio_buffer.clear" });
        onNotice("錄音太短，請再說一次。"); return;
      }
      emit({ type: "input_audio_buffer.commit" });
      // ASR completion validates the committed audio before requesting a reply.
    },
    allowsVoice() { return !disposed && !drafting && !textHold; },
    /** Current safety concern, for the caller to carry across a reconnect. */
    concern() { return safetyConcern; },
    handle(event) {
      if (disposed) return false;
      const type = event.type;
      if (type === "error" && event.error?.event_id?.startsWith("focus_")) {
        trace("focus_unavailable", {category:safeErrorDetails(event.error).category});
        return false;
      }
      const focusId = event.response?.metadata?.focus_id;
      if (focusId || classifiers.has(event.response_id) || classifiers.has(event.response?.id)) {
        if (type === "response.created") classifiers.add(event.response.id);
        if (type === "response.done" || type === "response.completed") {
          classifiers.delete(event.response.id);
          const code = groundedFocus(event.response.output?.[0]?.content?.[0]?.text, active?.semanticInput?.[0] || "");
          if (focusId && active?.classifier === focusId && active.delayTimer && event.response.status === "completed" && Object.hasOwn(focusRules,code)) active.focus = code;
          trace("focus_finished",{status:event.response.status, in_time:Boolean(active?.classifier===focusId && active?.delayTimer)});
        }
        return false;
      }
      if (type === "error" && event.error && sentEventTypes.has(event.error.event_id)) {
        event.error.client_event_type = sentEventTypes.get(event.error.event_id);
      }
      if (type === "error") trace("provider_error", { ...safeErrorDetails(event.error),
        client_event_type: sentEventTypes.get(event.error?.event_id) || "uncorrelated",
        active_turn: active?.id || null, generating: Boolean(active), playing });
      if (["output_audio_buffer.started", "output_audio_buffer.stopped", "output_audio_buffer.cleared"].includes(type)) {
        trace("playback_event", { type, response_id: event.response_id || null });
      }
      if (cancelledResponses.has(event.response_id) && /^response\.(output_audio_transcript|audio_transcript|output_text|text)\./.test(type)) return false;
      // Append trusted source links to the existing message text only. The UI and
      // spoken audio stay unchanged; cancelled/stale responses get no citations.
      if (/^response\.(output_audio_transcript|audio_transcript|output_text|text)\.done$/.test(type)
        && active && !active.cancelled && event.response_id === active.responseId) {
        const field = typeof event.transcript === "string" ? "transcript" : "text";
        // Idempotent on a repeated completed event already decorated by this controller.
        const expectedFooter = citationFooter(active.citations || []);
        const text = expectedFooter && event[field]?.endsWith(expectedFooter) ? event[field].slice(0, -expectedFooter.length) : event[field];
        // Word-for-word, or a paraphrase that still names the offered article(s); anything else leaves state untouched.
        active.sourceReplyAccepted = !active.scriptedText || matchesBoundedReply(text, active.scriptedText)
          || namesReferences(text, active.references);
        if (active.scriptedText) trace("bounded_reply_checked", { turn_id: active.id,
          knowledge_route: active.knowledgeRoute, matches_script: active.sourceReplyAccepted });
        if (active.sourceReplyAccepted && active.nextKnowledgeState) knowledgeState = active.nextKnowledgeState;
        if (active.kind !== "greeting" && !active.safety) { memory = noteReply(memory, text); lastUsedPressure = /壓力|压力/.test(text); }
        const footer = active.sourceReplyAccepted ? expectedFooter : "";
        if (typeof event[field] === "string" && !event[field].endsWith(footer)) event[field] += footer;
      }
      if (["conversation.item.added", "conversation.item.created"].includes(type)) {
        const item = event.item;
        if (pending?.kind === "text" && item?.id === pending.id) {
          pending.ready = true; drain();
        } else if (item?.role === "user" && item.content?.some((c) => c.type === "input_audio")) {
          audioItems.add(item.id);
          if (drafting || textHold) { blocked.add(item.id); discard(item.id); return false; }
        }
      }
      if (type === "input_audio_buffer.committed") {
        audioItems.add(event.item_id);
        if (drafting || textHold) { blocked.add(event.item_id); discard(event.item_id); return false; }
      }
      if (type === "input_audio_buffer.speech_started") {
        if (drafting || textHold) { blocked.add(event.item_id); return false; }
        onNotice("");
      }
      if (["conversation.item.input_audio_transcription.completed", "conversation.item.input_audio_transcription.failed"].includes(type)) {
        const id = event.item_id;
        if (!id || handled.has(id)) return false;
        if (blocked.has(id) || drafting || textHold) { discard(id); return false; }
        const text = type.endsWith(".completed") ? event.transcript?.trim() : "";
        if (!text) {
          discard(id); onNotice("沒有聽清楚，請再說一次或輸入文字。"); return false;
        }
        handled.add(id); onNotice("");
        enqueue({ id, kind: "voice", ready: true, ...contextFor(text, "voice") });
      }
      if (type === "response.created") {
        const response = event.response;
        if (active && response?.metadata?.turn_id === active.id) {
          active.responseId = response.id;
          trace("response_accepted", { turn_id: active.id, response_id: response.id,
            knowledge_route: active.knowledgeRoute || (active.safety ? "safety" : "greeting"),
            metadata_matches: Object.entries(active.metadata).every(([key, value]) => response.metadata[key] === value) });
          if (active.cancelled || pending) cancelActive();
        }
      }
      if (["response.done", "response.completed"].includes(type)) {
        if (active && (event.response?.id === active.responseId || event.response?.metadata?.turn_id === active.id)) {
          if (!active.cancelled && event.response?.status === "completed" && active.sourceReplyAccepted && active.nextPodcastSource) {
            const { episode } = active.nextPodcastSource;
            podcastSource = active.nextPodcastSource;
            if (episode) {
              sharedResources.add(episode.id);
              onPodcastSource(episode);
            }
          }
          if (!active.cancelled && event.response?.status === "completed" && active.nextKnowledgeState
            && (!active.scriptedText || active.sourceReplyAccepted)) knowledgeState = active.nextKnowledgeState;
          if (!active.cancelled && event.response?.status === "completed") {
            lastAsked = (event.response.output ?? []).some(item =>
              item.content?.some(part => /[?？]/.test(part.transcript || part.text || "")));
          }
          const usage = event.response?.usage || {};
          trace("response_finished", { turn_id: active.id, response_id: event.response?.id || null,
            status: ["completed", "cancelled", "failed", "incomplete"].includes(event.response?.status) ? event.response.status : "unknown",
            cancelled_by_client: active.cancelled, output_tokens: Number.isInteger(usage.output_tokens) ? usage.output_tokens : null,
            output_audio_tokens: Number.isInteger(usage.output_token_details?.audio_tokens) ? usage.output_token_details.audio_tokens : null,
            output_text_tokens: Number.isInteger(usage.output_token_details?.text_tokens) ? usage.output_token_details.text_tokens : null });
          active = null; drain(); releaseTextHold();
        }
      }
      if (type === "error" && active && event.error?.event_id === active.requestEventId) {
        active = null; drain(); releaseTextHold();
      }
      if (type === "output_audio_buffer.started") { playing = true; playingId = event.response_id; syncMicrophone(); }
      if (["output_audio_buffer.stopped", "output_audio_buffer.cleared"].includes(type)) {
        if (playingId && event.response_id && event.response_id !== playingId) return false;
        playing = false; playingId = null; releaseTextHold();
      }
      if (type === "conversation.item.deleted") onDiscard(event.item_id);
      return true;
    },
    dispose() {
      disposed = true; pending = null;
      if (active?.delayTimer) cancelScheduled(active.delayTimer);
      active = null; safetyConcern = null; knowledgeState = { topic: null, articleIds: [] }; memory = null;
      podcastSource = null; dialogueState = {}; cardState = {}; topic = {}; lastUsedPressure = false; recentUserTurns = []; sharedResources.clear(); classifiers.clear();
      audioItems.clear(); blocked.clear(); handled.clear(); deleted.clear(); cancelledResponses.clear();
      sentEventTypes.clear();
    },
  };
}
