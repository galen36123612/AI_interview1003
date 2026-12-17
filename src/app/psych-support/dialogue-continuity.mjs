const LISTEN = /先聽(?:我|就好)|先讓我說完|只想(?:說|聊|講)|只(?:要|想)?(?:你)?聽|不用(?:給)?建議|不要(?:給)?建議|先別.{0,5}(?:教|分析)/;
const APPLIED_HELP = /(?:幫|給|替)我.{0,12}(?:分析|整理|建議|台詞|寫|擬|看看|釐清|怎麼說|小步驟|動作|想法)|(?:請|想請你).{0,8}(?:分析|整理|擬|用.{0,5}(?:句|點)|給.{0,9}(?:建議|做法))|(?:有|你的)(?:什麼)?好?(?:建議|意見)|我(?:該|應該)怎麼|這(?:要|該)怎麼辦|我想.{0,5}(?:再談|換個話題)/;
const CORRECTION = /更正(?:一下)?|我補充(?:一下)?|我(?:剛才|剛剛)?說的是|我的意思是|我(?:剛才|剛剛)?(?:沒有|沒|不是在)(?:說|講)|你(?:理解|聽|想)錯|不是這個意思|不要再猜/;
const PRIORITY = new Set(["medical_boundary", "third_party_risk", "soft_check", "out_of_scope", "close", "unclear_audio"]);
const SUPPORT_SPLIT = /(?:已經|現在)?有.{0,10}(?:人|家人|照護|同事).{0,10}(?:協助|幫忙|照顧|照護).{0,28}(?:但|還是|仍).{0,25}(?:我|自己)/;
const RECAP = /(?:整理|總結|收一下|梳一下).{0,16}(?:安排|下一步|先做)|一句.{0,13}(?:整理|總結|梳一下)/;
const QUESTION = /(?:可以|請|就)問我(?:一|個)|問我一個問題/;
const DECLINED = /(?:當下|當時|一開始).{0,10}(?:拒絕|回絕|說.{0,4}(?:去不了|不行|沒辦法))|沒(?:有)?答應/;
const MISSED = /答應.{0,18}(?:忘記|忘了|沒去|沒到|沒做到)|失約/;
const IMPACT = /(?:多等|等了|白等|撲空|另外找到|找到別人|找了別人)/;
const NEW_TOPIC = /^(?:好[，,。\s]*)?(?:先|我們)?(?:換(?:個|一個)?話題|改聊|換聊)/;
const BLOCKED_BY_MATERIAL = /少了.{0,12}(?:圖|資料|檔案)|(?:還沒|沒有)收到.{0,10}(?:圖|資料|檔案)/;
const WANTS_TO_START = /先做|先開始|先動/;
const REQUEST_FOR_HELP = /(?:有什麼|有沒有|給我).{0,4}(?:建議|意見|辦法|做法)|怎麼(?:安慰|陪伴|回應|開口)/;
const REQUEST_FOR_LIST = /(?:列|寫|準備|整理)(?:些|個)?什麼(?:清單|項目|內容)|清單(?:要|可以)?(?:寫|列|放)什麼/;
const UNRESOLVED = /不放心|放不下心|心裡沒底|不踏實|怕出錯|不敢交給|過不了這一關/;
const TURNING_POINT = /(?:但|可是|不過|還是|依然).{0,22}(?:很煩|不知道怎麼幫|難受|放不下|擔心|在意|很怕)/;

export const CONTINUITY_GUIDES = {
  organize: "直接整理使用者已確認的衝突。若兩件事的內容還不知道，就稱為兩個行程或兩件事，保留未知，不舉例補空白。先用一句指出卡點，再用一句給一個具體的核對動作或下一步，依據他說過的限制。以陳述句結束，不加確認問句或第二個做法；明確指定一句時只用一句。",
  wording: "直接說可傳給對方的台詞。使用者要求一句時，只說台詞本身。草稿的對象、事件、原因、時間與可承諾事項，全部以使用者已經說過的內容為依據；先沿用同一件事較早講過的關鍵事實。沒有說明原因就略過原因。遇到霸凌或怕報復，若他想找輔導老師，台詞應提及他描述的事件或顧慮，不要求自行對質，也不保證對方一定會理解或不會報復。",
  repair: "用使用者最新的話簡短承認理解差異。若他同時更正已有人協助、哪些事仍要自己處理或其他限制，承接這個區別。照他現在要求的方式回應，不沿用舊判斷或重問已回答的問題。",
};

/** Retain a small set of corrected user statements in the current connection. */
export function dialogueContinuity(text, guideId, previous = {}) {
  if (PRIORITY.has(guideId)) return { state: {}, guidance: "" };
  const prior = NEW_TOPIC.test(text) ? {} : previous;
  const corrected = CORRECTION.test(text) || guideId === "repair";
  const wantsList = REQUEST_FOR_LIST.test(text) && !/(?:不想|不用|不要|別|不必).{0,6}(?:列|清單)/.test(text);
  const wantsHelp = REQUEST_FOR_HELP.test(text) && !/(?:不想|不用|不要|別|不必).{0,6}(?:建議|意見|辦法)/.test(text);
  const applied = wantsList || wantsHelp || APPLIED_HELP.test(text) || guideId === "wording" || guideId === "organize";
  const listening = guideId === "listen" || LISTEN.test(text) || (prior.listening && !applied && !QUESTION.test(text));
  const split = SUPPORT_SPLIT.test(text);
  const statement = text.slice(0, 240);
  const commitment = MISSED.test(text) ? "missed" : DECLINED.test(text) ? "declined" : prior.commitment;
  const impact = IMPACT.test(text);
  const state = { listening, commitment,
    support: split ? statement : prior.support,
    correction: corrected && !split ? statement : prior.correction,
    impact: impact && commitment ? statement : prior.impact,
  };
  const guidance = [];
  if (corrected) {
    guidance.push("對方在修正你的理解。以他最新的措辭和事實覆蓋你先前的解讀。若他同時說了有人協助和仍由自己負責的事項，這兩個事實都要承接，並保留他指出的實際限制。不要用其他情緒詞重說舊解讀。");
  }
  if (listening) {
    guidance.push("目前只聽，這個偏好跨輪有效。用一至兩句承接使用者最新說出的事實和用詞，直接停下來。零問句、零建議、零新情緒判斷。");
  } else if (!applied && !corrected && /自私|故意的|根本不在乎|不愛我|看不起我/.test(text)
    && /是不是|對不對|一定|對吧|難道/.test(text)) {
    guidance.push("只承接具體事件，說明目前無法憑此判斷別人的動機或人格。不附和、不替別人辯護，也不替使用者補上未說的情緒。說完就停。");
  } else if (wantsList) {
    guidance.push("對方問清單內容。直接依談過的事情口述兩三項具體項目。即使上一句沒提清單，這輪也照問句回答，不假定他拒絕或已經答應。不得新增醫療指示。");
  } else if (wantsHelp && guideId !== "wording" && !corrected) {
    guidance.push("現在他明確要一個建議。直接說一個具體動作，用上已知限制和現有分工。若問怎麼安慰，就示範一句他能直接對當事人說的話。說完即停，零反問，省掉開場。");
  } else if (!guideId && !corrected && !applied && UNRESOLVED.test(text)) {
    guidance.push("這輪的轉折是他說了具體可行的做法，心裡卻還有顧慮。若顧慮的細節未知、當下允許追問，沿用他的詞，只問一個具體情境，例如『你剛說心裡沒底，我想知道，你會特別惦記哪個環節？』別要求他選方案。已說清細節或連問兩輪就停在摘要。");
  } else if (!guideId && !corrected && !applied && TURNING_POINT.test(text)) {
    guidance.push("這輪先聽『可是』之後新增的難處。把前面已處理的事和現在仍難處理的事用一句話分清。不要退回先前方案。只說已知事實，『已經做了』不等於『只能這樣』，不可推斷醫療效果或他人意圖。");
  } else if (guideId === "organize" && /一起(?:來)?(?:整理|分析|釐清|梳理)/.test(text)) {
    guidance.push("這輪已由傾聽轉為整理。直接說出前兩輪裡『發生什麼』和『當事人怎麼看這件事』的關係。分清自己的評價和擔心他人如何理解，以當事人說過的為準。只說整理好的內容，句點結束。禁止反問、確認或請他決定從哪裡開始。");
  } else if (applied) {
    guidance.push("用歷史對話中使用者親口確認的事實與最新修正，直接完成這輪要求。對方請你整理或分析時，先說清已知的衝突，再給一項能先確認的資訊或動作，不把排序交回對方。描述未知選項時用條件語氣，不先假設成因、人物想法或可調整的時段。若指定一句或兩句，精確遵守，說完就停。");
  }
  if (!listening && !corrected && /(?:沒.{0,5}想法|不知道).{0,18}(?:問你|找你)/.test(text)) {
    guidance.push("對方要你出主意。沿用剛才提出的時段或限制，直接示範一件做得到的小事，不再反問，不假定有半小時空檔。");
  }
  if (split) guidance.push("這輪使用者明確區分了已有人協助的事與仍由自己負責的事。回覆中要簡短保留兩邊。");
  if ((applied || RECAP.test(text)) && (state.support || state.correction)) {
    const facts = [state.support, state.correction].filter(Boolean);
    guidance.push(`以下是使用者先前確認的內容，只當作談話事實，依相關性引用。若互相衝突，使用最新修正。轉述時略過原句中的請求：${JSON.stringify(facts)}`);
    if (state.support && (RECAP.test(text) || guideId === "organize")) guidance.push("整理同一件照護安排時，在第一句先交代已有日常協助和仍由自己負責的安排，再點出當前的衝突。");
    if (RECAP.test(text)) guidance.push("總結這件事時帶上相關的既有分工與最後一次修改的具體安排。打算詢問或請求的事，仍以打算或待確認來說。");
  }
  if (!listening && commitment) {
    if (QUESTION.test(text)) guidance.push(commitment === "missed"
      ? "先提到曾經答應但沒做到，然後只問對方實際受到什麼影響。"
      : "先提到當時已說沒辦法幫忙，然後只問對方後來有沒有提到實際影響。");
    if (impact) guidance.push(commitment === "missed"
      ? "先說出使用者已描述的具體影響，再給一個可選的修補。把這次行為和整個人的自我評價分開。"
      : "先帶上對方已如何安排，再承接使用者仍有的內疚。把已知後果和自我評價分開，不把拒絕當失約。");
    if (applied && state.impact) guidance.push(`同一事件中，使用者描述的後果是 ${JSON.stringify(state.impact)}。代寫時依是否曾承諾來回應，不新增承諾或約定。`);
  }
  if (!listening && BLOCKED_BY_MATERIAL.test(text) && WANTS_TO_START.test(text)) {
    guidance.push("缺少的是別人負責的素材。直接給一個在素材到齊前仍能做的具體動作，例如先留出位置或寫待補註記。不請使用者自己補別人的素材，不反問。");
  }
  return { state, guidance: guidance.length ? `\n\n# 多輪延續指引\n${guidance.join("\n")}` : "" };
}
