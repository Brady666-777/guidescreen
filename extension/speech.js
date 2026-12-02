// Speech output never interprets webpage text as a command.
export function formatForSpeech(text) {
  return String(text)
    .replace(/\bCtrl(?=\+|\s|$)/g,'Control')
    .replace(/\bEsc(?=\s|$|[.,!?])/g,'Escape')
    .replace(/\bPageUp\b/g,'Page Up')
    .replace(/\bPageDown\b/g,'Page Down')
    .replace(/\b(Control|Alt|Shift)\+(?=[A-Za-z0-9])/g,'$1 plus ');
}

export function planAdvice({summary,options,results=[],elements=[],voiceAvailable=true}) {
  const next=options.slice(0,3).map((o,i)=>`${i+1}, ${o.label || results.find(r=>r.targetId===o.targetId)?.title || elements.find(e=>e.id===o.targetId)?.name || 'Option'}`).join('. ');
  if(!next){
    return formatForSpeech(`${summary}\nNo further action is needed. Press Alt+Q to enter a new search or question, Alt+A to analyze again, Alt+R to read again, Control+Space to pause reading, Alt+S to stop reading, or Alt+K for shortcut help.`);
  }
  const maxShortcut=Math.min(options.length,9);
  const countNote=options.length>3?`${options.length} options total. `:'';
  const selectHint=options.length===1
    ?'Press Alt+1 to select it, or Tab to Next steps and press Enter.'
    :options.length<=9
      ?`Press Alt+1 through Alt+${maxShortcut} to select an option, or Tab to Next steps, browse with Up and Down Arrow, and press Enter.`
      :'Press Alt+1 through Alt+9 for the first nine options, or Tab to Next steps, browse with Up and Down Arrow, and press Enter.';
  const voiceHint=voiceAvailable?' You can also press Alt+V to speak and say choose one.':'';
  return formatForSpeech(`${summary}\n${options.length===1?'Next step':'Next steps'}: ${next}. ${countNote}${selectHint}${voiceHint} Press Control+Space to pause reading, Alt+S to stop reading, Alt+Q for the search box, or Alt+K for shortcut help.`);
}

export function controlsAdvice({scope='Main content links & items',shown=[],start=1,total=0,hasPrev=false,hasNext=false,canScrollMore=false,filterCount=0,truncated=false}) {
  const filterNote=filterCount>0?` ${filterCount} ${filterCount===1?'filter':'filters'} separated; press Alt+J for filters and sort.`:'';
  if(!shown.length){
    const moreHint=canScrollMore?' Press Alt+N to scroll down and check more of the page, or':' Try another view or search by name. Press';
    return formatForSpeech(`${scope}. No matching controls.${moreHint} Alt+R to read again, or Alt+K for shortcut help.${filterNote}`);
  }
  const end=start+shown.length-1;
  const items=shown.map((item,i)=>{
    const state=item.checked===true || item.checked==='true'?', checked':(item.checked===false || item.checked==='false'?', unchecked':'');
    return `${i+1}, ${item.name}${state}`;
  }).join('. ');
  const pickHint=shown.length===1
    ?'Press Alt+1 to select it'
    :`Press Alt+1 through Alt+${shown.length} to select an item`;
  const pageParts=[];
  if(hasNext)pageParts.push('Alt+N for more');
  else if(canScrollMore)pageParts.push('Alt+N to scroll down for more');
  if(hasPrev)pageParts.push('Alt+U for previous');
  const pageHint=pageParts.length?`, ${pageParts.join(' or ')}`:'';
  const truncNote=truncated && !canScrollMore?' Some lower items may need Alt+PageDown then Alt+L.':'';
  return formatForSpeech(`${scope}. Showing ${start} to ${end} of ${total}. ${items}. ${pickHint}${pageHint}, Up and Down Arrow to browse, or Alt+R to read this list again.${filterNote}${truncNote}`);
}

export function selectionAdvice({selected,option,region=null,canFill=false,focusDisabled=false,clickLabel='Confirm this step',explanation='',voiceAvailable=true}) {
  if(selected.dropdown && canFill){
    return formatForSpeech(`Selected dropdown: ${selected.name}. Focus is on the choice list. Use Up and Down Arrow to choose a value, then press Alt+C or Ctrl+Enter to apply it without submitting. Press Escape or Alt+Z to cancel.`);
  }
  if(selected.textInput && canFill){
    return formatForSpeech(`Selected text field: ${selected.name}. Focus is in the text box. Type your text, then press Alt+C or Tab to Fill webpage field and press Enter, or press Ctrl+Enter. Press Alt+O to type on the webpage instead. Nothing will be submitted. Press Escape or Alt+Z to cancel.`);
  }
  if(selected.textInput || selected.dropdown){
    if(focusDisabled)return formatForSpeech(`Selected field: ${selected.name}. ${explanation} Focus is on Cancel step. Press Enter, Escape, or Alt+Z to return.`);
    return formatForSpeech(`Selected field: ${selected.name}. This field requires manual entry on the webpage. Focus is on Type on webpage instead. Press Enter, Alt+O, Alt+C, or Ctrl+Enter to move to the webpage and close the sidebar, or Escape or Alt+Z to cancel. Press Alt+Shift+G to reopen GuideScreen.`);
  }
  if(region){
    const nav=region.sources?.length
      ?'Focus is on the overview text. Press Alt+1 through Alt+9 or Tab for source links, Alt+O or Alt+C to focus this content on the page, Control+Space to pause reading, Alt+S to stop reading, or Escape or Alt+Z to close.'
      :'Focus is on the overview text. Press Alt+O or Alt+C to focus this content on the page, Control+Space to pause reading, Alt+S to stop reading, or Escape or Alt+Z to close.';
    return formatForSpeech(`${region.label}. ${region.text} ${nav}`);
  }
  const reason=String(option.reason || '').trim();
  const reasonText=reason?(/[.!?]$/.test(reason)?reason:`${reason}.`):'';
  const actionPhrase=selected.href?'open this link':'confirm';
  const voiceHint=voiceAvailable?' You can also press Alt+V and say confirm.':'';
  return formatForSpeech(`Selected: ${option.label || selected.name}.${reasonText?` ${reasonText}`:''} Focus is on ${clickLabel}. Press Enter or Alt+C to ${actionPhrase}, or Ctrl+Enter, Alt+O or Shift+Tab to focus without clicking, or Escape or Alt+Z to cancel.${voiceHint}`);
}

export function voiceCommand(text) {
  const value=String(text).trim().replace(/[。.!！?？,，]/g,'').toLowerCase();
  if(/^(help|shortcuts|keyboard shortcuts|read shortcuts|shortcut help|keyboard help|show (?:me )?(?:the )?(?:help|shortcuts)|what are (?:the )?shortcuts)$/.test(value))return {kind:'help',query:''};
  const help=value.match(/^(?:how do i|how can i|what(?:'s| is) the shortcut (?:for|to))\s+(.+)$/);
  if(help){const query=help[1].replace(/\b(?:this|the|an?|my)\b/g,' ').replace(/\s+/g,' ').trim();
    if(/^(send|compose|read|review) (email|draft|entire email)$/.test(query) || /^(search|search web|analyze page|analyse page|read page|stop reading|pause reading|find fields|find controls|open guidescreen|scroll up|scroll down)$/.test(query))return {kind:'help',query:query==='read email'?'read entire email':query.replace('analyse','analyze')};
  }
  const commands={'停止':'stop','停止朗读':'stop','stop':'stop','暂停':'pause','pause':'pause','继续朗读':'resume','resume':'resume','重听':'repeat','再读一遍':'repeat','repeat':'repeat','确认':'confirm','确认打开':'confirm','confirm':'confirm','取消':'cancel','cancel':'cancel','分析当前页面':'analyze','读这个页面':'analyze'};
  if(commands[value])return {kind:commands[value]};
  const english={'read this page':'analyze','analyze this page':'analyze','analyse this page':'analyze','stop reading':'stop','pause reading':'pause','resume reading':'resume','read again':'repeat','repeat summary':'repeat','confirm search':'confirm','confirm opening':'confirm'};
  if(english[value])return {kind:english[value]};
  if(/^(controls|page controls|find controls|list controls|show controls|browse page|browse items|all items|页面控件|查看控件|所有选项)$/.test(value))return {kind:'controls'};
  if(/^(filters|filter|show filters|page filters|find filters|sort|sort and filter|filters and sort|筛选|过滤|排序)$/.test(value))return {kind:'filters'};
  if(/^(items|products|results|show items|show products|back to items|商品|结果|查看商品)$/.test(value))return {kind:'items'};
  if(/^(fields|text fields|find fields|list fields|输入框|查找输入框)$/.test(value))return {kind:'fields'};
  if(/^(next|more|more controls|next page|next items|下一页|更多|更多控件)$/.test(value))return {kind:'next'};
  if(/^(previous|prev|previous controls|previous page|previous items|go back|上一页|上一批)$/.test(value))return {kind:'prev'};
  if(/^(read page text|read full page|read all text|read without ai|朗读全文|读全文)$/.test(value))return {kind:'read-text'};
  if(/^(scroll down|page down|scroll page down|向下滚动|往下翻)$/.test(value))return {kind:'scroll',direction:'down'};
  if(/^(scroll up|page up|scroll page up|向上滚动|往上翻)$/.test(value))return {kind:'scroll',direction:'up'};
  const choice=value.match(/^(?:choose|select|option)\s+(one|two|three|four|five|six|seven|eight|nine|ten|\d{1,2})$/);
  if(choice)return {kind:'choose',index:/^\d+$/.test(choice[1])?Number(choice[1])-1:['one','two','three','four','five','six','seven','eight','nine','ten'].indexOf(choice[1])};
  const match=value.match(/^(?:选择|选|第|option\s*)([一二三四五六七八九十]|\d{1,2})(?:个|项)?$/);
  if(match)return {kind:'choose',index:/^\d+$/.test(match[1])?Number(match[1])-1:'一二三四五六七八九十'.indexOf(match[1])};
  return {kind:'goal',text:String(text).trim()};
}

export function createReader({synth=globalThis.speechSynthesis,Utterance=globalThis.SpeechSynthesisUtterance,onState=()=>{}}={}) {
  let generation=0,queue=[],index=0,state='idle',current;
  const available=!!synth && !!Utterance;
  const setState=value=>{state=value;onState(value);};
  function stop(){generation++;queue=[];current=null;synth?.cancel();setState('idle');}
  function speak(text,{lang='en-US',rate=1,append=false}={}) {
    const chunks=String(text).match(/[^。！？.!?\n]{1,180}[。！？.!?\n]?/g) || [];
    if(append && (state==='speaking' || state==='paused')){queue.push(...chunks);return;}
    stop();
    if(!available){setState('unavailable');return;}
    queue=chunks;
    index=0;const run=generation;
    const next=()=>{
      if(run!==generation)return;
      if(index>=queue.length){current=null;setState('idle');return;}
      current=new Utterance(queue[index++]);current.lang=lang;current.rate=rate;
      const voices=synth.getVoices?.() || [];
      const voice=voices.find(v=>v.lang.toLowerCase()===lang.toLowerCase()) || voices.find(v=>v.lang.toLowerCase().startsWith(lang.split('-')[0].toLowerCase()));
      if(voice)current.voice=voice;
      else if(voices.length){generation++;queue=[];current=null;setState('error');return;}
      current.onend=next;
      current.onerror=()=>{if(run===generation){generation++;queue=[];current=null;setState('error');}};
      setState('speaking');synth.speak(current);
    };
    next();
  }
  return {available,speak,stop,get state(){return state;},pause(){if(state==='speaking'){synth.pause();setState('paused');}},resume(){if(state==='paused'){synth.resume();setState('speaking');}}};
}
