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
    globalThis.spoken=[];globalThis.speechCancels=0;globalThis.actions=[];globalThis.scrolls=[];globalThis.browsingGranted=false;globalThis.runtimeListeners=[];
    Object.defineProperty(window,'speechSynthesis',{value:{
      cancel:()=>{globalThis.speechCancels++;},
      pause:()=>{},
      resume:()=>{},
      speak:u=>{globalThis.spoken.push(u.text);globalThis.lastUtterance=u;}
    }});
    window.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
    window.SpeechRecognition=class{start(){globalThis.mic=this;}stop(){this.onend?.();}abort(){this.onend?.();}};
    let scrollY=0;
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
          if(request.kind==='scroll'){
            globalThis.scrolls.push(request.direction);
            const prevY=scrollY;
            scrollY=request.direction==='down'?Math.min(1200,scrollY+600):Math.max(0,scrollY-600);
            const percent=Math.round((scrollY/1200)*100);
            const atTop=scrollY===0,atBottom=scrollY>=1200,moved=scrollY!==prevY;
            const message=atTop
              ?'Scrolled up to the top of the page (0%). Press Alt+A to analyze this view or Alt+L to find controls.'
              :atBottom
              ?'Scrolled to the bottom of the page (100%). Press Alt+A to analyze this view or Alt+L to find controls.'
              :`Scrolled ${request.direction} (${percent}% of page). Press Alt+A to analyze this view or Alt+L to find controls.`;
            return {ok:true,result:{direction:request.direction,y:scrollY,maxY:1200,percent,atTop,atBottom,moved,message}};
          }
          if(request.kind==='act'){
            globalThis.actions.push({action:request.action,targetId:request.target?.id,text:request.text});
            return {ok:true,result:{message:request.action==='focus'?'Focus moved to target.':request.action==='fill'?'Text filled. Nothing was submitted.':'One click sent.'}};
          }
          if(request.kind==='read-text')return {ok:true,result:{title:snap.title,url:snap.url,documentId:snap.documentId,text:snap.text,truncated:false}};
          globalThis.snapshotReads=(globalThis.snapshotReads||0)+1;
          const out=structuredClone(snap);
          out.scroll={y:scrollY,maxY:1200,percent:Math.round((scrollY/1200)*100),atTop:scrollY===0,atBottom:scrollY>=1200};
          if(scrollY>0){
            out.elements=[
              {id:'lower-video',name:'Lower Page Video',role:'link',tag:'a',href:'https://course.test/lower'},
              ...out.elements
            ];
          }
          return {ok:true,result:out};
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
    ['#scroll-up',/Scroll page up\. button\. Alt plus Page Up/],
    ['#scroll-down',/Scroll page down\. button\. Alt plus Page Down/],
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

  // 2b. Tab / Shift+Tab from document.body stays trapped inside GuideScreen instead of escaping.
  await page.evaluate(()=>document.activeElement?.blur());
  await page.keyboard.press('Shift+Tab');
  assert.equal(await page.evaluate(()=>!!document.activeElement?.closest('main')),true);
  await page.evaluate(()=>document.activeElement?.blur());
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(()=>!!document.activeElement?.closest('main')),true);

  // 3. Shortcut help dialog groups available controls first, supports categories, synonyms, keyboard nav, focus trap, and Alt+R.
  await page.locator('#analyze').focus();
  await page.keyboard.press('Alt+KeyK');
  await expect(page.locator('#command-menu')).toHaveAttribute('open','');
  const groupLabels=await page.locator('#command-list optgroup').evaluateAll(els=>els.map(e=>e.label));
  assert.equal(groupLabels[0],'Available in current step');
  assert.ok(groupLabels.at(-1).startsWith('Unavailable in this step'));
  await expect(page.locator('#command-count')).toContainText(/ready now.*total/);

  // Shift+Tab from first control in #command-menu wraps inside #command-menu.
  await expect(page.locator('#command-filter')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  assert.equal(await page.evaluate(()=>!!document.activeElement?.closest('#command-menu')),true);
  await page.keyboard.press('Tab');
  await expect(page.locator('#command-filter')).toBeFocused();

  // Category filter hides unavailable controls when set to "Available now".
  await page.locator('#command-category').selectOption('available');
  assert.equal(await page.locator('#command-list option:disabled').count(),0);
  await page.locator('#command-category').selectOption('all');

  // Synonym search ("quiet") matches Stop reading and updates dynamic Run button + Alt+R speech.
  await page.locator('#command-filter').fill('quiet');
  await expect(page.locator('#run-command')).toHaveText('Use: Stop reading (Enter)');
  await expect(page.locator('#run-command')).toBeEnabled();
  const helpStart=await page.evaluate(()=>spoken.length);
  await page.keyboard.press('Alt+KeyR');
  await expect.poll(()=>readSpokenSince(helpStart)).toMatch(/Stop reading\..*Shortcut: Alt plus S/);

  // Keyboard navigation between filter and list (ArrowDown -> list, ArrowUp at top -> filter, / -> filter).
  await page.locator('#command-filter').focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#command-list')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('#command-filter')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('/');
  await expect(page.locator('#command-filter')).toBeFocused();

  // Conflict & focus-recovery questions give helpful guidance and disable Run when nothing matches.
  await page.locator('#command-filter').fill('why is alt+c not working');
  await expect(page.locator('#command-help')).toContainText(/chrome:\/\/extensions\/shortcuts.*Ctrl\+Enter/);
  await page.locator('#command-filter').fill('force focus');
  await expect(page.locator('#command-help')).toContainText(/Shift\+F6 or F6/);
  await page.locator('#command-filter').fill('zzzzzz-no-match');
  await expect(page.locator('#run-command')).toBeDisabled();
  await expect(page.locator('#run-command')).toHaveText('No matching control');

  // Pressing Escape closes the dialog and restores focus back to #analyze.
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#command-menu').evaluate(el=>el.open),false);
  await expect(page.locator('#analyze')).toBeFocused();

  // Double-clicking an enabled option runs it and closes the dialog.
  await page.keyboard.press('Alt+KeyK');
  await page.locator('#command-filter').fill('Stop reading');
  const cancelsBeforeDbl=await page.evaluate(()=>speechCancels);
  await page.locator('#command-list').dblclick();
  assert.equal(await page.locator('#command-menu').evaluate(el=>el.open),false);
  assert.ok(await page.evaluate(()=>speechCancels)>cancelsBeforeDbl);

  // 4. Dedicated function keybinds actually work.
  // Alt+PageDown and Alt+PageUp scroll the active webpage without leaving GuideScreen.
  await page.keyboard.press('Alt+PageDown');
  await expect.poll(()=>page.evaluate(()=>scrolls)).toEqual(['down']);
  await expect(page.locator('#status')).toContainText('Scrolled down (50% of page)');
  await page.keyboard.press('Alt+PageUp');
  await expect.poll(()=>page.evaluate(()=>scrolls)).toEqual(['down','up']);
  await expect(page.locator('#status')).toContainText('Scrolled up to the top');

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

  // Alt+G checks page again (analyzes), Alt+2 selects option, Escape stops speech first then cancels step, Alt+O focuses target.
  const readsBeforeG=await page.evaluate(()=>globalThis.snapshotReads || 0);
  await page.keyboard.press('Alt+KeyG');
  await expect.poll(()=>page.evaluate(()=>globalThis.snapshotReads || 0)).toBeGreaterThan(readsBeforeG);
  await page.locator('#choices button').first().waitFor();
  const missingChoices=await page.evaluate(()=>[...document.querySelectorAll('#choices button')].slice(0,9).filter(b=>!b.getAttribute('aria-keyshortcuts')).length);
  assert.equal(missingChoices,0);
  await page.keyboard.press('Alt+Digit2');
  await expect(page.locator('#proposal')).toBeVisible();
  // While speaking selection advice, first Escape stops speech without cancelling the proposal; second Escape cancels it.
  await expect(page.locator('#speech-state')).toHaveText('Reading aloud...');
  await page.keyboard.press('Escape');
  await expect(page.locator('#speech-state')).toHaveText('Reading finished or stopped.');
  await expect(page.locator('#proposal')).toBeVisible();
  await expect(page.locator('#status')).toContainText('Reading stopped');
  await page.keyboard.press('Escape');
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

  // Alt+L lists controls (including text fields), reads items 1-8 aloud, supports Alt+N / Alt+U / Alt+R, smart auto-scroll at end of Alt+N, and Up/Down Arrow navigation.
  const listStart=await page.evaluate(()=>spoken.length);
  await page.keyboard.press('Alt+KeyL');
  await page.locator('#page-controls button').first().waitFor();
  await expect.poll(()=>readSpokenSince(listStart)).toMatch(/Main content links & items\. Showing 1 to 8 of 12\..*1, Upload assignment\. 2, Search box\..*Alt plus N for more/);
  const controlShortcuts=await page.evaluate(()=>[...document.querySelectorAll('#page-controls button')].map(b=>b.getAttribute('aria-keyshortcuts')));
  assert.deepEqual(controlShortcuts,['Alt+1','Alt+2','Alt+3','Alt+4','Alt+5','Alt+6','Alt+7','Alt+8']);

  // ArrowDown from filter box enters #page-controls; ArrowDown/Up browse; Escape returns to filter box.
  await expect(page.locator('#controls-filter')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#page-controls button').nth(0)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#page-controls button').nth(1)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('#page-controls button').nth(0)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('#controls-filter')).toBeFocused();
  assert.equal(await page.locator('#page-controls button').count(),8);

  // Text fields view inside Alt+L selects Search box directly into #field-editor.
  await page.locator('#controls-view').selectOption('fields');
  await expect(page.locator('#page-controls button')).toHaveCount(1);
  await expect(page.locator('#page-controls button').first()).toContainText('Search box');
  await page.keyboard.press('Alt+Digit1');
  await expect(page.locator('#field-text')).toBeFocused();
  await page.keyboard.press('Alt+KeyZ');
  await page.locator('#controls-view').selectOption('items');

  // Alt+N reads next page (9-12) aloud and switches button to "Scroll down for more controls".
  const nextStart=await page.evaluate(()=>spoken.length);
  await page.keyboard.press('Alt+KeyN');
  await expect(page.locator('#controls-status')).toContainText('Showing 9');
  await expect(page.locator('#controls-next')).toHaveText('Scroll down for more controls');
  await expect.poll(()=>readSpokenSince(nextStart)).toMatch(/Showing 9 to 12 of 12\..*1, Action 7\..*Alt plus N to scroll down for more or Alt plus U for previous/);
  const repeatListStart=await page.evaluate(()=>spoken.length);
  await page.keyboard.press('Alt+KeyR');
  await expect.poll(()=>readSpokenSince(repeatListStart)).toMatch(/Showing 9 to 12 of 12\..*Action 7/);

  // Pressing Alt+N at the end of the list automatically scrolls the page down and reads the newly visible controls aloud.
  const autoScrollStart=await page.evaluate(()=>spoken.length);
  await page.keyboard.press('Alt+KeyN');
  await expect.poll(()=>page.evaluate(()=>scrolls.at(-1))).toBe('down');
  await expect(page.locator('#page-controls button').first()).toContainText('Lower Page Video');
  await expect.poll(()=>readSpokenSince(autoScrollStart)).toMatch(/Scrolled down \(50% of page\)\. Main content links & items\..*1, Lower Page Video/);

  // Scroll back up so page 1 tests work cleanly, then verify Alt+N / Alt+U and voice commands ("controls", "next", "previous").
  await page.keyboard.press('Alt+PageUp');
  await page.keyboard.press('Alt+KeyL');
  await page.locator('#page-controls button').first().waitFor();
  await page.keyboard.press('Alt+KeyN');
  await expect(page.locator('#controls-status')).toContainText('Showing 9');
  const prevStart=await page.evaluate(()=>spoken.length);
  await page.keyboard.press('Alt+KeyU');
  await expect(page.locator('#controls-status')).toContainText('Showing 1');
  await expect.poll(()=>readSpokenSince(prevStart)).toMatch(/Showing 1 to 8 of 12\..*Upload assignment/);
  await page.keyboard.press('Alt+Digit1');
  await expect(page.locator('#proposal')).toBeVisible();
  await page.keyboard.press('Alt+KeyZ');

  // Voice commands: "controls", "next", "previous".
  await page.keyboard.press('Alt+KeyV');
  await page.evaluate(()=>globalThis.mic.onresult({results:[[{transcript:'controls'}]]}));
  await expect(page.locator('#controls-status')).toContainText('Showing 1');
  await page.keyboard.press('Alt+KeyV');
  await page.evaluate(()=>globalThis.mic.onresult({results:[[{transcript:'next'}]]}));
  await expect(page.locator('#controls-status')).toContainText('Showing 9');
  await page.keyboard.press('Alt+KeyV');
  await page.evaluate(()=>globalThis.mic.onresult({results:[[{transcript:'previous'}]]}));
  await expect(page.locator('#controls-status')).toContainText('Showing 1');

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

test('Alt+L separates shopping filters from product items with Alt+J toggle and voice filters/items commands',async({page})=>{
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('https://shop-panel.guidescreen.test/**',async route=>{
    const name=new URL(route.request().url()).pathname.slice(1)||'panel.html';
    if(!['panel.html','panel.css','panel.js','core.js','page-access.js','search.js','speech.js','capture.js','focus.js','focus-speech.js','task-layout.js','shortcuts.js','email-task.js'].includes(name))return route.fulfill({status:404,body:''});
    await route.fulfill({body:await readFile(new URL(`../extension/${name}`,import.meta.url)),contentType:name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html'});
  });
  await page.addInitScript(()=>{
    globalThis.spoken=[];
    Object.defineProperty(window,'speechSynthesis',{value:{
      cancel:()=>{},pause:()=>{},resume:()=>{},
      speak:u=>{globalThis.spoken.push(u.text);globalThis.lastUtterance=u;}
    }});
    window.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
    window.SpeechRecognition=class{start(){globalThis.mic=this;}stop(){this.onend?.();}abort(){this.onend?.();}};
    const snap={
      title:'Best Buy — Laptops',
      url:'https://www.bestbuy.test/search?q=laptop',
      documentId:'doc-shop',
      snapshotId:'snap-shop',
      text:'Laptops',
      focus:null,
      elements:[
        {id:'f1',name:'In Stock',role:'checkbox',tag:'input',type:'checkbox',checked:true,inNav:false,inMain:true,inFilter:true},
        {id:'f2',name:'Free Shipping',role:'checkbox',tag:'input',type:'checkbox',checked:false,inNav:false,inMain:true,inFilter:true},
        {id:'f3',name:'Sort by',role:'select',tag:'select',dropdown:true,options:[{index:0,label:'Best Match',disabled:false},{index:1,label:'Price Low to High',disabled:false}],selectedIndex:0,inNav:false,inMain:true,inFilter:true},
        {id:'p1',name:'ASUS ROG Zephyrus G14',role:'link',tag:'a',href:'https://www.bestbuy.test/p/1',inNav:false,inMain:true,inFilter:false,inHeading:true},
        {id:'p2',name:'Brita Water Filter Pitcher',role:'link',tag:'a',href:'https://www.bestbuy.test/p/2',inNav:false,inMain:true,inFilter:false,inHeading:true}
      ],
      searchResults:[],
      contentRegions:[]
    };
    globalThis.chrome={
      runtime:{id:'test',getURL:p=>`https://shop-panel.guidescreen.test/${p}`,onMessage:{addListener:()=>{}},sendMessage:async m=>chrome.tabs.sendMessage(m.tabId,m.request)},
      commands:{getAll:async()=>[]},
      windows:{getCurrent:async()=>({id:9})},
      storage:{local:{get:async()=>({mode:'demo',language:'en-US',autoRead:true,speakFocus:false,speakTyped:false}),set:async()=>{}},session:{get:async()=>({}),set:async()=>{}}},
      scripting:{executeScript:async()=>{}},
      permissions:{contains:async()=>true,remove:async()=>true,request:async()=>true},
      tabs:{
        query:async()=>[{id:1,windowId:9,url:snap.url}],
        create:async()=>{},onActivated:{addListener:()=>{}},onUpdated:{addListener:()=>{}},
        sendMessage:async(id,request)=>{
          if(request.kind==='highlight' || request.kind==='clear-highlight')return {ok:true,result:{}};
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

  await page.goto('https://shop-panel.guidescreen.test/panel.html');
  await page.waitForFunction(()=>!!document.getElementById('controls-filters'));

  // Alt+L shows ONLY the 2 product items, and announces 3 filters separated (Alt+J).
  const itemsStart=await page.evaluate(()=>spoken.length);
  await page.keyboard.press('Alt+KeyL');
  await expect(page.locator('#page-controls button')).toHaveCount(2);
  await expect(page.locator('#controls-filters')).toBeVisible();
  await expect(page.locator('#controls-filters')).toHaveText('Filters & sort (3)');
  await expect.poll(()=>readSpokenSince(itemsStart)).toMatch(/1, ASUS ROG Zephyrus G14\. 2, Brita Water Filter Pitcher\..*3 filters separated; press Alt plus J for filters and sort\./);

  // Alt+J switches to Filters & sort and announces checked/unchecked states.
  const filtersStart=await page.evaluate(()=>spoken.length);
  await page.keyboard.press('Alt+KeyJ');
  await expect(page.locator('#page-controls button')).toHaveCount(3);
  await expect(page.locator('#controls-filters')).toHaveText('Back to page items');
  await expect(page.locator('#page-controls button').nth(0)).toContainText('In Stock (checkbox) — checked');
  await expect(page.locator('#page-controls button').nth(1)).toContainText('Free Shipping (checkbox) — unchecked');
  await expect.poll(()=>readSpokenSince(filtersStart)).toMatch(/Filters & sort\. Showing 1 to 3 of 3\. 1, In Stock, checked\. 2, Free Shipping, unchecked\. 3, Sort by\./);

  // Alt+J switches back to product items.
  await page.keyboard.press('Alt+KeyJ');
  await expect(page.locator('#page-controls button')).toHaveCount(2);
  await expect(page.locator('#page-controls button').first()).toContainText('ASUS ROG Zephyrus G14');

  // Voice commands "filters" and "items" jump directly between views.
  await page.keyboard.press('Alt+KeyV');
  await page.evaluate(()=>globalThis.mic.onresult({results:[[{transcript:'filters'}]]}));
  await expect(page.locator('#controls-view')).toHaveValue('filters');
  await expect(page.locator('#page-controls button')).toHaveCount(3);
  await page.keyboard.press('Alt+KeyV');
  await page.evaluate(()=>globalThis.mic.onresult({results:[[{transcript:'items'}]]}));
  await expect(page.locator('#controls-view')).toHaveValue('items');
  await expect(page.locator('#page-controls button')).toHaveCount(2);

  assert.deepEqual(errors,[]);
});
