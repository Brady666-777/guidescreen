const clean=value=>String(value || '').replace(/\s+/g,' ').trim();
const speakShortcut=key=>String(key || '')
  .replace(/\bCtrl(?=\+|$)/gi,'Control')
  .replace(/\bEsc(?=\+|$)/gi,'Escape')
  .replace(/\bPageUp\b/g,'Page Up')
  .replace(/\bPageDown\b/g,'Page Down')
  .replaceAll('+',' plus ');
export function describeFocus(el){
  if(!el?.matches?.('button,input,textarea,select,summary,a[href],[role=button],[role=checkbox],[tabindex]'))return '';
  const label=clean(el.getAttribute('aria-labelledby')?.split(/\s+/).map(id=>el.ownerDocument.getElementById(id)?.textContent || '').join(' ')
    || el.getAttribute('aria-label') || [...(el.labels || [])].map(n=>n.textContent).join(' ') || (el.matches('input,textarea,select')?el.placeholder:el.innerText) || 'Unnamed control').slice(0,180);
  const parts=[label];
  const secret=el.type==='password' || el.id==='token';
  if(secret)parts.push('protected text field','value not spoken');
  else if(el.matches('input[type=checkbox],[role=checkbox]'))parts.push('checkbox',el.indeterminate || el.getAttribute('aria-checked')==='mixed'?'mixed':(el.checked || el.getAttribute('aria-checked')==='true')?'checked':'not checked');
  else if(el.matches('select'))parts.push('list',clean(el.selectedOptions?.[0]?.textContent) || 'no selection');
  else if(el.matches('textarea,input:not([type=button]):not([type=submit]):not([type=radio])')){
    parts.push(el.tagName==='TEXTAREA'?'multiline text field':'text field');
    const value=clean(el.value);parts.push(value?`Current text: ${value.slice(0,80)}${value.length>80?'…':''}`:'empty');
    if(el.readOnly)parts.push('read only');
  }else if(el.matches('summary'))parts.push('section',el.parentElement?.open?'expanded':'collapsed');
  else if(el.matches('a[href]'))parts.push('link');
  else if(el.matches('button,[role=button]'))parts.push('button');
  if(el.getAttribute('aria-expanded')!==null)parts.push(el.getAttribute('aria-expanded')==='true'?'expanded':'collapsed');
  if(el.disabled || el.getAttribute('aria-disabled')==='true')parts.push('unavailable');
  const shortcut=el.getAttribute('aria-keyshortcuts');
  if(shortcut){
    const labelNorm=label.toLowerCase().replace(/\bctrl\+/g,'control+').replace(/\besc\b/g,'escape');
    const extra=shortcut.split(/\s+/).filter(Boolean).filter(k=>!labelNorm.includes(k.toLowerCase()));
    if(extra.length)parts.push(extra.map(speakShortcut).join(' or '));
  }
  return parts.join('. ');
}

export function installFocusSpeech({root=document,enabled,speak,stop,delay=90}){
  let timer;
  const cancel=()=>{clearTimeout(timer);timer=null;};
  function announce(el){
    cancel();if(!enabled() || el.closest('[hidden],[inert]'))return;
    const text=describeFocus(el);if(!text)return;
    stop();
    timer=setTimeout(()=>{timer=null;if(enabled() && el.isConnected && root.activeElement===el)speak(describeFocus(el));},delay);
  }
  root.addEventListener('focusin',e=>announce(e.target));
  root.addEventListener('focusout',cancel);
  root.addEventListener('click',cancel);
  root.addEventListener('keydown',e=>{if(e.key!=='Tab')cancel();});
  root.addEventListener('change',e=>{if(root.activeElement===e.target && e.target.matches('select,input[type=checkbox]'))announce(e.target);});
  root.addEventListener('visibilitychange',cancel);
  return {cancel};
}
