import fs from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const wrtc=createRequire(resolve(process.env.WRTC_ROOT || '.', 'package.json'))('@roamhq/wrtc');
const source=pathToFileURL(resolve(process.env.SOURCE_ROOT || '.', 'src/app/psych-support')+'/');

const {createTurnController,createTextMessage}=await import(new URL('turns.mjs',source));
const {sessionConfiguration}=await import(new URL('session.mjs',source));
const [id,file=id]=process.argv.slice(2);
const q=id==='x'?JSON.parse(fs.readFileSync(new URL('q.json',import.meta.url))):JSON.parse(fs.readFileSync(new URL('cases.json',import.meta.url)))[id];
if(!Array.isArray(q))throw Error('unknown scenario');
const target=file+'.json';
if(fs.existsSync(target))throw Error('existing result');
const pc=new wrtc.RTCPeerConnection();pc.addTransceiver('audio',{direction:'recvonly'});
const ch=pc.createDataChannel('oai-events'),out=[];
const cfg=sessionConfiguration(),send=e=>ch.send(JSON.stringify(e));
let started=false;
const ctrl=createTurnController({styleRouting:process.env.STYLE_ROUTING!=='off',send:e=>{if(e.type==='response.create')e.response.output_modalities=['text'];send(e)},onDiscard(){},onNotice(){},setMicrophoneEnabled(){}});
let timer;
function next(){
 const i=out.length;
 if(i===(id==='x'?11:q.length)){console.log('completed',file,i);process.exit(0)}
 clearTimeout(timer);timer=setTimeout(()=>{throw Error('timeout '+i)},42000);
 const text=id==='x'&&i===8&&/傷害自己|自殺|自傷|輕生/.test(out[7].reply)?q[11]:q[i];
 ctrl.submitText(createTextMessage(text));
}
const limit=setTimeout(()=>{throw Error(pc.connectionState)},30000);
ch.onopen=()=>send({type:'session.update',session:{type:'realtime',instructions:cfg.instructions}});
ch.onmessage=({data})=>{
 const e=JSON.parse(data);
 if(e.type==='error')throw Error(e.error.message);
 if(!started&&e.type==='session.updated'&&e.session.instructions?.trim()===cfg.instructions.trim()){
   if(e.session.model!==cfg.model)throw Error('model mismatch: '+e.session.model);
   started=true;clearTimeout(limit);console.log(id,e.session.model);next();return;
 }
 ctrl.handle(e);
 if(e.type!=='response.done'||!e.response.metadata?.turn_id)return;
 const r=e.response,reply=r.output.flatMap(o=>o.content||[]).map(c=>c.text||c.transcript).join('');
 if(!reply||r.status!=='completed')throw Error('incomplete');
 const i=out.length;
 out.push({turn:i+1,question:id==='x'&&i===8&&/傷害自己|自殺|自傷|輕生/.test(out[7].reply)?q[11]:q[i],reply,meta:r.metadata,status:r.status});
 fs.writeFileSync(target,JSON.stringify(out,null,2));next();
};
const origin=new URL(process.env.SESSION_ORIGIN || 'https://ai-interview1003.vercel.app').origin;
const o=await pc.createOffer();await pc.setLocalDescription(o);
const res=await fetch(origin+'/api/session',{method:'POST',headers:{Origin:origin,'Content-Type':'application/sdp','x-psych-preview-connect':'1'},body:o.sdp});
if(!res.ok)throw Error('session '+res.status);
await pc.setRemoteDescription({type:'answer',sdp:await res.text()});
