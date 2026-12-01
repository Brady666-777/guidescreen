import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root=fileURLToPath(new URL('../',import.meta.url));
process.chdir(root);
const live=process.argv.includes('--live');
const report={mode:live?'live Gemini + public SFU page':'offline fixture + mock model',startedAt:new Date().toISOString(),checks:[],limitations:['Chrome extension APIs are simulated in the panel harness; native permission prompts and installed-extension lifecycle require separate testing.','Content checks verify a grounded response shape, not every model claim.']};
const output=path.join(root,'test-results',live?'automation-live':'automation-offline');
await mkdir(output,{recursive:true});
let browser,server;
async function check(name,fn){
  const start=Date.now();
  try{const value=await fn();report.checks.push({name,passed:true,ms:Date.now()-start});console.log(`PASS ${name}`);return value;}
  catch(error){report.checks.push({name,passed:false,ms:Date.now()-start,error:String(error.message).slice(0,800)});throw error;}
}
try{
  const require=createRequire(import.meta.url);
  const executable=process.env.GUIDESCREEN_BROWSER;
  await check('regression suite (browser tests enabled)',async()=>{
    const files=(await readdir('tests')).filter(f=>f.endsWith('.test.mjs')).map(f=>`tests/${f}`);
    let log='';
    for(const args of [['--test',...files],[require.resolve('@playwright/test/cli'),'test']]){
      const child=spawn(process.execPath,args,{cwd:root,env:process.env,stdio:['ignore','pipe','pipe']});
      child.stdout.on('data',d=>log+=d);child.stderr.on('data',d=>log+=d);
      const [code]=await once(child,'exit');await writeFile(path.join(output,'regression.txt'),log);
      assert.equal(code,0,'Regression suite failed; see regression.txt');
    }
  });
  browser=await chromium.launch({headless:true,...(executable?{executablePath:executable}:{})});
  const page=await browser.newPage();
  const snapshot=await check('extract main content and related targets',async()=>{
    if(live){
      await page.goto('https://www.lib.sfu.ca/about/reach-us/hours',{waitUntil:'domcontentloaded',timeout:45000});
      if(/BotStopper|拒绝访问|Access Denied/i.test(await page.locator('body').innerText())){
        await page.screenshot({path:path.join(output,'site-blocked.png'),fullPage:true});
        throw Error('SFU blocked this automated browser (BotStopper). Live extraction did not pass; see site-blocked.png.');
      }
      await page.waitForFunction(()=>/Bennett/.test(document.querySelector('main,[role=main]')?.innerText || '') && /\b(?:OPEN|CLOSED)\b/.test(document.body.innerText),{},{timeout:30000});
    }else{
      await page.route('https://fixture.test/**',r=>r.fulfill({contentType:'text/html',body:'<nav>'+Array.from({length:300},()=>'<button>Unrelated menu</button>').join('')+'</nav><main><h1>Library hours (test fixture)</h1><p>Test schedule only. Bennett Library: CLOSED. Hours: 10:00am - 10:00pm.</p><a href="https://fixture.test/bennett">Bennett detailed hours</a><table><tr><th>Library</th><th>Hours</th></tr><tr><td>Fraser</td><td>10:00am - 5:00pm</td></tr></table></main>'}));
      await page.goto('https://fixture.test/');
    }
    await page.evaluate(()=>{globalThis.chrome={runtime:{id:'test',onMessage:{addListener:fn=>globalThis.listener=fn}}};});
    await page.addScriptTag({path:path.join(root,'extension/content.js')});
    const reply=await page.evaluate(()=>new Promise(resolve=>listener({scope:'guidescreen',kind:'snapshot'},{id:'test'},resolve)));
    assert.equal(reply.ok,true);const s=reply.result;
    assert.match(s.pageContent.text,/Bennett/);assert.match(s.pageContent.text,/\b(?:OPEN|CLOSED)\b/);
    assert.ok(s.elements.some(e=>/Bennett/.test(e.name)));
    assert.ok(!s.pageContent.text.includes('Unrelated menu'));
    return s;
  });
  let endpoint,token,plan;
  const extensionId='a'.repeat(32);
  if(live){
    await check('start isolated local API server',async()=>{
      server=spawn(process.execPath,['--env-file=.env','server/index.mjs'],{cwd:root,env:{...process.env,GUIDESCREEN_PORT:'0',GUIDESCREEN_EXTENSION_ID:extensionId},stdio:['ignore','pipe','pipe']});
      await new Promise((resolve,reject)=>{
        let buffer='';const timer=setTimeout(()=>reject(Error('Local API startup timed out')),15000);
        const fail=()=>{clearTimeout(timer);reject(Error('Local API could not start. Check .env and configuration.'));};
        server.once('error',fail);server.once('exit',fail);
        server.stderr.on('data',()=>{});
        server.stdout.on('data',chunk=>{
          buffer+=chunk;const port=buffer.match(/http:\/\/127\.0\.0\.1:(\d+)\/demo/),key=buffer.match(/Connection code: ([a-f0-9]{48})/);
          if(port && key){endpoint=`http://127.0.0.1:${port[1]}/guide`;token=key[1];buffer='';clearTimeout(timer);resolve();}
        });
      });
    });
    await check('reject unauthenticated model requests',async()=>{
      const r=await fetch(endpoint,{method:'POST',headers:{Origin:`chrome-extension://${extensionId}`,'Content-Type':'application/json'},body:'{}'});assert.equal(r.status,401);
    });
  }
  const panel=await browser.newPage({viewport:{width:460,height:1000}});
  await panel.route('https://panel.test/**',async route=>{
    const name=new URL(route.request().url()).pathname.slice(1)||'panel.html';
    if(!['panel.html','panel.js','panel.css','core.js','page-access.js','search.js','speech.js','capture.js','focus.js','focus-speech.js','task-layout.js','shortcuts.js','email-task.js'].includes(name))return route.fulfill({status:404,body:''});
    await route.fulfill({contentType:name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html',body:await readFile(path.join(root,'extension',name))});
  });
  await panel.addInitScript(({snapshot})=>{
    globalThis.actions=0;globalThis.captureAttempts=0;globalThis.savedSettings={};
    chrome={storage:{local:{get:async()=>({mode:'api',screenshot:true}),set:async values=>Object.assign(savedSettings,values)},session:{get:async()=>({token:'test-session'}),set:async()=>{}}},permissions:{contains:async()=>true},scripting:{executeScript:async()=>{}},tabs:{captureVisibleTab:async()=>{captureAttempts++;throw Error("Either the '<all_urls>' or 'activeTab' permission is required.");},query:async()=>[{id:1,windowId:1,url:snapshot.url}],onActivated:{addListener:()=>{}},onUpdated:{addListener:()=>{}},sendMessage:async(id,request)=>{if(request.kind==='act')globalThis.actions++;return {ok:true,result:request.kind==='snapshot'?snapshot:{}};}}};
  },{snapshot});
  let requests=0,apiError;
  await panel.route('http://127.0.0.1:4317/guide',async route=>{
    requests++;
    try{
      const input=route.request().postDataJSON();assert.equal(input.snapshot.pageContent.text,snapshot.pageContent.text);
      assert.equal(input.goal,'Summarize this page and suggest useful next steps.');
      assert.equal(input.screenshot,undefined,'Denied capture must not attach an image');
      if(live){
        const r=await fetch(endpoint,{method:'POST',headers:{Origin:`chrome-extension://${extensionId}`,'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify(input),signal:AbortSignal.timeout(60000)});
        plan=await r.json();assert.equal(r.status,200,plan.error || 'API failed');
      }else{
        plan={summary:'The test page shows Bennett CLOSED, with hours of 10:00am - 10:00pm. Fraser hours are 10:00am - 5:00pm.',options:[{targetId:snapshot.elements.find(e=>e.href?.includes('/bennett')).id,label:'View detailed Bennett hours',reason:'Check the full schedule for this library.'}]};
      }
      await route.fulfill({contentType:'application/json',body:JSON.stringify(plan)});
    }catch(error){apiError=error;await route.fulfill({status:502,contentType:'application/json',body:JSON.stringify({error:'Automation API check failed; see report.'})});}
  });
  await check(live?'Gemini summary reaches panel through local API':'panel renders content summary and suggestions',async()=>{
    await panel.goto('https://panel.test/panel.html');
    assert.equal(await panel.locator('#goal').inputValue(),'');
    await panel.locator('#analyze').click();
    await panel.waitForFunction(()=>!document.getElementById('analyze').disabled,{},{timeout:70000});
    if(apiError)throw apiError;
    assert.equal(requests,1);assert.ok(plan?.summary);assert.match(plan.summary,/Bennett|本拿比|Burnaby/i);
    assert.match(plan.summary,/\d{1,2}[:：]\d{2}|闭馆|关闭|CLOSED|开放/i);
    assert.equal(await panel.locator('#overview').textContent(),plan.summary);
    assert.match(await panel.locator('#status').textContent(),/Suggestions are ready/);
    assert.equal(await panel.locator('#screenshot').isChecked(),false);
    assert.ok(plan.options.length>0,'No follow-up suggestion returned for this fixture/page');
    for(const option of plan.options)assert.ok(snapshot.elements.some(e=>e.id===option.targetId));
    await panel.locator('#choices button').first().click();
    assert.equal(await panel.locator('#proposal').isVisible(),true);
    assert.equal(await panel.evaluate(()=>actions),0,'Choosing a suggestion must not click the webpage');
    await panel.screenshot({path:path.join(output,'panel.png'),fullPage:true});
    report.summary=plan.summary;report.suggestions=plan.options;
    report.source={url:snapshot.url,capturedAt:snapshot.pageContent.capturedAt,characters:snapshot.pageContent.text.length};
    assert.equal(await panel.evaluate(()=>savedSettings.screenshot),false);
    if(!live){
      await panel.locator('#analyze').click();
      await panel.waitForFunction(()=>!document.getElementById('analyze').disabled);
      assert.equal(requests,2);
      assert.equal(await panel.evaluate(()=>captureAttempts),1,'Later analyses must not retry denied screenshots');
      assert.match(await panel.locator('#status').textContent(),/Suggestions are ready/);
    }
  });
  report.passed=true;
}catch(error){report.passed=false;report.error=String(error.message).slice(0,800);console.error(`FAIL ${report.error}`);process.exitCode=1;}
finally{
  await browser?.close();
  if(server && server.exitCode===null){const closed=once(server,'exit');server.kill();await closed;}
  await writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2));
  console.log(`Report: ${path.join(output,'report.json')}`);
}
