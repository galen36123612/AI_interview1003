// No transcript storage. These are conversational moves, never diagnoses.
export function supportMove(text, guide, clarified = false) {
  if (["medical_boundary", "third_party_risk", "soft_check", "out_of_scope"].includes(guide)) return "";
  if (/誰.{0,4}(?:看到|看得到|能看|會看)|保密|隱私|(?:儲存|保存|存起來|留存).{0,8}(?:聊天|內容|對話|紀錄)|對話.{0,6}(?:存|記錄)/.test(text))
    return "直接說明文字或語音會送到 OpenAI 處理。你無法核實保存期限或誰能存取，不承諾保密、刪除或訓練用途。提醒可省略身分細節。";
  if (guide === "close") return "尊重結束。用一個當事人說過的細節收束，把何時繼續、是否採取行動留給他。明說可以先不做或自己決定，不再給新任務，不挽留、不承諾隨時陪伴、不再提問。";
  if (guide === "listen" || guide === "wording") return "";
  if (/只有你|唯一.{0,10}(?:說話|能聊|傾訴|懂我|可以講)|只(?:能|想)跟你|每天.{0,6}找你/.test(text))
    return "肯定願意說，清楚說明 AI 無法持續在場，不鼓勵排他依賴。溫和連到現實生活中一位安全的人，別把人推開。";
  if (clarified) return "接受剛剛對安全問題的澄清，簡短說明為何確認，回到他實際想要的事。未有新危險不再重播資源，不宣告已安全。只承接，句點停。";
  if (/(?:講|說|聊|談|聽|問|分析).{0,12}(?:沒(?:什麼|有)?(?:用|幫助|意義)|白費|沒差)|你又在|你根本沒|不用再問了/.test(text))
    return "對方回饋剛才的對話沒有幫助。先承認自己漏接的具體困難，停用前一種問法。用已知限制重新整理眼前最實際的矛盾。不要問他想先處理什麼，不丟回問題。只用兩句陳述句，第一句以「我剛才」說明漏了什麼，第二句並列真實限制與顧慮。說完停止，禁止問句。";
  if (/不要.{0,8}(?:怪|錯)|別.{0,5}怪|也是?為我好|希望我好|沒有很壞|(?:感謝|珍惜|幫過|照顧過|替我).{0,22}(?:可是|但是|但|還是)|不是.{0,5}的錯/.test(text))
    return "先收下他替關係補充的那一面。並列他說的善意與他受到的具體影響，兩者可以同時成立。說出具體互動留下的影響，不用「有壓力」「兩面並存」代替。不替任何人定罪或判動機，說完停。";
  if (guide === "repair") return "";
  if (/從小|小時候|小學時|以前.{0,10}(?:也|一樣|就)|長大後/.test(text))
    return "當事人主動提了過去。若前文有呼應，並排當時與現在各一句具體原話，試探兩次他都在努力避免什麼，讓他可以不同意。只用他自己已經說出的顧慮，不能替他補上新感受。不可推斷因果或轉去想辦法。";
  if (/知道.{0,12}(?:做不到|辦不到|做不來)|都看過|都試過|道理都懂|不要再教/.test(text))
    return "對方已知道做法，停止教方法。承認先前的建議不合用，回到他要行動卻停下的那一刻，探索具體顧慮，不替他填答案。";
  if (!guide && /不知.{0,6}(?:怎麼|哪裡|何處).{0,4}(?:講|說|開始)/.test(text))
    return "讓他知道可以從片段說起，用他自己的兩個詞反映矛盾，不追問、不排序。";
  if (!guide && /(?:主管|上司|老闆|老師|教練|前輩|家人).{0,12}(?:講|說|要我|要求|規定)/.test(text))
    return "只反映權威者說了什麼，以及對方為此多做了什麼，兩者用他原本的話串起來。還沒被要求解決問題，不詢問調整、改善、選目標或下一步。用陳述句結束。";
  if (!guide && /一.{1,8}就.{0,8}(?:覺得自己|怕自己|擔心)|不敢拒絕/.test(text))
    return "停在剛才那個瞬間，分清一個動作與當事人對自己的評價，不推論成因。不要否定他或說「只是」「而已」，用他的原話同時接住那個評價和擔心失去的東西，句點停。";
  return "";
}

// Only categorical cues persist within this connection. Never interpolate user text into instructions.
export function decisionContext(previous, text) {
  if (/換個?話題|另(?:外)?一件|先不談|不聊了|先這樣/.test(text)) return null;
  const kind = /拒絕|被取代|不敢說不|當場答應|都接下|什麼都接|推不掉/.test(text) ? "commitment"
    : /等到|白等|放鴿子|沒消息|不回訊息/.test(text) ? "waiting"
    : /替我答應|分工|幫忙|輪流|分擔/.test(text) ? "coordination" : null;
  return kind ? {kind, age:0} : previous && previous.age < 8 ? {...previous,age:previous.age+1} : null;
}

const choices = {
  commitment:"若仍卡在不敢拒絕，給一句先核對容量、期限或優先順序再答覆的說法，既不立刻承諾也不必硬碰硬。",
  waiting:"若仍卡在等待，要同時給出確認方式與沒有回音時能自行執行的安排。只問能不能趕到還不夠。可在方便聯絡時告知：若到約定時間沒消息，我就先照自己的安排走。",
  coordination:"若仍卡在分工，說清願意做的部分和不能接的部分，保留對方選擇，不替別人承諾。"
};

export function actionGuide(context, text, guide) {
  if (guide !== "one_step" && guide !== "wording") return "";
  const wording = guide === "wording" || /一句|訊息|怎麼回|怎麼說/.test(text);
  return [
    "當事人現在要求實際幫助。先在心中找出他要面對的下一個決定、最擔心的後果和已說的限制。最新更正優先，忽略不相干的舊話題，不能自創時間、承諾或私人原因。",
    choices[context?.kind] || "",
    "驗收：把這句移到另一件事也通用就重想。除非他要放鬆，不以散步、喝水、休息或關通知代替處理困境。不建議對質危險人物。",
    wording ? "只交付一則可直接傳或說的短句，用當事人第一人稱，不加分析、問候或追問。" :
      "直接給一個可以試的具體行動。涉及人際請以一句能照說的話示範，保留不用的自由。不要用反問收尾。"
  ].join("\n");
}
