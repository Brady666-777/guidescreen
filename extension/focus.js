export function installSidebarFocus({root,enabled,fallback}) {
  const usable=el=>{
    if(!(el instanceof HTMLElement) || !el.isConnected || el.closest('[hidden],[inert]') || el.matches(':disabled') || !el.getClientRects().length || getComputedStyle(el).visibility==='hidden')return false;
    for(let parent=el.parentElement;parent;parent=parent.parentElement){
      if(parent.matches('details:not([open])') && !parent.querySelector(':scope > summary')?.contains(el))return false;
    }
    return true;
  };
  const controls=()=>[...root.querySelectorAll('button,input,textarea,select,a[href],summary,[tabindex]')].filter(el=>(el.tabIndex>=0 || (el.matches('summary') && !el.hasAttribute('tabindex'))) && usable(el));
  let last;
  root.addEventListener('focusin',e=>{last=e.target;});
  root.addEventListener('keydown',e=>{
    if(!enabled() || e.key!=='Tab' || e.altKey || e.ctrlKey || e.metaKey || e.isComposing)return;
    const items=controls(),index=items.indexOf(document.activeElement);
    if(!items.length)return;
    e.preventDefault();
    items[index<0?(e.shiftKey?items.length-1:0):(index+(e.shiftKey?-1:1)+items.length)%items.length].focus();
  });
  new MutationObserver(()=>{
    // Repair removed/hidden/disabled controls, never pull focus back from Chrome.
    if(!enabled() || !document.hasFocus() || !last || usable(last))return;
    const active=document.activeElement;
    if(active!==document.body && usable(active))return;
    const target=fallback();
    if(target && usable(target))target.focus();
  }).observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','disabled','inert','open','style','class']});
}
