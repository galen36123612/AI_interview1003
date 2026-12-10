// Original summaries of the matching passages in the 14-track demo collection.
export const CAREGIVER_PODCASTS = {
  P01: {
    id: "P01",
    title: "給習慣照顧別人的妳，這一次練習先接住妳自己",
    podcastUrl: "https://podcasts.apple.com/tw/podcast/id1758761679?i=1000751635617",
    segmentUrl: "https://www.youtube.com/watch?v=TAS2KfYAKJI&t=692s",
    range: "11:32–12:10",
    spokenStart: "十一分三十二秒",
    summary: "這段談習慣替家人張羅時，自己的需求也容易被忽略。",
  },
  P03: {
    id: "P03",
    title: "為什麼我們總是不敢開口提要求？學會正確提問，人生其實沒那麼難",
    podcastUrl: "https://podcasts.apple.com/tw/podcast/id1758761679?i=1000778994539",
    segmentUrl: "https://www.youtube.com/watch?v=QO8x7TtwzBY&t=575s",
    range: "09:35–10:02",
    spokenStart: "九分三十五秒",
    summary: "這段以向主管開口為例，談怎麼提出自己的需求，並保留對方回應的空間。",
  },
  P05: {
    id: "P05",
    title: "你的幫忙總是變成理所當然？學會設立情緒界線，停止自我打擊",
    podcastUrl: "https://podcasts.apple.com/tw/podcast/id1758761679?i=1000769897629",
    segmentUrl: "https://www.youtube.com/watch?v=JScYElSmiQc&t=594s",
    range: "09:54–10:14",
    spokenStart: "九分五十四秒",
    summary: "這段談到沒幫忙就感到虧欠時，怎樣分辨實際影響和習慣性的內疚。",
  },
};

const REPORT_BOOK = {
  kind: "book",
  id: "P07",
  title: "卡住你的不是懶惰，是情緒",
  podcastUrl: "https://store.linkingbooks.com.tw/product/149432",
  segmentUrl: "https://www.youtube.com/watch?v=4JnwCm02_yc&t=145s",
  range: "02:25–02:51",
  summary: "周慕姿在訪談中分享李東龜的書，提到大學生拖到截止前才交報告的例子。",
};

/** @typedef {(typeof CAREGIVER_PODCASTS)["P01"] | typeof REPORT_BOOK} Resource */

const EPISODE_REQUEST = /(?:podcast|播客|音頻節目|哪[一個]?集|哪[一個]?期|聽一集|(?:推薦|找).{0,22}節目|周慕姿.{0,15}放心說)/i;
const WANTS_REFERENCE = /推薦|哪[一個]?[集期段]|聽什麼|有沒有|可以聽|想聽|適合聽|集名|時間碼|(?:想|要)找/;
const LISTEN_ONLY = /只想(?:講|說|聊)|先聽(?:我|就好)|陪我聽/;
const FAMILY = /爸媽|父母|爸爸|媽媽|家人|長輩/;
const CARE = /照顧|照護|住院|跑院|跑醫院|就醫|陪診|看診/;
const PRIORITY_GUIDES = new Set(["medical_boundary", "third_party_risk", "soft_check", "out_of_scope", "close"]);
const SEGMENT_POINTER = /(?:剛(?:才|剛)|先前|前面|上次).{0,8}(?:[這那](?:[一個])?[段集]|(?:推薦|提到)的(?:片段|節目))|[這那](?:一)?(?:段|集)(?:裡|可以|的|有|談|講|重點|連結)|(?:這|那)個(?:片段|時間點)/;
const UNSUPPORTED_DETAIL = /後一段|其他段|整集|逐字|原話|原文|全文|(?:第[一二三四五六七八九十\d]+集)|(?:\d+\s*(?:[:：]\d+|分))/;
const NO_MORE_EPISODES = /(?:沒有|找不到|查不到).{0,14}(?:直接|就|告訴)|(?:先)?(?:不|別|不用|不要)(?:再|另外)?推薦(?:其他)?(?:集|節目)/;
const NO_MATCH_REPLY = "我手邊沒有核對到符合你這個需求的 Podcast 段落。";
const DECLINES_RESOURCE = /(?:先|暫時|現在)?(?:不想|不用|不要|不必|別)(?:再|另外)?(?:推薦|分享|看書|聽(?:節目|播客|podcast)?)(?!我說)|(?:先|暫時)不用(?:了|[，,。\s]|$)/i;
const RESUMES_RESOURCE = /(?:還是|現在|改成|那我|可以).{0,8}(?:想聽|想看|推薦一|分享一)|(?:推薦|給我)(?:一|個|一本|一集)/;
const REQUEST_HELP = /(?:主管|老闆).{0,30}(?:開口|求助|提要求|不好意思)|(?:開口|求助).{0,20}(?:主管|老闆)/;
const HESITATES = /不好意思|不敢|猶豫|難開口|怎麼開口/;
const EXPLORING = /弄懂|想知道.{0,6}為什麼|理解.{0,8}(?:自己|原因)|常發生/;
const ACADEMIC = /報告|作業|課業/;
const READY_BUT_STUCK = /(?:圖表|資料).{0,10}(?:齊|都有|都有了)|有東西.{0,10}(?:不敢|不想|沒辦法)開始/;
const BLOCKED_BY_MATERIAL = /少了.{0,12}(?:圖|資料|檔案)|(?:還沒|沒有)收到.{0,10}(?:圖|資料|檔案)/;
const DIRECT_TASK = /只.{0,5}(?:一句|整理|分析)|(?:給|幫|替)我.{0,8}(?:一句|台詞|寫)|幫我.{0,8}整理|先聽我說|先讓我說完/;
const ORDINARY_ROUTES = new Set(["core_only", "wording", "organize"]);

/** Only route proactive sharing for an evidenced need and an ordinary turn. */
export function proactiveResourceTurn(text, precedingTurns, knowledge, listening, paused, shared) {
  if (paused || listening || DIRECT_TASK.test(text) || !ORDINARY_ROUTES.has(knowledge.route)) return null;
  if (REQUEST_HELP.test(text) && HESITATES.test(text) && !shared.has("P03")) {
    const episode = CAREGIVER_PODCASTS.P03;
    return { route: "proactive_podcast", episode, reply: `可以先把你需要調整的時間說清楚，再看主管怎麼回。我可以分享周慕姿談怎麼開口提要求的那一集，從${episode.spokenStart}開始。` };
  }
  const previous = precedingTurns.at(-1) || "";
  if (EXPLORING.test(text) && precedingTurns.some((turn) => ACADEMIC.test(turn)) && READY_BUT_STUCK.test(previous)
    && !BLOCKED_BY_MATERIAL.test(text) && !BLOCKED_BY_MATERIAL.test(previous) && !shared.has(REPORT_BOOK.id)) {
    return { route: "proactive_book", episode: REPORT_BOOK, reply: `可以先留意，你一想到要開始時，最擔心發生什麼。如果你想多看一個例子，我可以分享李東龜的《${REPORT_BOOK.title}》，周慕姿在訪談裡談過書中大學生拖到截止前才交報告的例子。` };
  }
  return null;
}

export function updateResourcePreference(text, paused) {
  if (DECLINES_RESOURCE.test(text)) return true;
  return paused && !RESUMES_RESOURCE.test(text);
}

export const PODCAST_RUNTIME_GUIDANCE = `# 節目推薦規則
只有當次回覆帶入專案核對的節目時，才可以提供正式集名、段落時間或節目內容。來源連結由介面顯示，不口述網址。使用者想先被聽時，先承接並留出話輪。節目可供理解與陪伴，不承諾改善或取代照顧安排、安全協助及專業照護。`;

export function caregiverPodcastTurn(text, guideId, previousSource = null) {
  if (PRIORITY_GUIDES.has(guideId)) return null;
  const familyCare = FAMILY.test(text) && CARE.test(text);
  if (LISTEN_ONLY.test(text)) {
    // Use only facts positively stated in the user's own words. Keep the
    // bounded response narrow and let other listening turns use their guide.
    if (!familyCare) return null;
    const confirmedConstraint = /時間排不開[，,。\s]+很煩/.test(text);
    return { route: "podcast_listen_only",
      reply: confirmedConstraint ? "時間排不開，讓你覺得很煩。我在聽。" : "我在聽，你慢慢說。" };
  }
  // A request for a different topic/episode is a new lookup. A reference to a
  // specific earlier segment may only use the source verified on this connection.
  const newLookup = EPISODE_REQUEST.test(text) && WANTS_REFERENCE.test(text);
  if (SEGMENT_POINTER.test(text) && !/(?:文章|那篇|這篇)/.test(text)
    && (previousSource || EPISODE_REQUEST.test(text))) {
    const detailsAsked = text.replace(/(?:暫時|先|我)?(?:不需要|不用|不要|不必)(?:再|推薦)?第[一二三四五六七八九十\d]+集/g, "");
    if (!previousSource?.episode || UNSUPPORTED_DETAIL.test(detailsAsked) || /(?:換|另找|推薦)(?:一個|另一|別的)/.test(detailsAsked)) {
      return { route: "podcast_followup_unavailable", reply: "我手邊沒有核對到你問的 Podcast 內容。" };
    }
    return { route: "podcast_followup", episode: previousSource.episode, reply: previousSource.episode.summary };
  }
  if (previousSource?.route === "podcast_no_match" && NO_MORE_EPISODES.test(text)) {
    return { route: "podcast_no_match", reply: NO_MATCH_REPLY };
  }
  if (!newLookup || /(?:不要|不用|不必|別|先不)(?:再|另外)?推薦/.test(text)) return null;
  if (!familyCare || /憂鬱症|雙相|失智症|用藥|劑量|治療方案/.test(text)) {
    return { route: "podcast_no_match", reply: NO_MATCH_REPLY };
  }
  const episode = /內疚|虧欠|罪惡感/.test(text) ? CAREGIVER_PODCASTS.P05
    : /開口|怎麼跟|請假|提要求|請人幫忙/.test(text) ? CAREGIVER_PODCASTS.P03 : CAREGIVER_PODCASTS.P01;
  return {
    route: "podcast_recommendation",
    episode,
    reply: `可以聽周慕姿的〈${episode.title}〉，從${episode.spokenStart}開始。${episode.summary}`,
  };
}
