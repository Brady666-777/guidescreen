import {installFocusSpeech} from './focus-speech.js';
import {installTaskLayout} from './task-layout.js';
import {installEmailTask} from './email-task.js';
import {validatePlan, demoPlan, compareSnapshots, selectPageControls} from './core.js';
import {readPageSnapshot, scrollPage} from './page-access.js';
import {SEARCH_ORIGIN,searchURL,waitForSearch} from './search.js';
import {createReader,voiceCommand,formatForSpeech,planAdvice,controlsAdvice,selectionAdvice} from './speech.js';
import {optionalScreenshot} from './capture.js';
import {installSidebarFocus} from './focus.js';
import {installShortcuts} from './shortcuts.js';
const $ = id => document.getElementById(id);
const taskLayout=installTaskLayout();
let pageEntryMode=false;
for(const event of ['focusin','pointerdown','keydown'])document.querySelector('main').addEventListener(event,()=>{pageEntryMode=false;},true);
const sidebarFocus=installSidebarFocus({root:document.querySelector('main'),enabled:()=>$('keep-focus').checked && !pageEntryMode,fallback:()=>$('choices').querySelector('button') || $('stop')});
$('keep-focus').addEventListener('change',()=>chrome.storage.local.set({keepFocus:$('keep-focus').checked}));
$('return-page').addEventListener('click',async()=>{
  pageEntryMode=true;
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
let focusSpeech;
let startupGreeting='';
let spokenPlan='',displayOptions=[],typingEcho=false,panelSuspended=document.hidden;
const canSpeak=()=>!panelSuspended && !document.hidden;
const reader=createReader({onState:state=>{
  $('speech-state').textContent=({idle:'Reading finished or stopped.',speaking:'Reading aloud...',paused:'Paused.',unavailable:'Speech is unavailable. Use a screen reader or the text below.',error:'Reading failed. Try Read again or use a screen reader.'})[state];
  $('pause-read').textContent=state==='paused'?'Resume reading':'Pause reading';
  if(state==='error' || state==='unavailable')$('status').setAttribute('aria-live','polite');
}});
function say(text,manual=false){focusSpeech?.cancel();if(canSpeak() && (manual || $('auto-read').checked)){typingEcho=false;const message=[startupGreeting,text].filter(Boolean).join('\n');startupGreeting='';reader.speak(message,{lang:$('language').value,rate:Number($('speech-rate').value)});}}
$('read-welcome').addEventListener('click',()=>{startupGreeting='';say(formatForSpeech($('welcome-message').textContent),true);});
$('read-again').addEventListener('click',()=>say(spokenPlan || formatForSpeech('Analyze a page first with Alt+A, or press Alt+Q to enter a search or question.'),true));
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
    status(granted?'Access granted. Press Alt+A or select Analyze this page to continue.':'Access not granted. Use the toolbar icon for temporary access.');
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
let emailTask;
let pendingSearch=null,selectedFormFieldId=null,selectedLocal=false;
const sidebarShortcuts=installShortcuts({
  say:text=>say(formatForSpeech(text),true),
  confirm:()=>{
    if(emailTask?.active)return emailTask.confirm();
    if(busy)return null;
    if(pendingSearch && !$('search-proposal').hidden)return $('confirm-search');
    if(!selected || $('proposal').hidden)return null;
    if(!$('field-editor').hidden)return $('fill-field');
    return $('click').hidden?$('focus'):$('click');
  },
  cancel:()=>{
    if(emailTask?.active)return emailTask.cancel();
    if(busy)return null;
    if(pendingSearch && !$('search-proposal').hidden)return $('cancel-search');
    if(selected && !$('proposal').hidden)return $('cancel');
    return null;
  }
});
async function panelWindowId(){
  try{
    const win=await chrome.windows?.getCurrent?.();
    if(typeof win?.id==='number' && win.id>=0)return win.id;
  }catch{}
  try{
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    if(typeof tab?.windowId==='number' && tab.windowId>=0)return tab.windowId;
  }catch{}
  return null;
}
chrome.runtime?.onMessage?.addListener((message,sender,sendResponse)=>{
  if(!['confirm-guide-step','analyze-page','focus-guidescreen'].includes(message.kind) || sender.id!==chrome.runtime.id || sender.tab || !canSpeak())return;
  panelWindowId().then(windowId=>{
    if(windowId!==null && typeof message.windowId==='number' && message.windowId>=0 && windowId!==message.windowId)return;
    if(!canSpeak())return;
    if(message.kind==='focus-guidescreen'){pageEntryMode=false;const restored=sidebarFocus.restore({force:true});status(restored?'GuideScreen focused.':'Press F6 or Shift+F6 to move keyboard focus into GuideScreen.');}
    else if(message.kind==='analyze-page'){if(!busy && !$('command-menu').open)analyze();}
    else sidebarShortcuts.confirmStep();
    sendResponse?.({ok:true});
  }).catch(()=>{});
  return true;
});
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
const status = (text, spoken=formatForSpeech(text)) => { $('status').textContent = text; say(spoken); };
emailTask=installEmailTask({say:(text,manual)=>say(text,manual),canOffer:()=>!busy && canSpeak(),onCheckMail:()=>findPageControls({filter:'Inbox'}),prepare:()=>{controller?.abort();revision++;clearPlan();setBusy(false);}});
function clearProposal() {selectedLocal=false;selected = null;selectedFormFieldId=null;$('form-actions').replaceChildren();$('field-text').value='';$('focus').setAttribute('aria-keyshortcuts','Alt+O'); $('proposal').hidden = true;previewTarget(null);}
$('fill-field').addEventListener('click',async()=>{
  if(busy || !(selected?.textInput || selected?.dropdown) || selected.type==='password')return;
  const target=selected,before=snapshot,tabId=boundTab,run=++revision,text=$('field-text').value;
  setBusy(true);$('fill-status').textContent='Filling the selected webpage field...';
  try{
    if((await currentTab()).id!==tabId)throw Error('The active tab changed. Find fields again.');
    const result=await message(tabId,{kind:'act',action:'fill',text,...(target.dropdown?{optionIndex:Number($('field-select').value)}:{}),target,documentId:before.documentId,snapshotId:before.snapshotId,url:before.url});
    if(run!==revision)return;
    $('field-text').value='';$('fill-status').textContent=result.message;
    status(result.message);record('field_filled');
    if(result.snapshot){
      snapshot=result.snapshot;$('choices').replaceChildren();displayOptions=[];renderFields();
      const actions=result.formActions || [];
      const option=action=>({...action,reason:action.suggestion?`Address or autocomplete suggestion: ${action.label}. Confirm to select it on the webpage.`:action.nearby?`Nearby search button: ${action.label}. Confirm to activate it. The website may require an address suggestion first.`:`Text was filled. This button belongs to the same form. Confirm to activate “${action.label}”; it may submit all fields in that form.`});
      setBusy(false);
      if(result.validationMessage){selected=snapshot.elements.find(e=>e.id===target.id);$('field-text').value=text;status(`Please correct ${target.name}: ${result.validationMessage}`);return;}
      if($('guide-form').checked && result.nextField){choose({targetId:result.nextField.id,reason:'Continue with the next field in the same form. Nothing has been submitted.'});return;}
      if(actions.length===1){choose(option(actions[0]));$('click').textContent=`Confirm: ${actions[0].label} (Alt+C)`;}
      else if(actions.length){
        $('fill-status').textContent='Text filled. Choose a suggestion or action below, then confirm.';
        actions.forEach((action,i)=>{
          const button=document.createElement('button');
          button.textContent=`Choose form action: ${action.label}`;
          if(i<9)button.setAttribute('aria-keyshortcuts',`Alt+${i+1}`);
          button.addEventListener('click',()=>choose(option(action)));
          $('form-actions').append(button);
        });
        $('form-actions').querySelector('button').focus();
        status(`Text filled. Focus is on the first form action. Press Alt+1 through Alt+${Math.min(actions.length,9)} or Enter to select an action, then press Alt+C to confirm. Nothing was submitted.`);
      }else {
        const refreshed=snapshot.elements.find(e=>e.id===target.id);
        if(refreshed){selected=refreshed;$('fill-status').textContent='Text filled. Use Find page controls (Alt+L) to refresh delayed address suggestions or find Search. Nothing was submitted.';}
        else {clearProposal();$('fill-status').textContent='Text filled. Press Alt+F to find text fields or Alt+L for page controls. Nothing was submitted.';}
      }
    }else {
      clearPlan();
      status(`${result.message} Press Alt+F to find fields or Alt+A to analyze again.`);
    }
  }catch(error){if(run===revision){$('fill-status').textContent=error.message;status(error.message);}}
  finally{if(run===revision){setBusy(false);$('fill-field').disabled=!(selected?.textInput || selected?.dropdown) || selected.type==='password' || selected.readOnly || selected.disabled;if($('form-actions').children.length)$('form-actions').querySelector('button')?.focus();else if(!$('field-editor').hidden)(selected?.dropdown?$('field-select'):$('field-text')).focus();else if($('proposal').hidden)$('list-fields').focus();sidebarFocus.restore();}}
});
function clearPlan({preserveTyping=false}={}) { emailTask?.pause(); if(!preserveTyping || !typingEcho)reader.stop();spokenPlan='';displayOptions=[];clearProposal(); $('choices').replaceChildren();$('fields').replaceChildren();$('fields-status').textContent='Find fields to refresh the list.';$('page-controls').replaceChildren();$('controls-prev').hidden=true;$('controls-next').hidden=true;$('controls-filters').hidden=true;$('controls-status').textContent='Find controls to refresh the list.'; pendingSearch=null; $('search-proposal').hidden=true; }
function renderFields(){
  $('fields').replaceChildren();
  const fields=snapshot.elements.filter(e=>e.textInput || e.dropdown);
  $('fields-status').textContent=fields.length?`${fields.length} detected text fields. Hidden fields and embedded frames may not be included.`:'No visible text fields detected on this page.';
  fields.forEach((field,i)=>{
    const button=document.createElement('button');
    button.textContent=`${field.name} (${field.type || field.tag})${field.readOnly?' — read-only':field.disabled?' — disabled':''}`;
    if(field.placeholder)button.append(` — Hint: ${field.placeholder}`);
    if(field.required)button.append(' — required');
    button.disabled=field.readOnly || field.disabled;
    button.dataset.targetId=field.id;
    if(i<9)button.setAttribute('aria-keyshortcuts',`Alt+${i+1}`);
    button.addEventListener('focus',()=>previewTarget(field));
    button.addEventListener('click',()=>choose({targetId:field.id,reason:'You selected this text field from the page.'}));
    $('fields').append(button);
  });
}
$('list-fields').addEventListener('click',async()=>{
  controller?.abort();const run=++revision;clearPlan();setBusy(true);
  try{
    const tab=await currentTab(),next=await readPage(tab);
    if(run!==revision)return;
    if((await currentTab()).id!==tab.id)throw Error('The tab changed. Find fields again.');
    snapshot=next;boundTab=tab.id;renderFields();
    const fieldCount=snapshot.elements.filter(e=>e.textInput || e.dropdown).length;
    status(fieldCount
      ?`Fields ready. Focus is on the first field. Press ${fieldCount===1?'Alt+1':`Alt+1 through Alt+${Math.min(fieldCount,9)}`}, or use Up and Down Arrow or Tab to browse and Enter to select. Enter a value, then press Alt+C to fill without submitting. No AI request was sent.`
      :'No supported fields detected. Press Alt+L to find page controls for buttons and links. No AI request was sent.');
  }catch(error){if(run===revision)status(error.message);}
  finally{if(run===revision){setBusy(false);($('fields').querySelector('button:not(:disabled)') || $('list-fields')).focus();}}
});
let controlsPage=0;
function renderPageControls({updateSpeech=true}={}) {
  const view=$('controls-view').value;
  const {scope,matches,filterCount=0}=selectPageControls(snapshot,{view,query:$('controls-filter').value});
  const size=8;controlsPage=Math.min(controlsPage,Math.max(0,Math.ceil(matches.length/size)-1));
  const shown=matches.slice(controlsPage*size,(controlsPage+1)*size);
  $('page-controls').replaceChildren();
  shown.forEach((target,i)=>{
    const isField=!!(target.textInput || target.dropdown);
    const kindLabel=isField?(target.type || target.tag || target.role):target.role;
    const checkState=target.checked===true || target.checked==='true'?' — checked':(target.checked===false || target.checked==='false'?' — unchecked':'');
    const button=document.createElement('button');
    button.textContent=`Alt+${i+1} — ${target.name} (${kindLabel})${checkState}${target.readOnly?' — read-only':target.disabled?' — disabled':''}`;
    button.disabled=target.disabled || !!target.readOnly;
    button.dataset.targetId=target.id;
    button.setAttribute('aria-keyshortcuts',`Alt+${i+1}`);
    button.addEventListener('focus',()=>previewTarget(target));
    button.addEventListener('click',()=>choose({targetId:target.id,local:true,reason:isField?'You selected this text field from page controls. Type inside GuideScreen, then confirm with Alt+C or Ctrl+Enter.':'You selected this page control locally. Confirm to activate it. No AI analysis will run.'}));
    $('page-controls').append(button);
  });
  const hasMorePages=(controlsPage+1)*size<matches.length;
  const canScrollMore=!hasMorePages && !snapshot?.controlScope && !!snapshot?.scroll && !snapshot.scroll.atBottom && snapshot.scroll.maxY>2;
  $('controls-prev').hidden=controlsPage===0;
  $('controls-next').hidden=!(hasMorePages || canScrollMore);
  $('controls-next').dataset.mode=hasMorePages?'page':canScrollMore?'scroll':'';
  $('controls-next').textContent=hasMorePages?'More controls':'Scroll down for more controls';
  const showFilterToggle=filterCount>0 || view==='filters';
  $('controls-filters').hidden=!showFilterToggle;
  $('controls-filters').textContent=view==='filters'?'Back to page items':`Filters & sort (${filterCount})`;
  const separatedNote=view!=='filters' && filterCount>0?` ${filterCount} ${filterCount===1?'filter':'filters'} separated (Alt+J for filters & sort).`:'';
  $('controls-status').textContent=scope+'. '+(matches.length?'Showing '+(controlsPage*size+1)+'–'+(controlsPage*size+shown.length)+' of '+matches.length+'.':'No matching controls. Try another view or search by name.')+separatedNote+(canScrollMore?' Press Alt+N to scroll down for more.':(snapshot?.truncated?' Some page targets may be missing.':''));
  const advice=controlsAdvice({scope,shown,start:controlsPage*size+1,total:matches.length,hasPrev:!$('controls-prev').hidden,hasNext:hasMorePages,canScrollMore,filterCount:view==='filters'?0:filterCount,truncated:!!snapshot?.truncated});
  if(updateSpeech)spokenPlan=advice;
  return {scope,matches,shown,advice,hasMorePages,canScrollMore,filterCount};
}
function resetControls(){controlsPage=0;clearProposal();return renderPageControls();}
$('controls-filter').addEventListener('input',()=>resetControls());
$('controls-filter').addEventListener('keydown',e=>{
  if(e.isComposing || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.key!=='ArrowDown')return;
  const first=$('page-controls').querySelector('button:not(:disabled)');
  if(first){e.preventDefault();first.focus();}
});
$('controls-view').addEventListener('change',()=>{const {advice}=resetControls();queueMicrotask(()=>say(advice));});
$('controls-filters').addEventListener('click',()=>{
  if(!snapshot)return;
  $('controls-filter').value='';
  $('controls-view').value=$('controls-view').value==='filters'?'items':'filters';
  const {advice}=resetControls();
  ($('page-controls').querySelector('button:not(:disabled)') || $('controls-filter')).focus();
  say(advice);
});
async function scrollForMoreControls(){
  if(busy || scrolling)return;
  const run=++revision;clearProposal();setBusy(true);scrolling=true;
  try{
    const tab=await currentTab();
    const scrolled=await scrollPage(tab,'down');
    if(run!==revision)return;
    if(!scrolled.moved){
      if(snapshot && boundTab===tab.id)snapshot.scroll={y:scrolled.y,maxY:scrolled.maxY,percent:scrolled.percent,atTop:scrolled.atTop,atBottom:true};
      renderPageControls();
      setBusy(false);($('page-controls').querySelector('button:not(:disabled)') || $('controls-filter')).focus();
      status('Already at the bottom of the page. No more controls below.');
      return;
    }
    const next=await readPage(tab);
    if(run!==revision)return;
    if((await currentTab()).id!==tab.id)throw Error('The tab changed. Find page controls again.');
    snapshot=next;boundTab=tab.id;controlsPage=0;
    const {advice}=renderPageControls();
    const base=$('context').textContent.replace(/ · Scrolled \d+%/,'');
    if(base)$('context').textContent=scrolled.percent>0?`${base} · Scrolled ${scrolled.percent}%`:base;
    record('scroll_controls',{percent:scrolled.percent});
    const prefix=scrolled.atBottom?'Scrolled to the bottom of the page (100%). ':`Scrolled down (${scrolled.percent}% of page). `;
    spokenPlan=formatForSpeech(prefix)+advice;
    setBusy(false);($('page-controls').querySelector('button:not(:disabled)') || $('controls-filter')).focus();
    status(`${prefix}${$('controls-status').textContent}`,spokenPlan);
  }catch(error){if(run===revision){setBusy(false);$('controls-filter').focus();status(error.message);}}
  finally{scrolling=false;if(run===revision && busy)setBusy(false);}
}
$('controls-prev').addEventListener('click',()=>{
  clearProposal();controlsPage=Math.max(0,controlsPage-1);
  const {advice}=renderPageControls();
  ($('page-controls').querySelector('button:not(:disabled)') || $('controls-filter')).focus();
  say(advice);
});
$('controls-next').addEventListener('click',()=>{
  if($('controls-next').dataset.mode==='scroll'){scrollForMoreControls();return;}
  clearProposal();controlsPage+=1;
  const {advice}=renderPageControls();
  ($('page-controls').querySelector('button:not(:disabled)') || $('controls-filter')).focus();
  say(advice);
});
async function findPageControls({filter='',view=null}={}) {
  controller?.abort();const run=++revision;clearPlan();setBusy(true);
  try{
    const tab=await currentTab(),next=await readPage(tab);
    if(run!==revision)return;
    if((await currentTab()).id!==tab.id)throw Error('The tab changed. Find page controls again.');
    snapshot=next;boundTab=tab.id;controlsPage=0;$('controls-filter').value=filter;
    if(view)$('controls-view').value=view;
    const {shown,advice}=renderPageControls();
    const pickHint=shown.length?`Press ${shown.length===1?'Alt+1':`Alt+1 through Alt+${shown.length}`}, Down Arrow, or Tab to select, then Alt+C to confirm.`:'Try another view or search by name.';
    const pageHint=!$('controls-next').hidden?' Press Alt+N for more controls.':'';
    setBusy(false);$('controls-filter').focus();
    status(`${$('controls-status').textContent} No AI request was sent. Focus is in the filter box. Type to filter. ${pickHint}${pageHint}`,advice);
  }catch(error){if(run===revision){setBusy(false);$('controls-filter').focus();status(error.message);}}
  finally{if(run===revision && busy){setBusy(false);$('controls-filter').focus();}}
}
$('list-controls').addEventListener('click',()=>findPageControls());
$('read-page-text').addEventListener('click',async()=>{
  controller?.abort();recognition?.abort();const run=++revision;clearPlan();setBusy(true);
  try{
    const tab=await currentTab(),next=await readPage(tab);
    if(run!==revision)return;
    const page=await message(tab.id,{kind:'read-text'});
    if(run!==revision)return;
    if((await currentTab()).id!==tab.id || page.url!==next.url || page.documentId!==next.documentId)throw Error('The page changed. Read page text again.');
    if(!page.text?.trim())throw Error('No readable page text was found.');
    snapshot=next;boundTab=tab.id;renderFields();
    $('summary-title').textContent='Page text — no AI summary';
    $('overview').textContent=page.text;
    $('context').textContent=`${page.title} · Extracted main-document text${page.truncated?' · Limited to 200,000 characters':''}`;
    $('status').textContent=page.truncated?'Reading extracted text. This page exceeds the reading limit; some text is omitted. Press Ctrl+Space to pause, Alt+S to stop reading, or Alt+R to read again.':'Reading page text without AI. Hidden, unloaded and embedded content may be missing. Press Ctrl+Space to pause, Alt+S to stop reading, or Alt+R to read again.';
    spokenPlan=(page.truncated?'This page exceeds the reading limit. Some text is omitted.\n':'')+page.text;
    say(spokenPlan,true);record('read_page_text');
  }catch(error){if(run===revision)status(error.message);}
  finally{if(run===revision)setBusy(false);}
});
function setBusy(value) {
  busy = value;
  for (const id of ['analyze','refresh','focus','click','prepare-search','confirm-search','list-fields','list-controls','controls-filter','controls-view','controls-prev','controls-next','controls-filters','fill-field','read-page-text','scroll-up','scroll-down']) $(id).disabled = value;
  $('choices').inert = value;
  $('fields').inert=value;$('page-controls').inert=value;
  if(!value)queueMicrotask(()=>emailTask?.checkSite());
}
async function currentTab() {
  const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
  if (!tab?.id) throw new Error('No active page found.');
  return tab;
}
let scrolling=false;
async function scrollActivePage(direction) {
  if (busy || scrolling) return;
  scrolling=true;
  try {
    const tab=await currentTab();
    const result=await scrollPage(tab,direction);
    if (snapshot && boundTab===tab.id) {
      snapshot.scroll={y:result.y,maxY:result.maxY,percent:result.percent,atTop:result.atTop,atBottom:result.atBottom};
      const base=$('context').textContent.replace(/ · Scrolled \d+%/,'');
      if (base) $('context').textContent=result.percent>0?`${base} · Scrolled ${result.percent}%`:base;
    }
    record('scroll',{direction,percent:result.percent,moved:result.moved});
    status(result.message);
  } catch(error) { status(error.message); }
  finally { scrolling=false; }
}
$('scroll-up').addEventListener('click',()=>scrollActivePage('up'));
$('scroll-down').addEventListener('click',()=>scrollActivePage('down'));
async function readPage(tab) {
  return readPageSnapshot(tab);
}
async function message(tabId, data) {
  const response = await chrome.tabs.sendMessage(tabId,{scope:'guidescreen',...data},{frameId:0});
  if (!response?.ok) throw new Error(response?.error || 'The page did not respond.');
  return response.result;
}
async function prepareSearch() {
  taskLayout.activate('search');
  const query=$('goal').value.trim();
  try {
    searchURL(query);
    controller?.abort();const run=++revision;clearPlan();setBusy(false);
    const tab=await currentTab();
    if(run!==revision)return;
    pendingSearch={query,tabId:tab.id};
    $('search-query').textContent=query;$('search-proposal').hidden=false;
    status(`Search for: ${query}. Focus is on Confirm search. Press Enter, Ctrl+Enter, or Alt+C to search, or Escape or Alt+Z to cancel.${SpeechRecognition?' You can also press Alt+V and say confirm.':''}`);$('confirm-search').focus();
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
    if(!autoAnalyze){status('Search opened. After loading, use the GuideScreen toolbar icon and press Alt+A to analyze the page.');return;}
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
  selectedFormFieldId=option.formFieldId || null;selectedLocal=!!option.local;
  $('form-actions').replaceChildren();
  previewTarget(selected);
  $('explanation').textContent = option.reason;
  $('target').textContent = `Target: ${selected.name} (${selected.role})`;
  const region=snapshot.contentRegions?.find(r=>r.targetId===selected.id);
  const input=selected.textInput || selected.dropdown;
  const canFill=input && selected.type!=='password' && !selected.readOnly && !selected.disabled;
  $('field-editor').hidden=!canFill;$('field-text').value='';$('fill-status').textContent='';$('fill-field').disabled=!canFill;
  $('field-text').hidden=!!selected.dropdown;$('field-label').hidden=!!selected.dropdown;
  $('field-select').hidden=!selected.dropdown;$('field-select-label').hidden=!selected.dropdown;
  $('field-select').replaceChildren();
  if(selected.dropdown){for(const item of selected.options){const option=document.createElement('option');option.value=String(item.index);option.textContent=item.label || '(empty choice)';option.disabled=item.disabled;$('field-select').append(option);}$('field-select').value=String(selected.selectedIndex);$('field-select-label').textContent=`Choice for ${selected.name}`;}
  $('field-label').textContent=`Text for ${selected.name}`;
  $('field-text').placeholder=selected.placeholder || '';
  $('field-hint').textContent=selected.placeholder?`Webpage hint: ${selected.placeholder}`:'';
  $('field-hint').hidden=!selected.placeholder;
  $('reading').hidden=!region;
  $('click').hidden=selected.kind==='content' || input;
  $('click').textContent=selected.href?'Confirm opening this link':'Confirm this step';
  $('focus').textContent=input?'Type on webpage instead (closes sidebar)':region?'Focus this content':'Focus this target';
  $('focus').disabled=!!(input && (selected.readOnly || selected.disabled));
  $('focus').setAttribute('aria-keyshortcuts',($('click').hidden && $('field-editor').hidden)?'Alt+O Alt+C Control+Enter':'Alt+O');
  if(input)$('explanation').textContent=selected.readOnly?'This field is read-only.':canFill?'Type in GuideScreen, then choose Fill webpage field or press Alt+C or Ctrl+Enter. Filling and submitting are separate actions.':'This field requires manual entry on the webpage. Alt+Shift+G reopens GuideScreen.';
  if(selected.dropdown)$('explanation').textContent='Choose a value with the arrow keys, then press Alt+C or Ctrl+Enter to apply it. The website may react to the change. No submit action is sent.';
  $('reading-links').replaceChildren();
  if(region){
    $('reading-source').textContent=`Original page content from ${region.label}. These claims have not been verified. ${region.truncated?'Content was shortened. Focus the original page to read more.':''}`;
    $('reading-text').textContent=region.text;
    let linkIndex=0;
    for(const source of region.sources){
      if(!snapshot.elements.some(e=>e.id===source.targetId))continue;
      const button=document.createElement('button');button.textContent=source.label;
      if(linkIndex<9)button.setAttribute('aria-keyshortcuts',`Alt+${linkIndex+1}`);
      linkIndex++;
      button.addEventListener('click',()=>choose({targetId:source.targetId,reason:'This link appears in the Google AI Overview. Open it to read the source.'}));
      $('reading-links').append(button);
    }
  }
  $('proposal').hidden = false;
  (canFill?(selected.dropdown?$('field-select'):$('field-text')):input?($('focus').disabled?$('cancel'):$('focus')):region?$('reading-text'):$('click')).focus();
  say(selectionAdvice({selected,option,region,canFill,focusDisabled:$('focus').disabled,clickLabel:$('click').textContent,explanation:$('explanation').textContent,voiceAvailable:!!SpeechRecognition}));
  record('option_selected');
}
function render(plan) {
  $('summary-title').textContent='Summary and answer';
  renderFields();
  $('overview').textContent = plan.summary;
  $('choices').replaceChildren();
  const regions=snapshot.contentRegions || [];
  const results=snapshot.searchResults || [];
  const fields=snapshot.elements.filter(e=>e.textInput && !e.disabled && !e.readOnly);
  const fixed=[...results.map(r=>({targetId:r.targetId,reason:`Search preview (destination not yet opened): ${r.snippet}\n${r.url}`})),...fields.map(e=>({targetId:e.id,label:`Type in: ${e.name}`,reason:e.type==='password'?'Password field: move focus to the webpage to type manually. Nothing will be submitted.':'Type inside GuideScreen and fill this webpage field. Nothing will be submitted.'})),...regions.map(r=>({targetId:r.targetId,reason:'Read the Google AI Overview shown on this page or explore its source links.'}))];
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
  if (!options.length) status('No reliable next step found. Change your goal with Alt+Q or navigate the original page.');
  spokenPlan=planAdvice({summary:plan.summary,options,results,elements:snapshot.elements,voiceAvailable:!!SpeechRecognition});
  say(spokenPlan);
}
async function analyze({allowScreenshot=true}={}) {
  taskLayout.activate('page');
  const goal = $('goal').value.trim() || 'Summarize this page and suggest useful next steps.';
  controller?.abort(); controller = new AbortController();
  const signal = controller.signal, run = ++revision, start = performance.now();
  clearPlan(); setBusy(true); status('Reading the current page...');
  try {
    const previous = snapshot, tab = await currentTab();
    const next = await readPage(tab);
    if (run !== revision) return;
    snapshot = next; boundTab = tab.id;
    $('context').textContent = `${snapshot.title} · Keyboard focus: ${snapshot.focus?.name || 'No focused control'}${snapshot.scroll?.percent > 0 ? ` · Scrolled ${snapshot.scroll.percent}%` : ''}${snapshot.truncated ? ' · Targets limited to 250; main content is prioritized' : ''}`;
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
    status(`${change} Suggestions are ready. Choose a step, then confirm with Alt+C.`);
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
  const target = selected, before = snapshot, tabId = boundTab, formFieldId=selectedFormFieldId, local=selectedLocal, run = ++revision;
  if(action==='focus')pageEntryMode=true;
  clearProposal(); setBusy(true);
  try {
    if ((await currentTab()).id !== tabId) throw new Error('The active tab changed. No action taken. Analyze again.');
    const request={kind:'act',action,target,documentId:before.documentId,snapshotId:before.snapshotId,url:before.url,...(formFieldId?{formFieldId}:{})};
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
      if(after.controlScope){
        $('controls-filter').value='';$('controls-view').value='items';controlsPage=0;
        renderPageControls();setBusy(false);taskLayout.activate('controls');
        $('page-controls').querySelector('button:not(:disabled)')?.focus();
        sidebarFocus.restore();
        status('Page dialog: '+after.controlScope.label+'. Choose a control in GuideScreen, then confirm with Alt+C. No further action was taken.');
        return;
      }
      if(local)renderPageControls();
      if(action==='click' && !local && $('continue-reading').checked && (after.url!==before.url || after.text!==before.text)){
        await analyze({allowScreenshot:false});return;
      }
      $('context').textContent = `${after.title} · Keyboard focus: ${after.focus?.name || 'No focused control'}${after.scroll?.percent > 0 ? ` · Scrolled ${after.scroll.percent}%` : ''}`;
      status(`${result.message} ${compareSnapshots(before,after)} ${local?'Press Alt+L to find page controls and continue without AI.':'Press Alt+G to check the page again or Alt+A to analyze for new suggestions.'}`);
    } catch {if (run === revision) status(`${result.message} Could not inspect the new page. Switch to it, press Alt+Shift+G, and press Alt+A to analyze again.`);}
  } catch(error) { if(run === revision) {pageEntryMode=false;clearPlan();status(error.message);$('stop').focus();record('action_error');} }
  finally {if (run === revision){setBusy(false);if(action!=='focus')sidebarFocus.restore();}}
}
function stop({silent=false}={}) {revision++;controller?.abort();recognition?.abort();clearPlan();setBusy(false);if(!silent)status('Stopped pending steps. Actions already completed remain in place.');record('stop');}
$('goal-form').addEventListener('submit',e=>{e.preventDefault();analyze();});
$('prepare-search').addEventListener('click',prepareSearch);
$('confirm-search').addEventListener('click',confirmSearch);
$('cancel-search').addEventListener('click',()=>{revision++;controller?.abort();clearPlan();setBusy(false);status('Search cancelled. Press Alt+Q to enter a new search, or Alt+A to analyze this page.');});
$('refresh').addEventListener('click',()=>analyze());
$('focus').addEventListener('click',()=>act('focus'));
$('click').addEventListener('click',()=>act('click'));
$('cancel').addEventListener('click',()=>{
  const targetId=selected?.id,wasLocal=selectedLocal;
  const button=[...$('choices').querySelectorAll('button'),...$('fields').querySelectorAll('button'),...$('page-controls').querySelectorAll('button')].find(b=>b.dataset.targetId===targetId);
  clearProposal();status('Step cancelled. Focus returned to the list. Press Alt+Q for the search box or Alt+K for shortcut help.');
  (button || (wasLocal?$('controls-filter'):$('choices').querySelector('button') || $('fields').querySelector('button:not(:disabled)') || $('refresh'))).focus();
});
$('stop').addEventListener('click',stop);
$('repeat').addEventListener('click',()=>{const text=$('status').textContent;$('status').textContent='';setTimeout(()=>status(text),80);});
function installOptionListKeys(list,exitTarget){
  list.addEventListener('keydown',e=>{
    if(e.isComposing || e.ctrlKey || e.altKey || e.metaKey)return;
    // The cycle is limited to list options, with an explicit keyboard exit.
    // Escape must not bubble to the global handler and erase the user's plan.
    if(e.key==='Escape'){
      e.preventDefault();e.stopPropagation();reader.stop();recognition?.abort();
      exitTarget().focus();return;
    }
    if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
    const buttons=[...list.querySelectorAll('button:not(:disabled)')], index=buttons.indexOf(document.activeElement);
    if(!buttons.length || index<0)return;e.preventDefault();
    const forward=e.key==='ArrowDown';
    buttons[e.key==='Home'?0:e.key==='End'?buttons.length-1:(index+(forward?1:-1)+buttons.length)%buttons.length].focus();
  });
}
installOptionListKeys($('choices'),()=>$('refresh'));
installOptionListKeys($('fields'),()=>$('list-fields'));
installOptionListKeys($('page-controls'),()=>$('controls-filter'));
document.addEventListener('keydown',e=>{
  if(e.isComposing)return;
  if(e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey){
    if(e.key==='Escape'){e.preventDefault();if(!e.repeat)$('return-page').click();return;}
    // Physical number-row codes stay stable when Alt changes the produced
    // character through a keyboard layout or input method. Numpad is optional.
    const digit=e.code.match(/^(?:Digit|Numpad)([1-9])$/)?.[1] || (!e.code && /^[1-9]$/.test(e.key)?e.key:null);
    if(digit){
      e.preventDefault();
      if(e.repeat || busy)return;
      const index=Number(digit)-1;
      if(!$('proposal').hidden && $('form-actions').children[index]){$('form-actions').children[index].click();return;}
      if(!$('proposal').hidden && !$('reading').hidden && $('reading-links').children[index]){$('reading-links').children[index].click();return;}
      if(displayOptions[index]){choose(displayOptions[index]);return;}
      const task=$('current-task')?.dataset.task;
      if(task==='fields'){const btn=$('fields').children[index];if(btn && !btn.disabled)btn.click();return;}
      if(task==='controls'){const btn=$('page-controls').children[index];if(btn && !btn.disabled)btn.click();return;}
      return;
    }
  }
  if(e.key==='Escape'){
    e.preventDefault();
    if(recognition){stop();return;}
    if(!busy && reader.state==='speaking'){
      reader.stop();
      $('status').textContent='Reading stopped. Press Escape again to cancel or clear the current step.';
      return;
    }
    if(selected && !busy){reader.stop();recognition?.abort();$('cancel').click();}
    else if(pendingSearch && !$('search-proposal').hidden && !busy){$('cancel-search').click();}
    else stop();
    return;
  }
  if(e.code==='Space' && e.ctrlKey && !e.altKey && !e.shiftKey && !e.isComposing){e.preventDefault();if(!e.repeat)$('pause-read').click();return;}
  if(e.key!=='Enter' || !e.ctrlKey || e.altKey || e.shiftKey || e.metaKey || e.isComposing)return;
  e.preventDefault();
  if(e.repeat || busy)return;
  if(e.target===$('goal')){if(!$('prepare-search').disabled)$('prepare-search').click();return;}
  if(pendingSearch && !$('search-proposal').hidden){if(!$('confirm-search').disabled)$('confirm-search').click();return;}
  if(selected && !$('proposal').hidden){sidebarShortcuts.confirmStep();return;}
  if(!$('prepare-search').disabled)$('prepare-search').click();
});
$('goal').addEventListener('input',()=>{revision++;controller?.abort();clearPlan({preserveTyping:true});setBusy(false);});
for(const id of ['mode','token','screenshot','language']) {
  $(id).addEventListener('change',async()=>{
    stop();
    await chrome.storage.local.set({mode:$('mode').value,screenshot:$('screenshot').checked,language:$('language').value});
    await chrome.storage.local.set({token:$('token').value.trim()});
  });
}
chrome.tabs.onActivated.addListener(()=>{stop({silent:true});$('status').textContent='The tab changed. Choose a task to continue.';snapshot=null;boundTab=null;$('overview').textContent='The tab changed. Analyze the page again.';});
chrome.tabs.onUpdated.addListener((id,change)=>{
  if(emailTask?.handlesTab(id))return;
  if(id===boundTab && change.status==='loading' && !busy){clearPlan();status('Page navigation started. Analyze again after it loads.');}
});
$('export').addEventListener('click',()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,events},null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='guidescreen-session.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
$('clear').addEventListener('click',()=>{events.length=0;status('Session log cleared.');});
window.addEventListener('pagehide',()=>{if(boundTab)chrome.tabs.sendMessage(boundTab,{scope:'guidescreen',kind:'clear-highlight'},{frameId:0}).catch(()=>{});});
function suspendPanel(){
  focusSpeech?.cancel();panelSuspended=true;revision++;controller?.abort();
  const session=recognition;recognition=null;session?.abort();
  typingEcho=false;reader.stop();clearPlan();setBusy(false);
  $('status').textContent='GuideScreen paused while hidden. Choose a task to continue.';
  if(boundTab)chrome.tabs.sendMessage(boundTab,{scope:'guidescreen',kind:'clear-highlight'},{frameId:0}).catch(()=>{});
}
window.addEventListener('pagehide',suspendPanel);
document.addEventListener('visibilitychange',()=>{if(document.hidden)suspendPanel();else panelSuspended=false;});
window.addEventListener('pageshow',()=>{panelSuspended=document.hidden;});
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
    if(command.kind==='help'){sidebarShortcuts.openHelp(command.query);return;}
    if(command.kind==='stop'){stop();return;}
    if(command.kind==='pause'){reader.pause();return;}
    if(command.kind==='resume'){if(reader.state==='paused')reader.resume();else say(spokenPlan || formatForSpeech('Analyze a page first with Alt+A, or press Alt+Q to enter a search or question.'),true);return;}
    if(command.kind==='repeat'){say(spokenPlan || formatForSpeech('Analyze a page first with Alt+A, or press Alt+Q to enter a search or question.'),true);return;}
    if(command.kind==='cancel'){stop();return;}
    if(busy){status('Analysis in progress. Please wait.');return;}
    if(command.kind==='scroll'){scrollActivePage(command.direction);return;}
    if(command.kind==='controls'){taskLayout.activate('controls');findPageControls();return;}
    if(command.kind==='filters'){taskLayout.activate('controls');findPageControls({view:'filters'});return;}
    if(command.kind==='items'){taskLayout.activate('controls');findPageControls({view:'items'});return;}
    if(command.kind==='fields'){taskLayout.activate('fields');$('list-fields').click();return;}
    if(command.kind==='read-text'){$('read-page-text').click();return;}
    if(command.kind==='next'){if(!$('controls-next').hidden && !$('controls-next').disabled)$('controls-next').click();else scrollActivePage('down');return;}
    if(command.kind==='prev'){if(!$('controls-prev').hidden && !$('controls-prev').disabled)$('controls-prev').click();else scrollActivePage('up');return;}
    if(emailTask.active || emailTask.offering){
      if(command.kind==='choose')emailTask.choose(command.index);
      else if(command.kind==='confirm')emailTask.confirm()?.click();
      else status('Use the email draft guide controls. Sending is disabled.');
      return;
    }
    if(command.kind==='choose'){
      const option=displayOptions[command.index];
      if(option){choose(option);return;}
      const task=$('current-task')?.dataset.task;
      if(task==='controls'){const btn=$('page-controls').children[command.index];if(btn && !btn.disabled){btn.click();return;}}
      if(task==='fields'){const btn=$('fields').children[command.index];if(btn && !btn.disabled){btn.click();return;}}
      status(displayOptions.length?`Option not found. Choose a number from 1 to ${displayOptions.length}, or press Alt+1 through Alt+${Math.min(displayOptions.length,9)}.`:'No options are available yet. Press Alt+A to analyze this page or Alt+L to list controls.');return;
    }
    if(command.kind==='confirm'){
      if(pendingSearch)confirmSearch();
      else if(selected && !$('field-editor').hidden)$('fill-field').click();
      else if(selected)act(selected.kind==='content' || selected.textInput?'focus':'click');
      else status('Choose a step before confirming. Press Alt+1 through Alt+9 to select a suggestion, or Alt+K for shortcut help.');return;
    }
    if(command.kind==='analyze'){analyze();return;}
    $('goal').value=command.text;$('goal').dispatchEvent(new Event('input'));prepareSearch();
  };
  recognition.onerror=e=>{
    if(recognition!==session || run!==revision || e.error==='aborted')return;
    if(e.error==='not-allowed')$('microphone-setup').hidden=false;
    const errors={
      'not-allowed':'Microphone access was not allowed. Press Alt+M or select Enable microphone, allow access in the setup tab, then return here and press Alt+V or Speak.',
      'audio-capture':'Chrome could not access your microphone. Check your microphone connection and Windows microphone settings, then try again.',
      'no-speech':'No speech was detected. Press Alt+V or Speak and say one phrase near your microphone.',
      'network':'The browser speech service could not connect. Check your internet connection and try again, or press Alt+Q to type your search or question.',
      'service-not-allowed':'Chrome has blocked its speech recognition service. Check browser or organization restrictions, or press Alt+Q to type instead.'
    };
    status(errors[e.error] || `Speech input unavailable (${e.error}). Press Alt+Q to type instead.`);
  };
  recognition.onend=()=>{
    if(recognition && recognition!==session)return;
    if(recognition===session)recognition=null;
    $('voice').textContent='Speak a goal or command';
  };
  try{recognition.start();$('voice').textContent='Finish speaking';$('status').textContent='Listening. Say a search, controls, filters, items, next, previous, scroll down, choose one, confirm, repeat, or shortcuts.';}catch{recognition=null;status('Could not start speech input. Press Alt+Q to type instead.');}
});
const settings=await chrome.storage.local.get(['mode','screenshot','language','autoRead','speechRate','continueReading','keepFocus','speakTyped','emailAutoOffer','speakFocus']);
$('speak-focus').checked=typeof settings.speakFocus==='boolean'?settings.speakFocus:settings.autoRead!==false;
emailTask.setAutoOffer(settings.emailAutoOffer);
if(typeof settings.speakTyped==='boolean')$('speak-typed').checked=settings.speakTyped;
else if(settings.autoRead===false)$('speak-typed').checked=false;
if(typeof settings.keepFocus==='boolean')$('keep-focus').checked=settings.keepFocus;
if(typeof settings.autoRead==='boolean')$('auto-read').checked=settings.autoRead;
if(typeof settings.continueReading==='boolean')$('continue-reading').checked=settings.continueReading;
if(['0.8','1','1.2','1.5'].includes(settings.speechRate))$('speech-rate').value=settings.speechRate;
syncReading();
// Combine the greeting with Gmail's arrival prompt so neither cuts off the other.
if(canSpeak() && $('auto-read').checked)startupGreeting=formatForSpeech($('welcome-message').textContent);
await emailTask.checkSite();
if(startupGreeting){say('');startupGreeting='';}
await updateAccessStatus().catch(()=>{});
chrome.commands?.getAll?.().then(commands=>{
  const missing=(commands || []).filter(c=>['confirm-guide-step','analyze-page','focus-guidescreen'].includes(c.name) && !c.shortcut);
  if(!missing.length)return;
  const names=missing.map(c=>c.name==='confirm-guide-step'?'Alt+C (Confirm step)':c.name==='focus-guidescreen'?'Alt+Shift+F (Return to GuideScreen)':'Alt+A (Analyze page)').join(' and ');
  $('shortcut-status').textContent=`Chrome did not assign ${names} (another extension may be using it). Check chrome://extensions/shortcuts, or use Ctrl+Enter inside GuideScreen to confirm steps.`;
}).catch(()=>{});
if(settings.mode)$('mode').value=settings.mode;
$('language').value='en-US';
await chrome.storage.local.set({language:'en-US'});
$('screenshot').checked=!!settings.screenshot;
// Preserve an existing session code when upgrading to persistent pairing.
const savedConnection=await chrome.storage.local.get('token');
const connectionCode=savedConnection.token ?? (await chrome.storage.session.get('token')).token ?? '';
$('token').value=connectionCode;
if(savedConnection.token===undefined && connectionCode)await chrome.storage.local.set({token:connectionCode});
$('speak-typed').addEventListener('change',()=>{
  reader.stop();chrome.storage.local.set({speakTyped:$('speak-typed').checked});
});
// Delegate so command search and future sidebar text boxes share this setting.
document.addEventListener('input',event=>{
  const box=event.target;
  if(!(box instanceof HTMLTextAreaElement) && !(box instanceof HTMLInputElement && ['text','search','email','url','tel','number'].includes(box.type)))return;
  if(box.id==='token' || box.disabled || box.readOnly)return;
  const echo=text=>{
    if(canSpeak() && text && $('speak-typed').checked && !recognition){
      reader.speak(text,{lang:$('language').value,rate:Number($('speech-rate').value),append:typingEcho});typingEcho=true;
    }
  };
    if(event.isComposing)return;
    if(event.inputType?.startsWith('delete')){echo('Deleted');return;}
    const inserted=event.data ?? (['insertLineBreak','insertParagraph'].includes(event.inputType)?'\n':'');
    const names={' ':'space','\n':'new line','.':'period',',':'comma','?':'question mark','!':'exclamation mark',':':'colon',';':'semicolon','@':'at sign','-':'hyphen','_':'underscore'};
    echo([...inserted].map(char=>names[char] || char).join(', '));
});

focusSpeech=installFocusSpeech({enabled:()=>canSpeak() && $('speak-focus').checked && !recognition,speak:text=>say(formatForSpeech(text),true),stop:()=>{typingEcho=false;reader.stop();}});
$('speak-focus').addEventListener('change',()=>{focusSpeech.cancel();reader.stop();chrome.storage.local.set({speakFocus:$('speak-focus').checked});});
