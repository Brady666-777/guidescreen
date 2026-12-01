// Sidebar-only shortcuts. Never infer a click from webpage content.
export function installShortcuts({confirm,cancel=()=>{},say=()=>{}}) {
  const $=id=>document.getElementById(id);
  const bindings={
    KeyA:['analyze','Analyze this page'],
    KeyB:['read-page-text','Read page text without AI'],
    KeyD:['email-check','Check open drafts again'],
    KeyE:['email-start','Start Gmail draft guide'],
    KeyF:['list-fields','Find webpage text fields'],
    KeyG:['refresh','Check the page again'],
    KeyH:['read-welcome','Read welcome message'],
    KeyI:['repeat','Repeat status'],
    KeyL:['list-controls','Find page controls without AI'],
    KeyM:['microphone-setup','Enable microphone'],
    KeyN:['controls-next','More controls'],
    KeyO:['focus','Focus selected target'],
    KeyP:['return-page','Return to webpage'],
    KeyQ:['goal','Enter a question or search terms'],
    KeyR:['read-again','Read current text again'],
    KeyS:['stop-read','Stop reading'],
    KeyT:['field-text','Enter text for the selected webpage field'],
    KeyU:['controls-prev','Previous controls'],
    KeyV:['voice','Speak a goal or command'],
    KeyW:['prepare-search','Prepare web search'],
    KeyX:['stop','Stop pending tasks']
  };
  const shiftBindings={
    KeyA:['grant-browsing','Allow ordinary websites'],
    KeyC:['clear','Clear session log'],
    KeyE:['export','Export session log'],
    KeyP:['email-pause','Pause draft guide'],
    KeyR:['revoke-browsing','Remove browsing access']
  };
  const available=el=>el && !el.closest('[hidden],[inert]') && !el.disabled;
  const reveal=el=>{for(let p=el.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;};
  const activate=el=>{
    if(!available(el)){$('shortcut-status').textContent='That control is not available in the current step.';return;}
    reveal(el);el.focus();
    if(el.matches('button,summary'))el.click();
  };
  const addShortcut=(el,key)=>{
    if(!el)return;
    const existing=(el.getAttribute('aria-keyshortcuts') || '').split(/\s+/).filter(Boolean);
    if(!existing.includes(key))existing.push(key);
    el.setAttribute('aria-keyshortcuts',existing.join(' '));
  };
  const syncTitle=(el,label)=>{
    if(!el)return;
    const keys=(el.getAttribute('aria-keyshortcuts') || '').split(/\s+/).filter(Boolean).join(' or ');
    if(keys)el.title=`${label} (${keys})`;
  };
  for(const [code,[id,label]] of Object.entries(bindings)){
    const el=$(id);
    addShortcut(el,`Alt+${code.slice(3)}`);
    syncTitle(el,label);
  }
  for(const [code,[id,label]] of Object.entries(shiftBindings)){
    const el=$(id);
    addShortcut(el,`Alt+Shift+${code.slice(3)}`);
    syncTitle(el,label);
  }
  for(const id of ['confirm-search','fill-field','click','email-apply','email-confirm']){
    addShortcut($(id),'Alt+C');
    addShortcut($(id),'Control+Enter');
  }
  syncTitle($('fill-field'),'Fill webpage field');
  syncTitle($('click'),'Confirm this step');
  for(const id of ['cancel','cancel-search','email-cancel-send']){
    addShortcut($(id),'Escape');
    addShortcut($(id),'Alt+Z');
  }
  addShortcut($('pause-read'),'Control+Space');syncTitle($('pause-read'),'Pause or resume reading');
  addShortcut($('email-pause'),'Escape');addShortcut($('email-pause'),'Alt+Z');syncTitle($('email-pause'),'Pause draft guide');
  addShortcut($('run-command'),'Enter');syncTitle($('run-command'),'Use selected control');
  addShortcut($('close-commands'),'Escape');syncTitle($('close-commands'),'Close shortcut help');
  const dialog=$('command-menu'),filter=$('command-filter'),list=$('command-list');
  const answer=document.createElement('p');answer.id='command-help';answer.setAttribute('aria-live','off');
  const read=document.createElement('button');read.id='read-command-help';read.textContent='Read shortcut help aloud (Alt+R)';
  addShortcut(read,'Alt+R');syncTitle(read,'Read shortcut help aloud');
  list.after(answer,read);
  let entries=[];
  const describe=entry=>{
    const keys=(entry.el.getAttribute('aria-keyshortcuts') || '').split(/\s+/).filter(Boolean);
    const shortcutText=keys.length?`Shortcut: ${keys.join(' or ')}.`:'No dedicated shortcut. Use this menu, or Tab and Enter.';
    return `${entry.label}. ${shortcutText}${available(entry.el)?'':' Unavailable in the current step.'}`;
  };
  function explain(){
    const entry=entries.find(e=>e.id===list.value);
    answer.textContent=entry?describe(entry):list.options.length?'Matching controls are unavailable in the current step.':'No match. Try a control name such as search, read, or email.';
    if(/send/i.test(filter.value))answer.textContent+=' To send email, complete the draft and choose Review and send first. Only the final Send this email now control or Alt+Shift+S sends. Asking for help never sends.';
    if(/^open guidescreen$/i.test(filter.value.trim()))answer.textContent='Press Alt+Shift+G to open GuideScreen. If Chrome has a shortcut conflict, check the extension shortcuts in Chrome settings.';
  }
  function render(){
    list.replaceChildren();
    const query=filter.value.toLowerCase().replace(/[^a-z0-9+\s-]/g,' ').replace(/\b(how|do|i|what|is|are|the|a|an|to|this|my|shortcut|shortcuts|for|can|please)\b/g,' ').trim();
    const words=query.split(/\s+/).filter(Boolean);
    for(const entry of entries.filter(e=>words.every(word=>(e.label+' '+(e.el.getAttribute('aria-keyshortcuts') || '')).toLowerCase().includes(word)))){
      const option=document.createElement('option');option.value=entry.id;
      option.textContent=describe(entry);option.disabled=!available(entry.el);list.append(option);
    }
    list.selectedIndex=[...list.options].findIndex(o=>!o.disabled);
    explain();
  }
  function open(query=''){
    entries=[...document.querySelectorAll('main button,main input,main textarea,main select,main summary')].filter(el=>el.id!=='open-commands').map((el,i)=>({id:String(i),el,label:el.labels?.[0]?.textContent.trim() || el.getAttribute('aria-label') || el.textContent.trim() || el.id}));
    entries.sort((a,b)=>Number(!!b.el.closest('#current-task'))-Number(!!a.el.closest('#current-task')));
    filter.value=typeof query==='string'?query:'';render();if(!dialog.open)dialog.showModal();filter.focus();
    say(`Shortcut help. Type a function name, use Down Arrow to browse, Enter to use a control, Alt+R to read help aloud, and Escape to close. Most shortcuts need focus inside GuideScreen. ${filter.value?answer.textContent:'Current task controls are listed first.'}`);
  }
  function run(){const entry=entries.find(e=>e.id===list.value);if(!entry || !available(entry.el))return;dialog.close();activate(entry.el);}
  $('open-commands').addEventListener('click',open);
  $('run-command').addEventListener('click',run);
  $('close-commands').addEventListener('click',()=>dialog.close());
  filter.addEventListener('input',render);
  list.addEventListener('change',()=>{explain();say(answer.textContent);});
  read.addEventListener('click',()=>say(answer.textContent));
  function confirmStep(){if(document.hidden || dialog.open)return;activate(confirm());}
  function cancelStep(){if(document.hidden || dialog.open)return;activate(cancel());}
  document.addEventListener('keydown',e=>{
    if(!e.isComposing && e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.code==='KeyK' || (!e.code && e.key.toLowerCase()==='k'))){
      e.preventDefault();e.stopImmediatePropagation();if(e.repeat)return;
      if(dialog.open)dialog.close();else open();return;
    }
    if(dialog.open){
      e.stopImmediatePropagation();
      if(e.key==='Escape'){e.preventDefault();dialog.close();}
      else if(e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.code==='KeyR' || (!e.code && e.key.toLowerCase()==='r'))){e.preventDefault();if(!e.repeat)read.click();}
      else if(e.key==='Enter' && (e.target===filter || e.target===list)){e.preventDefault();if(!e.repeat)run();}
      else if(e.key==='ArrowDown' && e.target===filter){e.preventDefault();list.focus();}
      return;
    }
    if(e.isComposing || !e.altKey || e.ctrlKey || e.metaKey)return;
    const code=e.code || (/^[a-z]$/i.test(e.key)?'Key'+e.key.toUpperCase():'');
    if(e.shiftKey){
      const shiftBinding=shiftBindings[code];
      if(!shiftBinding)return;
      e.preventDefault();e.stopImmediatePropagation();if(e.repeat)return;
      activate($(shiftBinding[0]));
      return;
    }
    const binding=bindings[code];
    if(!binding && !['KeyC','KeyK','KeyZ'].includes(code))return;
    e.preventDefault();e.stopImmediatePropagation();if(e.repeat)return;
    if(code==='KeyK')open();
    else if(code==='KeyC')confirmStep();
    else if(code==='KeyZ')cancelStep();
    else activate($(binding[0]));
  },true);
  return {confirmStep,cancelStep,openHelp:open};
}
