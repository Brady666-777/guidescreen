(() => {
  if (globalThis.__guideScreen) return;
  const newId = () => crypto.randomUUID ? crypto.randomUUID() : [...crypto.getRandomValues(new Uint32Array(4))].map(n=>n.toString(16)).join('-');
  const documentId = newId();
  const ids = new WeakMap(), elements = new Map();
  let contentMeta=new WeakMap();
  let count = 0, snapshotId, lastFocus = document.activeElement;
  let highlightHost=null, highlightFrame=0;
  function clearHighlight() {
    cancelAnimationFrame(highlightFrame);highlightFrame=0;
    highlightHost?.remove();highlightHost=null;
    return {message:'Highlight cleared.'};
  }
  const selector = '[contenteditable],[role=textbox],a[href],button,input:not([type=hidden]),textarea,select,summary,[role=button],[role=link],[role=option],[role=tab],[tabindex],h1,h2,h3,h4,h5,h6,[role=heading],main,nav,section[aria-label],[role=region],[role=main],table';
  const clean = (value, max = 200) => String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
  const visible = el => {
    const style = getComputedStyle(el);
    return el.isConnected && !el.closest('[hidden],[inert],[aria-hidden=true]') && style.visibility !== 'hidden' && style.display !== 'none' && el.getClientRects().length > 0;
  };
  const richInput = el => el.isContentEditable && !el.parentElement?.isContentEditable;
  const labelText=label=>{const copy=label.cloneNode(true);copy.querySelectorAll('input,textarea,select').forEach(control=>control.remove());return copy.textContent;};
  const name = el => clean(
    el.getAttribute('aria-labelledby')?.split(/\s+/).map(id => document.getElementById(id)?.textContent || '').join(' ') ||
    el.getAttribute('aria-label') || Array.from(el.labels || []).map(labelText).join(' ') ||
    (el.matches('input,textarea,select') || el.isContentEditable ? el.getAttribute('placeholder') || el.getAttribute('title') || el.getAttribute('name') || (el.isContentEditable?'Editable text':'') : el.innerText || el.getAttribute('title')) || 'Unnamed control'
  );
  function describeDialogId(el){if(!ids.has(el))ids.set(el, `e${++count}`);return ids.get(el);}
  function describe(el) {
    if (!ids.has(el)) ids.set(el, `e${++count}`);
    const id = ids.get(el); elements.set(id, el);
    const rect = el.getBoundingClientRect();
    const meta=contentMeta.get(el);
    return {id, name: meta?.label || name(el), ...(meta?{kind:'content',contentFingerprint:clean(el.innerText,12000)}:{}), tag: el.tagName.toLowerCase(), role: el.getAttribute('role') || el.tagName.toLowerCase(),
      dialogId:el.closest('[role=dialog],dialog[open]')?describeDialogId(el.closest('[role=dialog],dialog[open]')):null,
      type: richInput(el)?'contenteditable':el.getAttribute('type') || '', disabled: el.matches(':disabled') || el.getAttribute('aria-disabled') === 'true',
      textInput:richInput(el) || el.matches('textarea,input:not([type]),input[type=text],input[type=search],input[type=email],input[type=url],input[type=tel],input[type=password],input[type=number]'),
      readOnly:!!el.readOnly || el.getAttribute('aria-readonly')==='true',
      dropdown:el.matches('select:not([multiple])'),required:!!el.required,
      ...(el.matches('select:not([multiple])')?{options:[...el.options].map((o,index)=>({index,label:clean(o.label,300),disabled:o.disabled || !!o.closest('optgroup')?.disabled})),selectedIndex:el.selectedIndex}:{}),
      placeholder:el.matches('input,textarea')?clean(el.getAttribute('placeholder'),500):'',
      checked: typeof el.checked === 'boolean' ? el.checked : el.getAttribute('aria-checked'),
      expanded: el.getAttribute('aria-expanded'), href: el.matches('a') ? el.href : null,
      focusable: el.tabIndex >= 0, rect: {x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height)}};
  }
  function contentRegions() {
    const regions=[];
    // Google layouts vary. Anchor to the visible heading, then a bounded content container.
    if(!/(^|\.)google\.[a-z.]+$/i.test(location.hostname))return regions;
    const labels=/^(AI Overview|AI 概览|AI 摘要|AI 总览|AI 總覽|AI 摘要概覽)$/i;
    for(const heading of document.querySelectorAll('h1,h2,h3,[role=heading]')) {
      if(!visible(heading) || !labels.test(clean(heading.innerText)))continue;
      let region=heading.closest('[data-scope-id="turn"]');
      if(!region){
        for(let node=heading.parentElement,depth=0;node && depth<8;node=node.parentElement,depth++){
          if(node===document.body || node.matches('main,[role=main]'))break;
          const length=clean(node.innerText,12001).length;
          if(length>90 && length<=12000){region=node;break;}
        }
      }
      if(!region || !visible(region) || regions.some(r=>r.node===region))continue;
      const text=String(region.innerText||'').trim();
      if(text.length<40)continue;
      contentMeta.set(region,{label:'Read Google AI Overview'});
      const target=describe(region);
      const sources=[...region.querySelectorAll('a[href]')].filter(visible).filter(a=>/^https?:/.test(a.href)).slice(0,12);
      regions.push({node:region,target,sourceNodes:sources,data:{targetId:target.id,label:'Google AI Overview',sourceType:'google_ai_overview',text:text.slice(0,8000),truncated:text.length>8000,
        sources:sources.map(a=>({targetId:describe(a).id,label:name(a),url:a.href}))}});
      if(regions.length>=2)break;
    }
    return regions;
  }
  function searchResults(regions) {
    if(!/(^|\.)google\.[a-z.]+$/i.test(location.hostname) || location.pathname!=='/search')return [];
    const root=document.querySelector('main,[role=main]') || document.body;
    const candidates=[...root.querySelectorAll('h3,[role=heading][aria-level="3"]')].filter(visible).map(heading=>({heading,link:heading.closest('a[href]')})).filter(({heading,link})=>link && visible(link) && /^https?:/.test(link.href) && !regions.some(r=>r.node.contains(heading)) && new URL(link.href).hostname!==location.hostname);
    const results=[],seen=new Set();
    for(const {heading,link} of candidates){
      if(seen.has(link.href))continue;
      seen.add(link.href);
      let card=link;
      // Stop before an ancestor includes another result; do not depend on generated CSS classes.
      for(let node=link.parentElement,depth=0;node && node!==root && depth<7;node=node.parentElement,depth++){
        if(candidates.some(c=>c.link!==link && node.contains(c.link)))break;
        if(clean(node.innerText,3001).length>3000)break;
        card=node;
      }
      const title=clean(heading.innerText,300),text=clean(card.innerText,1800);
      results.push({node:link,data:{targetId:describe(link).id,title,url:link.href,snippet:text,sourceType:'search_result'}});
      if(results.length>=20)break;
    }
    return results;
  }
  const primaryRoot=()=>[...document.querySelectorAll('main,[role=main],article')].find(visible) || document.body;
  function pageContent() {
    const root=primaryRoot(),text=root.innerText.trim();
    return {title:document.title,url:location.href,capturedAt:new Date().toISOString(),text:text.slice(0,24000),truncated:text.length>24000,
      tables:[...root.querySelectorAll('table')].filter(visible).slice(0,8).map(table=>({caption:clean(table.caption?.innerText),rows:[...table.rows].slice(0,40).map(row=>[...row.cells].slice(0,10).map(cell=>clean(cell.innerText,200)))}))};
  }
  function semanticContent() {
    const structure='h1,h2,h3,h4,h5,h6,[role=heading],main,nav,[role=main],[role=region],p,li,table';
    const nodes = [...new Set([...primaryRoot().querySelectorAll(structure),...document.querySelectorAll(structure)])].filter(visible);
    const seen = new Set(), blocks = [];
    let chars = 0;
    for (const el of nodes) {
      const text = clean(el.innerText, el.matches('table') ? 2000 : 600);
      // Containers carry structure only; avoid duplicating all child paragraphs.
      const region = el.matches('main,nav,[role=main],[role=region]');
      if ((!text && !region) || seen.has(text)) continue;
      seen.add(text);
      const block = {tag:el.tagName.toLowerCase(),role:el.getAttribute('role'),text:region ? name(el).slice(0,120) : text};
      if(el.matches(selector))block.targetId=describe(el).id;
      if(el.matches('table'))block.rows=[...el.rows].slice(0,12).map(row=>[...row.cells].slice(0,8).map(cell=>clean(cell.innerText,120)));
      chars += JSON.stringify(block).length;
      if(chars>14000 || blocks.length>=70)break;
      blocks.push(block);
    }
    return blocks;
  }
  function snapshot() {
    if(!document.body)throw new Error('Page content is not loaded. Wait and try again.');
    clearHighlight();
    snapshotId = newId();
    elements.clear();
    contentMeta=new WeakMap();
    const regions=contentRegions();
    const results=searchResults(regions);
    const root=primaryRoot();
    const dialogs=[...document.querySelectorAll('[role=dialog],dialog[open]')].filter(visible);
    const dialog=dialogs.find(el=>el.contains(document.activeElement)) || dialogs.at(-1);
    // A crowded main region (such as an inbox) must not displace its toolbar
    // and navigation controls. Keep a bounded share for those surrounding controls
    // while retaining search-result priority and room for main-page content.
    const surrounding=[...document.querySelectorAll('[contenteditable],[role=textbox],a[href],button,input:not([type=hidden]),textarea,select,summary,[role=button],[role=link],[role=tab]')]
      .filter(el=>!root.contains(el) && visible(el)).slice(0,60);
    const all = [...new Set([...document.querySelectorAll('[role=listbox] [role=option]'),...results.map(r=>r.node),...regions.map(r=>r.node),...regions.flatMap(r=>r.sourceNodes),...(dialog?[...dialog.querySelectorAll(selector)]:[]),...surrounding,...root.querySelectorAll(selector),...document.querySelectorAll(selector)].filter(visible))];
    const items = all.slice(0, 250).map(describe);
    const focused = document.activeElement !== document.body ? document.activeElement : lastFocus;
    return {documentId, snapshotId, url: location.href, title: document.title,
      controlScope:dialog?{id:describeDialogId(dialog),label:name(dialog)}:null,
      focus: focused && visible(focused) && focused !== document.body ? describe(focused) : null,
      elements: items, truncated: all.length > 250, pageContent:pageContent(), searchResults:results.map(r=>r.data), contentRegions:regions.map(r=>r.data), semanticContent: semanticContent(),
      // Never serialize input values. Visible page text can still contain private information.
      text: clean(document.querySelector('main,[role=main]')?.innerText || document.body.innerText, 14000)};
  }
  const signature = item => JSON.stringify([item.name, item.tag, item.role, item.type, item.href, item.disabled, item.checked, item.expanded,item.contentFingerprint,item.textInput,item.readOnly]);
  function validateTarget(request) {
    if (request.documentId !== documentId || request.snapshotId !== snapshotId || request.url !== location.href)
      throw new Error('The page changed. Analyze again.');
    const el = elements.get(request.target.id);
    if (!el || !visible(el) || signature(describe(el)) !== signature(request.target))
      throw new Error('The target changed or disappeared. Analyze again.');
    return el;
  }
  function highlight(request) {
    clearHighlight();
    const el=validateTarget(request);
    const rect=el.getBoundingClientRect();
    if(rect.top<0 || rect.bottom>innerHeight || rect.left<0 || rect.right>innerWidth)
      el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
    const host=document.createElement('div');
    host.setAttribute('aria-hidden','true');host.dataset.guidescreenHighlight='';
    host.style.cssText='all:initial!important;position:fixed!important;inset:0!important;pointer-events:none!important;z-index:2147483647!important;display:block!important;';
    const root=host.attachShadow({mode:'closed'}),box=document.createElement('div');
    box.style.cssText='position:absolute;box-sizing:border-box;border:4px solid #ffb000;border-radius:6px;box-shadow:0 0 0 2px #172c2b,0 0 0 5px white;background:rgba(255,176,0,.12);pointer-events:none;';
    root.append(box);document.documentElement.append(host);highlightHost=host;
    const update=()=>{
      if(highlightHost!==host)return;
      if(!visible(el) || signature(describe(el))!==signature(request.target)){clearHighlight();return;}
      const r=el.getBoundingClientRect();
      Object.assign(box.style,{left:`${r.left-4}px`,top:`${r.top-4}px`,width:`${r.width+8}px`,height:`${r.height+8}px`});
      highlightFrame=requestAnimationFrame(update);
    };
    update();
    return {message:`Highlighted ${name(el)}. No click sent.`};
  }
  async function act(request) {
    clearHighlight();
    const el=validateTarget(request);
    if (describe(el).disabled) throw new Error('Target is disabled.');
    if(request.action==='fill'){
      const dropdown=el.matches('select:not([multiple])');
      if((!describe(el).textInput && !dropdown) || describe(el).readOnly || el.type==='password')throw new Error('This field requires manual entry.');
      if(dropdown && (JSON.stringify(describe(el).options)!==JSON.stringify(request.target.options) || el.selectedIndex!==request.target.selectedIndex))throw new Error('Dropdown choices changed. Find fields again before choosing.');
      if(dropdown && (!Number.isInteger(request.optionIndex) || !el.options[request.optionIndex] || describe(el).options[request.optionIndex].disabled))throw new Error('Choose an enabled dropdown option.');
      if(typeof request.text!=='string' || request.text.length>10000)throw new Error('Text is too long. Use at most 10,000 characters.');
      if(el.maxLength>=0 && request.text.length>el.maxLength)throw new Error(`This field accepts at most ${el.maxLength} characters.`);
      const rich=richInput(el);
      snapshotId=null;
      if(dropdown){Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'selectedIndex').set.call(el,request.optionIndex);}
      else if(rich){
        // Insert plain text only; never interpret user input as HTML or dispatch Enter.
        const fragment=document.createDocumentFragment();
        request.text.split('\n').forEach((line,i)=>{if(i)fragment.append(document.createElement('br'));fragment.append(document.createTextNode(line));});
        el.replaceChildren(fragment);
      }else{
        const setter=Object.getOwnPropertyDescriptor(el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set;
        setter.call(el,request.text);
      }
      el.dispatchEvent(new Event('input',{bubbles:true,composed:true}));
      el.dispatchEvent(new Event('change',{bubbles:true}));
      await new Promise(resolve=>setTimeout(resolve,150));
      if(!el.isConnected || (dropdown?el.selectedIndex!==request.optionIndex:(rich?el.innerText.replace(/\r\n/g,'\n'):el.value)!==request.text))throw new Error('The webpage changed or rejected the value. Refresh the field list and check the page, or use manual entry.');
      const form=el.form;
      let buttons=form?[...document.querySelectorAll('button,input')].filter(button=>button.form===form && ['submit','image'].includes(button.type) && visible(button) && !describe(button).disabled):[];
      if(!form){
        let parent=el.parentElement;
        for(let depth=0;parent && parent!==document.body && depth<6;depth++,parent=parent.parentElement){
          const candidates=[...parent.querySelectorAll('button,[role=button],input[type=submit]')].filter(b=>visible(b) && !describe(b).disabled && /^(search|find|find food|find restaurants)$/i.test(name(b)));
          if(candidates.length){buttons=candidates;break;}
        }
      }
      const lists=(el.getAttribute('aria-controls') || el.getAttribute('aria-owns') || '').split(/\s+/).map(id=>document.getElementById(id)).filter(Boolean);
      const suggestions=lists.flatMap(list=>[...list.querySelectorAll('[role=option]')]).filter(o=>visible(o) && !describe(o).disabled);
      const fresh=snapshot();
      const field=describe(el);
      if(!fresh.elements.some(e=>e.id===field.id))fresh.elements.push(field);
      const formActions=buttons.map(button=>{
        const target=describe(button);
        if(!fresh.elements.some(e=>e.id===target.id))fresh.elements.push(target);
        const label=name(button)==='Unnamed control'?(button.getAttribute('alt') || button.value || 'Submit form'):name(button);
        return {targetId:target.id,label:clean(label),...(form?{formFieldId:field.id}:{local:true,nearby:true})};
      });
      const suggestionActions=suggestions.map(node=>{const target=describe(node);if(!fresh.elements.some(e=>e.id===target.id))fresh.elements.push(target);return {targetId:target.id,label:target.name,local:true,suggestion:true};});
      const formFields=form?[...form.elements].filter(n=>visible(n) && !describe(n).disabled && !describe(n).readOnly && (describe(n).textInput || describe(n).dropdown) && n.type!=='password'):[];
      const next=formFields[formFields.indexOf(el)+1];
      const nextField=next && formFields.includes(el)?describe(next):null;
      if(nextField && !fresh.elements.some(e=>e.id===nextField.id))fresh.elements.push(nextField);
      return {message:`${dropdown?'Selection applied to':'Text filled into'} ${name(el)}. No submit action was sent.`,filled:true,snapshot:fresh,formActions:suggestionActions.length?suggestionActions:formActions,nextField:suggestionActions.length?null:nextField,validationMessage:el.validity && !el.validity.valid?el.validationMessage:''};
    }
    if (request.action === 'focus') {
      if(describe(el).textInput && describe(el).readOnly)throw new Error('This field is read-only. You cannot type into it.');
      el.scrollIntoView({block: 'center', behavior: 'instant'});
      if (el.tabIndex < 0 && !el.hasAttribute('tabindex')) {
        el.setAttribute('tabindex', '-1');
        el.addEventListener('blur', () => el.removeAttribute('tabindex'), {once: true});
      }
      window.focus(); el.focus({preventScroll: true});
      if (document.activeElement !== el) throw new Error('Cannot focus this target. Use screen reader navigation.');
      if(describe(el).textInput){
        highlight(request);
        return {message:`${name(el)} field focused. Type directly into the webpage. Press Alt+Shift+G to return to GuideScreen. Nothing was submitted.`,textInput:true};
      }
      return {message: `Keyboard focus moved to ${name(el)}.`};
    }
    if (request.action !== 'click') throw new Error('Unsupported action.');
    if(request.formFieldId){
      const field=elements.get(request.formFieldId);
      if(!field || !visible(field) || !field.form || el.form!==field.form || !['submit','image'].includes(el.type))throw new Error('The form action changed. Find the field and fill it again.');
    }
    if(contentMeta.has(el))throw new Error('This is readable content. Focus it instead of clicking the entire region.');
    if (!el.matches('a[href],button,summary,input[type=button],input[type=submit],input[type=image],input[type=checkbox],input[type=radio],[role=button],[role=link],[role=option]'))
      throw new Error('This control needs manual input. Focus it and use the original page.');
    if (el.matches('a') && !['http:', 'https:'].includes(new URL(el.href).protocol))
      throw new Error('Open this link type manually.');
    snapshotId = null; // Consume this authorization before dispatch, including synchronous navigation.
    el.click();
    return {message: 'One click sent. Task completion has not been verified.'};
  }
  document.addEventListener('focusin', e => { lastFocus = e.target; }, true);
  window.addEventListener('pagehide',clearHighlight);
  chrome.runtime.onMessage.addListener((request, sender, reply) => {
    if (sender.id !== chrome.runtime.id || request.scope !== 'guidescreen') return;
    try {
      let result;
      if(request.kind==='snapshot')result=snapshot();
      else if(request.kind==='read-text'){
        const text=(document.body?.innerText || '').trim();
        result={text:text.slice(0,200000),truncated:text.length>200000,title:document.title,url:location.href,documentId};
      }
      else if(request.kind==='highlight')result=highlight(request);
      else if(request.kind==='clear-highlight')result=clearHighlight();
      else if(request.kind==='act')result=act(request);
      else throw new Error('Unsupported page message.');
      Promise.resolve(result).then(result=>reply({ok:true,result}),error=>reply({ok:false,error:error.message}));
      return true;
    }
    catch (error) { reply({ok: false, error: error.message}); }
  });
  globalThis.__guideScreen = true;
})();
