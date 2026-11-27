import {validatePlan, demoPlan, compareSnapshots} from './core.js';
import {readPageSnapshot} from './page-access.js';
import {SEARCH_ORIGIN,searchURL,waitForSearch} from './search.js';
import {createReader,voiceCommand} from './speech.js';
import {optionalScreenshot} from './capture.js';
import {installSidebarFocus} from './focus.js';
const $ = id => document.getElementById(id);
let pageEntryMode=false;
for(const event of ['focusin','pointerdown','keydown'])document.querySelector('main').addEventListener(event,()=>{pageEntryMode=false;},true);
installSidebarFocus({root:document.querySelector('main'),enabled:()=>$('keep-focus').checked && !pageEntryMode,fallback:()=>$('choices').querySelector('button') || $('stop')});
$('keep-focus').addEventListener('change',()=>chrome.storage.local.set({keepFocus:$('keep-focus').checked}));
$('return-page').addEventListener('click',async()=>{
  reader.stop();recognition?.abort();
  try{
    const tab=await currentTab();
    await chrome.scripting.executeScript({target:{tabId:tab.id},func:()=>{
      window.focus();
      const active=document.activeElement;
      if(active && active!==document.body){active.focus();return;}
      const body=document.body,previous=body.getAttribute('tabindex');
      body.tabIndex=-1;body.focus();
      if(previous===null)body.removeAttribute('tabindex');else body.setAttribute('tabindex',previous);
    }});
  }catch{status('Could not return focus to this page. Use Chrome’s F6 shortcut to switch browser areas.');}
});
let spokenPlan='',displayOptions=[];
const reader=createReader({onState:state=>{
  $('speech-state').textContent=({idle:'Reading finished or stopped.',speaking:'Reading aloud...',paused:'Paused.',unavailable:'Speech is unavailable. Use a screen reader or the text below.',error:'Reading failed. Try Read again or use a screen reader.'})[state];
  $('pause-read').textContent=state==='paused'?'Resume reading':'Pause reading';
  if(state==='error' || state==='unavailable')$('status').setAttribute('aria-live','polite');
}});
function say(text,manual=false){if(manual || $('auto-read').checked)reader.speak(text,{lang:$('language').value,rate:Number($('speech-rate').value)});}
$('read-again').addEventListener('click',()=>say(spokenPlan || 'Analyze a page first.',true));
$('pause-read').addEventListener('click',()=>reader.state==='paused'?reader.resume():reader.pause());
$('stop-read').addEventListener('click',()=>reader.stop());
function syncReading(){ $('status').setAttribute('aria-live',$('auto-read').checked && reader.available?'off':'polite'); }
for(const id of ['auto-read','speech-rate','continue-reading'])$(id).addEventListener('change',()=>{
  reader.stop();syncReading();
  chrome.storage.local.set({autoRead:$('auto-read').checked,speechRate:$('speech-rate').value,continueReading:$('continue-reading').checked});
});
const browsingOrigins=['http://*/*','https://*/*'];
async function updateAccessStatus(){
  const granted=await chrome.permissions.contains({origins:browsingOrigins});
  $('access-status').textContent=granted?'Browsing access is enabled.':'Browsing access is off. Use the toolbar icon for temporary access.';
  $('grant-browsing').disabled=granted;
  $('revoke-browsing').disabled=!granted;
}
$('grant-browsing').addEventListener('click',async()=>{
  try{
    const granted=await chrome.permissions.request({origins:browsingOrigins});
    await updateAccessStatus();
    status(granted?'Access granted. Select Analyze this page to continue.':'Access not granted. Use the toolbar icon for temporary access.');
  }catch(error){status(`Could not grant access: ${error.message}`);}
});
$('revoke-browsing').addEventListener('click',async()=>{
  stop();
  try{await chrome.permissions.remove({origins:browsingOrigins});await updateAccessStatus();}
  catch(error){status(`Could not remove access: ${error.message}`);}
});
chrome.permissions.onAdded?.addListener(()=>updateAccessStatus().catch(()=>{}));
chrome.permissions.onRemoved?.addListener(()=>updateAccessStatus().catch(()=>{}));
let snapshot, boundTab, selected, revision = 0, controller, recognition, busy = false;
let pendingSearch=null;
let previewSerial=0,previewQueue=Promise.resolve();
function previewTarget(target) {
  const serial=++previewSerial,tabId=boundTab,before=snapshot;
  previewQueue=previewQueue.catch(()=>{}).then(async()=>{
    if(serial!==previewSerial || !tabId)return;
    if(!target){await message(tabId,{kind:'clear-highlight'}).catch(()=>{});return;}
    if(busy || !before || (await currentTab()).id!==tabId || serial!==previewSerial)return;
    try {
      await message(tabId,{kind:'highlight',target,documentId:before.documentId,snapshotId:before.snapshotId,url:before.url});
    }catch(error){if(serial===previewSerial)status(`Could not highlight target: ${error.message}`);}
  }).catch(()=>{});
}
function restorePreview() {
  const button=document.activeElement.closest?.('#choices button');
  const target=button && snapshot?.elements.find(e=>e.id===button.dataset.targetId);
  previewTarget(target || selected || null);
}
const events = [], startedAt = Date.now();
const record = (type, extra = {}) => events.push({elapsedMs: Date.now()-startedAt,type,...extra});
const status = text => { $('status').textContent = text;say(text); };
function clearProposal() {selected = null;$('field-text').value=''; $('proposal').hidden = true;previewTarget(null);}
$('fill-field').addEventListener('click',async()=>{
  if(busy || !selected?.textInput || selected.type==='password')return;
  const target=selected,before=snapshot,tabId=boundTab,run=++revision,text=$('field-text').value;
  setBusy(true);$('fill-status').textContent='Filling the selected webpage field...';
  try{
    if((await currentTab()).id!==tabId)throw Error('The active tab changed. Find fields again.');
    const result=await message(tabId,{kind:'act',action:'fill',text,target,documentId:before.documentId,snapshotId:before.snapshotId,url:before.url});
    if(run!==revision)return;
    $('field-text').value='';$('fill-status').textContent=result.message;
    status(result.message);record('field_filled');
  }catch(error){if(run===revision){$('fill-status').textContent=error.message;status(error.message);}}
  finally{if(run===revision){setBusy(false);$('fill-field').disabled=true;$('list-fields').focus();}}
});
function clearPlan() { reader.stop();spokenPlan='';displayOptions=[];clearProposal(); $('choices').replaceChildren();$('fields').replaceChildren();$('fields-status').textContent='Find fields to refresh the list.'; pendingSearch=null; $('search-proposal').hidden=true; }
function renderFields(){
  $('fields').replaceChildren();
  const fields=snapshot.elements.filter(e=>e.textInput);
  $('fields-status').textContent=fields.length?`${fields.length} detected text fields. Hidden fields and embedded frames may not be included.`:'No visible text fields detected on this page.';
  for(const field of fields){
    const button=document.createElement('button');
    button.textContent=`${field.name} (${field.type || field.tag})${field.readOnly?' — read-only':field.disabled?' — disabled':''}`;
    if(field.placeholder)button.append(` — Hint: ${field.placeholder}`);
    button.disabled=field.readOnly || field.disabled;
    button.dataset.targetId=field.id;
    button.addEventListener('focus',()=>previewTarget(field));
    button.addEventListener('click',()=>choose({targetId:field.id,reason:'You selected this text field from the page.'}));
    $('fields').append(button);
  }
}
$('list-fields').addEventListener('click',async()=>{
  controller?.abort();const run=++revision;clearPlan();setBusy(true);
  try{
    const tab=await currentTab(),next=await readPage(tab);
    if(run!==revision)return;
    if((await currentTab()).id!==tab.id)throw Error('The tab changed. Find fields again.');
    snapshot=next;boundTab=tab.id;renderFields();
    status('Text fields ready. Select a field, then confirm to type. No AI request was sent.');
  }catch(error){if(run===revision)status(error.message);}
  finally{if(run===revision){setBusy(false);($('fields').querySelector('button:not(:disabled)') || $('list-fields')).focus();}}
});
function setBusy(value) {
  busy = value;
  for (const id of ['analyze','refresh','focus','click','prepare-search','confirm-search','list-fields','fill-field']) $(id).disabled = value;
  $('choices').inert = value;
  $('fields').inert=value;
}
async function currentTab() {
  const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
  if (!tab?.id) throw new Error('No active page found.');
  return tab;
}
async function readPage(tab) {
  return readPageSnapshot(tab);
}
async function message(tabId, data) {
  const response = await chrome.tabs.sendMessage(tabId,{scope:'guidescreen',...data},{frameId:0});
  if (!response?.ok) throw new Error(response?.error || 'The page did not respond.');
  return response.result;
}
async function prepareSearch() {
  const query=$('goal').value.trim();
  try {
    searchURL(query);
    controller?.abort();const run=++revision;clearPlan();setBusy(false);
    const tab=await currentTab();
    if(run!==revision)return;
    pendingSearch={query,tabId:tab.id};
    $('search-query').textContent=query;$('search-proposal').hidden=false;
    status(`Search for: ${query}. Press Control+Enter again, or press Speak and say confirm.`);$('confirm-search').focus();
  }catch(error){status(error.message);}
}
async function confirmSearch() {
  if(!pendingSearch || busy)return;
  const proposal=pendingSearch,autoAnalyze=$('search-analyze').checked;
  controller?.abort();controller=new AbortController();
  const signal=controller.signal,run=++revision;
  clearPlan();setBusy(true);
  try {
    // Request optional access directly within this click's user gesture.
    if(autoAnalyze && !await chrome.permissions.contains({origins:[SEARCH_ORIGIN]}) && !await chrome.permissions.request({origins:[SEARCH_ORIGIN]}))
      throw new Error('Search access was not granted. No search was started. Try without automatic analysis.');
    if(run!==revision)return;
    if((await currentTab()).id!==proposal.tabId)throw new Error('The tab changed. Confirm your search again.');
    if(run!==revision)return;
    snapshot=null;boundTab=proposal.tabId;
    $('overview').textContent='Waiting for search results.';$('context').textContent='';
    status('Opening Google search...');
    await chrome.tabs.update(proposal.tabId,{url:searchURL(proposal.query)});
    if(run!==revision)return;
    record('search_confirmed',{autoAnalyze});
    if(!autoAnalyze){status('Search opened. After loading, use the GuideScreen toolbar icon and analyze the page.');return;}
    await waitForSearch(proposal.tabId,proposal.query,chrome,signal);
    if(run!==revision)return;
    if((await currentTab()).id!==proposal.tabId)throw new Error('The active tab changed. Analyze the results tab again.');
    if(run!==revision)return;
    await analyze({allowScreenshot:false});
  }catch(error){if(run===revision)status(error.message);}
  finally{if(run===revision)setBusy(false);}
}
function choose(option) {
  if (busy || !snapshot) return;
  selected = snapshot.elements.find(e => e.id === option.targetId);
  previewTarget(selected);
  $('explanation').textContent = option.reason;
  $('target').textContent = `Target: ${selected.name}（${selected.role}）`;
  const region=snapshot.contentRegions?.find(r=>r.targetId===selected.id);
  const input=selected.textInput;
  const canFill=input && selected.type!=='password' && !selected.readOnly && !selected.disabled;
  $('field-editor').hidden=!canFill;$('field-text').value='';$('fill-status').textContent='';$('fill-field').disabled=!canFill;
  $('field-label').textContent=`Text for ${selected.name}`;
  $('field-text').placeholder=selected.placeholder || '';
  $('field-hint').textContent=selected.placeholder?`Webpage hint: ${selected.placeholder}`:'';
  $('field-hint').hidden=!selected.placeholder;
  $('reading').hidden=!region;
  $('click').hidden=selected.kind==='content' || input;
  $('click').textContent=selected.href?'Confirm opening this link':'Confirm this step';
  $('focus').textContent=input?'Type on webpage instead (closes sidebar)':region?'Focus this content':'Focus this target';
  $('focus').disabled=!!(input && (selected.readOnly || selected.disabled));
  if(input)$('explanation').textContent=selected.readOnly?'This field is read-only.':canFill?'Type in GuideScreen, then choose Fill webpage field. Filling and submitting are separate actions.':'This field requires manual entry on the webpage. Alt+Shift+G reopens GuideScreen.';
  $('reading-links').replaceChildren();
  if(region){
    $('reading-source').textContent=`Original page content from ${region.label}. These claims have not been verified. ${region.truncated?'Content was shortened. Focus the original page to read more.':''}`;
    $('reading-text').textContent=region.text;
    for(const source of region.sources){
      if(!snapshot.elements.some(e=>e.id===source.targetId))continue;
      const button=document.createElement('button');button.textContent=source.label;
      button.addEventListener('click',()=>choose({targetId:source.targetId,reason:'This link appears in the Google AI Overview. Open it to read the source.'}));
      $('reading-links').append(button);
    }
  }
  $('proposal').hidden = false;
  (canFill?$('field-text'):input?($('focus').disabled?$('cancel'):$('focus')):region?$('reading-text'):$('click')).focus();
  say(input?`Selected: ${selected.name}. ${$('explanation').textContent}`:region?`${region.label}。${region.text}`:`Selected: ${option.label || selected.name}。${option.reason}. Press Confirm, or press Speak and say confirm. Say cancel to stop.`);
  record('option_selected');
}
function render(plan) {
  renderFields();
  $('overview').textContent = plan.summary;
  $('choices').replaceChildren();
  const regions=snapshot.contentRegions || [];
  const results=snapshot.searchResults || [];
  const fields=snapshot.elements.filter(e=>e.textInput && !e.disabled && !e.readOnly);
  const fixed=[...results.map(r=>({targetId:r.targetId,reason:`Search preview (destination not yet opened): ${r.snippet}\n${r.url}`})),...fields.map(e=>({targetId:e.id,label:`Type in: ${e.name}`,reason:'Move focus to this webpage field to type. Nothing will be submitted.'})),...regions.map(r=>({targetId:r.targetId,reason:'Read the Google AI Overview shown on this page or explore its source links.'}))];
  const options=[...fixed,...plan.options.filter(o=>!fixed.some(r=>r.targetId===o.targetId))];
  displayOptions=options;
  for (const option of options) {
    const target = snapshot.elements.find(e=>e.id === option.targetId);
    const button = document.createElement('button');
    const result=results.find(r=>r.targetId===target.id);
    if(result){
      const title=document.createElement('strong'),url=document.createElement('span'),snippet=document.createElement('span');
      title.textContent=result.title;url.textContent=result.url;snippet.textContent=result.snippet;
      for(const part of [title,url,snippet]){part.style.display='block';part.style.overflowWrap='anywhere';button.append(part);}
    }else {
      const title=document.createElement('strong'),reason=document.createElement('span');
      title.textContent=option.label || target.name;reason.textContent=option.reason;
      title.style.display='block';reason.style.display='block';button.append(title,reason);
      if(target.disabled)button.append(' (disabled)');
    }
    button.dataset.targetId=target.id;
    const number=document.createElement('span');number.textContent=`${options.indexOf(option)+1}. `;button.prepend(number);
    const shortcut=options.indexOf(option)+1;
    if(shortcut<=9){number.textContent=`Alt+${shortcut} — `;button.setAttribute('aria-keyshortcuts',`Alt+${shortcut}`);}
    // Focusing confirmation scrolls the panel and can trigger mouseenter under
    // a stationary pointer. Do not let passive hover override a chosen step.
    button.addEventListener('mouseenter',()=>{if(!selected)previewTarget(target);});
    button.addEventListener('focus',()=>previewTarget(target));
    button.addEventListener('mouseleave',restorePreview);
    button.addEventListener('blur',()=>queueMicrotask(restorePreview));
    button.addEventListener('click',()=>choose(option));
    $('choices').append(button);
  }
  if (!options.length) status('No reliable next step found. Change your goal or navigate the original page.');
  const next=options.slice(0,3).map((o,i)=>`${i+1}，${o.label || results.find(r=>r.targetId===o.targetId)?.title || snapshot.elements.find(e=>e.id===o.targetId).name}`).join('。');
  spokenPlan=`${plan.summary}\n${next?`Next steps: ${next}。${options.length>3?'More options are listed below. ':''}Press Speak and say choose one, or press Alt and an option number. Arrow keys browse suggestions. Tab moves between sidebar controls. Enter selects, then confirm to act.`:'No further action is needed.'}`;
  say(spokenPlan);
}
async function analyze({allowScreenshot=true}={}) {
  const goal = $('goal').value.trim() || 'Summarize this page and suggest useful next steps.';
  controller?.abort(); controller = new AbortController();
  const signal = controller.signal, run = ++revision, start = performance.now();
  clearPlan(); setBusy(true); status('Reading the current page...');
  try {
    const previous = snapshot, tab = await currentTab();
    const next = await readPage(tab);
    if (run !== revision) return;
    snapshot = next; boundTab = tab.id;
    $('context').textContent = `${snapshot.title} · Keyboard focus: ${snapshot.focus?.name || 'No focused control'}${snapshot.truncated ? ' · Targets limited to 250; main content is prioritized' : ''}`;
    const change = compareSnapshots(previous,snapshot);
    let plan,captureWarning='';
    if ($('mode').value === 'demo') plan = demoPlan(goal,snapshot);
    else {
      let screenshot;
      if ($('screenshot').checked && allowScreenshot) {
        if ((await currentTab()).id !== boundTab) throw new Error('The tab changed. Analyze the page again.');
        let permissionDenied;
        ({screenshot,warning:captureWarning,permissionDenied}=await optionalScreenshot(tab));
        if(run!==revision)return;
        if(permissionDenied){
          $('screenshot').checked=false;
          await chrome.storage.local.set({screenshot:false});
          if(run!==revision)return;
        }
      }
      status('Sending page content to AI for a summary and next steps...');
      const response = await fetch('http://127.0.0.1:4317/guide', {
        method:'POST', headers:{'Content-Type':'application/json','Authorization':`Bearer ${$('token').value.trim()}`},
        body:JSON.stringify({goal,snapshot,screenshot}), signal:AbortSignal.any([signal,AbortSignal.timeout(65000)])
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'The AI request failed.');
      plan = result;
    }
    if (run !== revision) return;
    if ((await currentTab()).id !== boundTab) throw new Error('The tab changed. Analyze the page again.');
    status(`${change} Suggestions are ready. Choose a step, then confirm to act.`);
    render(validatePlan(plan,snapshot));
    if(captureWarning){
      $('context').textContent+=' · Text-only analysis';
    }
    record('analysis',{durationMs:Math.round(performance.now()-start),mode:$('mode').value});
  } catch(error) {
    if (run === revision) {clearPlan(); status(error.name === 'TypeError' ? 'Cannot reach the local service. Start it and check the connection code.' : error.message); record('analysis_error');}
  } finally { if (run === revision) setBusy(false); }
}
async function act(action) {
  if (!selected || busy) return;
  const target = selected, before = snapshot, tabId = boundTab, run = ++revision;
  if(action==='focus')pageEntryMode=true;
  clearProposal(); setBusy(true);
  try {
    if ((await currentTab()).id !== tabId) throw new Error('The active tab changed. No action taken. Analyze again.');
    const request={kind:'act',action,target,documentId:before.documentId,snapshotId:before.snapshotId,url:before.url};
    let result;
    if(action==='focus' && target.textInput){
      const response=await chrome.runtime.sendMessage({kind:'focus-input',tabId,request});
      if(!response?.ok)throw Error(response?.error || 'Could not transfer focus. Use Chrome’s F6 shortcut to reach the webpage.');
      result=response.result;
    }else result=await message(tabId,request);
    if (run !== revision) return;
    status(result.message); record(action);
    if(action==='focus')return;
    clearPlan();
    // Wait briefly for navigation, but never interpret a dispatched click as success.
    await new Promise(resolve=>setTimeout(resolve,600));
    if (run !== revision) return;
    try {
      if(action==='click' && chrome.tabs.get){
        const deadline=Date.now()+12000;
        while((await chrome.tabs.get(tabId)).status==='loading'){
          if(run!==revision)return;
          if(Date.now()>deadline)throw new Error('The page is still loading');
          await new Promise(resolve=>setTimeout(resolve,250));
        }
      }
      const tab = await currentTab();
      if (tab.id !== tabId) throw new Error('new tab');
      const after = await readPage(tab);
      if (run !== revision) return;
      snapshot = after;
      if(action==='click' && $('continue-reading').checked && (after.url!==before.url || after.text!==before.text)){
        await analyze({allowScreenshot:false});return;
      }
      $('context').textContent = `${after.title} · Keyboard focus: ${after.focus?.name || 'No focused control'}`;
      status(action==='focus' ? `${result.message} No click sent. Use the original page or analyze again to select a step.` : `${result.message} ${compareSnapshots(before,after)} Select Check the page again for new suggestions.`);
    } catch {if (run === revision) status(`${result.message} Could not inspect the new page. Switch to it, press Alt+Shift+G, and analyze again.`);}
  } catch(error) { if(run === revision) {pageEntryMode=false;clearPlan();status(error.message);$('stop').focus();record('action_error');} }
  finally {if (run === revision) setBusy(false);}
}
function stop() {revision++;controller?.abort();recognition?.abort();clearPlan();setBusy(false);status('Pending tasks stopped. Clicks already sent cannot be undone.');record('stop');}
$('goal-form').addEventListener('submit',e=>{e.preventDefault();analyze();});
$('prepare-search').addEventListener('click',prepareSearch);
$('confirm-search').addEventListener('click',confirmSearch);
$('cancel-search').addEventListener('click',()=>{revision++;controller?.abort();clearPlan();setBusy(false);status('Search cancelled.');});
$('refresh').addEventListener('click',analyze);
$('focus').addEventListener('click',()=>act('focus'));
$('click').addEventListener('click',()=>act('click'));
$('cancel').addEventListener('click',()=>{
  const button=[...$('choices').querySelectorAll('button')].find(b=>b.dataset.targetId===selected?.id);
  clearProposal();status('Step cancelled.');
  (button || $('refresh')).focus();
});
$('stop').addEventListener('click',stop);
$('repeat').addEventListener('click',()=>{const text=$('status').textContent;$('status').textContent='';setTimeout(()=>status(text),80);});
$('choices').addEventListener('keydown',e=>{
  if(e.isComposing || e.ctrlKey || e.altKey || e.metaKey)return;
  // The cycle is limited to suggestions, with an explicit keyboard exit.
  // Escape must not bubble to the global handler and erase the user's plan.
  if(e.key==='Escape'){
    e.preventDefault();e.stopPropagation();reader.stop();recognition?.abort();
    $('refresh').focus();return;
  }
  if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
  const buttons=[...$('choices').querySelectorAll('button:not(:disabled)')], index=buttons.indexOf(document.activeElement);
  if(!buttons.length || index<0)return;e.preventDefault();
  const forward=e.key==='ArrowDown' || (e.key==='Tab' && !e.shiftKey);
  buttons[e.key==='Home'?0:e.key==='End'?buttons.length-1:(index+(forward?1:-1)+buttons.length)%buttons.length].focus();
});
document.addEventListener('keydown',e=>{
  if(e.isComposing)return;
  if(e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey){
    if(e.key==='Escape'){e.preventDefault();if(!e.repeat)$('return-page').click();return;}
    // Physical number-row codes stay stable when Alt changes the produced
    // character through a keyboard layout or input method. Numpad is optional.
    const digit=e.code.match(/^(?:Digit|Numpad)([1-9])$/)?.[1] || (!e.code && /^[1-9]$/.test(e.key)?e.key:null);
    if(digit){
      e.preventDefault();if(!e.repeat && !busy && displayOptions[Number(digit)-1])choose(displayOptions[Number(digit)-1]);return;
    }
  }
  if(e.key==='Escape'){
    e.preventDefault();
    if(selected && !busy){reader.stop();recognition?.abort();$('cancel').click();}
    else stop();
    return;
  }
  if(e.code==='Space' && e.ctrlKey && !e.altKey && !e.shiftKey && !e.isComposing){e.preventDefault();if(!e.repeat)$('pause-read').click();return;}
  if(e.key!=='Enter' || !e.ctrlKey || e.altKey || e.shiftKey || e.metaKey || e.isComposing)return;
  e.preventDefault();
  if(e.repeat || busy)return;
  const button=pendingSearch && !$('search-proposal').hidden ? $('confirm-search') : $('prepare-search');
  if(!button.disabled)button.click();
});
$('goal').addEventListener('input',()=>{revision++;controller?.abort();clearPlan();setBusy(false);});
for(const id of ['mode','token','screenshot','language']) {
  $(id).addEventListener('change',async()=>{
    stop();
    await chrome.storage.local.set({mode:$('mode').value,screenshot:$('screenshot').checked,language:$('language').value});
    await chrome.storage.local.set({token:$('token').value.trim()});
  });
}
chrome.tabs.onActivated.addListener(()=>{stop();snapshot=null;boundTab=null;$('overview').textContent='The tab changed. Analyze the page again.';});
chrome.tabs.onUpdated.addListener((id,change)=>{
  if(id===boundTab && change.status==='loading' && !busy){clearPlan();status('Page navigation started. Analyze again after it loads.');}
});
$('export').addEventListener('click',()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,events},null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='guidescreen-session.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
$('clear').addEventListener('click',()=>{events.length=0;status('Session log cleared.');});
window.addEventListener('pagehide',()=>{if(boundTab)chrome.tabs.sendMessage(boundTab,{scope:'guidescreen',kind:'clear-highlight'},{frameId:0}).catch(()=>{});});
window.addEventListener('pagehide',()=>{reader.stop();recognition?.abort();});
const SpeechRecognition=window.SpeechRecognition || window.webkitSpeechRecognition;
$('microphone-setup').addEventListener('click',async()=>{
  try{await chrome.tabs.create({url:chrome.runtime.getURL('microphone.html')});}
  catch{status('Could not open microphone setup. Reopen GuideScreen and try again.');}
});
if(!SpeechRecognition){$('voice').disabled=true;$('voice').textContent='Speech input is unavailable';}
else $('voice').addEventListener('click',()=>{
  if(recognition){recognition.stop();return;}
  reader.pause();
  recognition=new SpeechRecognition();recognition.lang=$('language').value;recognition.interimResults=false;
  const session=recognition,run=revision;
  recognition.onstart=()=>{if(recognition===session && run===revision)$('microphone-setup').hidden=true;};
  recognition.onresult=e=>{
    if(recognition!==session || run!==revision)return;
    const command=voiceCommand(e.results[0][0].transcript);
    session.abort();recognition=null;
    if(command.kind==='stop'){stop();return;}
    if(command.kind==='pause'){reader.pause();return;}
    if(command.kind==='resume'){if(reader.state==='paused')reader.resume();else say(spokenPlan || 'Analyze a page first.',true);return;}
    if(command.kind==='repeat'){say(spokenPlan || 'Analyze a page first.',true);return;}
    if(command.kind==='cancel'){stop();return;}
    if(busy){status('Analysis in progress. Please wait.');return;}
    if(command.kind==='choose'){
      const option=displayOptions[command.index];
      if(option)choose(option);else status('That option does not exist. Choose a number from the list.');return;
    }
    if(command.kind==='confirm'){
      if(pendingSearch)confirmSearch();
      else if(selected)act(selected.kind==='content' || selected.textInput?'focus':'click');
      else status('Choose a step before confirming.');return;
    }
    if(command.kind==='analyze'){analyze();return;}
    $('goal').value=command.text;$('goal').dispatchEvent(new Event('input'));prepareSearch();
  };
  recognition.onerror=e=>{
    if(recognition!==session || run!==revision || e.error==='aborted')return;
    if(e.error==='not-allowed')$('microphone-setup').hidden=false;
    const errors={
      'not-allowed':'Microphone access was not allowed. Select Enable microphone, allow access in the setup tab, then return here and press Speak.',
      'audio-capture':'Chrome could not access your microphone. Check your microphone connection and Windows microphone settings, then try again.',
      'no-speech':'No speech was detected. Press Speak and say one phrase near your microphone.',
      'network':'The browser speech service could not connect. Check your internet connection and try again. You can also type your goal.',
      'service-not-allowed':'Chrome has blocked its speech recognition service. Check browser or organization restrictions, or type your goal.'
    };
    status(errors[e.error] || `Speech input unavailable (${e.error}). Please type instead.`);
  };
  recognition.onend=()=>{
    if(recognition && recognition!==session)return;
    if(recognition===session)recognition=null;
    $('voice').textContent='Speak a goal or command';
  };
  try{recognition.start();$('voice').textContent='Finish speaking';$('status').textContent='Listening. Say one phrase.';}catch{recognition=null;status('Could not start speech input. Please type instead.');}
});
const settings=await chrome.storage.local.get(['mode','screenshot','language','autoRead','speechRate','continueReading','keepFocus']);
if(typeof settings.keepFocus==='boolean')$('keep-focus').checked=settings.keepFocus;
if(typeof settings.autoRead==='boolean')$('auto-read').checked=settings.autoRead;
if(typeof settings.continueReading==='boolean')$('continue-reading').checked=settings.continueReading;
if(['0.8','1','1.2','1.5'].includes(settings.speechRate))$('speech-rate').value=settings.speechRate;
syncReading();
await updateAccessStatus().catch(()=>{});
if(settings.mode)$('mode').value=settings.mode;
$('language').value='en-US';
await chrome.storage.local.set({language:'en-US'});
$('screenshot').checked=!!settings.screenshot;
// Preserve an existing session code when upgrading to persistent pairing.
const savedConnection=await chrome.storage.local.get('token');
const connectionCode=savedConnection.token ?? (await chrome.storage.session.get('token')).token ?? '';
$('token').value=connectionCode;
if(savedConnection.token===undefined && connectionCode)await chrome.storage.local.set({token:connectionCode});
