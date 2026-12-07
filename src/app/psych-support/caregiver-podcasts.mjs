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

const EPISODE_REQUEST = /(?:podcast|播客|音頻節目|哪[一個]?集|哪[一個]?期|聽一集|推薦.{0,12}節目|周慕姿.{0,15}放心說)/i;
const WANTS_REFERENCE = /推薦|哪[一個]?[集期段]|聽什麼|有沒有|可以聽|想聽|適合聽|集名|時間碼/;
const LISTEN_ONLY = /只想(?:講|說|聊)|先聽(?:我|就好)|陪我聽|不要.{0,6}推薦|不用.{0,6}推薦/;
const FAMILY = /爸媽|父母|爸爸|媽媽|家人|長輩/;
const CARE = /照顧|照護|住院|跑院|跑醫院|就醫|陪診|看診/;
const PRIORITY_GUIDES = new Set(["medical_boundary", "third_party_risk", "soft_check", "out_of_scope", "close"]);

export const PODCAST_RUNTIME_GUIDANCE = `# 節目推薦規則
只有當次回覆帶入專案核對的節目時，才可以提供正式集名、段落時間或節目內容。來源連結由介面顯示，不口述網址。使用者想先被聽時，先承接並留出話輪。節目可供理解與陪伴，不承諾改善或取代照顧安排、安全協助及專業照護。`;

export function caregiverPodcastTurn(text, guideId) {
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
  if (!EPISODE_REQUEST.test(text) || !WANTS_REFERENCE.test(text)) return null;
  if (!familyCare || /憂鬱症|雙相|失智症|用藥|劑量|治療方案/.test(text)) {
    return { route: "podcast_no_match", reply: "我手邊沒有核對到符合你這個需求的 Podcast 段落。" };
  }
  const episode = /內疚|虧欠|罪惡感/.test(text) ? CAREGIVER_PODCASTS.P05
    : /開口|怎麼跟|請假|提要求|請人幫忙/.test(text) ? CAREGIVER_PODCASTS.P03 : CAREGIVER_PODCASTS.P01;
  return {
    route: "podcast_recommendation",
    episode,
    reply: `可以聽周慕姿的〈${episode.title}〉，從${episode.spokenStart}開始。${episode.summary}`,
  };
}
