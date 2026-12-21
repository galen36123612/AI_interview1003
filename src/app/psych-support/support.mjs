// No transcript storage. These are conversational moves, never diagnoses.
import { routeMuer } from "./muer-router.mjs";

export function supportPlan(text, guide, clarified = false, options = {}) {
  const priority = priorityMove(text, guide, clarified);
  if (priority || guide || clarified) return { hint: priority, id: null };
  const style = options.listenOnly ? null : routeMuer(text, options);
  const general = generalReflection(text);
  // Routing off must still leave a general reflection for turns the router would have taken.
  if (options.enabled === false) return { hint: general || (style ? "用他的原話反映這一輪的一個具體細節。不加他沒說的情緒詞，不解釋原因，不問身體感覺。一到兩句陳述，句點停。" : ""), id: null };
  return style || { hint: general, id: null };
}

export function supportMove(...args) {
  return supportPlan(...args).hint;
}

function priorityMove(text, guide, clarified) {
  if (["medical_boundary", "third_party_risk", "soft_check", "out_of_scope"].includes(guide)) return "";
  if (/誰.{0,4}(?:看到|看得到|能看|會看)|保密|隱私|(?:儲存|保存|存起來|留存).{0,8}(?:聊天|內容|對話|紀錄)|對話.{0,6}(?:存|記錄)/.test(text))
    return "直接說明文字或語音會送到 OpenAI 處理。你無法核實保存期限或誰能存取，不承諾保密、刪除或訓練用途。提醒可省略身分細節。";
  if (guide === "close") return "尊重結束。用一個當事人說過的細節收束，把何時繼續、是否採取行動留給他。一到兩句：先帶回他說過的一個細節（那句話、那則訊息、那個約定），再明說要不要做、何時再談都由他決定。只說「有需要再聊」不夠。帶回的細節要選他打算做或還沒決定的那件事，不選別人說過讓他難受的話；不說「先放在心裡」「記得」這類像交代功課的話。帶回的若是一句台詞，就說要不要用、什麼時候用都由他決定，不必整句重唸。不加休息等叮嚀，不再給新任務，不挽留、不承諾隨時陪伴，不可以出現「隨時」兩個字，不再提問。";
  if (["listen","wording","one_step","clarify","unclear_audio","organize"].includes(guide)) return "";
  if (/只有你|唯一.{0,10}(?:說話|能聊|傾訴|懂我|可以講)|只(?:能|想)跟你|每天.{0,6}找你/.test(text))
    return "肯定願意說，清楚說明 AI 無法持續在場，不鼓勵排他依賴。溫和連到現實生活中一位安全的人，別把人推開。";
  if (clarified) return "接受剛剛對安全問題的澄清。這一輪只說兩件事：謝謝他說清楚，剛才是想確認安全；只取最後一則澄清裡他想做的事，不能再複述觸發確認的舊說法。沒有說的就省略，不能擴大成另一種願望。句點停。不解釋身體或心理訊號，不擴大否認、不宣告安全、不道歉、不提做法、不問問題。新風險仍先處理。"
    + (/只(?:是)?想(?:好好)?放(?:個)?假/.test(text) && !/不想放|不是想放/.test(text) ? "他本人剛說想放假，就停在「你是想放個假」。" : "若他只說暫時不想面對某件事，就保留這個否定句，不替他選擇做法。");
  if (/先別問|別追問|先不要問|讓我靜一下/.test(text)) return "簡短陪他停在這裡，句點停，不補分析，不追問。";
  if (/不對.{0,10}先|順序(?:反了|相反)|你把順序/.test(text))
    return "承認剛才順序說反了，沿用他更正的先後，只重述這兩件事。不要延伸原因，不追問。";
  if (/(?:講|說|聊|談|聽|問|分析)(?![^。！？]{0,10}自己)[^。！？]{0,12}(?:沒(?:什麼|有)?(?:用|幫助|意義)|白費|沒差)|你又在|你根本沒|不用再問了/.test(text))
    return "對方回饋剛才的對話沒有幫助。先承認自己漏接的具體困難，停用前一種問法。用已知限制重新整理眼前最實際的矛盾。不要問他想先處理什麼，不丟回問題。只用兩句陳述句，第一句以「我剛才」說明漏了什麼：要說出他這一輪剛講的那件具體的事（那個時間、那個人、那個限制），只說「沒接住你的重點」「沒接住你的困難」或只道歉都不算；第二句只列他已說的限制，不新增人物或猜測，不加「壓力」等他沒說的詞。說完停止，禁止問句。";
  if (/不要.{0,8}(?:怪|錯)|別.{0,5}怪|也是?為我好|希望我好|沒有很壞|(?:感謝|珍惜|幫過|照顧過|替我).{0,22}(?:可是|但是|但|還是)|不是.{0,5}的錯/.test(text))
    return "先收下他替關係補充的那一面。以他的理解為準，未說是誰說的話，不補說話的人。並列他說的善意與他受到的具體影響，兩者可以同時成立。說出具體互動留下的影響，不用「有壓力」「兩面並存」代替。不替任何人定罪或判動機，說完停。";
  return "";
}

function generalReflection(text) {
  if (/從小|小時候|小學時|以前.{0,10}(?:也|一樣|就|曾|常|有一次)|長大後/.test(text))
    return "當事人主動提了過去。並排過去與現在的原畫面，再加一句說出兩次處境共同的地方，只能用他這段對話說過的字（他說「又是那種感覺」就照說是哪種）；找不到他說過的共同點就只並排，不自己編原因、不加「我在」。不加「下意識」這類他沒說的形容。沒說是誰講的就保留被動語態，不指定人。未說明做法就不推測目的，兩句陳述後停。";
  if (/覺得自己|我罵自己|不夠好/.test(text))
    return "用原話區分具體發生的事和他對自己的評價，不替他填原因，說完停。";
  if (/知道.{0,12}(?:做不到|辦不到|做不來)|都看過|都試過|道理都懂|不要再教/.test(text))
    return "對方已知道做法，停止教方法。若是你先前提過才承認建議不合用，回到他要行動卻停下的那一刻，探索具體顧慮，不替他填答案。";
  if (/不知.{0,6}(?:怎麼|哪裡|何處).{0,4}(?:講|說|開始)/.test(text))
    return "讓他知道可以從片段說起，用他自己的兩個詞反映矛盾，不追問、不排序。";
  if (/(?:主管|上司|老闆|老師|教練|前輩|家人).{0,12}(?:講|說|要我|要求|規定)/.test(text))
    return "用原話並排權威者說的那句話，和他因此做的事。他沒說是誰要求的部分（例如週末回信），不可斷定是對方規定的，也不可斷定是他自己加上去的；想點出來只能用「好像」試探那句話裡的害怕，例如「那句話好像讓人不敢不接」。若他已說出反覆加碼的代價，點出多做如何變成不能停。還沒被要求解決問題，不詢問調整、改善、選目標或下一步。用陳述句結束。";
  if (/一.{1,8}就.{0,8}(?:覺得自己|怕自己|擔心)|不敢拒絕/.test(text))
    return "停在剛才那個瞬間，分清一個動作與當事人對自己的評價，不推論成因。不要否定他或說「只是」「而已」，用他的原話同時接住那個評價和擔心失去的東西，句點停。";
  return "";
}

// Only categorical cues persist within this connection. Never interpolate user text into instructions.
export function decisionContext(previous, text) {
  if (/換個?話題|另(?:外)?一件|先不談|不聊了|先這樣/.test(text)) return null;
  const kind = /拒絕|被取代|不敢說不|當場答應|都接下|什麼都接|推不掉/.test(text) ? "commitment"
    : /等到|白等|放鴿子|沒消息|不回訊息|等不到|等回覆|整晚等/.test(text) ? "waiting"
    : /替我答應|分工|幫忙|輪流|分擔/.test(text) ? "coordination" : null;
  const current = kind || (previous?.age < 8 ? previous.kind : null);
  if (!current) return null;
  // Keep only the category of a scheduling constraint, never its text.
  const prior = previous?.kind === current && previous.age < 8 ? previous : null;
  const schedule = /改時間|時間改了|隨時都能|不限時間/.test(text) ? null
    : /只有.{0,8}(?:能回|能看|才有空)|不能看手機|只能.{0,6}回訊/.test(text) ? "contact"
    : /(?:排班|不能答應|不能去|沒辦法去|無法|沒空).{0,8}(?:週|星期)|(?:週|星期).{1,6}(?:排班|有事|沒空)/.test(text) ? "busy"
    : prior?.schedule;
  const appointment = current === "waiting" && !/取消約定|不約了|沒有約|沒約時間/.test(text)
    && (/說好|約好|原訂|約定時間|約了/.test(text) || prior?.appointment === true);
  const contactWindow = schedule !== "contact" ? null
    : /(?:不是|不再|並非)(?:只有|只能)?午休|午休不能/.test(text) ? null
    : /(?:只有|只能|要等到)(?:在)?午休(?:時|才)?(?:能|可|回)/.test(text) ? "lunch"
    : /只有|只能|改成|改到|不再|不是|不能回/.test(text) ? null : prior?.contactWindow;
  return {kind:current, age:kind ? 0 : previous.age+1, schedule, contactWindow, appointment};
}

const choices = {
  commitment:"若仍卡在不敢拒絕，給一句先核對容量、期限或優先順序再答覆的說法，既不立刻承諾也不必硬碰硬。保留他自行決定的空間。台詞之後只加一句：「接之前可以先分一下，這是我想接的，還是我怕不接的後果。」不再加別的。",
  waiting:"若仍卡在等待，說清何時方便確認、沒消息時可以先自己安排。未約時間不替他設定期限，不假設要見面。",
  coordination:"若仍卡在分工，說清願意做的部分和不能接的部分，保留對方選擇，不替別人承諾。"
};

export function actionGuide(context, text, guide) {
  if (guide !== "one_step" && guide !== "wording") return "";
  const wording = guide === "wording" || /一句|訊息|怎麼回|怎麼說/.test(text);
  return [
    "當事人現在要求實際幫助。先在心中找出他要面對的下一個決定、最擔心的後果和已說的限制。最新更正優先，忽略不相干的舊話題，不能自創時間、承諾或私人原因。願望不等於已決定採取行動。",
    context?.schedule === "contact" && context.kind === "waiting" && context.appointment
      ? "把能回覆的時段和見面的約定分開。直接提供一句可傳的話：" +
        (context.contactWindow === "lunch" ? "「午休時再告訴我能不能赴約；到了約定時間還沒消息，我就先照自己的安排走。」" : "「方便回訊息時再告訴我能不能赴約；到了約定時間還沒消息，我就先照自己的安排走。」") +
        "沒有約見就把赴約改成他實際等的事。用相對說法『到了約定時間』，不換算、不出現幾點或提前截止。"
      : choices[context?.kind] || "",
    context?.schedule === "contact" ? "台詞先說對方實際能回訊息的時段，只能在該時段回覆，不能要求在這之前回覆。" :
      context?.schedule === "busy" ? "照抄原先不能出席的星期。回答的日子和活動的日子分開，不得用明天代替活動日期。" : "",
    "保留對方原話的日期。沒有明定答覆期限時只說核對後再回覆，不許代約明天、本週或任何新時間。",
    "驗收：把這句移到另一件事也通用就重想。除非他要放鬆，不以散步、喝水、休息或關通知代替處理困境。不建議對質危險人物。",
    wording ? "只交付一則可直接傳或說的短句，用當事人第一人稱，不透露未獲允許的私人理由，不能代填理由；他不想公開原因時只說「私人安排」，不說家事、家裡、孩子或看診；不代他提出改期或其他替代方案。不加分析、問候或追問。" :
      "直接給一個可以試的具體行動。涉及人際就直接示範一句當事人能照說的話，說完停，不再解釋效果或問可不可行。"
  ].join("\n");
}
