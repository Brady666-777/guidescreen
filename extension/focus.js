export function installSidebarFocus({root,enabled,fallback}) {
  const doc=root.ownerDocument,win=doc.defaultView;
  const usable=el=>{
    if(!(el instanceof HTMLElement) || !el.isConnected || el.closest('[hidden],[inert]') || el.matches(':disabled') || !el.getClientRects().length || getComputedStyle(el).visibility==='hidden')return false;
    for(let parent=el.parentElement;parent;parent=parent.parentElement){
      if(parent.matches('details:not([open])') && !parent.querySelector(':scope > summary')?.contains(el))return false;
    }
    return true;
  };
  const controls=(scope=root)=>[...scope.querySelectorAll('button,input,textarea,select,a[href],summary,[tabindex]')].filter(el=>(el.tabIndex>=0 || (el.matches('summary') && !el.hasAttribute('tabindex'))) && usable(el));
  let last, selection;
  const remember=()=>{
    const el=doc.activeElement;
    if(usable(el) && root.contains(el)){
      last=el;
      selection=typeof el.selectionStart==='number'?[el.selectionStart,el.selectionEnd,el.selectionDirection]:null;
    }
  };
  doc.addEventListener('selectionchange',remember);
  win?.addEventListener('blur',remember);
  const restore=({force=false}={})=>{
    if(doc.hidden || (!force && !enabled()))return false;
    const modal=doc.querySelector('dialog[open]');
    const target=modal?controls(modal)[0]:(last && usable(last)?last:fallback());
    if(!target || !usable(target))return false;
    const saved=target===last?selection:null;
    win?.focus();target.focus({preventScroll:true});
    if(saved && target.setSelectionRange)target.setSelectionRange(...saved);
    return doc.hasFocus() && doc.activeElement===target;
  };
  root.addEventListener('focusin',e=>{if(last!==e.target)selection=null;last=e.target;});
  // Listen on document in capture phase so Tab/Shift+Tab cannot escape to Chrome
  // when focus briefly sits on document.body or reaches the end of an open dialog.
  doc.addEventListener('keydown',e=>{
    if(e.key!=='Tab' || e.altKey || e.ctrlKey || e.metaKey || e.isComposing)return;
    const modal=doc.querySelector('dialog[open]');
    if(modal){
      const items=controls(modal),index=items.indexOf(doc.activeElement);
      if(!items.length)return;
      e.preventDefault();
      items[index<0?(e.shiftKey?items.length-1:0):(index+(e.shiftKey?-1:1)+items.length)%items.length].focus();
      return;
    }
    if(!enabled())return;
    const items=controls(root),index=items.indexOf(doc.activeElement);
    if(!items.length)return;
    e.preventDefault();
    items[index<0?(e.shiftKey?items.length-1:0):(index+(e.shiftKey?-1:1)+items.length)%items.length].focus();
  },true);
  win?.addEventListener('focus',()=>{
    if(!enabled() || doc.querySelector('dialog[open]'))return;
    if(doc.activeElement && doc.activeElement!==doc.body && usable(doc.activeElement))return;
    const target=(last && usable(last))?last:fallback();
    if(target && usable(target))target.focus();
  });
  new MutationObserver(()=>{
    // Repair removed/hidden/disabled controls, never pull focus back from Chrome.
    if(!enabled() || !doc.hasFocus() || !last || usable(last))return;
    const active=doc.activeElement;
    if(active!==doc.body && usable(active))return;
    const target=fallback();
    if(target && usable(target))target.focus();
  }).observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','disabled','inert','open','style','class']});
  return {restore,remember};
}
