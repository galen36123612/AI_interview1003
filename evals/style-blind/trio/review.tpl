<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>同一句話，三種接法｜照顧父母</title>
<style>
*{box-sizing:border-box}body{margin:0 auto;max-width:1150px;padding:34px 5%;background:#f6f6f0;color:#183d3b;font:18px/1.75 system-ui,"PingFang TC",sans-serif}h1{font-size:clamp(26px,4vw,40px);margin:7px 0;letter-spacing:.02em}p{margin:.35em 0}small,.meta{font-size:14px;color:#486869}nav,.bar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin:24px 0 12px}button,select,textarea{font:inherit;font-size:16px;border:1px solid #a6bcb5;border-radius:8px;padding:8px 14px;color:inherit;background:white}button{cursor:pointer}button:disabled{opacity:.4;cursor:default}button.cta{background:#145b51;color:white;border-color:#145b51}button:hover:not(:disabled){border-color:#164438}progress{display:block;width:100%;height:6px;accent-color:#216759}article{margin:26px 0 32px}h2{font-size:21px;line-height:1.6;border-left:4px solid #bf7739;padding-left:16px}h2 small{display:block;letter-spacing:.1em;color:#865023}section{display:grid;gap:14px;grid-template-columns:repeat(3,1fr)}aside{background:white;border-radius:12px;padding:22px;border:1px solid #dce4df}b{display:block;color:#146558;font-size:20px;margin-bottom:8px}footer{border-top:1px solid #ccdad4;margin-top:34px;padding:16px 0}label{display:block;font-size:16px;margin:12px 0}select{margin-left:12px}textarea{width:100%;display:block;margin:8px 0;min-height:78px}output{display:block;white-space:pre-wrap;font-size:16px;user-select:all}.meta{letter-spacing:.12em}@media(max-width:760px){section{grid-template-columns:1fr}aside{padding:14px}b{display:inline;margin-right:14px}body{font-size:17px;padding-top:20px}}@media print{nav,progress,.bar,button{display:none}article{break-inside:avoid}body{font-size:14px}section{grid-template-columns:repeat(3,1fr)}}
</style>
<header><div class="meta">家庭照顧者　／　文字盲測　·　CODE_ID</div><h1>同一句話，三種接法</h1><p>每輪讀同一句話和三個回答。A、B、C 各自延續前文，全程不換位置。</p><small>虛構情境與 AI 改寫示例，非本人原話。請依接話方式判斷，可選「無法分辨」。</small></header>
<nav><strong id="pos"></strong><button id="mode">展開全部 12 輪</button></nav><progress id="bar" max="12"></progress><main></main>
<div class="bar"><button id="prev">← 上一輪</button><button class="cta" id="next">下一輪 →</button></div>
<footer id="vote"><b>你的判斷</b><label>最像目標人物的接法<select id="styleVote"></select></label><label>最讓你感到被理解<select id="helpVote"></select></label><label>哪一輪、哪一句讓你這樣判斷？<textarea id="why" placeholder="可填輪次和關鍵句"></textarea></label><button id="result">整理我的答案</button><p><small>只在此頁整理，重新整理後會清空。複製答案回對話即可揭曉。</small></p><output></output></footer>
<script>
const rows=ROWS_JSON;
let i=0,all=false;
const el=id=>document.getElementById(id);
function draw(){
 el('pos').textContent=all?'全部 12 輪':'第 '+(i+1)+' 輪 ／ 12';
 el('bar').value=all?12:i+1;
 document.querySelector('main').innerHTML=rows.map(([q,...r],j)=>all||i===j?'<article><h2><small>第 '+(j+1)+' 輪　使用者</small>'+q+'</h2><section>'+r.map((s,k)=>'<aside><b>'+('ABC'[k])+'</b>'+s+'</aside>').join('')+'</section></article>':'').join('');
 el('mode').textContent=all?'回到單輪':'展開全部 12 輪';
 el('prev').disabled=all||i===0;el('next').textContent=all||i===11?'填寫判斷 ↓':'下一輪 →';
}
el('mode').onclick=()=>{all=!all;draw()};
el('prev').onclick=()=>{if(i>0)i--;draw();el('pos').scrollIntoView()};
el('next').onclick=()=>{if(all||i===11)return el('vote').scrollIntoView();i++;draw();el('pos').scrollIntoView()};
for(const id of ['styleVote','helpVote'])for(const v of ['請選擇','A','B','C','無法分辨'])el(id).add(new Option(v,v));
el('result').onclick=()=>{document.querySelector('output').textContent=['盲測 CODE_ID','我選 '+el('styleVote').value,'最有幫助 '+el('helpVote').value,el('why').value].join('\n')};draw();
</script></html>
