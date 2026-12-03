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
    KeyJ:['controls-filters','Switch between page items and filters'],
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
    KeyX:['stop','Stop pending tasks'],
    PageUp:['scroll-up','Scroll webpage up'],
    PageDown:['scroll-down','Scroll webpage down']
  };
  const shiftBindings={
    KeyU:['email-read-unread','Read unread emails'],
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
    addShortcut(el,`Alt+${code.replace(/^Key/,'')}`);
    syncTitle(el,label);
  }
  for(const [code,[id,label]] of Object.entries(shiftBindings)){
    const el=$(id);
    addShortcut(el,`Alt+Shift+${code.replace(/^Key/,'')}`);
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
  const category=$('command-category'),countEl=$('command-count'),runBtn=$('run-command');
  let answer=$('command-help');
  if(!answer){answer=document.createElement('p');answer.id='command-help';answer.setAttribute('aria-live','off');list.before(answer);}
  let read=$('read-command-help');
  if(!read){read=document.createElement('button');read.id='read-command-help';read.textContent='Read help aloud (Alt+R)';list.after(read);}
  addShortcut(read,'Alt+R');syncTitle(read,'Read shortcut help aloud');

  const readingIds=new Set(['voice','microphone-setup','read-page-text','read-again','pause-read','stop-read','read-welcome','auto-read','speak-focus','speak-typed','speech-rate','continue-reading']);
  const fieldIds=new Set(['list-fields','guide-form','field-text','field-select','fill-field','list-controls','controls-view','controls-filter','controls-prev','controls-next','controls-filters']);
  const settingIds=new Set(['keep-focus','grant-browsing','revoke-browsing','mode','token','screenshot','language','export','clear','email-auto-offer']);
  const aliases={
    voice:'mic microphone talk speak dictation listen',
    'microphone-setup':'mic microphone permission enable audio',
    'stop-read':'mute quiet silence shut stop talking voice',
    'pause-read':'resume hold pause talking voice',
    'read-again':'replay repeat speech voice',
    'read-page-text':'no ai offline plain text read aloud',
    'read-welcome':'intro introduction tutorial welcome',
    goal:'question ask query box input search google',
    'prepare-search':'google internet web lookup search',
    'confirm-search':'google internet web confirm ok submit',
    analyze:'summary summarize inspect read page',
    refresh:'recheck reload refresh page again',
    repeat:'status repeat last message',
    stop:'abort halt stop pending task',
    'scroll-up':'scroll up pageup pgup move top earlier previous view webpage',
    'scroll-down':'scroll down pagedown pgdn move bottom below more load next view webpage',
    'return-page':'webpage leave exit focus page back',
    click:'confirm ok accept execute run step',
    'fill-field':'confirm ok apply enter text form',
    focus:'highlight jump target webpage',
    cancel:'back undo abort dismiss close step',
    'cancel-search':'back undo abort dismiss close search',
    'list-fields':'form input textbox type fields',
    'field-text':'type enter text input form field',
    'list-controls':'buttons links elements page controls',
    'controls-filter':'search filter buttons links controls',
    'controls-filters':'filter filters sort facet facets refine price brand rating shopping items products',
    'controls-prev':'previous page back controls',
    'controls-next':'next page more controls',
    'email-start':'gmail mail message inbox draft compose',
    'email-inbox':'gmail mail check inbox',
    'email-compose':'gmail mail write new message',
    'email-confirm':'gmail compose confirm ok open',
    'email-apply':'gmail draft confirm ok apply save',
    'email-send-now':'gmail mail send final submit',
    'email-cancel-send':'gmail back undo abort cancel',
    'email-check':'gmail refresh check drafts',
    'email-pause':'gmail stop pause back draft',
    'grant-browsing':'permission allow sites access',
    'revoke-browsing':'permission remove revoke sites access',
    export:'download save session history log',
    clear:'reset delete erase session log'
  };

  const cleanLabel=text=>String(text || '')
    .replace(/\s*\((?:(?:Alt|Ctrl|Control|Shift|Esc|Escape)(?:\+[A-Za-z0-9]+)*(?:\s*(?:or|\/)\s*(?:Alt|Ctrl|Control|Shift|Esc|Escape)(?:\+[A-Za-z0-9]+)*)*)\)\s*$/i,'')
    .replace(/\s+/g,' ')
    .trim();
  const formatKeyDisplay=key=>String(key || '').replace(/\bControl\+/g,'Ctrl+').replace(/\bEscape\b/g,'Esc');
  const getKeys=el=>(el.getAttribute('aria-keyshortcuts') || '').split(/\s+/).filter(Boolean);
  const categorize=el=>{
    if(readingIds.has(el.id))return 'reading';
    if(el.id.startsWith('email-') || el.closest('#email-work,#email-welcome') || el.closest('section')?.querySelector('#email-title'))return 'email';
    if(fieldIds.has(el.id) || el.closest('#fields,#form-actions,#page-controls,#field-editor'))return 'fields';
    if(el.tagName==='SUMMARY' || settingIds.has(el.id) || el.closest('#setup'))return 'settings';
    return 'page';
  };
  const buildSearchText=entry=>{
    const keys=getKeys(entry.el);
    const expandedKeys=keys.map(k=>`${k} ${formatKeyDisplay(k)}`).join(' ');
    const extra=aliases[entry.el.id] || (entry.category==='email'?'gmail mail draft':entry.category==='fields'?'form control':'');
    return `${entry.label} ${entry.cleanLabel} ${expandedKeys} ${entry.category} ${extra}`.toLowerCase();
  };

  let entries=[],returnFocus=null,restoreOnClose=true;
  const describe=entry=>{
    const keys=getKeys(entry.el);
    const shortcutText=keys.length?`Shortcut: ${keys.join(' or ')}.`:'No dedicated shortcut. Use this menu, or Tab and Enter.';
    return `${entry.cleanLabel}. ${shortcutText}${available(entry.el)?' Ready to use now.':' Unavailable in the current step.'}`;
  };
  const formatOption=entry=>{
    const keys=getKeys(entry.el).map(formatKeyDisplay);
    const suffix=keys.length?` — ${keys.join(' / ')}`:'';
    return `${entry.cleanLabel}${suffix}${available(entry.el)?'':' (unavailable)'}`;
  };
  const syncRunButton=entry=>{
    if(!runBtn)return;
    if(entry && available(entry.el)){
      const short=entry.cleanLabel.length>28?`${entry.cleanLabel.slice(0,27).trimEnd()}…`:entry.cleanLabel;
      runBtn.disabled=false;
      runBtn.textContent=`Use: ${short} (Enter)`;
    }else{
      runBtn.disabled=true;
      runBtn.textContent=list.options.length?'Unavailable in this step':'No matching control';
    }
  };
  function explain(){
    const entry=entries.find(e=>e.id===list.value);
    syncRunButton(entry);
    const raw=filter.value;
    answer.textContent=entry
      ?describe(entry)
      :list.options.length
        ?'Matching controls are unavailable in the current step.'
        :'No match. Try a keyword like search, read, scroll, mic, confirm, email, or switch Category to All controls.';
    if(/send/i.test(raw))answer.textContent+=' To send email, complete the draft and choose Review and send first. Only the final Send this email now control or Alt+Shift+S sends. Asking for help never sends.';
    if(/^open guidescreen$/i.test(raw.trim()))answer.textContent='Press Alt+Shift+G to open GuideScreen. If Chrome has a shortcut conflict, check the extension shortcuts in Chrome settings.';
    if(/\b(conflict|not working|doesn'?t work|did not work|broken)\b/i.test(raw) || (/alt\s*\+?\s*c/i.test(raw) && /\b(why|not|work|conflict|fix|help)\b/i.test(raw))){
      answer.textContent+=' Tip: If a shortcut like Alt+C is taken by Chrome or another extension, check chrome://extensions/shortcuts, or press Ctrl+Enter inside GuideScreen to confirm the current step.';
    }
    if(/\b(force focus|focus back|tab away|back to guidescreen|f6)\b/i.test(raw)){
      answer.textContent+=' Tip: If keyboard focus leaves GuideScreen, press Alt+Shift+F to return to GuideScreen. If Chrome does not move focus, use Shift+F6 or F6 to reach the sidebar.';
    }
  }
  function render(){
    list.replaceChildren();
    const cat=category?.value || 'all';
    const query=filter.value.toLowerCase().replace(/[^a-z0-9+\s-]/g,' ').replace(/\b(how|do|i|what|is|are|the|a|an|to|this|my|shortcut|shortcuts|for|can|please|why|doesnt|not|working)\b/g,' ').trim();
    const words=query.split(/\s+/).filter(Boolean);
    const matched=entries.filter(entry=>{
      if(cat==='available' && !available(entry.el))return false;
      if(cat!=='all' && cat!=='available' && entry.category!==cat)return false;
      return words.every(word=>entry.searchText.includes(word));
    });
    const score=entry=>{
      if(!words.length)return 0;
      const direct=`${entry.cleanLabel} ${getKeys(entry.el).map(formatKeyDisplay).join(' ')}`.toLowerCase();
      if(direct.includes(query))return 2;
      if(words.every(word=>direct.includes(word)))return 1;
      return 0;
    };
    const currentAvail=[],quickAvail=[],otherAvail=[],unavail=[];
    for(const entry of matched){
      if(!available(entry.el)){unavail.push(entry);continue;}
      if(entry.el.closest('#current-task'))currentAvail.push(entry);
      else if(entry.el.closest('#quick-controls') || entry.category==='reading')quickAvail.push(entry);
      else otherAvail.push(entry);
    }
    if(words.length){
      for(const bucket of [currentAvail,quickAvail,otherAvail,unavail]){
        bucket.sort((a,b)=>score(b)-score(a));
      }
    }
    const groups=[
      ['Available in current step',currentAvail],
      ['Quick & reading controls',quickAvail],
      ['Other available controls',otherAvail],
      [`Unavailable in this step (${unavail.length})`,unavail]
    ];
    for(const [groupLabel,items] of groups){
      if(!items.length)continue;
      const optgroup=document.createElement('optgroup');
      optgroup.label=groupLabel;
      for(const entry of items){
        const option=document.createElement('option');
        option.value=entry.id;
        option.textContent=formatOption(entry);
        option.disabled=!available(entry.el);
        optgroup.append(option);
      }
      list.append(optgroup);
    }
    const availCount=currentAvail.length+quickAvail.length+otherAvail.length;
    if(countEl){
      countEl.textContent=cat==='all' && !filter.value.trim()
        ?`${availCount} ready now · ${matched.length} total`
        :`${matched.length} matching · ${availCount} ready now`;
    }
    list.selectedIndex=[...list.options].findIndex(o=>!o.disabled);
    explain();
  }
  function open(query=''){
    if(!dialog.open){
      const active=document.activeElement;
      returnFocus=(active instanceof HTMLElement && active!==document.body && !dialog.contains(active))?active:$('open-commands');
      restoreOnClose=true;
    }
    entries=[...document.querySelectorAll('main button,main input,main textarea,main select,main summary')]
      .filter(el=>el.id!=='open-commands')
      .map((el,i)=>{
        const rawLabel=el.labels?.[0]?.textContent.trim() || el.getAttribute('aria-label') || el.textContent.trim() || el.id;
        const entry={id:String(i),el,label:rawLabel,cleanLabel:cleanLabel(rawLabel) || rawLabel,category:categorize(el)};
        entry.searchText=buildSearchText(entry);
        return entry;
      });
    if(category)category.value='all';
    filter.value=typeof query==='string'?query:'';
    render();
    if(!dialog.open)dialog.showModal();
    filter.focus();
    const readyCount=entries.filter(e=>available(e.el)).length;
    say(`Shortcut help. ${readyCount} controls ready now. Type to filter, use Down Arrow to browse, Enter to use a control, Alt+R to read help aloud, and Escape to close. ${filter.value?answer.textContent:'Available controls are listed first.'}`);
  }
  function run(){
    const entry=entries.find(e=>e.id===list.value);
    if(!entry || !available(entry.el)){say(answer.textContent);return;}
    restoreOnClose=false;
    dialog.close();
    activate(entry.el);
  }
  dialog.addEventListener('close',()=>{
    const shouldRestore=restoreOnClose;
    restoreOnClose=true;
    if(!shouldRestore)return;
    const target=(returnFocus && returnFocus.isConnected && available(returnFocus))?returnFocus:$('open-commands');
    if(target && available(target))target.focus();
  });
  $('open-commands').addEventListener('click',open);
  runBtn.addEventListener('click',run);
  $('close-commands').addEventListener('click',()=>dialog.close());
  filter.addEventListener('input',render);
  category?.addEventListener('change',()=>{
    render();
    if(document.activeElement===category)say(`${countEl?.textContent || ''}. ${answer.textContent}`);
  });
  list.addEventListener('change',()=>{explain();say(answer.textContent);});
  list.addEventListener('dblclick',()=>{if(list.value)run();});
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
      else if(e.key==='ArrowUp' && e.target===list){
        const firstEnabled=[...list.options].findIndex(o=>!o.disabled);
        if(list.selectedIndex<=Math.max(0,firstEnabled)){e.preventDefault();filter.focus();}
      }
      else if(e.key==='/' && !e.altKey && !e.ctrlKey && !e.metaKey && (e.target===list || e.target===category)){e.preventDefault();filter.focus();filter.select();}
      return;
    }
    if(e.isComposing || !e.altKey || e.ctrlKey || e.metaKey)return;
    const code=e.code || (/^[a-z]$/i.test(e.key)?'Key'+e.key.toUpperCase():['PageUp','PageDown'].includes(e.key)?e.key:'');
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
