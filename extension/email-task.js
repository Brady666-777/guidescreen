// The task controller keeps unsubmitted text only in this sidebar's memory.
export function installEmailTask({say,prepare,onCheckMail,canOffer=()=>true,api=chrome}){
  const $=id=>document.getElementById(id);
  let active=false,busy=false,serial=0,tabId,doc,state,field,pending,pageURL,sendToken;
  const drafts=new Map(),offered=new Set();
  let readingInbox=false,unread=[],unreadPage=0,currentMessage;
  let enabled=false,offerRevision=0,pendingAnnouncement=null;
  const isGmail=url=>{try{const address=new URL(url);return address.protocol==='https:' && address.hostname==='mail.google.com';}catch{return false;}};
  async function checkSite(){
    const revision=++offerRevision;
    if(!enabled || active || document.hidden || !canOffer())return;
    try{
      const [tab]=await api.tabs.query({active:true,currentWindow:true});
      if(revision!==offerRevision || active || document.hidden || !canOffer())return;
      if(!tab?.id || !isGmail(tab.url)){$('email-welcome').hidden=true;if(tab?.id)offered.delete(tab.id);return;}
      if(offered.has(tab.id))return;
      offered.add(tab.id);$('email-welcome').hidden=false;
      say('Gmail detected. Alt+1: read unread emails. Alt+2: compose an email. Alt+3: not now.');
    }catch{/* URL access may be unavailable until browsing permission is granted. */}
  }
  const offerVisible=()=>!document.hidden && !$('email-welcome').hidden;
  function chooseOffer(index){if(offerVisible() && !busy){const id=['email-inbox','email-compose','email-dismiss'][index];if(id)$(id).click();}}
  function dismissOffer(){$('email-welcome').hidden=true;offerRevision++;}
  $('email-dismiss').addEventListener('click',dismissOffer);
  $('email-compose').addEventListener('click',()=>{dismissOffer();$('email-start').click();});
  $('email-inbox').addEventListener('click',()=>{dismissOffer();startUnread();});
  $('email-read-unread').addEventListener('click',startUnread);
  $('email-auto-offer').addEventListener('change',()=>{enabled=$('email-auto-offer').checked;dismissOffer();api.storage.local.set({emailAutoOffer:enabled});if(enabled){offered.clear();checkSite();}});
  function setAutoOffer(value){enabled=value!==false;$('email-auto-offer').checked=enabled;if(!enabled)dismissOffer();}

  const announce=(text,manual=false)=>{$('email-status').textContent=text;if(busy)pendingAnnouncement={text,manual};else say(text,manual);};
  const expected=()=>field==='recipient'?state.recipients:state[field];
  function clearSend(){sendToken=null;$('email-send-confirm').hidden=true;}
  function buttons(items){
    $('email-options').replaceChildren();
    items.forEach(([label,action],i)=>{const b=document.createElement('button');b.textContent=`${i+1}. ${label} (Alt+${i+1})`;b.setAttribute('aria-keyshortcuts',`Alt+${i+1}`);b.addEventListener('click',()=>{if(!busy)action();});$('email-options').append(b);});
  }
  function showEditor(which){
    clearSend();$('email-review').hidden=true;field=which;pending=null;$('email-confirm').hidden=true;$('email-editor').hidden=false;
    $('email-field-label').textContent=({recipient:'Add one recipient email address',subject:'Subject',body:'Message'})[which];
    $('email-text').value=drafts.get(state.draftId+':'+which) ?? (which==='recipient'?'':state[which]);
    $('email-options').replaceChildren();
    $('email-text').focus();
    announce(`Enter ${which==='body'?'your message':which}. Review the text, then press Alt+C or Control+Enter to apply to Gmail draft. Press Escape or Alt+Shift+P to pause. This does not send.`);
  }
  function menu(){
    clearSend();
    $('email-review').hidden=true;
    $('email-editor').hidden=true;$('email-confirm').hidden=true;pending=null;
    const next=!state.recipients.length?'recipient':!state.subject.trim()?'subject':!state.body.trim()?'body':null;
    buttons(next?[[`Enter ${next==='body'?'message':next}`,()=>showEditor(next)],['Review current draft',review],['Edit another field',editMenu]]:[['Review draft',review],['Edit a field',editMenu],['Keep as draft',finish],['Review and send',prepareSend]]);
    $('email-options').firstElementChild?.focus();
    announce(next?`Draft checked. Next: enter ${next==='body'?'message':next}. Press Alt+1 to enter ${next==='body'?'message':next}, Alt+2 to review, or Alt+3 to edit another field.`:'Message fields are present. Alt+1: review draft. Alt+2: edit a field. Alt+3: keep as draft. Alt+4: review and send. You will review the recipients and message before a separate final send confirmation.');
  }
  function editMenu(){clearSend();buttons([['Add recipient',()=>showEditor('recipient')],['Edit subject',()=>showEditor('subject')],['Edit message',()=>showEditor('body')],['Back',menu]]);$('email-options').firstElementChild?.focus();announce('Choose the field to edit: Alt+1 add recipient, Alt+2 edit subject, Alt+3 edit message, or Alt+4 back. Existing text is shown before replacement.');}
  async function request(action,extra={}){
    const token=serial;
    const [tab]=await api.tabs.query({active:true,currentWindow:true});
    if(token!==serial || !active)throw Error('Draft operation stopped.');
    if(tab?.id!==tabId)throw Error('The active tab changed. Return to Gmail and press Alt+D to check drafts again. Your text is retained.');
    const reply=await api.tabs.sendMessage(tabId,{scope:'guidescreen-draft',action,documentId:doc,draftId:state?.draftId,...extra},{frameId:0});
    if(!reply?.ok)throw Error(reply?.error || 'Gmail did not respond.');
    return reply.result;
  }
  async function run(work){
    if(busy)return;const token=++serial;pendingAnnouncement=null;busy=true;$('email-work').inert=true;
    try{const result=await work();if(token!==serial)return;return result;}
    catch(error){if(token===serial)announce(error.message);}
    finally{if(token===serial){busy=false;$('email-work').inert=false;if(active){const target=!$('email-editor').hidden?$('email-text'):!$('email-send-confirm').hidden?$('email-cancel-send'):$('email-options').firstElementChild || $('email-check');target?.focus();}const announcement=pendingAnnouncement;pendingAnnouncement=null;if(announcement)say(announcement.text,announcement.manual);}}
  }
  function selectDraft(next){state=next;doc=next.documentId;menu();}
  async function startUnread(){
    if(busy)return;prepare();
    await run(async()=>{
      const token=serial;active=true;readingInbox=true;state=null;currentMessage=null;
      $('email-check').textContent='Refresh unread emails (Alt+D)';
      $('email-work').hidden=false;$('email-editor').hidden=true;$('email-confirm').hidden=true;$('email-review').hidden=true;clearSend();buttons([]);
      const [tab]=await api.tabs.query({active:true,currentWindow:true});
      if(token!==serial)return;if(!tab?.id || !isGmail(tab.url))throw Error('Open Gmail before reading unread emails.');
      tabId=tab.id;pageURL=tab.url.split('#')[0];
      await api.scripting.executeScript({target:{tabId,frameIds:[0]},files:['gmail-draft.js']});
      if(token!==serial)return;
      const identity=await request('identity');if(token!==serial)return;doc=identity.documentId;
      const result=await request('unread-list');if(token!==serial)return;
      unread=result.messages;unreadPage=0;showUnread();
    });
  }
  function showUnread(){
    currentMessage=null;$('email-review').hidden=true;
    const page=unread.slice(unreadPage*8,unreadPage*8+8);
    const choices=page.map(message=>[`${message.sender}: ${message.subject}. ${message.time}`,()=>openUnread(message)]);
    if(unread.length>8)choices.push([unreadPage*8+8<unread.length?'Next eight messages':'Back to first eight messages',()=>{unreadPage=unreadPage*8+8<unread.length?unreadPage+1:0;showUnread();}]);
    buttons(choices);$('email-options').firstElementChild?.focus();
    announce(page.length?`Unread inbox conversations loaded on Gmail. Opening one may mark it as read. ${page.map((m,i)=>`Alt+${i+1}: ${m.sender}. ${m.subject}. ${m.time}.`).join(' ')} ${unread.length>8?'Alt+9 changes the list page.':''} Alt+D refreshes unread emails.`:'No unread inbox conversations detected in the loaded list. Alt+D refreshes.');
  }
  function showMessage(message){
    currentMessage=message;
    const text=`From: ${message.senderName || message.sender} <${message.sender}>.\nSubject: ${message.subject}.\nMessage:\n${message.body}\nEnd of email.`;
    $('email-review').textContent=text;$('email-review').hidden=false;
    buttons([['Read again',readReceived],['Next unread email',nextUnread],['Back to unread list',()=>startUnread()],['Compose a new reply to sender',replyToSender]]);
    announce(`${text}\n${message.expandedCount>1?'This is the last expanded message in the conversation. ':''}Alt+1 read again. Alt+2 next unread. Alt+3 back to list. Alt+4 compose a new message to the sender; this is not a threaded reply.`,true);
  }
  async function openUnread(message){await run(async()=>{const token=serial;const result=await request('unread-open',{messageId:message.id});if(token!==serial)return;unread=unread.filter(m=>m.id!==message.id);showMessage(result);});}
  async function readReceived(){await run(async()=>{const token=serial;const result=await request('unread-read');if(token===serial)showMessage(result);});}
  async function nextUnread(){await run(async()=>{const token=serial;const result=await request('unread-list');if(token!==serial)return;unread=result.messages;unreadPage=0;if(!unread.length){showUnread();return;}const message=await request('unread-open',{messageId:unread[0].id});if(token===serial){unread=unread.slice(1);showMessage(message);}});}
  async function replyToSender(){await run(async()=>{
    const token=serial;const message=await request('unread-read');if(token!==serial)return;
    const inspected=await request('inspect');if(token!==serial)return;
    if(inspected.drafts.length)throw Error('A compose draft is already open. Finish or close it before composing a new reply.');
    state=await request('open');if(token!==serial)return;
    state=await request('fill',{field:'recipient',text:message.sender,expected:state.recipients});if(token!==serial)return;
    state=await request('fill',{field:'subject',text:/^re:/i.test(message.subject)?message.subject:`Re: ${message.subject}`,expected:state.subject});if(token!==serial)return;
    readingInbox=false;showEditor('body');
  });}
  async function inspect(){
    readingInbox=false;$('email-check').textContent='Check open drafts again (Alt+D)';
    const token=serial;
    const result=await request('inspect');if(token!==serial)return;
    clearSend();doc=result.documentId;state=null;$('email-editor').hidden=true;$('email-confirm').hidden=true;
    if(result.drafts.length===1)selectDraft(result.drafts[0]);
    else if(result.drafts.length>1){buttons(result.drafts.map((d,i)=>[`Draft ${i+1}: ${d.subject || 'No subject'}`,()=>selectDraft(d)]));announce(`Multiple drafts are open. Press Alt+1 through Alt+${Math.min(result.drafts.length,9)} to select the draft you want to edit.`);}
    else{buttons([['Open Compose',()=>{pending='open';$('email-confirm').textContent='Confirm opening Compose (Alt+C)';$('email-confirm').hidden=false;$('email-confirm').focus();announce('Confirm opening a new compose window with Alt+C or Control+Enter.');}]]);announce('No compose window found. Press Alt+1 to choose Open Compose, then press Alt+C to confirm.');}
  }
  async function review(){await run(async()=>{const token=serial;const next=await request('review');if(token!==serial)return;state=next;showReview(false);});}
  async function readEntireEmail(){
    if(!state)return;
    await run(async()=>{const token=serial;const next=await request('review');if(token!==serial)return;state=next;showReview(false);
      announce(`Recipients: ${state.recipients.join(', ') || 'Missing'}.\nSubject: ${state.subject || 'Missing'}.\nMessage:\n${state.body || 'Missing'}\nEnd of email.`,true);
    });
  }
  function showReview(done){
    clearSend();$('email-editor').hidden=true;$('email-confirm').hidden=true;
    const text=`Recipients: ${state.recipients.join(', ') || 'Missing'}.\nSubject: ${state.subject || 'Missing'}.\nMessage:\n${state.body || 'Missing'}\nAttachments have not been verified. Press Alt+3 to review final send confirmation, or Alt+4 to read the entire email.`;
    $('email-review').textContent=text;$('email-review').hidden=false;
    announce((done?'Draft text verified on Gmail. This step did not send. Gmail server saving has not been verified.\n':'Review your draft.\n')+text);
    buttons(done?[['Edit draft',editMenu],['Review draft',review],['Review and send',prepareSend],['Read entire email',readEntireEmail]]:[['Edit a field',editMenu],['Keep as draft',finish],['Send email',prepareSend],['Read entire email',readEntireEmail]]);
  }
  async function prepareSend(){await run(async()=>{
    const token=serial;const next=await request('prepare-send');if(token!==serial)return;
    state=next;showReview(false);sendToken=next.sendToken;
    $('email-options').replaceChildren();$('email-send-confirm').hidden=false;
    announce('Final confirmation. Recipients: '+state.recipients.join(', ')+'. Subject: '+state.subject+'. Message: '+state.body+'. Attachments have not been verified. To send now, press Alt+Shift+S or activate Send this email now. Press Escape or Alt+Z to cancel sending. Alt+C will not send.');
  });}
  $('email-send-now').addEventListener('click',()=>{
    if(!active || busy || !sendToken)return;
    const authorization=sendToken;clearSend();
    run(async()=>{
      const token=serial;
      try{
        const result=await request('send',{sendToken:authorization});if(token!==serial)return;
        $('email-editor').hidden=true;$('email-confirm').hidden=true;buttons([]);announce(result.message);
      }catch(error){if(token===serial){buttons([]);announce('Send outcome requires checking: '+error.message+' Do not resend automatically.');}}

    });
  });
  $('email-cancel-send').addEventListener('click',()=>{clearSend();showReview(false);});
  async function finish(){await run(async()=>{const token=serial;const next=await request('review');if(token!==serial)return;state=next;showReview(true);});}
  $('email-start').addEventListener('click',()=>{if(active){pause();$('email-start').focus();announce('Email guide paused. Press Alt+E to reopen it. Unsubmitted text is retained while this sidebar stays open.');return;}if(busy)return;prepare();return run(async()=>{
    const token=serial;active=true;readingInbox=false;$('email-work').hidden=false;$('email-review').hidden=true;
    const [tab]=await api.tabs.query({active:true,currentWindow:true});
    if(token!==serial || !active)return;
    if(!tab?.id || !/^https:\/\/mail\.google\.com\//.test(tab.url || ''))throw Error('Open Gmail through GuideScreen first, then press Alt+E to start the email draft guide.');
    tabId=tab.id;pageURL=tab.url.split('#')[0];state=null;
    await api.scripting.executeScript({target:{tabId,frameIds:[0]},files:['gmail-draft.js']});
    if(token!==serial || !active)return;
    await inspect();
  });});
  $('email-check').addEventListener('click',()=>readingInbox?startUnread():run(inspect));
  $('email-text').addEventListener('input',()=>{if(state && field)drafts.set(state.draftId+':'+field,$('email-text').value);});
  $('email-apply').addEventListener('click',()=>run(async()=>{
    const text=$('email-text').value,key=state.draftId+':'+field,token=serial;
    drafts.set(key,text);const next=await request('fill',{field,text,expected:expected()});
    if(token!==serial)return;drafts.delete(key);state=next;menu();
  }));
  $('email-confirm').addEventListener('click',()=>{if(pending!=='open')return;pending=null;run(async()=>{const token=serial;const next=await request('open');if(token!==serial)return;selectDraft(next);});});
  function pause(){dismissOffer();clearSend();serial++;busy=false;active=false;pending=null;$('email-work').inert=false;$('email-work').hidden=true;}
  $('email-pause').addEventListener('click',()=>{pause();announce('Draft guide paused. Press Alt+E to reopen it. Unsubmitted text remains in this sidebar until it closes. Any action already dispatched may still finish.');});
  api.tabs.onActivated.addListener(()=>{pause();queueMicrotask(checkSite);});
  api.tabs.onUpdated.addListener((id,change)=>{if(change.url && !isGmail(change.url))offered.delete(id);if(change.status==='complete' || change.url)checkSite();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkSite();});
  api.tabs.onUpdated.addListener(async(id,change)=>{
    if(!active || id!==tabId || !['loading','complete'].includes(change.status) && !change.url)return;
    if(change.url && change.url.split('#')[0]!==pageURL){pause();announce('The page changed. Press Alt+E to restart the email guide and verify the draft.');return;}
    const token=serial;
    try{
      const reply=await api.tabs.sendMessage(tabId,{scope:'guidescreen-draft',action:'identity'},{frameId:0});
      if(token!==serial || !active)return;
      if(!reply?.ok || reply.result.documentId!==doc){pause();announce('Gmail reloaded. Press Alt+E to restart the email guide; your unsubmitted text is retained.');}
    }catch{if(token===serial && active){pause();announce('The Gmail document connection changed. Press Alt+E to restart the email guide.');}}
  });
  document.addEventListener('keydown',e=>{
    if(document.hidden || $('command-menu')?.open || e.isComposing)return;
    // Leave Alt+Escape to the sidebar's Return to webpage shortcut.
    if(e.key==='Escape' && (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey))return;
    const digit=e.code.match(/^(?:Digit|Numpad)([1-9])$/)?.[1] || (!e.code && /^[1-9]$/.test(e.key)?e.key:null);
    if(offerVisible()){
      if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();dismissOffer();return;}
      if(e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && digit){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)chooseOffer(Number(digit)-1);return;}
    }
    if(!active)return;
    if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();if(sendToken){clearSend();showReview(false);return;}pause();announce('Email guide paused. Press Alt+E to reopen it. Any action already dispatched may still finish.');return;}
    if(e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && e.code==='KeyS'){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat && !busy && sendToken)$('email-send-now').click();return;}
    if(e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && digit){
      e.preventDefault();e.stopImmediatePropagation();if(!e.repeat && !busy)$('email-options').children[Number(digit)-1]?.click();
    }
    if(e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey && e.key==='Enter'){
      e.preventDefault();e.stopImmediatePropagation();if(e.repeat || busy || e.isComposing)return;
      if(!$('email-editor').hidden)$('email-apply').click();
      else if(pending==='open' && !$('email-confirm').hidden)$('email-confirm').click();
      else announce('Review the draft and choose Send email. Only the final Send button or Alt+Shift+S sends.');
    }
  },true);
  return {pause,checkSite,setAutoOffer,handlesTab:id=>active && tabId===id,get offering(){return offerVisible();},choose:index=>{if(offerVisible()){chooseOffer(index);return;}if(active && !busy)$('email-options').children[index]?.click();},get active(){return active;},confirm:()=>active && !busy?(!$('email-editor').hidden?$('email-apply'):!$('email-confirm').hidden?$('email-confirm'):null):null,cancel:()=>active && !busy?(!$('email-send-confirm').hidden?$('email-cancel-send'):$('email-pause')):null};
}
