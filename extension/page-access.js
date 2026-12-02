export function pageError(error, stage) {
  const detail=String(error?.message || error || 'Unknown error').slice(0,500);
  if(/Cannot access a chrome|extensions gallery cannot be scripted|Cannot access contents of url.*(?:chrome|edge|about):/i.test(detail))
    return new Error(`This page cannot be read by an extension. Switch to an ordinary website. Details: ${detail}`);
  if(/permission|Cannot access contents|not allowed to access/i.test(detail))
    return new Error(`This site is not authorized. Use Allow ordinary websites in settings, or click the toolbar icon for temporary access. Details: ${detail}`);
  if(/Receiving end does not exist|message port closed|context invalidated|Could not establish connection|No frame with id|No tab with id/i.test(detail))
    return new Error(`Page connection expired. Refresh the page and click the GuideScreen toolbar icon. Details: ${detail}`);
  return new Error(`${stage==='extract'?'Page extraction failed':'Page reader could not start'}. Details: ${detail}`);
}
export async function sendPageCommand(tab, request, api=chrome) {
  if(tab.url && !/^https?:\/\//i.test(tab.url))
    throw new Error('This is not an ordinary http/https page. Switch to a website and click GuideScreen.');
  let stage='inject';
  try {
    await api.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},files:['content.js']});
    stage='extract';
    const response=await api.tabs.sendMessage(tab.id,{scope:'guidescreen',...request},{frameId:0});
    if(!response?.ok)throw new Error(response?.error || 'The page reader returned no content.');
    return response.result;
  } catch(error) {throw pageError(error,stage);}
}
export async function readPageSnapshot(tab, api=chrome) {
  return sendPageCommand(tab,{kind:'snapshot'},api);
}
export async function scrollPage(tab, direction='down', api=chrome) {
  return sendPageCommand(tab,{kind:'scroll',direction},api);
}
