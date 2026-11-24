import test from 'node:test';
import assert from 'node:assert/strict';
import {searchURL,isSearchResult,waitForSearch} from '../extension/search.js';
test('search treats query as data, including URL-looking input',()=>{
  for(const query of ['SFU 图书馆 & hours','javascript:alert(1)','https://other.test/?x=1#frag']){
    const url=new URL(searchURL(query));assert.equal(url.origin,'https://www.google.com');assert.equal(url.searchParams.get('q'),query);
  }
  assert.throws(()=>searchURL('  '));assert.throws(()=>searchURL('a'.repeat(2001)));
});
test('only the exact confirmed search result can auto-analyze',()=>{
  assert.equal(isSearchResult(searchURL('test'),'test'),true);
  assert.equal(isSearchResult('https://consent.google.com/','test'),false);
  assert.equal(isSearchResult(searchURL('other'),'test'),false);
});
test('waits for load, detects redirects and honors cancellation',async()=>{
  let calls=0;const api={tabs:{get:async()=>({status:++calls===1?'loading':'complete',url:searchURL('test')})}};
  const controller=new AbortController();
  assert.equal((await waitForSearch(1,'test',api,controller.signal,{interval:1})).status,'complete');
  await assert.rejects(waitForSearch(1,'test',{tabs:{get:async()=>({status:'complete',url:'https://consent.google.com/'})}},controller.signal),/another page/);
  controller.abort();await assert.rejects(waitForSearch(1,'test',api,controller.signal),{name:'AbortError'});
});
