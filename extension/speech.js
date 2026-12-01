// Speech output never interprets webpage text as a command.
export function voiceCommand(text) {
  const value=String(text).trim().replace(/[。.!！?？,，]/g,'').toLowerCase();
  if(/^(help|shortcut help|keyboard help|show (?:me )?(?:the )?(?:help|shortcuts)|what are (?:the )?shortcuts)$/.test(value))return {kind:'help',query:''};
  const help=value.match(/^(?:how do i|how can i|what(?:'s| is) the shortcut (?:for|to))\s+(.+)$/);
  if(help){const query=help[1].replace(/\b(?:this|the|an?|my)\b/g,' ').replace(/\s+/g,' ').trim();
    if(/^(send|compose|read|review) (email|draft|entire email)$/.test(query) || /^(search|search web|analyze page|analyse page|read page|stop reading|pause reading|find fields|find controls|open guidescreen)$/.test(query))return {kind:'help',query:query==='read email'?'read entire email':query.replace('analyse','analyze')};
  }
  const commands={'停止':'stop','停止朗读':'stop','stop':'stop','暂停':'pause','pause':'pause','继续朗读':'resume','resume':'resume','重听':'repeat','再读一遍':'repeat','repeat':'repeat','确认':'confirm','确认打开':'confirm','confirm':'confirm','取消':'cancel','cancel':'cancel','分析当前页面':'analyze','读这个页面':'analyze'};
  if(commands[value])return {kind:commands[value]};
  const english={'read this page':'analyze','analyze this page':'analyze','analyse this page':'analyze','stop reading':'stop','pause reading':'pause','resume reading':'resume','read again':'repeat','repeat summary':'repeat','confirm search':'confirm','confirm opening':'confirm'};
  if(english[value])return {kind:english[value]};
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
