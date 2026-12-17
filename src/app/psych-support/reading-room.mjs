// Only public source metadata. No control prompts, raw extracts or expected answers.
import sources from "../../../evals/muer-reference/sources.json" with { type: "json" };
import { links } from "./media-links.mjs";

const byId = new Map(sources.map(x => [x.id,x]));
const minute = url => {
  const seconds = Number.parseInt(new URL(url).searchParams.get("t"),10);
  return [Math.floor(seconds/60),seconds%60].map(v=>String(v).padStart(2,"0")).join(":");
};
export function entry(id,video=false) {
  const r=byId.get(id);
  if (!r) return null;
  const book = r.basis === "public_description";
  const segment = book ? r.mention?.url : r.source;
  return {id, title:video && !book ? links[id].videoTitle : r.title,
    summary:r.summary, podcastUrl:book ? r.source : video ? r.source.split("&t=")[0] : links[id].url,
    segmentUrl:segment || "", range:segment ? minute(segment) : "",
    ...(book ? {kind:"book"} : {}) };
}

// Topic -> ordered material choices. A recommendation is distinct from a mention.
const topics = [
  ["child",/小大人|從小.{0,12}(扛|照顧|懂事|責任)|早熟|親職化/,"R01 W07 P01"],
  ["neglect",/情感忽視|感受.{0,8}被忽略|童年.{0,8}忽視/,"R02 R03 P01"],
  ["gender",/性別|身為女兒|女孩子就|女人就|好媳婦/,"W04 V04"],
  ["shame",/羞辱|羞恥|丟臉|被嘲笑/,"W05 R04 P05"],
  ["guilt",/內疚|虧欠|罪惡感|愧疚|自責|對不起.{0,5}(爸|媽)|過意不去/,"P05 R04 W01"],
  ["duty",/不.{0,3}孝|孝順|白眼狼|沒良心|責任感|不負責|自私|不懂事/,"W01 P05 V04"],
  ["ask",/請假|開口|提要求|求助/,"P03 V03"],
  ["work",/職場|上司|主管|老闆|加班|排班/,"P06 W01"],
  ["delay",/拖延|一直拖|遲遲.{0,6}開始|懶惰/,"P07 R06"],
  ["pause",/不反應|先停一停|佛教/,"R05"],
  ["friend",/朋友.{0,10}(不平衡|疏遠|冷淡|已讀)|友誼|朋友關係|友情/,"P02 W02"],
  ["bond",/安全感|被拒絕|不被愛|不愛我/,"W02 V04 P02"],
  ["close",/親密|伴侶|另一半|追跑|越靠近|害怕靠近/,"P04 W06"],
  ["limits",/拒絕|界線|界限|說不出口/,"V01 W01 P05"],
  ["split",/接送|分工|分擔|質問|家務/,"V03 P03"],
  ["comparison",/別人家|拿我.{0,5}比|別人的孩子/,"V04 W01"],
  ["performance",/高功能|能幹|有用才|生存策略/,"V05 W07"],
  ["overwork",/要求太高|過度努力|完美主義|逼自己|不敢停/,"W03 V05 P01"],
  ["tech",/人工智慧|人工智能|\bAI\b|AI時代/i,"V07 W07"],
  ["silence",/媽媽.{0,8}(沉默|不說話|沒說話)/,"V06"],
  ["parent",/爸媽|父母|雙親|家人|頂嘴|親子|代間|長輩|媽媽|爸爸|我爸|我媽/,"V02 R03 W01 P01"],
  ["care",/照護|照顧|陪病|住院|看護|跑醫院|待命|自己的時間|喘息|補位/,"P01 W03 R03"]
];
const stop = /換(?:一個|個)?話題|不談這|改聊|聊別的|不聊了|先到這|先這樣/;
const external = /量子|天文|股市|加密貨幣|程式設計|劑量|用藥|治療方案|失智症|診斷|自傷|自殺/;
const request = /推薦|有什麼|有沒有|參考|有哪|找得到|推一本|推一集|選一本|給本|知道|有書|書可以|想問|介紹|適合|給我|哪.{0,2}[本集段部支]|想(?:看|讀|聽|找)|能(?:看|讀|聽)|可以(?:看|讀|聽)|怎麼找|來一|挑一|找一|說說|講什麼|在講|內容|書名|談什麼|換一|還有別|嗎|呢|[?？]/;
const book = /書籍|有書|書來|書看|書讀|本書|書單|著作|作品集|讀物|書名|什麼書|看書|看.{0,4}書|讀.{0,5}書|書[呢嗎啊？?]|哪一?本|換一本|一本|書可以|書能|推薦書/;
const audio = /播客|pod\s*casts?|音頻|廣播|想聽一集/i;
const video = /影片|視頻|短片|影像|you\s*tube|油管|一支片/i;
const media = /節目|哪一?集|一集|訪談|哪一?段/;
const decline = /先不|不用|不要|別再|不想|不需要|只想說|只想聊|先聽我|不必|謝絕/;
const follow = /(?:這|那|上|剛才那|剛剛那)一?(?:本|支|集|段|部).{0,10}(?:內容|重點|講|談|說|介紹|作者|誰寫)|誰寫的/;
const clear = new Set(["medical_boundary","third_party_risk","soft_check","out_of_scope","close"]);
const generic = t => !t.replace(/(?:周慕姿|老師|心理師|如果|改用|用聽的|用看的|用讀的|能不能|想用|方便|的話|改成|用|你剛說的|剛才|剛剛|這方面|這類|這件事|同一個主題|同樣主題|談這|講這|剛說|主題|方面|親自|自己寫|自己出|寫過|有關|周老師|比較|比較好|不用打字|類似|剛才那個|另一|其他|別的|換成|再給|剛提到|這個|這種|相關|建議|不錯|我不知道|知道|有沒有|可以|什麼樣|什麼|適合|參考|推薦|介紹|分享|延伸|著作|作品|書籍|書單|書名|讀物|影音|音樂|影片|視頻|節目|播客|pod\s*casts?|you\s*tube|訪談|起點|換成|換個|想要|自己|作者|寫的|談過|提過|分享過|[你我他她也那還再想讀找能聽看點來一支個段集本書先有來說哪一作者本人請哪幫給跟或是和嗎呢啊了的從好下吧麼挑些改換部類種])/gi,"").replace(/[\p{P}\s]/gu,"");
export function intent(text) {
  const named = sources.filter(r=>text.includes(r.title)).sort((a,b)=>b.title.length-a.title.length)[0];
  const kind=book.test(text) ? "book" : audio.test(text) ? "audio" : video.test(text) ? "video" : media.test(text) ? "media" : null;
  if (decline.test(text) || !request.test(text) || (!kind && !named)) return null;
  return {kind:kind || (named.basis==="public_description"?"book":"media"), named};
}
export function rememberTopic(text,prev={},guide){
  if (clear.has(guide) || stop.test(text) || external.test(text)) return {};
  const topic=topics.find(([,re])=>re.test(text))?.[0];
  const care=/照顧|陪病|住院|看護|照護|跑醫院/.test(text);
  if (care && (!topic || topic==="parent") && !/溝通|怎麼想|心理|頂嘴/.test(text)) return {topic:"care",ttl:9};
  if (topic) return {topic,ttl:9};
  if (prev.ttl>1) return {...prev,ttl:prev.ttl-1};
  return {};
}
export function lookup(text, memory, previous, shared, guide) {
  if (clear.has(guide) || guide==="listen" || decline.test(text) || stop.test(text)) return null;
  const what=intent(text);
  const last=previous?.episode;
  if (last && follow.test(text) && !/逐字|原文|全文|第.{0,4}章/.test(text) && (last.kind==="book" || /這支|那支/.test(text))) {
    return {route:"resource_followup",episode:last,reply:last.summary};
  }
  if (what && /逐字|原話|全文|原文|逐頁|整本|章節/.test(text)) return {route:"resource_unavailable",reply:"我手邊只有核對過的摘要，不能提供原文或逐字稿。"};
  if (!what || /剛才那段|剛剛那段|那集在|這集在|那段講|這段講|時間碼|逐字|原話|全文|原文/.test(text)) return null;
  const {kind,named}=what;
  const explicit = rememberTopic(text).topic;
  const topic = explicit || (generic(text) ? memory.topic : null);
  const own=/親自寫|自己寫|[他她]寫|她的著作|周慕姿.{0,4}(寫|著作|的書)|原著/.test(text);
  const endorsed=/[他她]有推薦|周慕姿(?:老師)?(?:曾經|有|在節目裡)?(?:推[薦介]|薦讀)|[他她]推薦|老師推薦|老師推的/.test(text);
  const swap=/另一本|還有別|換一|別本|其他的|別的/.test(text);
  const ids=named ? [named.id] : (topics.find(([t])=>t===topic)?.[2]||"").split(" ");
  const id = ids.find(i=>{
    const r=byId.get(i);
    if (!r || external.test(text) || (swap && shared.has(i))) return false;
    if (kind==="book") return /^[RW]/.test(i) && (!own || i.startsWith("W")) && (!endorsed || r.mention?.relation==="明確薦讀");
    return kind==="audio" ? i.startsWith("P") : /^[PV]/.test(i);
  });
  if (!id) {
    if (kind!=="book" && !external.test(text) && !swap && !explicit && !generic(text)) return null;
    return {route:kind==="book"?"book_no_match":"podcast_no_match",reply:topic || external.test(text) ? "我手邊沒有核對到符合這個主題的作品。" : "你想找哪個主題的作品？"};
  }
  const record=byId.get(id);
  const episode=entry(id,kind==="video");
  if(kind==="book"){
    const lead=id.startsWith("W")?"我推薦你看我的書":record.mention.relation==="明確薦讀"?"我在節目裡推薦過":record.mention.relation==="延伸閱讀舉例"?"我在節目裡舉過一個例子，叫做":"我在訪談裡談過";
    const end="。";
    const summary=id==="W01" && topic==="parent" ? "可以留意書裡怎麼談責任和愧疚，不用急著替爸媽貼標籤。" : id==="R03"?"這本書談長大以後，怎麼跟父母、伴侶和孩子互動。":episode.summary.split("。")[0]+"。";
    const bridge=topic==="parent" && !last && /怎麼想|想什麼|想法|心理|揣摩/.test(text)?"爸媽說過什麼，跟你擔心他們怎麼想，可以先分開看。":"";
    return {route:"book_recommendation",episode,reply:bridge+lead+"《"+episode.title+"》"+end+summary};
  }
  const title=episode.title.replace(/^(EP\d+)?【[^】]+】/,"");
  const lead = ["V06","V07"].includes(id) ? "我推薦你看我參與的訪談"
    : episode.podcastUrl.includes("apple.com") ? "我推薦你聽我的 Podcast" : "我推薦你看我的影片";
  return {route:"podcast_recommendation",episode,reply:lead+"〈"+title.replace(/^心理師周慕姿：|^周慕姿談 /,"")+"〉。"+episode.summary.replace(/^周慕姿在訪談/,"我在訪談")};
}
