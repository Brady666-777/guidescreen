import http from 'node:http';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {generatePlan,validateRequest} from './provider.mjs';
import {readConfig} from './config.mjs';
import {loadConnectionCode} from './connection-code.mjs';
let port=Number(process.env.GUIDESCREEN_PORT || 4317);
if(!Number.isInteger(port) || port<0 || port>65535)throw new Error('Invalid GUIDESCREEN_PORT.');
// Isolated test services keep temporary codes; the daily service reuses its code.
const token=port===0?randomBytes(24).toString('hex'):await loadConnectionCode();
const extensionId=process.env.GUIDESCREEN_EXTENSION_ID || '';
const config=readConfig();
let inFlight=0;
const server=http.createServer(async(req,res)=>{
  const send=(code,data)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
  if(req.headers.host!==`127.0.0.1:${port}` && req.headers.host!==`localhost:${port}`)return send(403,{error:'Host denied'});
  if(req.method==='GET' && ['/demo','/demo/','/demo.js'].includes(req.url)){
    const isJS=req.url==='/demo.js';
    res.writeHead(200,{'Content-Type':isJS?'text/javascript; charset=utf-8':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'self'; style-src 'unsafe-inline'; script-src 'self'; object-src 'none'"});
    res.end(await readFile(new URL(isJS?'../demo/demo.js':'../demo/index.html',import.meta.url)));return;
  }
  const origin=req.headers.origin;
  if(!/^[a-p]{32}$/.test(extensionId) || origin!==`chrome-extension://${extensionId}`)return send(403,{error:'Set the correct GUIDESCREEN_EXTENSION_ID in .env and restart the service.'});
  res.setHeader('Access-Control-Allow-Origin',origin);
  res.setHeader('Vary','Origin');
  res.setHeader('Access-Control-Allow-Headers','Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
  if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
  if(req.method!=='POST' || req.url!=='/guide')return send(404,{error:'Not found'});
  const provided=Buffer.from(req.headers.authorization || ''),expected=Buffer.from(`Bearer ${token}`);
  if(provided.length!==expected.length || !timingSafeEqual(provided,expected))return send(401,{error:'Invalid connection code. Copy the code shown by the local service into Setup once; it will be remembered.'});
  if(!req.headers['content-type']?.startsWith('application/json'))return send(415,{error:'A JSON request is required.'});
  if(inFlight>=2)return send(429,{error:'Too many requests. Try again shortly.'});
  inFlight++;
  const controller=new AbortController();
  res.on('close',()=>{if(!res.writableEnded)controller.abort();});
  try{
    const chunks=[];let size=0;
    for await(const chunk of req){size+=chunk.length;if(size>6_000_000){send(413,{error:'Page data is too large. Disable screenshots and try again.'});return;}chunks.push(chunk);}
    let input;
    try{input=validateRequest(JSON.parse(Buffer.concat(chunks).toString('utf8')));}
    catch(error){send(400,{error:error.message});return;}
    const plan=await generatePlan(input,config,fetch,controller.signal);
    if(!res.destroyed)send(200,plan);
  }catch(error){if(!res.destroyed)send(502,{error:error.name==='TimeoutError'?'The model request timed out. Try again.':error.message});}
  finally{inFlight--;}
});
server.requestTimeout=70000;
server.listen(port,'127.0.0.1',()=>{
  port=server.address().port;
  console.log(`GuideScreen: http://127.0.0.1:${port}/demo\nConnection code: ${token}\nModel: ${config.model || 'Not configured'}\nExtension ID: ${extensionId || 'Not configured; update .env and restart'}`);
});
