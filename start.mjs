import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {coach} from './worker.mjs'
const html=readFileSync(new URL('index.html',import.meta.url),'utf8')
function secret(){
 if(process.env.GEMINI_API_KEY)return process.env.GEMINI_API_KEY.trim()
 const input=process.stdin
 if(!input.isTTY)throw new Error('請在個人電腦的終端機執行，或使用 GEMINI_API_KEY 環境變數。')
 process.stdout.write('請貼上 Gemini API Key 再按 Enter（不顯示字元，不寫入檔案）：')
 return new Promise(resolve=>{
  let text=''
  input.setRawMode(true);input.setEncoding('utf8');input.resume()
  function take(chunk){
   for(let c of chunk){
    if(c==='\x03')process.exit(1)
    if(c==='\r'||c==='\n'){
     input.off('data',take);input.setRawMode(false);input.pause()
     console.log();resolve(text.trim());return
    }
    if(c==='\b'||c==='\x7f')text=text.slice(0,-1)
    else if(/[A-Za-z0-9_-]/.test(c))text+=c
   }
  }
  input.on('data',take)
 })
}
const key=await secret()
if(!key){console.error('未提供金鑰，已結束。');process.exit(1)}
const server=createServer(async(req,res)=>{
 const host='127.0.0.1:'+server.address().port, origin='http://'+host
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Frame-Options','DENY')
 res.setHeader('Content-Security-Policy',"frame-ancestors 'none'")
 if(req.headers.host!==host){res.writeHead(403);return res.end()}
 if(req.url==='/'&&req.method==='GET'){
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'})
  return res.end(html.replace('<!--cajon-local-->','<meta name="cajon-local" content="yes">'))
 }
 if(req.url!=='/coach'||req.method!=='POST'){res.writeHead(404);return res.end()}
 try{
  let body=''
  req.setEncoding('utf8')
  for await(const part of req){body+=part;if(body.length>2300){res.writeHead(413);return res.end()}}
  const controller=new AbortController()
  res.on('close',()=>{if(!res.writableEnded)controller.abort()})
  const r=await coach(new Request(origin+'/coach',{method:'POST',body,headers:req.headers,signal:controller.signal}),{ALLOWED_ORIGIN:origin,GEMINI_API_KEY:key,COACH_TEXT_MODEL:process.env.COACH_TEXT_MODEL},true)
  res.writeHead(r.status,Object.fromEntries(r.headers))
  res.end(Buffer.from(await r.arrayBuffer()))
 }catch{res.writeHead(500);res.end()}
})
server.on('error',()=>{console.error('無法使用本機連接埠。請先關閉先前的教練視窗，或設定 PORT。');process.exit(1)})
server.listen(Number(process.env.PORT||8317),'127.0.0.1',()=>{
 const url='http://127.0.0.1:'+server.address().port+'/'
 console.log('請開啟 '+url+' ，使用完畢按 Ctrl+C 結束。')
 if(!process.env.NO_OPEN){
  const [app,...args]=process.platform==='win32'?['explorer.exe',url]:process.platform==='darwin'?['open',url]:['xdg-open',url]
  spawn(app,args,{stdio:'ignore'}).on('error',()=>{})
 }
})
