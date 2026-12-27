// Shared by the local launcher and the optional Cloudflare Worker.
const endpoint='https://generativelanguage.googleapis.com/v1beta/interactions'
const voices={
 qing:['Sulafat','親切、溫暖、有耐心。聲音帶微笑，給學生思考的空間。'],
 jie:['Charon','沉穩、清晰，像資深打擊樂老師。用自然重音提示動作。'],
 an:['Zephyr','明亮、活潑、有朝氣。鼓勵學生，但不要大喊或播報。']
}
const tones=['自然交談，輕鬆帶領。','語調溫柔，放慢轉折，動作前稍停。','節奏明快，充滿活力與鼓勵。']
const models=['gemini-3.8-flash-tts','gemini-3.8-flash-lite-tts']
const tonesAllowed=new Set(['B','S','T','G','M',''])
function error(status,reason){throw Object.assign(new Error(reason),{status})}
async function call(env,data,type,request,local){
 if(!local){
  if(!env.COACH_LIMIT)error(503,'limit_config')
  const permitted=await env.COACH_LIMIT.limit({key:'cajon-teachers'})
  if(!permitted.success)error(429,'limit')
 }
 const headers={'Content-Type':'application/json','x-goog-api-key':env.GEMINI_API_KEY}
 if(type==='text')headers['Api-Revision']='2026-05-20'
 const res=await fetch(endpoint,{method:'POST',headers,body:JSON.stringify({...data,store:false}),signal:request.signal,redirect:'error'})
 if(!res.ok)error(502,'google_'+res.status)
 const obj=await res.json()
 const parts=(obj.steps||[]).filter(s=>s.type==='model_output').flatMap(s=>s.content||[])
 const block=parts.filter(c=>c.type===type).at(-1)
 if(!block)error(502,'empty_'+type)
 return block
}
function safeStats(d){
 const s={}
 for(const field of ['percent','bpm','early','late','miss','wrong','extra','worst']){
  if(!Number.isInteger(d?.[field])||d[field]<0||d[field]>(field==='percent'?100:100000))error(400,'stats')
  s[field]=d[field]
 }
 if(!tonesAllowed.has(d.tone)||typeof d.failed!=='boolean')error(400,'stats')
 return {...s,tone:d.tone,failed:d.failed}
}
export async function coach(request,env,local=false){
 const origin=request.headers.get('origin')
 if(!env.ALLOWED_ORIGIN||origin!==env.ALLOWED_ORIGIN)return new Response('Forbidden',{status:403})
 const headers={'Access-Control-Allow-Origin':origin,'Vary':'Origin','Access-Control-Allow-Headers':'Authorization, Content-Type, X-Cajon','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'}
 const reply=(obj,status=200)=>Response.json(obj,{headers,status})
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers})
 try{
  if(request.method!=='POST'||request.headers.get('x-cajon')!=='1'||!request.headers.get('content-type')?.startsWith('application/json'))error(400,'request')
  if(!env.GEMINI_API_KEY)error(503,'key')
  if(!local){
   if(!env.COACH_TOKEN||env.COACH_TOKEN.length<24||env.COACH_TOKEN===env.GEMINI_API_KEY)error(503,'token_config')
   if(request.headers.get('authorization')!=='Bearer '+env.COACH_TOKEN)error(401,'token')
  }
  if(Number(request.headers.get('content-length')||0)>4096)error(413,'size')
  const body=await request.text()
  if(body.length>2300)error(413,'size')
  const q=JSON.parse(body)
  if(q.kind==='ping')return reply({ok:true,version:1})
  if(!Object.hasOwn(voices,q.teacher)||!Number.isInteger(q.style)||!tones[q.style]||!Number.isInteger(q.model)||!models[q.model])error(400,'settings')
  let phrase=q.text
  if(q.kind==='review'){
   const stats=safeStats(q.stats)
   const prompt='你是台灣木箱鼓老師。依據以下匿名統計，用台灣繁體中文口語回覆一位學員。只寫可直接朗讀的一到兩句話，六十個中文字以內。給出最重要的一個觀察和一個可操作的練習建議。不要打招呼、不要標題、數字、符號或拼音。不要臆測錄音、力道或身體動作。統計中 early 是偏早、late 偏晚、miss 漏拍、wrong 音色不符、extra 多敲、worst 是問題小節編號，零表示沒有。B 低音、S 高音、T 中音、G 輕拍、M 悶音。若沒有問題給一個進階方向。'+JSON.stringify(stats)
   const part=await call(env,{model:env.COACH_TEXT_MODEL||'gemini-helium',input:prompt,generation_config:{max_output_tokens:500}},'text',request,local)
   const advice=part.text?.trim()
   if(!advice||advice.length>140||/[<>\[\]]/.test(advice))error(502,'empty_text')
   phrase=(stats.failed?'先放鬆一下。':'這次的準確率是百分之'+stats.percent+'。')+advice
  }else if(q.kind!=='speech')error(400,'kind')
  if(typeof phrase!=='string'||!phrase.trim()||phrase.length>240||/[<>\[\]]/.test(phrase))error(400,'text')
  const [voice,profile]=voices[q.teacher]
  const style='使用自然的台灣華語，在安靜的教室裡，一對一教木箱鼓初學者。'+profile+tones[q.style]+'按文字原句朗讀，標點處自然換氣，不要念出指令，不要伴奏、鼓聲或其他聲音。'
  const block=await call(env,{model:models[q.model],input:[{type:'user_input',content:[{type:'text',text:phrase,annotations:[{type:'speech_metadata',style}]}]}],response_format:{type:'audio'},generation_config:{speech_config:[{voice}]}},'audio',request,local)
  if(!block.data?.startsWith('UklGR')||block.data.length>8500000)error(502,'empty_audio')
  return reply({text:phrase,audio:block.data})
 }catch(e){return reply({error:e.status?e.message:'network'},e.status||502)}
}
export default {fetch(request,env){return coach(request,env)}}
