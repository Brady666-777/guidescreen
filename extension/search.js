export const SEARCH_ORIGIN='https://www.google.com/*';
export function searchURL(query) {
  const value=query.trim();
  if(!value || value.length>2000)throw new Error('Enter a search query of 1–2000 characters.');
  const url=new URL('https://www.google.com/search');
  url.searchParams.set('q',value);
  return url.href;
}
export function isSearchResult(url,query) {
  try {const u=new URL(url);return u.origin==='https://www.google.com' && u.pathname==='/search' && u.searchParams.get('q')===query.trim();}
  catch{return false;}
}
export async function waitForSearch(tabId,query,api,signal,{timeout=20000,interval=250}={}) {
  const start=Date.now();
  while(Date.now()-start<timeout){
    signal.throwIfAborted();
    const tab=await api.tabs.get(tabId);
    if(tab.status==='complete') {
      if(isSearchResult(tab.url,query))return tab;
      if(tab.url && !isSearchResult(tab.url,query))throw new Error('Search redirected to another page. Complete its prompts, then select Analyze this page.');
    }
    await new Promise(resolve=>setTimeout(resolve,interval));
  }
  throw new Error('Search is loading slowly. Select Analyze this page after it loads.');
}
