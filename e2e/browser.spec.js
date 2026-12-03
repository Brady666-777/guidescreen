import {test,expect} from '@playwright/test';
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
    await page.evaluate(()=>{const p=document.createElement('p');p.textContent='Original page text. '.repeat(1600);document.body.append(p);});
    const raw=(await send({kind:'read-text'})).result;
    assert.ok(raw.text.length>24000);
    assert.equal(raw.truncated,false);
    assert.ok(!raw.text.includes('NEVER_SEND'));
});
test('panel in Chrome: goal, keyboard options, explicit confirmation and status feedback', async({page})=>{
    await page.setViewportSize({width:420,height:1300});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('https://panel.guidescreen.test/**',async route=>{
      const name=new URL(route.request().url()).pathname.slice(1)||'panel.html';
      if(!['panel.html','panel.css','panel.js','core.js','page-access.js','search.js','speech.js','capture.js','focus.js','focus-speech.js','task-layout.js','shortcuts.js','email-task.js'].includes(name))return route.fulfill({status:404,body:''});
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
        storage:{local:{get:async()=>JSON.parse(localStorage.getItem('settings') || '{"mode":"demo","language":"zh-CN","speakFocus":false}'),set:async values=>localStorage.setItem('settings',JSON.stringify({...JSON.parse(localStorage.getItem('settings') || '{"mode":"demo"}'),...values}))},session:{get:async()=>({token:'legacy-session-code'}),set:async()=>{}}},
        scripting:{executeScript:async()=>{}},
        permissions:{contains:async()=>!!globalThis.browsingGranted,remove:async()=>{globalThis.browsingGranted=false;return true;},request:async args=>{if(args.origins.includes('https://*/*')){globalThis.browsingGranted=globalThis.permit;return globalThis.permit;}return globalThis.delayPermission?new Promise(resolve=>globalThis.permissionResolve=resolve):globalThis.permit;}},
        tabs:{query:async()=>[{id:globalThis.activeTabId,windowId:1}],onActivated:{addListener:fn=>globalThis.tabActivated=fn},onUpdated:{addListener:()=>{}},
          update:async(id,options)=>{globalThis.navigations.push(options.url);return {id,status:'loading'};},
          get:async(id)=>({id,status:'complete',url:globalThis.navigations.at(-1)}),
          sendMessage:async(id,request)=>{if(request.kind==='highlight' || request.kind==='clear-highlight'){globalThis.highlights.push(request.kind==='highlight'?request.target.id:null);return {ok:true,result:{}};}if(request.kind==='act'){globalThis.actionCount++;if(globalThis.changeAfterClick)snap.text='New page content after explicit confirmation';return{ok:true,result:{message:request.action==='focus'?'Focus moved to the target.':'One click sent. Task completion has not been verified.'}};}globalThis.snapshotReads=(globalThis.snapshotReads||0)+1;return {ok:true,result:structuredClone(snap)};}}
      };
    });
    await page.goto('https://panel.guidescreen.test/panel.html');
    await page.waitForFunction(()=>document.querySelector('#token').value==='legacy-session-code');
    await expect(page.locator('#current-task')).toHaveAttribute('data-task','search');
    await expect(page.locator('#current-task #goal')).toBeVisible();
    assert.equal(await page.locator('#other-tools').evaluate(el=>el.open),false);
    assert.equal(await page.locator('#help').evaluate(el=>el.open),false);
    await page.locator('#goal').fill('order food');
    const readsBeforeAnalyze=await page.evaluate(()=>globalThis.snapshotReads || 0);
    await page.keyboard.press('Alt+KeyA');
    await expect.poll(()=>page.evaluate(()=>globalThis.snapshotReads || 0)).toBeGreaterThan(readsBeforeAnalyze);
    await expect(page.locator('#overview')).toContainText('Local demo');
    await expect(page.locator('#current-task')).toHaveAttribute('data-task','page');
    await expect(page.locator('#current-task #goal')).toBeVisible();
    await expect(page.locator('#current-task #prepare-search')).toBeVisible();
    await expect(page.locator('#current-task #analyze')).toBeVisible();
    assert.equal(await page.locator('#other-tools').evaluate(el=>el.open),false);
    const planSpeech=await page.evaluate(()=>{for(let i=0;i<12 && lastUtterance?.onend;i++){const fn=lastUtterance.onend;lastUtterance.onend=null;fn();}return spoken.join(' ');});
    assert.match(planSpeech,/Alt plus 1/);
    assert.match(planSpeech,/Control plus Space/);
    assert.ok(!/[\uFF0C\u3002\uFF08\uFF09]/.test(planSpeech));
    await page.keyboard.press('Alt+KeyQ');
    await page.locator('#goal').fill('');
    await page.keyboard.press('Alt+KeyF');
    await expect(page.locator('#current-task')).toHaveAttribute('data-task','fields');
    await expect(page.locator('#current-task #goal')).toBeVisible();
    await expect(page.locator('#analyze')).toBeEnabled();
    await page.keyboard.press('Alt+KeyL');
    await expect(page.locator('#current-task')).toHaveAttribute('data-task','controls');
    await page.locator('#other-tools').evaluate(el=>el.open=false);
    await expect(page.locator('#current-task #goal')).toBeVisible();
    await expect(page.locator('#other-tools #goal-form')).toHaveCount(0);
    await page.keyboard.press('Alt+KeyA');
    await expect(page.locator('#current-task')).toHaveAttribute('data-task','page');
    await expect(page.locator('#current-task #goal')).toBeVisible();
    await expect(page.locator('#analyze')).toBeEnabled();
    // The remainder exercises every tool with the optional tools expanded.
    await page.locator('#other-tools').evaluate(el=>el.open=true);
    await page.locator('#help').evaluate(el=>el.open=true);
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
    await page.keyboard.press('Alt+KeyK');
    assert.equal(await page.locator('#command-menu').evaluate(el=>el.open),true);
    assert.equal(await page.locator('#command-list option').count(),await page.locator('main button,main input,main textarea,main select,main summary').count()-1);
    await page.locator('#command-filter').fill('Search terms or an optional question');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#goal').evaluate(el=>el===document.activeElement),true);
    await page.keyboard.press('Alt+KeyC');
    assert.match(await page.locator('#shortcut-status').textContent(),/not available/);
    await page.locator('#prepare-search').click();
    await page.waitForFunction(()=>document.getElementById('status').textContent.includes('Enter a search query'));
    assert.equal(await page.evaluate(()=>navigations.length),0);
    await page.evaluate(()=>{globalThis.savedFetch=window.fetch;window.fetch=()=>{throw Error('Raw reading must not contact the model');};});
    await page.keyboard.press('Alt+KeyB');
    await page.waitForFunction(()=>document.querySelector('#summary-title').textContent==='Page text — no AI summary');
    assert.equal(await page.locator('#overview').textContent(),'Assignments and course settings');
    assert.equal(await page.locator('#choices button').count(),0);
    assert.equal(await page.evaluate(()=>spoken.at(-1)),'Assignments and course settings');
    await page.locator('#read-again').click();
    assert.equal(await page.evaluate(()=>spoken.at(-1)),'Assignments and course settings');
    await page.evaluate(()=>window.fetch=globalThis.savedFetch);
    await page.keyboard.press('Alt+KeyA');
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
    const beforeSelectSpeech=await page.evaluate(()=>spoken.length);
    await page.evaluate(()=>mic.onresult({results:[[{transcript:'choose one'}]]}));
    assert.equal(await page.locator('#proposal').isVisible(),true);
    assert.equal(await page.evaluate(()=>actionCount),0);
    assert.match(await page.locator('#target').textContent(),/\((?:button|heading)\)/);
    const selectSpeech=await page.evaluate(n=>{for(let i=0;i<12 && lastUtterance?.onend;i++){const fn=lastUtterance.onend;lastUtterance.onend=null;fn();}return spoken.slice(n).join(' ');},beforeSelectSpeech);
    assert.match(selectSpeech,/Focus is on Confirm this step/);
    assert.match(selectSpeech,/Alt plus C/);
    assert.match(selectSpeech,/Alt plus O/);
    assert.match(selectSpeech,/Escape or Alt plus Z to cancel/);
    assert.ok(!/[\uFF0C\u3002\uFF08\uFF09]/.test(selectSpeech));
    await page.locator('#stop-read').click();
    await page.locator('#auto-read').uncheck();
    assert.equal(await page.locator('#status').getAttribute('aria-live'),'polite');
    // Tab traverses the whole sidebar; only its outer boundaries wrap.
    const choices=page.locator('#choices button');
    const choiceCount=await choices.count();
    await choices.first().focus();
    await page.keyboard.press('Tab');await page.keyboard.press('Shift+Tab');
    assert.equal(await choices.first().evaluate(el=>el===document.activeElement),true);
    await choices.last().focus();await page.keyboard.press('Tab');
    assert.equal(await page.locator('#open-commands').evaluate(el=>el===document.activeElement),true);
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
    await page.locator('#other-tools').evaluate(el=>el.open=false);
    await page.locator('#prepare-search').click();
    await page.locator('#confirm-search').press('Control+Enter');
    await page.waitForFunction(()=>document.getElementById('choices').children.length>0);
    await expect(page.locator('#current-task')).toHaveAttribute('data-task','page');
    assert.equal(await page.locator('#other-tools').evaluate(el=>el.open),false);
    await expect(page.locator('#current-task #goal')).toBeVisible();
    await expect(page.locator('#current-task #prepare-search')).toBeVisible();
    await expect(page.locator('#current-task #analyze')).toBeVisible();
    await page.locator('#other-tools').evaluate(el=>el.open=true);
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
        if(request.kind==='act'){
          globalThis.inputAction=request.action;
          if(request.action==='fill'){
            testSnap.elements.push({id:'submit-search',name:'Search',tag:'button',role:'button',type:'submit'});
            return {ok:true,result:{filled:true,message:'Text filled. Nothing was submitted.',snapshot:structuredClone(testSnap),formActions:[{targetId:'submit-search',label:'Search',formFieldId:'search-input'}]}};
          }
          return {ok:true,result:{message:'One click sent.'}};
        }
        return original(id,request);
      };
    });
    await page.locator('#analyze').click();
    const fieldChoice=page.locator('#choices button').filter({hasText:'Type in: Search catalogue'});
    await fieldChoice.waitFor();
    assert.match(await fieldChoice.textContent(),/Type inside GuideScreen and fill this webpage field/);
    await page.locator('#list-fields').click();
    await page.locator('#fields button').filter({hasText:'Search catalogue'}).waitFor();
    assert.equal(await page.locator('#choices button').count(),0);
    await page.locator('#fields button').first().click();
    assert.match(await page.locator('#focus').textContent(),/Type on webpage instead/);
    assert.equal(await page.locator('#click').isVisible(),false);
    assert.equal(await page.locator('#field-text').evaluate(el=>el===document.activeElement),true);
    await page.locator('#speak-typed').check();
    await page.locator('#field-text').focus();
    const echoStart=await page.evaluate(()=>spoken.length);
    await page.keyboard.type('hello ');
    await page.evaluate(()=>{for(let i=0;i<6;i++)lastUtterance.onend?.();});
    assert.deepEqual(await page.evaluate(n=>spoken.slice(n),echoStart),['h','e','l','l','o','space']);
    await page.keyboard.type('world');
    await page.evaluate(()=>{for(let i=0;i<5;i++)lastUtterance.onend?.();});
    await page.locator('#fill-field').focus();
    assert.equal(await page.evaluate(()=>spoken.at(-1)),'d');
    await page.locator('#speak-typed').uncheck();
    const speechCount=await page.evaluate(()=>spoken.length);
    await page.locator('#field-text').fill('silent ');
    await page.locator('#fill-field').focus();
    assert.equal(await page.evaluate(()=>spoken.length),speechCount);
    await page.locator('#field-text').fill('Example search');
    await page.locator('#list-fields').focus();await page.keyboard.press('Alt+KeyT');
    assert.equal(await page.locator('#field-text').evaluate(el=>el===document.activeElement),true);
    await page.keyboard.press('Alt+KeyC');
    await page.waitForFunction(()=>globalThis.inputAction==='fill');
    assert.equal(await page.locator('#field-text').inputValue(),'');
    assert.match(await page.locator('#status').textContent(),/Nothing was submitted/);
    assert.equal(await page.locator('#click').textContent(),'Confirm: Search (Alt+C)');
    assert.equal(await page.locator('#click').evaluate(el=>el===document.activeElement),true);
    assert.equal(await page.evaluate(()=>inputAction),'fill');
    await page.keyboard.press('Alt+KeyC');
    await page.waitForFunction(()=>inputAction==='click' && !document.querySelector('#analyze').disabled);
    await page.locator('#speak-typed').check();
    await page.keyboard.press('Alt+KeyK');
    const commandEchoStart=await page.evaluate(()=>spoken.length);
    await page.keyboard.type('ab ');
    await page.evaluate(()=>{for(let i=0;i<3;i++)lastUtterance.onend?.();});
    assert.deepEqual(await page.evaluate(n=>spoken.slice(n),commandEchoStart),['a','b','space']);
    await page.keyboard.press('Escape');
    const privateEchoStart=await page.evaluate(()=>spoken.length);
    await page.locator('#token').evaluate(el=>el.dispatchEvent(new InputEvent('input',{data:'secret',inputType:'insertText',bubbles:true})));
    assert.equal(await page.evaluate(()=>spoken.length),privateEchoStart);
    await page.locator('#speak-typed').uncheck();
    await page.keyboard.press('Alt+KeyK');
    const helpSpeechStart=await page.evaluate(()=>spoken.length);
    await page.keyboard.type('silent');
    assert.equal(await page.evaluate(()=>spoken.length),helpSpeechStart);
    await page.keyboard.press('Escape');
    await page.locator('#token').evaluate(el=>{el.value='saved-code';el.dispatchEvent(new Event('change'));});
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('settings')).token==='saved-code');
    await page.reload();
    await page.waitForFunction(()=>document.querySelector('#token').value==='saved-code');
    await page.locator('#token').evaluate(el=>{el.value='';el.dispatchEvent(new Event('change'));});
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('settings')).token==='');
    await page.reload();
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('settings')).language==='en-US');
    assert.equal(await page.locator('#token').inputValue(),'');
    // Local controls: keyboard discovery, explicit confirmation, no model follow-up.
    await page.evaluate(()=>{
      testSnap.elements=[{id:'size',name:'Size',tag:'select',role:'select',dropdown:true,selectedIndex:0,options:[{index:0,label:'Medium',disabled:false},{index:1,label:'Large',disabled:false}]},{id:'notes',name:'Notes',tag:'textarea',role:'textarea',textInput:true}];
      const original=chrome.tabs.sendMessage;
      chrome.tabs.sendMessage=async(id,request)=>{
        if(request.kind==='act' && request.target.id==='size'){
          globalThis.chosenSize=request.optionIndex;
          return {ok:true,result:{message:'Selection applied.',snapshot:structuredClone(testSnap),nextField:testSnap.elements[1],formActions:[]}};
        }
        return original(id,request);
      };
    });
    await page.keyboard.press('Alt+KeyF');
    await page.locator('#fields button').filter({hasText:'Size'}).click();
    await expect(page.locator('#field-select')).toBeFocused();
    await page.keyboard.press('ArrowDown');await page.keyboard.press('Alt+KeyC');
    await expect(page.locator('#field-label')).toHaveText('Text for Notes');
    assert.equal(await page.evaluate(()=>chosenSize),1);
    await expect(page.locator('#field-text')).toBeFocused();
    await page.evaluate(()=>{testSnap.elements=[{id:'compose',name:'Compose',tag:'div',role:'button'},{id:'disabled',name:'Unavailable',tag:'button',role:'button',disabled:true},{id:'heading',name:'Inbox',tag:'h1',role:'heading'}];globalThis.localFetches=0;window.fetch=()=>{localFetches++;throw Error('Local controls must not call AI');};globalThis.changeAfterClick=true;document.querySelector('#mode').value='api';});
    await page.keyboard.press('Alt+KeyF');
    await page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('No supported fields'));
    await page.keyboard.press('Alt+KeyL');
    await page.locator('#page-controls button').first().waitFor();
    assert.equal(await page.locator('#controls-filter').evaluate(el=>el===document.activeElement),true);
    assert.equal(await page.locator('#page-controls button').count(),1);
    await page.locator('#controls-view').selectOption('all');
    assert.equal(await page.locator('#page-controls button').count(),2);
    assert.equal(await page.locator('#page-controls button').last().isDisabled(),true);
    await page.locator('#controls-filter').focus();
    await page.keyboard.type('Compose');
    assert.equal(await page.locator('#page-controls button').count(),1);
    const beforeLocal=await page.evaluate(()=>actionCount);
    await page.keyboard.press('Tab');await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(()=>actionCount),beforeLocal);
    assert.match(await page.locator('#target').textContent(),/Compose/);
    await page.keyboard.press('Alt+KeyC');
    await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('continue without AI'));
    assert.equal(await page.evaluate(()=>actionCount),beforeLocal+1);
    assert.equal(await page.evaluate(()=>localFetches),0);
    await page.locator('#controls-filter').fill('missing');
    assert.equal(await page.locator('#page-controls button').count(),0);
    await page.keyboard.press('Alt+KeyX');
    assert.equal(await page.locator('#page-controls button').count(),0);
    await page.evaluate(()=>{testSnap.controlScope={id:'draft-dialog',label:'New Message'};testSnap.elements=[...Array.from({length:12},(_,i)=>({id:'d'+i,name:'Draft action '+i,role:'button',tag:'button',dialogId:'draft-dialog'})),{id:'archive',name:'Archive inbox',role:'button',tag:'button'},{id:'help',name:'Help link',role:'link',tag:'a'}];});
    await page.locator('#controls-view').selectOption('suggested');
    await page.keyboard.press('Alt+KeyL');
    await page.waitForFunction(()=>document.querySelector('#controls-status').textContent.includes('Current dialog: New Message'));
    // A confirmed page action that leaves a modal open returns to its controls.
    await page.locator('#page-controls button').first().click();
    await page.locator('#click').click();
    await expect(page.locator('#status')).toContainText('Page dialog: New Message');
    await expect(page.locator('#page-controls button').first()).toBeFocused();
    await expect(page.locator('#controls-view')).toHaveValue('items');

    assert.equal(await page.locator('#page-controls button').count(),8);
    assert.ok(!(await page.locator('#page-controls').innerText()).includes('Archive inbox'));
    await page.locator('#controls-next').click();
    assert.equal(await page.locator('#page-controls button').count(),4);
    assert.equal(await page.locator('#page-controls button').first().evaluate(el=>el===document.activeElement),true);
    await page.locator('#controls-filter').fill('Archive');
    assert.equal(await page.locator('#page-controls button').count(),1);
    assert.match(await page.locator('#page-controls').innerText(),/Archive inbox/);
    await page.locator('#controls-filter').fill('');
    await page.locator('#controls-view').selectOption('links');
    assert.equal(await page.locator('#page-controls button').count(),1);
    assert.match(await page.locator('#page-controls').innerText(),/Help link/);
    // Closing/hiding the sidebar must cancel speech without speaking a warning.
    await page.locator('#setup').evaluate(el=>el.open=true);
    await page.locator('#auto-read').check();
    await page.locator('#speak-typed').check();
    const speechBeforeHide=await page.evaluate(()=>spoken.length);
    const cancelsBeforeHide=await page.evaluate(()=>speechCancels);
    await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));tabActivated();document.getElementById('goal').dispatchEvent(new InputEvent('input',{data:'x',inputType:'insertText',bubbles:true}));document.getElementById('repeat').click();});
    await page.waitForTimeout(120);
    assert.equal(await page.evaluate(()=>spoken.length),speechBeforeHide);
    assert.ok(await page.evaluate(()=>speechCancels)>cancelsBeforeHide);
    await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});document.dispatchEvent(new Event('visibilitychange'));});
    assert.equal(await page.evaluate(()=>spoken.length),speechBeforeHide);
    await page.locator('#repeat').click();
    await page.waitForFunction(n=>spoken.length>n,speechBeforeHide);
    const beforePagehide=await page.evaluate(()=>spoken.length);
    await page.evaluate(()=>{window.dispatchEvent(new Event('pagehide'));tabActivated();document.getElementById('repeat').click();});
    await page.waitForTimeout(120);
    assert.equal(await page.evaluate(()=>spoken.length),beforePagehide);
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
  assert.equal(await page.locator('#enable').getAttribute('aria-keyshortcuts'),'Alt+M');
  await page.keyboard.press('Alt+KeyM');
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

test('filled fields expose only their own enabled form submit buttons and require a separate click',async({page})=>{
 await page.route('https://forms.test/**',r=>r.fulfill({body:'<form id="search"><label>Query<input id="q"></label><input type="submit" value="Search"><button type="button">Help</button><button disabled>Disabled</button></form><form id="other"><button>Buy now</button></form><input id="outside" aria-label="Live filter"><button form="search" id="external">Advanced search</button>',contentType:'text/html'}));
 await page.goto('https://forms.test/');
 await page.evaluate(()=>{globalThis.chrome={runtime:{id:'test',onMessage:{addListener:fn=>globalThis.listener=fn}}};globalThis.submits=0;document.querySelector('#search').onsubmit=e=>{e.preventDefault();submits++;};});
 await page.addScriptTag({path:fileURLToPath(new URL('../extension/content.js',import.meta.url))});
 const send=request=>page.evaluate(request=>new Promise(resolve=>listener({scope:'guidescreen',...request},{id:'test'},resolve)),request);
 const s=(await send({kind:'snapshot'})).result;
 const response=await send({kind:'act',action:'fill',target:s.elements.find(e=>e.name==='Query'),text:'hoodie',documentId:s.documentId,snapshotId:s.snapshotId,url:s.url});
 assert.equal(response.ok,true);
 const {snapshot:fresh,formActions}=response.result;
 assert.deepEqual(formActions.map(a=>a.label),['Search','Advanced search']);
 assert.equal(await page.evaluate(()=>submits),0);
 const action=formActions[0];
 const command={kind:'act',action:'click',target:fresh.elements.find(e=>e.id===action.targetId),formFieldId:action.formFieldId,documentId:fresh.documentId,snapshotId:fresh.snapshotId,url:fresh.url};
 await page.locator('input[type=submit]').evaluate(el=>el.setAttribute('form','other'));
 assert.equal((await send(command)).ok,false);
 await page.locator('input[type=submit]').evaluate(el=>el.removeAttribute('form'));
 assert.equal((await send(command)).ok,true);
 assert.equal(await page.evaluate(()=>submits),1);
 assert.equal((await send(command)).ok,false);
 const next=(await send({kind:'snapshot'})).result;
 const standalone=await send({kind:'act',action:'fill',target:next.elements.find(e=>e.name==='Live filter'),text:'hello',documentId:next.documentId,snapshotId:next.snapshotId,url:next.url});
 assert.deepEqual(standalone.result.formActions,[]);
});


test('Gmail-style Compose and search outside a crowded main region remain actionable',async({page})=>{
  await page.route('https://mail-fixture.test/**',r=>r.fulfill({body:'<html></html>',contentType:'text/html'}));
  await page.goto('https://mail-fixture.test/');
  await page.setContent('<header><input type="search" aria-label="Search mail"></header><div class="aic"><div class="z0"><div class="T-I T-I-KE L3" role="button" tabindex="0" jsaction="click:compose" gh="cm">Compose</div></div></div><main>'+Array.from({length:300},(_,i)=>'<div tabindex="0">Message '+i+'</div>').join('')+'</main>');
  await page.evaluate(()=>{globalThis.chrome={runtime:{id:'test',onMessage:{addListener:fn=>globalThis.listener=fn}}};globalThis.composeClicks=0;document.querySelector('[gh=cm]').addEventListener('click',()=>composeClicks++);});
  await page.addScriptTag({path:fileURLToPath(new URL('../extension/content.js',import.meta.url))});
  const send=request=>page.evaluate(request=>new Promise(resolve=>listener({scope:'guidescreen',...request},{id:'test'},resolve)),request);
  const s=(await send({kind:'snapshot'})).result;
  const compose=s.elements.find(e=>e.name==='Compose');
  assert.ok(compose,'Compose must not be displaced by the first 250 message controls');
  assert.ok(s.elements.some(e=>e.name==='Search mail' && e.textInput));
  assert.equal(s.truncated,true);
  assert.equal(await page.evaluate(()=>composeClicks),0);
  const request={kind:'act',action:'click',target:compose,documentId:s.documentId,snapshotId:s.snapshotId,url:s.url};
  assert.equal((await send(request)).ok,true);
  assert.equal(await page.evaluate(()=>composeClicks),1);
  assert.equal((await send(request)).ok,false);
});


test('rich message body is a field and accepts plain multiline text without sending',async({page})=>{
  await page.route('https://compose-fixture.test/**',r=>r.fulfill({body:'<html></html>',contentType:'text/html'}));
  await page.goto('https://compose-fixture.test/');
  await page.setContent('<div role="main">Inbox</div><div role="dialog" aria-label="New Message"><div role="textbox" contenteditable="true" aria-label="Message Body"><div>Existing draft</div></div><div contenteditable="true" aria-label="Read only" aria-readonly="true">Keep</div><button id="send">Send</button></div>');
  await page.evaluate(()=>{globalThis.chrome={runtime:{id:'test',onMessage:{addListener:fn=>globalThis.listener=fn}}};globalThis.sent=0;globalThis.inputs=0;document.querySelector('#send').onclick=()=>sent++;document.querySelector('[aria-label="Message Body"]').addEventListener('input',()=>inputs++);});
  await page.addScriptTag({path:fileURLToPath(new URL('../extension/content.js',import.meta.url))});
  const send=request=>page.evaluate(request=>new Promise(resolve=>listener({scope:'guidescreen',...request},{id:'test'},resolve)),request);
  const s=(await send({kind:'snapshot'})).result;
  const body=s.elements.find(e=>e.name==='Message Body');
  assert.ok(body?.textInput);assert.equal(body.type,'contenteditable');
  assert.equal(s.controlScope.label,'New Message');assert.equal(body.dialogId,s.controlScope.id);
  assert.ok(!s.elements.some(e=>e.name==='Existing draft'));
  const text='Dear team,\n\nA <script>literal</script> message.\nThank you\n';
  const result=await send({kind:'act',action:'fill',target:body,text,documentId:s.documentId,snapshotId:s.snapshotId,url:s.url});
  assert.equal(result.ok,true,JSON.stringify(result));
  assert.equal(await page.locator('[aria-label="Message Body"]').innerText(),text);
  assert.equal(await page.locator('[aria-label="Message Body"] script').count(),0);
  assert.equal(await page.evaluate(()=>sent),0);assert.equal(await page.evaluate(()=>inputs),1);
  assert.deepEqual(result.result.formActions,[]);
  const fresh=result.result.snapshot,readonly=fresh.elements.find(e=>e.name==='Read only');
  assert.equal(readonly.readOnly,true);
  assert.equal((await send({kind:'act',action:'fill',target:readonly,text:'replace',documentId:fresh.documentId,snapshotId:fresh.snapshotId,url:fresh.url})).ok,false);
  await page.locator('[aria-label="Message Body"]').evaluate(el=>el.addEventListener('input',()=>el.textContent='Rejected'));
  assert.equal((await send({kind:'act',action:'fill',target:fresh.elements.find(e=>e.name==='Message Body'),text:'new draft',documentId:fresh.documentId,snapshotId:fresh.snapshotId,url:fresh.url})).ok,false);
});

test('native dropdowns and form guidance verify values without submitting',async({page})=>{
 await page.route('https://form-guide.test/**',r=>r.fulfill({body:'<form><label>Email<input type="email" required></label><label>Size<select required><option value="">Choose</option><option value="m">Medium</option><option value="l">Large</option><option disabled>Unavailable</option></select></label><label>Notes<textarea></textarea></label><button>Submit</button></form><form><label>Other<input></label></form>',contentType:'text/html'}));
 await page.goto('https://form-guide.test/');
 await page.evaluate(()=>{globalThis.chrome={runtime:{id:'test',onMessage:{addListener:fn=>globalThis.listener=fn}}};globalThis.submits=0;document.querySelector('form').onsubmit=e=>{e.preventDefault();submits++;};});
 await page.addScriptTag({path:fileURLToPath(new URL('../extension/content.js',import.meta.url))});
 const send=request=>page.evaluate(request=>new Promise(resolve=>listener({scope:'guidescreen',...request},{id:'test'},resolve)),request);
 let s=(await send({kind:'snapshot'})).result;
 const fill=(name,text,optionIndex)=>send({kind:'act',action:'fill',target:s.elements.find(e=>e.name===name),documentId:s.documentId,snapshotId:s.snapshotId,url:s.url,text,optionIndex});
 let reply=await fill('Email','invalid');assert.equal(reply.ok,true);assert.ok(reply.result.validationMessage);s=reply.result.snapshot;
 reply=await fill('Email','reader@example.org');assert.equal(reply.result.nextField.name,'Size');s=reply.result.snapshot;
 assert.equal((await fill('Size','',3)).ok,false);
 reply=await fill('Size','',2);assert.equal(reply.ok,true);assert.equal(reply.result.nextField.name,'Notes');assert.equal(await page.locator('select').inputValue(),'l');s=reply.result.snapshot;
 await page.locator('select option').nth(1).evaluate(el=>el.textContent='Changed choice');
 assert.equal((await fill('Size','',1)).ok,false);
 s=(await send({kind:'snapshot'})).result;
 reply=await fill('Notes','Please deliver after noon.');assert.equal(reply.result.nextField,null);assert.equal(reply.result.formActions.length,1);
 assert.equal(await page.evaluate(()=>submits),0);
});

test('address input outside a form exposes suggestions and nearby Search without activating either',async({page})=>{
 await page.route('https://address.test/**',r=>r.fulfill({body:'<div><label>Address<input role="combobox" aria-controls="suggestions"></label><button aria-label="Current location">Locate</button><button aria-label="Search">Go</button><ul id="suggestions" role="listbox" hidden><li role="option">123 Example Street</li></ul></div><button>Unrelated search</button>',contentType:'text/html'}));
 await page.goto('https://address.test/');
 await page.evaluate(()=>{globalThis.chrome={runtime:{id:'test',onMessage:{addListener:fn=>globalThis.listener=fn}}};globalThis.clicks=0;document.querySelector('[aria-label=Search]').onclick=()=>clicks++;document.querySelector('[role=option]').onclick=()=>{document.querySelector('input').value='123 Example Street';document.querySelector('ul').hidden=true;};});
 await page.addScriptTag({path:fileURLToPath(new URL('../extension/content.js',import.meta.url))});
 const send=request=>page.evaluate(request=>new Promise(resolve=>listener({scope:'guidescreen',...request},{id:'test'},resolve)),request);
 let s=(await send({kind:'snapshot'})).result;
 const fill=()=>send({kind:'act',action:'fill',text:'123 Example',target:s.elements.find(e=>e.name==='Address'),documentId:s.documentId,snapshotId:s.snapshotId,url:s.url});
 let reply=await fill();assert.equal(reply.ok,true);assert.deepEqual(reply.result.formActions.map(a=>a.label),['Search']);assert.equal(reply.result.formActions[0].nearby,true);assert.equal(await page.evaluate(()=>clicks),0);
 await page.evaluate(()=>{document.querySelector('input').oninput=()=>document.querySelector('ul').hidden=false;});
 s=(await send({kind:'snapshot'})).result;reply=await fill();assert.equal(reply.result.formActions[0].suggestion,true);s=reply.result.snapshot;
 const suggestion=s.elements.find(e=>e.role==='option');assert.ok(suggestion);
 const clicked=await send({kind:'act',action:'click',target:suggestion,documentId:s.documentId,snapshotId:s.snapshotId,url:s.url});assert.equal(clicked.ok,true);assert.equal(await page.locator('input').inputValue(),'123 Example Street');assert.equal(await page.evaluate(()=>clicks),0);
});

test('page scroll controls move viewport and scrolled snapshots prioritize visible controls and text',async({page})=>{
  await page.setViewportSize({width:900,height:600});
  const topButtons=Array.from({length:260},(_,i)=>`<button style="display:block;height:28px;margin:4px 0">Top Item ${i}</button>`).join('');
  const lowerButtons=Array.from({length:8},(_,i)=>`<button style="display:block;height:32px;margin:6px 0">Lower Deal ${i}</button>`).join('');
  await page.route('https://scroll.test/**',r=>r.fulfill({
    body:`<main><h1>Tall Catalog</h1><p>Opening banner text at the very top of the page.</p>${topButtons}<section id="lower"><h2>Lower Clearance Section</h2><p>Special lower section pricing: Asus Zenbook discounted to 799 dollars.</p>${lowerButtons}</section></main>`,
    contentType:'text/html'
  }));
  await page.goto('https://scroll.test/');
  await page.evaluate(()=>{globalThis.chrome={runtime:{id:'test',onMessage:{addListener:fn=>globalThis.listener=fn}}};});
  await page.addScriptTag({path:fileURLToPath(new URL('../extension/content.js',import.meta.url))});
  const send=request=>page.evaluate(request=>new Promise(resolve=>listener({scope:'guidescreen',...request},{id:'test'},resolve)),request);

  const topSnap=(await send({kind:'snapshot'})).result;
  assert.equal(topSnap.scroll.percent,0);
  assert.equal(topSnap.scroll.atTop,true);
  assert.ok(!topSnap.pageContent.text.startsWith('[Current scrolled view'));
  assert.equal(topSnap.elements.some(e=>e.name==='Lower Deal 0'),false);

  const upAtTop=(await send({kind:'scroll',direction:'up'})).result;
  assert.equal(upAtTop.moved,false);
  assert.equal(upAtTop.atTop,true);
  assert.match(upAtTop.message,/Already at the top/);

  const firstDown=(await send({kind:'scroll',direction:'down'})).result;
  assert.equal(firstDown.moved,true);
  assert.ok(firstDown.y > 0);
  assert.ok(firstDown.percent > 0);

  const toBottom=(await send({kind:'scroll',direction:'bottom'})).result;
  assert.equal(toBottom.atBottom,true);
  assert.equal(toBottom.percent,100);

  const scrolledSnap=(await send({kind:'snapshot'})).result;
  assert.equal(scrolledSnap.scroll.percent,100);
  assert.equal(scrolledSnap.scroll.atBottom,true);
  assert.ok(scrolledSnap.elements.some(e=>e.name==='Lower Deal 0'));
  assert.ok(scrolledSnap.elements.some(e=>e.name==='Lower Deal 7'));
  assert.match(scrolledSnap.pageContent.text,/^\[Current scrolled view \u2014 100% down the page\]/);
  assert.ok(scrolledSnap.pageContent.text.includes('Asus Zenbook discounted to 799 dollars'));
  assert.match(scrolledSnap.text,/^\[Current scrolled view \u2014 100% down the page\]/);

  const backUp=(await send({kind:'scroll',direction:'up'})).result;
  assert.equal(backUp.moved,true);
  assert.ok(backUp.y < toBottom.y);
});

test('content.js tags nav vs main content and heading links for deduplicated Main content links & items',async({page})=>{
  await page.route('https://video-list.test/**',r=>r.fulfill({
    body:`<header><a href="https://video-list.test/">Home</a><a href="https://video-list.test/shorts">Shorts</a></header><nav><a href="https://video-list.test/subs">Subscriptions</a></nav><main><div><a href="https://video-list.test/watch?v=1">1:45</a><h3><a href="https://video-list.test/watch?v=1">How do visually impaired people browse websites!?</a></h3><button aria-label="Action menu">...</button></div><div><a href="https://video-list.test/watch?v=2">2:28</a><h3><a href="https://video-list.test/watch?v=2">Browsing the Internet for the Visually Impaired</a></h3><button aria-label="Action menu">...</button></div></main>`,
    contentType:'text/html'
  }));
  await page.goto('https://video-list.test/');
  await page.evaluate(()=>{globalThis.chrome={runtime:{id:'test',onMessage:{addListener:fn=>globalThis.listener=fn}}};});
  await page.addScriptTag({path:fileURLToPath(new URL('../extension/content.js',import.meta.url))});
  const snap=(await page.evaluate(()=>new Promise(resolve=>listener({scope:'guidescreen',kind:'snapshot'},{id:'test'},resolve)))).result;
  const home=snap.elements.find(e=>e.name==='Home');
  const subs=snap.elements.find(e=>e.name==='Subscriptions');
  const video2=snap.elements.find(e=>e.name==='Browsing the Internet for the Visually Impaired');
  assert.equal(home.inNav,true);assert.equal(home.inMain,false);
  assert.equal(subs.inNav,true);assert.equal(subs.inMain,false);
  assert.equal(video2.inNav,false);assert.equal(video2.inMain,true);assert.equal(video2.inHeading,true);
  const {selectPageControls}=await import('../extension/core.js');
  const {matches}=selectPageControls(snap,{view:'items'});
  assert.deepEqual(matches.map(e=>e.name),['How do visually impaired people browse websites!?','Browsing the Internet for the Visually Impaired']);
});

test('content.js separates Best Buy and Amazon style filters from product items and protects items from filter-sidebar cap starvation',async({page})=>{
  const extraFacets=Array.from({length:85},(_,i)=>`<label><input type="checkbox"> Brand ${i}</label>`).join('');
  await page.route('https://shop-demo.test/**',r=>r.fulfill({
    body:`
      <header><a href="https://shop-demo.test/">Store Home</a><input type="search" aria-label="Search Best Buy"></header>
      <main>
        <div class="shop-search-facets" id="s-refinements" aria-label="Filters">
          <fieldset><legend>Availability</legend>
            <label><input type="checkbox" checked> In Stock</label>
            <label><input type="checkbox"> Free Shipping</label>
            <div role="checkbox" aria-checked="false" tabindex="0">On Sale</div>
          </fieldset>
          <a href="https://shop-demo.test/?rating=4">4 Stars &amp; Up</a>
          <a href="https://shop-demo.test/?price=500-750">$500 to $750</a>
          ${extraFacets}
        </div>
        <div class="s-desktop-toolbar">
          <label for="sort-sel">Sort by</label>
          <select id="sort-sel"><option>Best Match</option><option>Price Low to High</option></select>
        </div>
        <section class="product-grid">
          <article data-sku-id="1001">
            <a href="https://shop-demo.test/p/1001"><img alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></a>
            <h3><a href="https://shop-demo.test/p/1001">ASUS ROG Zephyrus G14 Laptop</a></h3>
            <label><input type="checkbox"> Compare</label>
            <button>Save</button>
          </article>
          <div data-component-type="s-search-result" data-asin="B00FILTER">
            <h2><a href="https://shop-demo.test/p/brita">Brita Water Filter Pitcher</a></h2>
            <label><input type="checkbox"> Compare</label>
            <button>Save</button>
          </div>
          <div data-component-type="s-search-result" data-asin="B00SONY">
            <h2><a href="https://shop-demo.test/p/sony">Sony WH-1000XM5 Headphones</a></h2>
            <button>Save</button>
          </div>
        </section>
      </main>`,
    contentType:'text/html'
  }));
  await page.goto('https://shop-demo.test/');
  await page.evaluate(()=>{globalThis.chrome={runtime:{id:'test',onMessage:{addListener:fn=>globalThis.listener=fn}}};});
  await page.addScriptTag({path:fileURLToPath(new URL('../extension/content.js',import.meta.url))});
  const snap=(await page.evaluate(()=>new Promise(resolve=>listener({scope:'guidescreen',kind:'snapshot'},{id:'test'},resolve)))).result;
  const {selectPageControls}=await import('../extension/core.js');
  const items=selectPageControls(snap,{view:'items'});
  const filters=selectPageControls(snap,{view:'filters'});
  assert.deepEqual(items.matches.map(e=>e.name),['ASUS ROG Zephyrus G14 Laptop','Brita Water Filter Pitcher','Sony WH-1000XM5 Headphones']);
  assert.ok(items.filterCount>=6);
  const filterNames=filters.matches.map(e=>e.name);
  assert.ok(filterNames.includes('In Stock'));
  assert.ok(filterNames.includes('Free Shipping'));
  assert.ok(filterNames.includes('On Sale'));
  assert.ok(filterNames.includes('4 Stars & Up'));
  assert.ok(filterNames.includes('Sort by'));
  assert.ok(!filterNames.includes('Brita Water Filter Pitcher'));
  assert.equal(filters.matches.find(e=>e.name==='In Stock').checked,true);
  assert.equal(filters.matches.find(e=>e.name==='Free Shipping').checked,false);
  const onSale=filters.matches.find(e=>e.name==='On Sale');
  const clicked=await page.evaluate(({target,documentId,snapshotId,url})=>new Promise(resolve=>listener({scope:'guidescreen',kind:'act',action:'click',target,documentId,snapshotId,url},{id:'test'},resolve)),{target:onSale,documentId:snap.documentId,snapshotId:snap.snapshotId,url:snap.url});
  assert.equal(clicked.ok,true);
});

test('Amazon-style persistent filter dialogs do not hide actionable product links',async({page})=>{
 const filters=Array.from({length:300},(_,i)=>`<label><input type="checkbox">Filter ${i}</label>`).join('');
 await page.route('https://shopping-dialog.test/**',r=>r.fulfill({body:`<div role="dialog" aria-modal="false"><button>Cart tool</button></div><div role="dialog" aria-label="Filters">${filters}</div><div data-component-type="s-search-result" data-asin="sample"><a href="/product"><h2>Example hoodie product</h2></a></div>`,contentType:'text/html'}));
 await page.goto('https://shopping-dialog.test/');
 await page.evaluate(()=>{globalThis.chrome={runtime:{id:'test',onMessage:{addListener:fn=>globalThis.listener=fn}}};globalThis.productClicks=0;document.querySelector('a').onclick=e=>{e.preventDefault();productClicks++;};});
 await page.addScriptTag({path:fileURLToPath(new URL('../extension/content.js',import.meta.url))});
 const send=request=>page.evaluate(request=>new Promise(resolve=>listener({scope:'guidescreen',...request},{id:'test'},resolve)),request);
 const s=(await send({kind:'snapshot'})).result;
 assert.equal(s.controlScope,null);
 const product=s.elements.find(e=>e.tag==='a' && e.name==='Example hoodie product');assert.ok(product);
 const {selectPageControls}=await import('../extension/core.js');assert.ok(selectPageControls(s).matches.some(e=>e.id===product.id));
 assert.equal((await send({kind:'act',action:'click',target:product,documentId:s.documentId,snapshotId:s.snapshotId,url:s.url})).ok,true);
 assert.equal(await page.evaluate(()=>productClicks),1);
 await page.locator('input').first().focus();
 assert.equal((await send({kind:'snapshot'})).result.controlScope,null);
 // A real modal must retain priority over the product grid.
 await page.evaluate(()=>{const el=document.createElement('div');el.role='dialog';el.setAttribute('aria-modal','true');el.setAttribute('aria-label','Confirm delivery');el.innerHTML='<button>Cancel</button>';document.body.prepend(el);});
 const modal=(await send({kind:'snapshot'})).result;assert.equal(modal.controlScope.label,'Confirm delivery');
});
