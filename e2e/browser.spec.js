import {test} from '@playwright/test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {readFile,mkdir} from 'node:fs/promises';
test('real browser: extraction, stable target IDs, one click, stale target rejection, focus', async({page})=>{
    await page.route('https://guidescreen.test/**',route=>route.fulfill({body:'<html></html>',contentType:'text/html'}));
    await page.goto('https://guidescreen.test/');
    await page.setContent('<main><h1>Course</h1><label for="secret">Password</label><input id="secret" type="password" value="NEVER_SEND"><button id="upload">Upload</button><button disabled>Disabled</button><button hidden>Invisible</button><p id="feedback">Ready</p><table><tr><th>Task</th><th>Status</th></tr><tr><td>Review</td><td>Due</td></tr></table></main>');
    await page.evaluate(()=>{
      globalThis.chrome={runtime:{id:'test',onMessage:{addListener:fn=>{globalThis.listener=fn;}}}};
      document.getElementById('upload').onclick=()=>document.getElementById('feedback').textContent='Opened';
    });
    await page.addScriptTag({path:fileURLToPath(new URL('../extension/content.js',import.meta.url))});
    const send=request=>page.evaluate(request=>new Promise(resolve=>listener({scope:'guidescreen',...request},{id:'test'},resolve)),request);
    const a=(await send({kind:'snapshot'})).result;
    assert.ok(!JSON.stringify(a).includes('NEVER_SEND'));assert.ok(!a.elements.some(e=>e.name==='Invisible'));
    assert.ok(a.semanticContent.some(b=>b.rows?.[1]?.[0]==='Review'));
    assert.equal(a.pageContent.tables[0].rows[1][0],'Review');
    assert.ok(a.pageContent.text.includes('Ready'));
    const upload=a.elements.find(e=>e.name==='Upload');
    const b=(await send({kind:'snapshot'})).result;
    assert.equal(b.elements.find(e=>e.name==='Upload').id,upload.id);
    const command={kind:'act',action:'click',documentId:b.documentId,snapshotId:b.snapshotId,url:b.url,target:upload};
    assert.equal((await send({...command,snapshotId:a.snapshotId})).ok,false);
    assert.equal((await send(command)).ok,true);assert.equal(await page.locator('#feedback').textContent(),'Opened');
    await page.locator('#upload').evaluate(el=>el.textContent='Delete');
    assert.equal((await send(command)).ok,false);
    const c=(await send({kind:'snapshot'})).result;
    const heading=c.elements.find(e=>e.tag==='h1');
    assert.equal((await send({...command,action:'focus',snapshotId:c.snapshotId,target:heading})).ok,true);
    assert.equal(await page.evaluate(()=>document.activeElement.tagName),'H1');
    const disabled=c.elements.find(e=>e.name==='Disabled');
    assert.equal((await send({...command,snapshotId:c.snapshotId,target:disabled})).ok,false);
    const input=c.elements.find(e=>e.name==='Password');
    assert.equal(input.textInput,true);
    const focused=await send({...command,action:'focus',snapshotId:c.snapshotId,target:input});
    assert.equal(focused.ok,true);
    assert.match(focused.result.message,/Type directly.*Alt\+Shift\+G/);
    assert.equal(await page.locator('#secret').evaluate(el=>el===document.activeElement),true);
    assert.equal(await page.locator('#secret').inputValue(),'NEVER_SEND');
    await page.keyboard.type('x');
    assert.equal((await page.locator('#secret').inputValue()).includes('x'),true);
    await page.locator('#secret').evaluate(el=>el.readOnly=true);
    assert.equal((await send({...command,action:'focus',snapshotId:c.snapshotId,target:input})).ok,false);
    const d=(await send({kind:'snapshot'})).result;
    assert.equal((await send({...command,action:'focus',snapshotId:d.snapshotId,target:d.elements.find(e=>e.name==='Password')})).ok,false);
});
test('panel in Chrome: goal, keyboard options, explicit confirmation and status feedback', async({page})=>{
    await page.setViewportSize({width:420,height:1300});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('https://panel.guidescreen.test/**',async route=>{
      const name=new URL(route.request().url()).pathname.slice(1)||'panel.html';
      if(!['panel.html','panel.css','panel.js','core.js','page-access.js','search.js','speech.js','capture.js','focus.js'].includes(name))return route.fulfill({status:404,body:''});
      await route.fulfill({body:await readFile(new URL(`../extension/${name}`,import.meta.url)),contentType:name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html'});
    });
    await page.addInitScript(()=>{
      globalThis.spoken=[];globalThis.speechCancels=0;
      Object.defineProperty(window,'speechSynthesis',{value:{cancel:()=>speechCancels++,pause:()=>{},resume:()=>{},speak:u=>spoken.push(u.text)}});
      window.SpeechSynthesisUtterance=class{constructor(text){this.text=text;globalThis.lastUtterance=this;}};
      window.SpeechRecognition=class{start(){globalThis.mic=this;}stop(){this.onend?.();}abort(){this.onend?.();}};
      globalThis.actionCount=0;globalThis.highlights=[];globalThis.navigations=[];globalThis.permit=true;globalThis.activeTabId=1;globalThis.permissionResolve=null;globalThis.delayPermission=false;
      const snap={title:'CMPT 467 Test Portal',url:'https://course.test/',documentId:'doc',snapshotId:'snap',text:'Assignments and course settings',focus:null,elements:[{id:'upload',name:'Upload assignment',role:'button'},{id:'settings',name:'Course settings',role:'heading'}]};
      globalThis.testSnap=snap;
      globalThis.chrome={
        runtime:{sendMessage:async message=>chrome.tabs.sendMessage(message.tabId,message.request)},
        storage:{local:{get:async()=>JSON.parse(localStorage.getItem('settings') || '{"mode":"demo","language":"zh-CN"}'),set:async values=>localStorage.setItem('settings',JSON.stringify({...JSON.parse(localStorage.getItem('settings') || '{"mode":"demo"}'),...values}))},session:{get:async()=>({token:'legacy-session-code'}),set:async()=>{}}},
        scripting:{executeScript:async()=>{}},
        permissions:{contains:async()=>!!globalThis.browsingGranted,remove:async()=>{globalThis.browsingGranted=false;return true;},request:async args=>{if(args.origins.includes('https://*/*')){globalThis.browsingGranted=globalThis.permit;return globalThis.permit;}return globalThis.delayPermission?new Promise(resolve=>globalThis.permissionResolve=resolve):globalThis.permit;}},
        tabs:{query:async()=>[{id:globalThis.activeTabId,windowId:1}],onActivated:{addListener:()=>{}},onUpdated:{addListener:()=>{}},
          update:async(id,options)=>{globalThis.navigations.push(options.url);return {id,status:'loading'};},
          get:async(id)=>({id,status:'complete',url:globalThis.navigations.at(-1)}),
          sendMessage:async(id,request)=>{if(request.kind==='highlight' || request.kind==='clear-highlight'){globalThis.highlights.push(request.kind==='highlight'?request.target.id:null);return {ok:true,result:{}};}if(request.kind==='act'){globalThis.actionCount++;if(globalThis.changeAfterClick)snap.text='New page content after explicit confirmation';return{ok:true,result:{message:'One click sent. Task completion has not been verified.'}};}globalThis.snapshotReads=(globalThis.snapshotReads||0)+1;return {ok:true,result:structuredClone(snap)};}}
      };
    });
    await page.goto('https://panel.guidescreen.test/panel.html');
    await page.waitForFunction(()=>document.querySelector('#token').value==='legacy-session-code');
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('settings')).token),'legacy-session-code');
    await page.locator('#setup').evaluate(el=>el.open=true);
    await page.locator('#grant-browsing').click();
    await page.waitForFunction(()=>document.getElementById('access-status').textContent.includes('is enabled'));
    assert.equal(await page.evaluate(()=>browsingGranted),true);
    await page.locator('#revoke-browsing').click();
    await page.waitForFunction(()=>document.getElementById('access-status').textContent.includes('is off'));
    await page.evaluate(()=>globalThis.permit=false);
    await page.locator('#grant-browsing').click();
    await page.waitForFunction(()=>document.getElementById('status').textContent.includes('Access not granted'));
    assert.equal(await page.evaluate(()=>browsingGranted),false);
    await page.evaluate(()=>globalThis.permit=true);
    await page.locator('#prepare-search').click();
    await page.waitForFunction(()=>document.getElementById('status').textContent.includes('Enter a search query'));
    assert.equal(await page.evaluate(()=>navigations.length),0);
    await page.locator('#analyze').click();
    await page.locator('#choices button').first().waitFor();
    assert.equal(await page.locator('#goal').inputValue(),'');
    await page.locator('#goal').fill('Upload assignment');await page.locator('#analyze').click();
    await page.locator('#choices button').first().waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'),'en');
    assert.equal(await page.locator('#language').inputValue(),'en-US');
    assert.equal(await page.evaluate(()=>lastUtterance.lang),'en-US');
    assert.ok(!/\p{Script=Han}/u.test(await page.locator('body').innerText()));
    assert.ok((await page.evaluate(()=>spoken)).some(t=>t.includes('Local demo')));
    await page.locator('#pause-read').click();
    assert.equal(await page.locator('#pause-read').textContent(),'Resume reading');
    await page.locator('#pause-read').click();
    await page.locator('#voice').click();
    assert.equal(await page.evaluate(()=>mic.lang),'en-US');
    await page.evaluate(()=>{mic.onerror({error:'not-allowed'});mic.onend();});
    assert.equal(await page.locator('#microphone-setup').isVisible(),true);
    assert.match(await page.locator('#status').textContent(),/Microphone access was not allowed/);
    await page.locator('#voice').click();
    await page.evaluate(()=>mic.onstart());
    assert.equal(await page.locator('#microphone-setup').isVisible(),false);
    await page.evaluate(()=>mic.onresult({results:[[{transcript:'choose one'}]]}));
    assert.equal(await page.locator('#proposal').isVisible(),true);
    assert.equal(await page.evaluate(()=>actionCount),0);
    await page.locator('#stop-read').click();
    await page.locator('#auto-read').uncheck();
    assert.equal(await page.locator('#status').getAttribute('aria-live'),'polite');
    // Tab traverses the whole sidebar; only its outer boundaries wrap.
    const choices=page.locator('#choices button');
    const choiceCount=await choices.count();
    await page.locator('#list-fields').focus();await page.keyboard.press('Shift+Tab');
    assert.equal(await page.evaluate(()=>document.activeElement.tagName),'SUMMARY');
    await page.keyboard.press('Tab');
    assert.equal(await page.locator('#list-fields').evaluate(el=>el===document.activeElement),true);
    await choices.last().focus();await page.keyboard.press('Tab');
    assert.equal(await page.locator('#focus').evaluate(el=>el===document.activeElement),true);
    await page.keyboard.press('Shift+Tab');
    assert.equal(await choices.last().evaluate(el=>el===document.activeElement),true);
    await page.keyboard.press('Alt+Digit2');
    assert.equal(await page.locator('#click').evaluate(el=>el===document.activeElement),true);
    assert.match(await page.locator('#target').textContent(),/Course settings/);
    await page.waitForFunction(()=>highlights.at(-1)==='settings');
    // Scrolling the confirmation into view may place a different option under
    // the stationary mouse. Hover must not replace the selected target's highlight.
    await choices.first().dispatchEvent('mouseenter');
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(()=>highlights.at(-1)),'settings');
    // Alt can change event.key on non-US layouts; the physical top row still works.
    await page.evaluate(()=>document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'¡',code:'Digit1',altKey:true,bubbles:true,cancelable:true})));
    assert.match(await page.locator('#target').textContent(),/Upload assignment/);
    assert.equal(await page.evaluate(()=>actionCount),0);
    await page.keyboard.press('Alt+Digit2');
    await page.keyboard.press('Escape');
    assert.equal(await choices.last().evaluate(el=>el===document.activeElement),true);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#refresh').evaluate(el=>el===document.activeElement),true);
    assert.equal(await choices.count(),choiceCount);
    await page.keyboard.press('Tab');
    assert.equal(await page.locator('#repeat').evaluate(el=>el===document.activeElement),true);
    assert.equal(await page.evaluate(()=>actionCount),0);
    await page.locator('#choices button').first().focus();await page.keyboard.press('ArrowDown');
    assert.match(await page.evaluate(()=>document.activeElement.textContent),/Course settings/);
    await page.waitForFunction(()=>highlights.at(-1)==='settings');
    await page.keyboard.press('ArrowUp');await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(()=>actionCount),0);
    assert.equal(await page.locator('#click').evaluate(el=>el===document.activeElement),true);
    await page.locator('#cancel').click();
    assert.equal(await choices.first().evaluate(el=>el===document.activeElement),true);
    await page.keyboard.press('Enter');
    await page.waitForFunction(()=>highlights.at(-1)==='upload');
    await mkdir(new URL('../test-results/',import.meta.url),{recursive:true});
    await page.screenshot({path:fileURLToPath(new URL('../test-results/panel.png',import.meta.url)),fullPage:true});
    await page.locator('#click').click();
    await page.waitForFunction(()=>document.getElementById('status').textContent.includes('No clear change'));
    assert.equal(await page.evaluate(()=>actionCount),1);
    assert.notEqual(await page.evaluate(()=>document.activeElement.tagName),'BODY');
    await page.waitForFunction(()=>highlights.at(-1)===null);
    // Search from an internal page does not try to extract its DOM before navigating.
    await page.locator('#goal').fill('SFU library opening times & hours');
    await page.locator('#goal').press('Control+Enter');
    await page.locator('#confirm-search').waitFor();
    assert.equal(await page.evaluate(()=>navigations.length),0);
    await page.evaluate(()=>document.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',ctrlKey:true,repeat:true,bubbles:true,cancelable:true})));
    assert.equal(await page.evaluate(()=>navigations.length),0);
    await page.locator('#cancel-search').click();
    assert.equal(await page.evaluate(()=>navigations.length),0);
    await page.locator('#prepare-search').click();
    await page.locator('#confirm-search').press('Control+Enter');
    await page.waitForFunction(()=>document.getElementById('choices').children.length>0);
    assert.equal(new URL(await page.evaluate(()=>navigations[0])).searchParams.get('q'),'SFU library opening times & hours');
    assert.equal(await page.evaluate(()=>navigations.length),1);
    await page.evaluate(()=>globalThis.permit=false);
    await page.locator('#prepare-search').click();await page.locator('#confirm-search').click();
    await page.waitForFunction(()=>document.getElementById('status').textContent.includes('not granted'));
    assert.equal(await page.evaluate(()=>navigations.length),1);
    await page.evaluate(()=>{globalThis.permit=true;globalThis.delayPermission=true;});
    await page.locator('#prepare-search').click();await page.locator('#confirm-search').click();
    await page.locator('#stop').click();
    await page.evaluate(()=>globalThis.permissionResolve(true));
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(()=>navigations.length),1);
    await page.evaluate(()=>globalThis.delayPermission=false);
    await page.locator('#prepare-search').click();
    await page.evaluate(()=>globalThis.activeTabId=2);
    await page.locator('#confirm-search').click();
    await page.waitForFunction(()=>document.getElementById('status').textContent.includes('tab changed'));
    assert.equal(await page.evaluate(()=>navigations.length),1);
    await page.evaluate(()=>{
      testSnap.elements.push({id:'overview',name:'Read Google AI Overview',kind:'content',role:'div'});
      testSnap.searchResults=[{targetId:'upload',title:'Hours: Opening & closing times | SFU Library',url:'https://www.lib.sfu.ca/about/reach-us/hours',snippet:'Current hours OPEN until 10:00pm'}];
      testSnap.contentRegions=[{targetId:'overview',label:'Google AI Overview',text:'Original overview <b>keep as plain text</b>',sources:[{targetId:'upload',label:'View source'}]}];
    });
    await page.locator('#analyze').click();
    await page.locator('#choices button').filter({hasText:'Hours: Opening'}).waitFor();
    assert.match(await page.locator('#choices button').first().textContent(),/Current hours OPEN until/);
    await page.locator('#choices button').filter({hasText:'Read Google AI Overview'}).click();
    assert.equal(await page.locator('#reading-text').textContent(),'Original overview <b>keep as plain text</b>');
    assert.equal(await page.locator('#reading-text b').count(),0);
    assert.equal(await page.locator('#click').isVisible(),false);
    await page.locator('#reading-links button').click();
    assert.equal(await page.locator('#click').isVisible(),true);
    assert.equal(await page.evaluate(()=>actionCount),1);
    const reads=await page.evaluate(()=>snapshotReads);
    await page.evaluate(()=>globalThis.changeAfterClick=true);
    await page.locator('#voice').click();
    await page.evaluate(()=>mic.onresult({results:[[{transcript:'confirm'}]]}));
    await page.waitForFunction(n=>snapshotReads>=n+2 && !document.getElementById('analyze').disabled,reads);
    assert.equal(await page.evaluate(()=>actionCount),2);
    await page.locator('#voice').click();
    await page.keyboard.press('Escape');
    await page.evaluate(()=>mic.onresult({results:[[{transcript:'confirm'}]]}));
    assert.equal(await page.evaluate(()=>actionCount),2);
    await page.evaluate(()=>{
      // This field falls beyond the demo model's six suggestions but must still appear.
      testSnap.elements=[...Array.from({length:7},(_,i)=>({id:`heading-${i}`,name:`Heading ${i}`,role:'heading'})),{id:'search-input',name:'Search catalogue',tag:'input',type:'search',role:'input',textInput:true,readOnly:false}];
      testSnap.searchResults=[];testSnap.contentRegions=[];
      const original=chrome.tabs.sendMessage;
      chrome.tabs.sendMessage=async(id,request)=>{
        if(request.kind==='act'){globalThis.inputAction=request.action;return {ok:true,result:{textInput:true,message:'Search catalogue field focused. Type directly into the webpage. Press Alt+Shift+G to return to GuideScreen. Nothing was submitted.'}};}
        return original(id,request);
      };
    });
    await page.locator('#analyze').click();
    await page.locator('#choices button').filter({hasText:'Type in: Search catalogue'}).waitFor();
    await page.locator('#list-fields').click();
    await page.locator('#fields button').filter({hasText:'Search catalogue'}).waitFor();
    assert.equal(await page.locator('#choices button').count(),0);
    await page.locator('#fields button').first().click();
    assert.match(await page.locator('#focus').textContent(),/Type on webpage instead/);
    assert.equal(await page.locator('#click').isVisible(),false);
    assert.equal(await page.locator('#field-text').evaluate(el=>el===document.activeElement),true);
    await page.locator('#field-text').fill('Example search');
    await page.locator('#fill-field').click();
    await page.waitForFunction(()=>globalThis.inputAction==='fill');
    assert.equal(await page.locator('#field-text').inputValue(),'');
    assert.match(await page.locator('#status').textContent(),/Nothing was submitted/);
    await page.locator('#token').evaluate(el=>{el.value='saved-code';el.dispatchEvent(new Event('change'));});
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('settings')).token==='saved-code');
    await page.reload();
    await page.waitForFunction(()=>document.querySelector('#token').value==='saved-code');
    await page.locator('#token').evaluate(el=>{el.value='';el.dispatchEvent(new Event('change'));});
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('settings')).token==='');
    await page.reload();
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('settings')).language==='en-US');
    assert.equal(await page.locator('#token').inputValue(),'');
    assert.deepEqual(errors,[]);
});

test('microphone setup releases audio immediately and allows retry after denial',async({page})=>{
  await page.route('https://mic.guidescreen.test/**',async route=>{
    const name=new URL(route.request().url()).pathname.slice(1);
    if(!['microphone.html','microphone.js','panel.css'].includes(name))return route.fulfill({status:404,body:''});
    await route.fulfill({body:await readFile(new URL(`../extension/${name}`,import.meta.url)),contentType:name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html'});
  });
  await page.addInitScript(()=>{
    globalThis.micDenied=true;globalThis.tracksStopped=0;
    navigator.mediaDevices.getUserMedia=async constraints=>{
      globalThis.micConstraints=constraints;
      if(micDenied)throw new DOMException('Denied','NotAllowedError');
      return {getTracks:()=>[{stop:()=>tracksStopped++}]};
    };
  });
  await page.goto('https://mic.guidescreen.test/microphone.html');
  await page.locator('#enable').click();
  await page.waitForFunction(()=>document.querySelector('#result').textContent.includes('denied'));
  assert.equal(await page.locator('#enable').isEnabled(),true);
  await page.evaluate(()=>globalThis.micDenied=false);
  await page.locator('#enable').click();
  await page.waitForFunction(()=>document.querySelector('#result').textContent.includes('access enabled'));
  assert.equal(await page.evaluate(()=>tracksStopped),1);
  assert.deepEqual(await page.evaluate(()=>micConstraints),{audio:true,video:false});
});

test('sidebar focus skips unavailable controls, recovers removed controls and can be disabled',async({page})=>{
  await page.route('https://focus.guidescreen.test/**',async route=>{
    if(route.request().url().endsWith('/focus.js'))return route.fulfill({body:await readFile(new URL('../extension/focus.js',import.meta.url)),contentType:'text/javascript'});
    await route.fulfill({body:'<main><button id="first">First</button><button hidden>Hidden</button><button disabled>Disabled</button><div inert><button>Inert</button></div><details><summary>Settings</summary><button>Collapsed</button></details><button id="last">Last</button></main>',contentType:'text/html'});
  });
  await page.goto('https://focus.guidescreen.test/');
  await page.evaluate(async()=>{
    globalThis.keepFocus=true;
    const {installSidebarFocus}=await import('/focus.js');
    installSidebarFocus({root:document.querySelector('main'),enabled:()=>keepFocus,fallback:()=>document.querySelector('#first')});
  });
  await page.locator('#first').focus();await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(()=>document.activeElement.tagName),'SUMMARY');
  await page.keyboard.press('Tab');
  assert.equal(await page.locator('#last').evaluate(el=>el===document.activeElement),true);
  await page.keyboard.press('Tab');
  assert.equal(await page.locator('#first').evaluate(el=>el===document.activeElement),true);
  await page.keyboard.press('Shift+Tab');
  assert.equal(await page.locator('#last').evaluate(el=>el===document.activeElement),true);
  await page.locator('#last').evaluate(el=>el.remove());
  await page.waitForFunction(()=>document.activeElement.id==='first');
  await page.evaluate(()=>globalThis.keepFocus=false);
  assert.equal(await page.locator('#first').evaluate(el=>el.dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',bubbles:true,cancelable:true}))),true);
});
test('highlight follows the actual target without focus, clicks or DOM style changes', async({page})=>{
    await page.setViewportSize({width:1000,height:700});
    await page.route('https://highlight.test/**',route=>route.fulfill({body:'<html></html>',contentType:'text/html'}));
    await page.goto('https://highlight.test/');
    await page.setContent('<style>body{font:20px system-ui;padding:30px}button{padding:18px}#result{margin-top:900px}</style><h1>Search results</h1><input aria-label="Search" id="search"><p>A test result appears below.</p><button id="result" style="outline:1px dotted blue">SFU Library opening hours</button>');
    await page.evaluate(()=>{
      globalThis.chrome={runtime:{id:'test',onMessage:{addListener:fn=>globalThis.listener=fn}}};globalThis.clicks=0;
      document.getElementById('result').onclick=()=>globalThis.clicks++;
    });
    await page.addScriptTag({path:fileURLToPath(new URL('../extension/content.js',import.meta.url))});
    const send=request=>page.evaluate(request=>new Promise(resolve=>listener({scope:'guidescreen',...request},{id:'test'},resolve)),request);
    await page.locator('#search').focus();
    const before=(await send({kind:'snapshot'})).result,target=before.elements.find(e=>e.name==='SFU Library opening hours');
    const request={kind:'highlight',target,documentId:before.documentId,snapshotId:before.snapshotId,url:before.url};
    assert.equal((await send(request)).ok,true);
    await page.locator('[data-guidescreen-highlight]').waitFor();
    assert.equal(await page.evaluate(()=>document.activeElement.id),'search');
    assert.equal(await page.evaluate(()=>clicks),0);
    assert.equal(await page.locator('#result').getAttribute('style'),'outline:1px dotted blue');
    assert.ok(await page.evaluate(()=>scrollY>0));
    assert.equal(await page.locator('[data-guidescreen-highlight]').getAttribute('aria-hidden'),'true');
    // The transparent overlay must not intercept the target's pointer hit test.
    assert.equal(await page.locator('#result').evaluate(el=>{const r=el.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===el;}),true);
    await mkdir(new URL('../test-results/',import.meta.url),{recursive:true});
    await page.screenshot({path:fileURLToPath(new URL('../test-results/highlight.png',import.meta.url))});
    await send({kind:'clear-highlight'});assert.equal(await page.locator('[data-guidescreen-highlight]').count(),0);
    assert.equal((await send({...request,snapshotId:'stale'})).ok,false);
    assert.equal(await page.locator('[data-guidescreen-highlight]').count(),0);
    await send(request);await page.locator('#result').evaluate(el=>el.remove());
    await page.waitForFunction(()=>!document.querySelector('[data-guidescreen-highlight]'));
    const after=(await send({kind:'snapshot'})).result;
    assert.ok(!after.elements.some(e=>e.id===target.id));
    assert.equal(await page.evaluate(()=>clicks),0);
});

test('Google AI Overview extraction prioritizes content and sources and rejects changed content', async({page})=>{
    await page.route('https://www.google.com/**',route=>route.fulfill({body:'<html></html>',contentType:'text/html'}));
    await page.goto('https://www.google.com/search?q=library');
    await page.setContent('<nav>'+Array.from({length:260},(_,i)=>`<button>Navigation ${i}</button>`).join('')+'</nav><div role="main"><div data-scope-id="turn"><div role="heading" aria-level="2">AI Overview</div><p id="answer">Library hours depend on the campus and date. Please consult the official library hours page for the latest information.</p><a href="https://library.test/hours">Library hours source</a></div><div hidden><h2>AI Overview</h2><p>Hidden content must not become a region.</p></div></div>');
    await page.evaluate(()=>{globalThis.chrome={runtime:{id:'test',onMessage:{addListener:fn=>globalThis.listener=fn}}};});
    await page.addScriptTag({path:fileURLToPath(new URL('../extension/content.js',import.meta.url))});
    const send=request=>page.evaluate(request=>new Promise(resolve=>listener({scope:'guidescreen',...request},{id:'test'},resolve)),request);
    const snap=(await send({kind:'snapshot'})).result;
    assert.equal(snap.contentRegions.length,1);
    assert.ok(snap.text.startsWith('AI Overview'));
    assert.ok(!snap.contentRegions[0].text.includes('Hidden content'));
    const region=snap.contentRegions[0],target=snap.elements.find(e=>e.id===region.targetId);
    assert.equal(target.kind,'content');
    assert.ok(snap.elements.some(e=>e.id===region.sources[0].targetId));
    const command={kind:'act',action:'click',documentId:snap.documentId,snapshotId:snap.snapshotId,url:snap.url,target};
    assert.equal((await send(command)).ok,false);
    assert.equal((await send({...command,action:'focus'})).ok,true);
    assert.equal((await send({...command,kind:'highlight'})).ok,true);
    await page.locator('#answer').evaluate(el=>el.textContent+=' Updated hours.');
    assert.equal((await send({...command,action:'focus'})).ok,false);
});

test('organic search results survive control limit and keep separate previews', async({page})=>{
    await page.route('https://www.google.com/**',r=>r.fulfill({body:'<html></html>',contentType:'text/html'}));
    await page.goto('https://www.google.com/search?q=sfu');
    await page.setContent('<nav>'+Array.from({length:260},()=>'<button>Navigation</button>').join('')+'</nav><div role="main"><div><a href="https://www.lib.sfu.ca/about/reach-us/hours"><h3>Hours: Opening &amp; closing times | SFU Library</h3></a><p>Current hours OPEN until 10:00pm</p></div><div><a href="https://www.sfu.ca/calendar"><h3>Spring Calendar</h3></a><p>September 8, Welcome Day</p></div><div hidden><a href="https://hidden.test"><h3>Hidden result</h3></a></div></div>');
    await page.evaluate(()=>{globalThis.chrome={runtime:{id:'test',onMessage:{addListener:fn=>globalThis.listener=fn}}};});
    await page.addScriptTag({path:fileURLToPath(new URL('../extension/content.js',import.meta.url))});
    const reply=await page.evaluate(()=>new Promise(resolve=>listener({scope:'guidescreen',kind:'snapshot'},{id:'test'},resolve)));
    const s=reply.result;
    assert.equal(s.searchResults.length,2);
    assert.match(s.searchResults[0].snippet,/OPEN until/);
    assert.ok(!s.searchResults[0].snippet.includes('Welcome Day'));
    assert.match(s.searchResults[1].snippet,/Welcome Day/);
    assert.ok(s.searchResults.every(r=>s.elements.some(e=>e.id===r.targetId && e.href===r.url)));
    assert.ok(s.semanticContent[0].text.includes('Hours: Opening'));
    assert.ok(!s.pageContent.text.includes('Navigation'));
});

test('fill sets native input value without focus or submission and detects rejection',async({page})=>{
  await page.route('https://fill.test/**',r=>r.fulfill({body:'<form><label>Search<input id="q" type="search"></label><input id="password" type="password" aria-label="Password"><button>Submit</button></form>',contentType:'text/html'}));
  await page.goto('https://fill.test/');
  await page.evaluate(()=>{
    globalThis.chrome={runtime:{id:'test',onMessage:{addListener:fn=>globalThis.listener=fn}}};
    globalThis.submits=0;globalThis.changes=0;
    document.querySelector('form').onsubmit=e=>{e.preventDefault();submits++;};
    document.querySelector('#q').addEventListener('input',()=>changes++);
  });
  await page.addScriptTag({path:fileURLToPath(new URL('../extension/content.js',import.meta.url))});
  const send=request=>page.evaluate(request=>new Promise(resolve=>listener({scope:'guidescreen',...request},{id:'test'},resolve)),request);
  const snap=async()=>(await send({kind:'snapshot'})).result;
  const command=(s,name,text)=>({kind:'act',action:'fill',target:s.elements.find(e=>e.name===name),documentId:s.documentId,snapshotId:s.snapshotId,url:s.url,text});
  const first=await snap();
  assert.equal((await send(command(first,'Search','Private draft 123'))).ok,true);
  assert.equal(await page.locator('#q').inputValue(),'Private draft 123');
  assert.deepEqual(await page.evaluate(()=>({submits,changes,focus:document.activeElement.tagName})),{submits:0,changes:1,focus:'BODY'});
  assert.equal((await send(command(first,'Search','stale'))).ok,false);
  const second=await snap();
  assert.equal(JSON.stringify(second).includes('Private draft 123'),false);
  assert.equal((await send(command(second,'Password','never fill'))).ok,false);
  await page.locator('#q').evaluate(el=>el.addEventListener('input',()=>setTimeout(()=>el.value='rejected',10)));
  assert.equal((await send(command(second,'Search','replacement'))).ok,false);
  assert.equal(await page.evaluate(()=>submits),0);
});
