const LISTEN = /先聽(?:我|就好)|只想(?:說|聊|講)|只(?:要|想)?(?:你)?聽|不用(?:給)?建議|不要(?:給)?建議|先別.{0,5}(?:教|分析)/;
const APPLIED_HELP = /(?:幫|給|替)我.{0,12}(?:分析|整理|建議|台詞|寫|擬|怎麼說|小步驟|動作|想法)|(?:請|想請你).{0,8}(?:分析|整理|擬|用.{0,5}(?:句|點)|給.{0,9}(?:建議|做法))|(?:有|你的)(?:什麼)?(?:建議|意見)|我(?:該|應該)怎麼|這(?:要|該)怎麼辦|我想.{0,5}(?:再談|換個話題)/;
const CORRECTION = /我(?:剛才|剛剛)?說的是|我的意思是|我(?:剛才|剛剛)?(?:沒有|沒|不是在)(?:說|講)|你(?:理解|聽|想)錯|不是這個意思|不要再猜/;
const PRIORITY = new Set(["medical_boundary", "third_party_risk", "soft_check", "out_of_scope", "close", "unclear_audio"]);

export const CONTINUITY_GUIDES = {
  organize: "直接整理使用者已確認的衝突。若兩件事的內容還不知道，就稱為兩個行程或兩件事，保留未知，不舉例補空白。先用一句指出卡點，再用一句給一個具體的核對動作或下一步，依據他說過的限制。以陳述句結束，不加確認問句或第二個做法；明確指定一句時只用一句。",
  wording: "直接說可傳給對方的台詞。使用者要求一句時，只說台詞本身。草稿的對象、事件、原因、時間與可承諾事項，全部以使用者已經說過的內容為依據；先沿用同一件事較早講過的關鍵事實。沒有說明原因就略過原因。遇到霸凌或怕報復，若他想找輔導老師，台詞應提及他描述的事件或顧慮，不要求自行對質，也不保證對方一定會理解或不會報復。",
  repair: "用使用者最新的話簡短承認理解差異。若他同時更正已有人協助、哪些事仍要自己處理或其他限制，承接這個區別。照他現在要求的方式回應，不沿用舊判斷或重問已回答的問題。",
};

/** Only the preference is stored here. Realtime already has the user's words in its turn history. */
export function dialogueContinuity(text, guideId, wasListening) {
  if (PRIORITY.has(guideId)) return { listening: false, guidance: "" };
  const corrected = CORRECTION.test(text) || guideId === "repair";
  const applied = APPLIED_HELP.test(text) || guideId === "wording" || guideId === "organize";
  const listening = LISTEN.test(text) || (wasListening && !applied);
  const guidance = [];
  if (corrected) {
    guidance.push("對方在修正你的理解。以他最新的措辭和事實覆蓋你先前的解讀。若他同時說了有人協助和仍由自己負責的事項，這兩個事實都要承接，並保留他指出的實際限制。不要用其他情緒詞重說舊解讀。");
  }
  if (listening) {
    guidance.push("目前只聽，這個偏好跨輪有效。用一至兩句承接使用者最新說出的事實和用詞，直接停下來。零問句、零建議、零新情緒判斷。");
  } else if (applied) {
    guidance.push("用歷史對話中使用者親口確認的事實與最新修正，直接完成這輪要求。對方請你整理或分析時，先說清已知的衝突，再給一項能先確認的資訊或動作，不把排序交回對方。描述未知選項時用條件語氣，不先假設成因、人物想法或可調整的時段。若指定一句或兩句，精確遵守，說完就停。");
  }
  return { listening, guidance: guidance.length ? `\n\n# 多輪延續指引\n${guidance.join("\n")}` : "" };
}
