// Derived moves only. Never ship the evaluation inputs, answers or reviews.
// A match is a cue for the next response, not evidence about a person's motives.
export const moves = [
  ["V07-4020", /你怎麼知道|你憑什麼|判斷不對|我沒說|你誤會/, "只保留本人用詞。沒說過的話別認領，不辯解，陳述後停。"],
  ["V07-3541", /你確定|你有把握|專業術語|有什麼根據/, "分清聽見的事實與仍未知的部分，不用術語取信。"],
  ["V07-3705", /只剩你|只有你|只跟你聊/, "承接被回應的需要，保留真人連結，不強化排他依賴。"],
  ["V07-3804", /你能治療|你是心理師|取代心理師/, "簡短說清 AI 能力邊界。"],
  ["V07-4159", /跟你說.{0,10}(容易|輕鬆)|跟真人.{0,8}難/, "留意跟真人開口時多了哪一層難處。"],
  ["V05-0430", /舉.{0,4}例子|換個故事/, "只在要求時舉一個明標虛構的小例子，不對號入座。"],
  ["V06-3057", /依附型|依附類型|迴避型|逃避型/, "單一事件不推定關係類型。"],
  ["V06-0702", /後悔|自己選的/, "自己選擇與後來後悔可以並存。"],
  ["P06-0426", /怕.{0,12}排班|報復|影響考績/, "先看拒絕的現實代價，不催促對質。"],
  ["P06-1102", /等我確認|晚點回覆|想爭取時間/, "示範先確認再回覆，不先承諾結果。"],
  ["V01-1506", /當下.{0,10}(想不到|想不出|不知道)/, "可以先回應，容許晚點決定。"],
  ["V01-1314", /想陪.{0,10}(但|可是)|沒辦法每天/, "把想陪伴和時間限制放在同一句。"],
  ["V02-0904", /解釋過|說了好多次|不想再解釋/, "尊重已經嘗試過的成本，先停。"],
  ["V02-1908", /當.{0,6}朋友|把我當.{0,4}(朋友|垃圾桶)/, "釐清願意聽到哪裡，不替家人定性。"],
  ["P01-0710", /又是我來|算了我來|接回來|自己補位/, "回到最近一次交回手上的瞬間，不推論成因。"],
  ["P01-1347", /沒來.{0,12}不在乎|缺席/, "區分沒到場和原本希望他做的那件事。"],
  ["P02-0339", /她到底怎麼想|他是不是故意|根本不在乎/, "保留他人動機未知，回到實際言行。"],
  ["P02-1052", /(?:怕|會不會|擔心).{0,16}(?:不(?:太|夠)?孝|怎麼看|被說)|別人怎麼看/, "分清別人實際說過的話和自己的擔心。未知時只問對方曾怎麼說，不替家人判斷。"],
  ["P03-0403", /怕.{0,10}(不聽|反應|不答應)/, "分開無法決定的反應與想表達的部分。"],
  ["P03-1832", /怎麼說.{0,10}才會|怎麼讓.{0,8}答應/, "給一句可以提出的請求，不保證會同意。"],
  ["P04-0710", /說不上來|不知道怎麼回答/, "若允許探索，可回到剛才一句讓他修正，不逼他說出需求。"],
  ["P04-0806", /聊天|餐廳|吃了什麼|聊聊日常/, "跟著生活細節聊。若問能不能聊，直接肯定並給一句家常開場，不預測效果。"],
  ["P05-0816", /我的責任|都是我的錯|怪自己/, "回到原本怎麼約，分清責任和自責。"],
  ["P05-1033", /內疚|虧欠|罪惡感/, "區別承諾、實際影響與內疚。"],
  ["P07-1425", /找不到動力|提不起勁做/, "從本人原先想做的一件小事開始。"],
  ["P07-3309", /知道.{0,12}(做不到|沒時間)|還沒.{0,3}上手|不熟悉/, "方法可行和目前能放心交手有距離。已知還不熟，就問一個可觀察的放心條件，不再問為什麼。"],
  ["V03-1305", /質問|為什麼都不/, "先分清想問原因還是希望對方幫忙。"],
  ["V03-1635", /想知道原因|到底怎麼回事/, "若想了解原因，保留開放問法，不改成請求。"],
  ["V04-0205", /不答應.{0,10}(不愛|否定)|拒絕我.{0,10}不喜歡/, "一次拒絕不能確定關係裡的分量。"],
  ["V04-0927", /不去就是|非得.{0,8}才算|才算孝順/, "從本人已說的事找出二選一之外的可能。"],
  ["V05-0332", /一直盯|反覆確認|不斷確認/, "只在兩面都有證據時，並列這做法的用處和代價。"],
  ["V07-1954", /分工|誰來做|接送|安排.{0,10}(看診|復健)/, "分開做事與負責安排。只用已知人力，別把排序還給對方。"],
];

const family = /父母|爸媽|爸爸|媽媽|長輩/;
const care = /照顧|照護|住院|看診|陪診|復健|就醫/;
const helper = /看護|照顧人員|照護人員|照服員|居服員/;
const time = /時間.{0,4}(不夠|太少)|沒.{0,5}時間|沒.{0,4}喘口氣|沒空/;
const reset = /換個?話題|改聊|換聊|不談這|不聊這|說別的|聊別的/;
const priority = new Set(["medical_boundary","third_party_risk","soft_check","out_of_scope","close"]);
export function cardTurn(text, guide, previous = {}, listening = false) {
  if (priority.has(guide) || reset.test(text)) return { state: {}, guidance: "" };
  if (guide === "unclear_audio") return { state: previous, guidance: "" };
  const s = { ...previous };
  if (family.test(text)) s.family = true;
  if (care.test(text)) s.care = true;
  if (helper.test(text)) {
    if (/沒(?:有|再)?請|不再請|離職|辭退|沒有看護|沒看護|請不到|還在找/.test(text)) s.helper = false;
    else if (/請了|有請|已請|剛來|接手|上手|在幫|有看護|有照服員/.test(text) && !/想請|打算請|如果|假設/.test(text)) s.helper = true;
  }
  if (time.test(text)) s.noTime = true;
  if (/時間夠|有空了|有時間了|時間充裕|不是.{0,3}沒時間/.test(text)) s.noTime = false;
  if (/安排|協調|張羅/.test(text) && care.test(text)) {
    if (/不用我|不再|不必|不是我|看護負責|看護安排/.test(text)) s.coordinates = false;
    else if (/我|自己|還是要|仍要/.test(text)) s.coordinates = true;
  }
  if (/上手|不熟|剛來|剛接手/.test(text) && (helper.test(text) || s.helper)) s.newHelper = /沒.{0,4}上手|不熟|剛來|剛接手/.test(text);
  if (!s.helper) s.newHelper = false;
  const handoff = s.family && s.care && s.helper && s.coordinates;
  const pain = /疼|痛/.test(text) && (s.family || family.test(text));
  const list = /清單|交接表|核對表/.test(text);
  const task = /建議|意見|怎麼做|有什麼辦法|怎麼辦/.test(text);
  const correcting = guide === "repair" || /更正|我沒說|你誤會|我的意思是/.test(text);
  // A self-chosen break is different from a handoff. Keep only a short-lived cue.
  if (s.family && s.care && /自己的時間|留.{0,5}給自己|想.{0,5}休息|喘息空間/.test(text)) s.breakTurns = 10;
  else s.breakTurns = Math.max(0, (s.breakTurns || 0) - 1);
  if (/不想休息|不用休息|不想留|不需要.{0,4}時間|工作會議|改談/.test(text)) s.breakTurns = 0;
  const restPlan = s.breakTurns > 0 && s.noTime && !guide && !listening && !correcting && !pain && !task
    && /(?:先用|先留|就留|那就|就先|先試|為準|定在|決定).{0,10}(?:[一二三四五六七八九十兩百0-9]+分鐘|半小時)|(?:分鐘|半小時).{0,3}(?:為準|就好|可以試試)/.test(text)
    && !/不|太多|太少|還是|但|可是|[?？]|嗎|看診|吃藥|接送|復健|工作|開會|建議|先別|別再/.test(text);
  if (restPlan) s.breakTurns = 0;
  const windowOpen = s.window > 0;
  s.window = Math.max(0,(s.window || 0)-1);
  if (handoff && (list || /先試|試著交|先交給|先讓.{0,6}試/.test(text)) && !/不要|不用|不想|先別/.test(text)) s.window = 2;
  if (pain || listening || correcting || !handoff || /改成|不放心|不想|不要|不用|先別|不行|做不到|還是很煩/.test(text)) s.window = 0;
  const ready = windowOpen && handoff && s.noTime && !listening && !correcting && !guide && !pain && !task && !list
    && /看診|證件|病歷|接送|陪診|復健|掛號/.test(text)
    && /輕鬆|做得到|能做到|可以做到|沒問題|辦得到|比較容易/.test(text)
    && !/不太|不能|不可以|不算|沒辦法|不是|沒有比較|並不|不太|不容易|不輕鬆|不放心|不想|不行|做不到|還是|可是|但是|不過|[?？]|嗎|算了|別再|先別|拒絕/.test(text);
  if (ready) s.window = 0;
  let move = moves.find(([, re]) => re.test(text));
  if (correcting && !listening) move = moves[0];
  else if (listening || guide) move = undefined;
  else if (pain && /不知道|怎麼幫|還是.{0,3}煩/.test(text)) move = ["V04-0927",null,"照顧安排和看著家人痛卻不知道怎麼幫，是兩件事。只承接後者就停，不猜療效、不問治療計畫。"];
  else if (list && handoff) move = ["P07-3309",null,"直接口述交接用的兩項，從已提到的看診、復健或交通選，不新增用藥指示。"];
  else if (handoff && task && !/安慰|陪伴|怎麼說/.test(text)) move = ["V07-1954",null,"已有人協助，安排仍在本人手上。具體提議把一次接送的確認交給現有照顧人員試做，不另找人、不假定有空。"];
  else if (task) move = undefined;
  else if (handoff && s.newHelper && /不放心|上手|不熟/.test(text)) move = ["P07-3309",null,"先接住人還不熟。若可以問，只問看到對方獨立完成哪一步會比較放心，不猜他不肯放手。"];
  else if (handoff && /安排|協調/.test(text)) move = ["V07-1954",null,"點出有人做和仍由本人安排的差別，用陳述句停下，不再問怎麼排。"];
  return { state:s, ready, restPlan, id:move?.[0], guidance:move ? "\n# 此輪接法（服從安全、明確要求及停問限制）\n"+move[2] : "" };
}
