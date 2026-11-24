export async function optionalScreenshot(tab, api=chrome) {
  const check=async()=>{
    const [active]=await api.tabs.query({active:true,currentWindow:true});
    if(active?.id!==tab.id || (tab.url && active.url && active.url!==tab.url))
      throw new Error('The active page changed. Analyze it again.');
  };
  await check();
  let screenshot,warning='',permissionDenied=false;
  try{
    screenshot=await api.tabs.captureVisibleTab(tab.windowId,{format:'jpeg',quality:65});
  }catch(error){
    permissionDenied=/permission|activeTab|all_urls|not allowed/i.test(String(error?.message));
    warning='Analysis used page text only.';
  }
  // Never attach an image if focus changed during capture.
  await check();
  return {screenshot,warning,permissionDenied};
}
