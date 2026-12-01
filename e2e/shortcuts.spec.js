import {test,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('every function button has a working keybind and read-aloud announces its shortcut',async({page})=>{
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('https://shortcuts.guidescreen.test/**',async route=>{
    const name=new URL(route.request().url()).pathname.slice(1)||'panel.html';
    if(!['panel.html','panel.css','panel.js','core.js','page-access.js','search.js','speech.js','capture.js','focus.js','focus-speech.js','task-layout.js','shortcuts.js','email-task.js'].includes(name))return route.fulfill({status:404,body:''});
    await route.fulfill({body:await readFile(new URL(`../extension/${name}`,import.meta.url)),contentType:name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html'});
  });
  await page.addInitScript(()=>{
    globalThis.spoken=[];globalThis.speechCancels=0;globalThis.actions=[];globalThis.browsingGranted=false;globalThis.runtimeListeners=[];
    Object.defineProperty(window,'speechSynthesis',{value:{
      cancel:()=>{globalThis.speechCancels++;},
      pause:()=>{},
      resume:()=>{},
      speak:u=>{globalThis.spoken.push(u.text);globalThis.lastUtterance=u;}
    }});
    window.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
    window.SpeechRecognition=class{start(){globalThis.mic=this;}stop(){this.onend?.();}abort(){this.onend?.();}};
    const snap={
      title:'Shortcut Coverage Portal',
      url:'https://course.test/',
      documentId:'doc',
      snapshotId:'snap',
      text:'Course home page content.',
      focus:null,
      elements:[
        {id:'upload',name:'Upload assignment',role:'button',tag:'button'},
        {id:'search-box',name:'Search box',role:'input',tag:'input',type:'search',textInput:true,readOnly:false},
        ...Array.from({length:10},(_,i)=>({id:`btn-${i}`,name:`Action ${i+1}`,role:'button',tag:'button'}))
      ],
      searchResults:[],
      contentRegions:[]
    };
    globalThis.testSnap=snap;
    globalThis.chrome={
      runtime:{
        id:'test',
        getURL:p=>`https://shortcuts.guidescreen.test/${p}`,
        onMessage:{addListener:fn=>globalThis.runtimeListeners.push(fn)},
        sendMessage:async message=>chrome.tabs.sendMessage(message.tabId,message.request)
      },
      commands:{
        getAll:async()=>[{name:'confirm-guide-step',shortcut:''},{name:'analyze-page',shortcut:'Alt+A'}]
      },
      windows:{
        getCurrent:async()=>({id:7})
      },
      storage:{
        local:{get:async()=>({mode:'demo',language:'en-US',autoRead:true,speakFocus:true,speakTyped:false}),set:async()=>{}},
        session:{get:async()=>({}),set:async()=>{}}
      },
      scripting:{executeScript:async()=>{}},
      permissions:{
        contains:async()=>!!globalThis.browsingGranted,
        remove:async()=>{globalThis.browsingGranted=false;return true;},
        request:async()=>{globalThis.browsingGranted=true;return true;}
      },
      tabs:{
        query:async()=>[{id:1,windowId:7,url:snap.url}],
        create:async()=>{},
        onActivated:{addListener:()=>{}},
        onUpdated:{addListener:()=>{}},
        sendMessage:async(id,request)=>{
          if(request.kind==='highlight' || request.kind==='clear-highlight')return {ok:true,result:{}};
          if(request.kind==='act'){
            globalThis.actions.push({action:request.action,targetId:request.target?.id,text:request.text});
            return {ok:true,result:{message:request.action==='focus'?'Focus moved to target.':request.action==='fill'?'Text filled. Nothing was submitted.':'One click sent.'}};
          }
          if(request.kind==='read-text')return {ok:true,result:{title:snap.title,url:snap.url,documentId:snap.documentId,text:snap.text,truncated:false}};
          globalThis.snapshotReads=(globalThis.snapshotReads||0)+1;
          return {ok:true,result:structuredClone(snap)};
        }
      }
    };
  });

  const readSpokenSince=start=>page.evaluate(n=>{
    for(let i=0;i<12 && globalThis.lastUtterance?.onend;i++){
      const fn=globalThis.lastUtterance.onend;
      globalThis.lastUtterance.onend=null;
      fn();
    }
    return globalThis.spoken.slice(n).join(' ').replace(/\s+/g,' ').trim();
  },start);

  await page.goto('https://shortcuts.guidescreen.test/panel.html');
  await page.waitForFunction(()=>!!document.getElementById('read-command-help'));

  // 0. Unbound Chrome command (e.g., conflict with another extension) shows a clear notice.
  await expect(page.locator('#shortcut-status')).toContainText(/did not assign Alt\+C.*Ctrl\+Enter/);

  // 1. Every static button in panel.html and #read-command-help must have a non-empty aria-keyshortcuts.
  const missingStatic=await page.evaluate(()=>[...document.querySelectorAll('button')]
    .filter(btn=>!(btn.getAttribute('aria-keyshortcuts') || '').trim())
    .map(btn=>btn.id || btn.textContent.trim()));
  assert.deepEqual(missingStatic,[]);

  // 2. Focus speech reads focused function buttons aloud WITH their spoken shortcuts.
  const focusExpectations=[
    ['#analyze',/Analyze this page\. button\. Alt plus A/],
    ['#prepare-search',/Search the internet \(Control plus Enter\)\. button\. Alt plus W/],
    ['#stop-read',/Stop reading\. button\. Alt plus S/],
    ['#pause-read',/Pause reading\. button\. Control plus Space/],
    ['#open-commands',/Help \/ Shortcuts \(Alt plus K\)\. button/],
    ['#read-welcome',/Read welcome message\. button\. Alt plus H/],
    ['#refresh',/Check the page again\. button\. Alt plus G/],
    ['#repeat',/Repeat status\. button\. Alt plus I/],
    ['#clear',/Clear log\. button\. Alt plus Shift plus C/]
  ];
  await page.locator('#other-tools').evaluate(el=>el.open=true);
  await page.locator('#help').evaluate(el=>el.open=true);
  await page.locator('#setup').evaluate(el=>el.open=true);
  await page.locator('details:has(#clear)').evaluate(el=>el.open=true);
  for(const [selector,pattern] of focusExpectations){
    const start=await page.evaluate(()=>spoken.length);
    await page.locator(selector).focus();
    await expect.poll(()=>readSpokenSince(start)).toMatch(pattern);
  }

  // 3. Shortcut help dialog announces shortcuts and supports Alt+R to read aloud.
  await page.keyboard.press('Alt+KeyK');
  await expect(page.locator('#command-menu')).toHaveAttribute('open','');
  await page.locator('#command-filter').fill('Stop reading');
  const helpStart=await page.evaluate(()=>spoken.length);
  await page.keyboard.press('Alt+KeyR');
  await expect.poll(()=>readSpokenSince(helpStart)).toMatch(/Stop reading\..*Shortcut: Alt plus S/);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#command-menu').evaluate(el=>el.open),false);

  // 4. Dedicated function keybinds actually work.
  // Alt+H reads welcome message.
  const welcomeStart=await page.evaluate(()=>spoken.length);
  await page.keyboard.press('Alt+KeyH');
  await expect.poll(()=>readSpokenSince(welcomeStart)).toMatch(/Welcome to GuideScreen.*Alt plus A/);

  // Alt+S stops reading.
  const cancelsBeforeStop=await page.evaluate(()=>speechCancels);
  await page.keyboard.press('Alt+KeyS');
  assert.ok(await page.evaluate(()=>speechCancels)>cancelsBeforeStop);

  // Alt+W prepares search, Alt+Z cancels search.
  await page.locator('#goal').fill('sfu library');
  await page.keyboard.press('Alt+KeyW');
  await expect(page.locator('#search-proposal')).toBeVisible();
  await page.keyboard.press('Alt+KeyZ');
  await expect(page.locator('#search-proposal')).toBeHidden();

  // Alt+G checks page again (analyzes), Alt+2 selects option, Alt+O focuses target, Alt+Z cancels step.
  const readsBeforeG=await page.evaluate(()=>globalThis.snapshotReads || 0);
  await page.keyboard.press('Alt+KeyG');
  await expect.poll(()=>page.evaluate(()=>globalThis.snapshotReads || 0)).toBeGreaterThan(readsBeforeG);
  await page.locator('#choices button').first().waitFor();
  const missingChoices=await page.evaluate(()=>[...document.querySelectorAll('#choices button')].slice(0,9).filter(b=>!b.getAttribute('aria-keyshortcuts')).length);
  assert.equal(missingChoices,0);
  await page.keyboard.press('Alt+Digit2');
  await expect(page.locator('#proposal')).toBeVisible();
  await page.keyboard.press('Alt+KeyZ');
  await expect(page.locator('#proposal')).toBeHidden();
  await page.keyboard.press('Alt+Digit2');
  await expect(page.locator('#proposal')).toBeVisible();
  await page.keyboard.press('Alt+KeyO');
  await expect.poll(()=>page.evaluate(()=>actions.at(-1)?.action)).toBe('focus');

  // Alt+F lists fields, Alt+1 selects field, Ctrl+Enter fills field, and background confirm-guide-step also fills field.
  await page.keyboard.press('Alt+KeyF');
  await page.locator('#fields button').first().waitFor();
  assert.equal(await page.locator('#fields button').first().getAttribute('aria-keyshortcuts'),'Alt+1');
  await page.keyboard.press('Alt+Digit1');
  await expect(page.locator('#field-text')).toBeFocused();
  await page.locator('#field-text').fill('asus laptop');
  await page.keyboard.press('Control+Enter');
  await expect.poll(()=>page.evaluate(()=>actions.at(-1))).toEqual({action:'fill',targetId:'search-box',text:'asus laptop'});

  // Background chrome.commands confirm-guide-step message also triggers fill-field.
  await page.keyboard.press('Alt+KeyF');
  await page.locator('#fields button').first().waitFor();
  await page.keyboard.press('Alt+Digit1');
  await page.locator('#field-text').fill('lenovo laptop');
  await page.evaluate(()=>{for(const fn of globalThis.runtimeListeners)fn({kind:'confirm-guide-step',windowId:7},{id:'test'},()=>{});});
  await expect.poll(()=>page.evaluate(()=>actions.at(-1))).toEqual({action:'fill',targetId:'search-box',text:'lenovo laptop'});

  // Alt+L lists controls, every page control has Alt+1..8, Alt+N / Alt+U paginate, Alt+1 selects.
  await page.keyboard.press('Alt+KeyL');
  await page.locator('#page-controls button').first().waitFor();
  const controlShortcuts=await page.evaluate(()=>[...document.querySelectorAll('#page-controls button')].map(b=>b.getAttribute('aria-keyshortcuts')));
  assert.deepEqual(controlShortcuts,['Alt+1','Alt+2','Alt+3','Alt+4','Alt+5','Alt+6','Alt+7','Alt+8']);
  await page.keyboard.press('Alt+KeyN');
  await expect(page.locator('#controls-status')).toContainText('Showing 9');
  await page.keyboard.press('Alt+KeyU');
  await expect(page.locator('#controls-status')).toContainText('Showing 1');
  await page.keyboard.press('Alt+Digit1');
  await expect(page.locator('#proposal')).toBeVisible();
  await page.keyboard.press('Alt+KeyZ');

  // Alt+I repeats status.
  const repeatStart=await page.evaluate(()=>spoken.length);
  await page.keyboard.press('Alt+KeyI');
  await expect.poll(()=>readSpokenSince(repeatStart)).toMatch(/\S/);

  // Alt+Shift+A grants browsing access, Alt+Shift+R revokes it, Alt+Shift+C clears log.
  await page.keyboard.press('Alt+Shift+KeyA');
  await expect.poll(()=>page.evaluate(()=>browsingGranted)).toBe(true);
  await page.keyboard.press('Alt+Shift+KeyR');
  await expect.poll(()=>page.evaluate(()=>browsingGranted)).toBe(false);
  await page.keyboard.press('Alt+Shift+KeyC');
  await page.locator('#status').waitFor();
  await expect(page.locator('#status')).toContainText('Session log cleared');

  assert.deepEqual(errors,[]);
});
