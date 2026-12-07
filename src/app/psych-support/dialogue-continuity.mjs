const LISTEN = /先聽(?:我|就好)|只想(?:說|聊|講)|只(?:要|想)?(?:你)?聽|不用(?:給)?建議|不要(?:給)?建議|先別.{0,5}(?:教|分析)/;
const APPLIED_HELP = /(?:幫|給|替)我.{0,12}(?:分析|整理|建議|台詞|寫|擬|怎麼說|小步驟|動作|想法)|(?:請|想請你).{0,8}(?:分析|整理|擬|用.{0,5}(?:句|點)|給.{0,9}(?:建議|做法))|(?:有|你的)(?:什麼)?(?:建議|意見)|我(?:該|應該)怎麼|這(?:要|該)怎麼辦|我想.{0,5}(?:再談|換個話題)/;
const CORRECTION = /我(?:剛才|剛剛)?說的是|我的意思是|我(?:剛才|剛剛)?(?:沒有|沒|不是在)(?:說|講)|你(?:理解|聽|想)錯|不是這個意思|不要再猜/;
const PRIORITY = new Set(["medical_boundary", "third_party_risk", "soft_check", "out_of_scope", "close", "unclear_audio"]);

/** Only the preference is stored here. Realtime already has the user's words in its turn history. */
export function dialogueContinuity(text, guideId, wasListening) {
  if (PRIORITY.has(guideId)) return { listening: false, guidance: "" };
  const corrected = CORRECTION.test(text) || guideId === "repair";
  const applied = APPLIED_HELP.test(text) || guideId === "wording" || guideId === "organize";
  const listening = LISTEN.test(text) || (wasListening && !applied);
  const guidance = [];
  if (corrected) {
    guidance.push("對方在修正你的理解。以他最新的措辭和事實覆蓋你先前的解讀。若這一輪有明說已經有人協助、已經試過的做法或其他限制，回應時用上與主題有關的部分。不要用其他情緒詞重說舊解讀。");
  }
  if (listening) {
    guidance.push("目前只聽，這個偏好跨輪有效。用一至兩句承接使用者最新說出的事實和用詞，直接停下來。零問句、零建議、零新情緒判斷。");
  } else if (applied) {
    guidance.push("用歷史對話中使用者親口確認的事實與最新修正，直接完成這輪要求。對方請你整理或分析時，先說清已知的衝突，再給一項能先確認的資訊或動作，不把排序交回對方。描述未知選項時用條件語氣，不先假設成因、人物想法或可調整的時段。若指定一句或兩句，精確遵守，說完就停。");
  }
  return { listening, guidance: guidance.length ? `\n\n# 多輪延續指引\n${guidance.join("\n")}` : "" };
}
