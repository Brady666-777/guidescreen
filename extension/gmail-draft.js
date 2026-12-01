// Local Gmail adapter. Sending requires a fresh, one-use review token.
(() => {
  if(globalThis.__guideScreenDraft)return;
  globalThis.__guideScreenDraft=true;
  const documentId=crypto.randomUUID(),ids=new WeakMap();
  const id=el=>{if(!ids.has(el))ids.set(el,crypto.randomUUID());return ids.get(el);};
  const visible=el=>el && el.isConnected && !el.closest('[hidden],[inert],[aria-hidden=true]') && getComputedStyle(el).display!=='none' && getComputedStyle(el).visibility!=='hidden' && el.getClientRects().length>0;
  const bodyOf=el=>[...el.querySelectorAll('[contenteditable=true][role=textbox],[contenteditable=true][aria-label]')].find(visible);
  const subjectOf=el=>el.querySelector('input[name=subjectbox]');
  const dialogs=()=>[...document.querySelectorAll('[role=dialog]')].filter(el=>visible(el) && subjectOf(el) && bodyOf(el));
  const recipientsOf=el=>[...new Set([...el.querySelectorAll('[email],[data-email],[data-hovercard-id]')].filter(n=>visible(n) && !bodyOf(el)?.contains(n)).map(n=>n.getAttribute('email') || n.getAttribute('data-email') || n.getAttribute('data-hovercard-id')).filter(v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v || '')))];
  const textOf=el=>el.innerText.replace(/\r\n/g,'\n');
  function state(el){
    return {documentId,draftId:id(el),subject:subjectOf(el).value,body:textOf(bodyOf(el)),recipients:recipientsOf(el)};
  }
  const pause=()=>new Promise(resolve=>setTimeout(resolve,100));
  async function until(check){for(let i=0;i<25;i++){const value=check();if(value)return value;await pause();}return null;}
  const sendTokens=new Map(),sendAttempts=new Set();
  const fingerprint=el=>JSON.stringify({...state(el),html:bodyOf(el).innerHTML,recipientsMarkup:[...el.querySelectorAll('[email],[data-email]')].filter(n=>!bodyOf(el).contains(n)).map(n=>n.outerHTML),attachments:[...el.querySelectorAll('[download_url],.aQH')].map(n=>n.innerText)});
  const sendButtons=el=>[...el.querySelectorAll('button,[role=button]')].filter(n=>visible(n) && !n.disabled && n.getAttribute('aria-disabled')!=='true' && /^Send(?:\s*\([^)]*\))?$/.test((n.getAttribute('aria-label') || n.innerText).trim()));
  const notices=()=>[...document.querySelectorAll('[role=alert],[role=status]')].filter(visible);
  let working=false;
  async function handle(req){
    if(location.hostname!=='mail.google.com')throw Error('Open Gmail before starting the email draft guide.');
    if(req.action==='inspect')return {documentId,drafts:dialogs().map(state)};
    if(!['open','fill','review','prepare-send','send'].includes(req.action))throw Error('Unsupported email action.');
    if(req.documentId!==documentId)throw Error('Gmail reloaded. Start the draft guide again. Your sidebar text is retained.');
    if(req.action==='open'){
      if(dialogs().length)throw Error('A draft is already open. Check drafts and select it before continuing.');
      const buttons=[...document.querySelectorAll('[gh=cm],[role=button],button')].filter(el=>visible(el) && (el.getAttribute('gh')==='cm' || (el.getAttribute('aria-label') || el.innerText).trim()==='Compose'));
      if(buttons.length!==1)throw Error('Could not identify one Compose button. No action taken.');
      buttons[0].click();
      const opened=await until(()=>dialogs().length===1 && dialogs()[0]);
      if(!opened)throw Error('Compose was requested, but a single draft could not be verified. Check drafts before retrying.');
      return state(opened);
    }
    const el=dialogs().find(el=>id(el)===req.draftId);
    if(!el)throw Error('The selected compose window is no longer available. Check drafts again.');
    if(req.action==='review')return state(el);
    if(req.action==='prepare-send'){
      if(sendAttempts.has(id(el)))throw Error('A send was already attempted for this draft. Check Gmail Sent before any retry.');
      const current=state(el);
      if(!current.recipients.length || !current.subject.trim() || !current.body.trim())throw Error('Complete the recipient, subject, and message before sending.');
      if([...el.querySelectorAll('input[name=to],input[name=cc],input[name=bcc],input[role=combobox]')].some(n=>n.value.trim()))throw Error('An unfinished recipient entry remains. Resolve it before sending.');
      if(sendButtons(el).length!==1)throw Error('Could not identify one enabled Send button. No message was sent.');
      sendTokens.clear();
      const token=crypto.randomUUID();sendTokens.set(token,{draftId:id(el),fingerprint:fingerprint(el)});
      return {...current,sendToken:token};
    }
    if(req.action==='send'){
      const permit=sendTokens.get(req.sendToken);sendTokens.delete(req.sendToken);
      if(!permit || permit.draftId!==id(el) || permit.fingerprint!==fingerprint(el))throw Error('The draft changed or this review is no longer valid. Review again before sending.');
      if([...el.querySelectorAll('input[name=to],input[name=cc],input[name=bcc],input[role=combobox]')].some(n=>n.value.trim()))throw Error('An unfinished recipient entry remains. Resolve it and review again before sending.');
      if(sendAttempts.has(id(el)))throw Error('A send was already attempted. Check Gmail Sent before retrying.');
      const targets=sendButtons(el);if(targets.length!==1)throw Error('The Send button changed. Review again.');
      const previous=new Map(notices().map(n=>[n,n.innerText]));
      sendAttempts.add(id(el)); // Consume before dispatch, even if verification fails.
      targets[0].click();
      const confirmed=await until(()=>!visible(el) && notices().some(n=>/^Message sent\b/i.test(n.innerText.trim()) && (!previous.has(n) || previous.get(n)!==n.innerText)));
      return {sendAttempted:true,sent:!!confirmed,message:confirmed?'Gmail reported Message sent.':'Send was requested, but Gmail success was not verified. Check Sent before retrying; do not send another copy.'};
    }
    sendTokens.clear();
    if(typeof req.text!=='string' || req.text.length>10000)throw Error('Use at most 10,000 characters.');
    const before=state(el);
    if(req.field==='recipient'){
      const address=req.text.trim();
      if(!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(address))throw Error('Enter one complete email address.');
      if(before.recipients.includes(address))return before;
      if(JSON.stringify(before.recipients)!==JSON.stringify(req.expected))throw Error('Recipients changed on Gmail. Review the draft before editing.');
      let input=[...el.querySelectorAll('input[name=to],input[aria-label="To recipients"],input[role=combobox][aria-label=To]')].find(visible);
      if(!input)throw Error('The recipient field is collapsed or unavailable. No address was entered.');
      if(input.disabled || input.readOnly || input.getAttribute('aria-readonly')==='true')throw Error('The recipient field is not editable.');
      if(input.value.trim())throw Error('Gmail already has an unfinished recipient entry. Check it before adding another.');
      input.focus();
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,address);
      input.dispatchEvent(new Event('input',{bubbles:true}));
      for(const type of ['keydown','keyup'])input.dispatchEvent(new KeyboardEvent(type,{key:'Enter',code:'Enter',keyCode:13,which:13,bubbles:true,cancelable:true}));
      if(!await until(()=>recipientsOf(el).includes(address)))throw Error('Gmail has not confirmed the recipient. The address may still be pending; review before retrying. Your text is retained.');
    }else if(req.field==='subject' || req.field==='body'){
      if(before[req.field]!==req.expected)throw Error('This field changed on Gmail. Review the draft before replacing it. Your text is retained.');
      const target=req.field==='subject'?subjectOf(el):bodyOf(el);
      if(target.readOnly || target.getAttribute('aria-readonly')==='true' || target.disabled)throw Error('This field is not editable.');
      if(req.field==='subject')Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(target,req.text);
      else{
        const fragment=document.createDocumentFragment();
        req.text.split('\n').forEach((line,i)=>{if(i)fragment.append(document.createElement('br'));fragment.append(document.createTextNode(line));});
        target.replaceChildren(fragment);
      }
      target.dispatchEvent(new Event('input',{bubbles:true,composed:true}));
      target.dispatchEvent(new Event('change',{bubbles:true}));
      await pause();
      if(!visible(el) || state(el)[req.field]!==req.text)throw Error('Gmail did not retain the text. Your sidebar text is retained.');
    }else throw Error('Unknown draft field.');
    return state(el);
  }
  chrome.runtime.onMessage.addListener((req,sender,reply)=>{
    if(sender.id!==chrome.runtime.id || req.scope!=='guidescreen-draft')return;
    if(req.action==='identity'){reply({ok:true,result:{documentId}});return;}
    if(working){reply({ok:false,error:'A draft operation is already running. Wait before retrying.'});return;}
    working=true;
    handle(req).then(result=>reply({ok:true,result}),error=>reply({ok:false,error:error.message})).finally(()=>working=false);
    return true;
  });
})();
