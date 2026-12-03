chrome.sidePanel.setPanelBehavior({openPanelOnActionClick: true}).catch(console.error);
// Keep the handoff alive after the panel document is closed.
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
  if(sender.id!==chrome.runtime.id || message.kind!=='focus-input')return;
  (async()=>{
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    if(tab?.id!==message.tabId)throw Error('The active page changed. Find text fields again.');
    const request=message.request;
    if(request?.kind!=='act' || request.action!=='focus' || !request.target?.textInput)throw Error('Invalid field focus request.');
    if(!chrome.sidePanel.close)throw Error('This Chrome version cannot close the sidebar automatically. Use F6 to move to the webpage, or update Chrome.');
    const send=()=>chrome.tabs.sendMessage(tab.id,{...request,scope:'guidescreen'},{frameId:0});
    const checked=await send();
    if(!checked?.ok)throw Error(checked?.error || 'The field could not receive focus.');
    await chrome.sidePanel.close({windowId:tab.windowId});
    if((await chrome.tabs.query({active:true,currentWindow:true}))[0]?.id!==tab.id)throw Error('The active page changed.');
    return await send();
  })().then(reply,error=>reply({ok:false,error:error.message}));
  return true;
});

// Browser-scoped confirmation works even when keyboard focus is on the page.
chrome.commands?.onCommand.addListener(async(command,tab)=>{
  if(command==='focus-guidescreen'){
    // Open directly from the browser shortcut's user gesture.
    try{
      await chrome.sidePanel.open({windowId:tab.windowId});
      await chrome.runtime.sendMessage({kind:command,windowId:tab.windowId});
    }catch{/* A newly opened panel uses its initial focus. */}
    return;
  }
  if(!['confirm-guide-step','analyze-page'].includes(command))return;
  try{
    const windowId=(typeof tab?.windowId==='number' && tab.windowId>=0)?tab.windowId:(await chrome.windows.getLastFocused()).id;
    await chrome.runtime.sendMessage({kind:command,windowId});
  }catch{/* No open sidebar: do not open it or perform an action implicitly. */}
});
