import test from 'node:test';
import assert from 'node:assert/strict';
import {optionalScreenshot} from '../extension/capture.js';
const tab={id:1,windowId:2,url:'https://example.org/'};
test('optional screenshot permission denial falls back to text',async()=>{
 const result=await optionalScreenshot(tab,{tabs:{query:async()=>[tab],captureVisibleTab:async()=>{throw Error("Either the '<all_urls>' or 'activeTab' permission is required.");}}});
 assert.equal(result.screenshot,undefined);assert.match(result.warning,/page text only/);
 assert.equal(result.permissionDenied,true);
 assert.ok(!JSON.stringify(result).includes('screenshot'));
});
test('successful optional screenshot is preserved',async()=>{
 const result=await optionalScreenshot(tab,{tabs:{query:async()=>[tab],captureVisibleTab:async()=> 'data:image/jpeg;base64,YQ=='}});
 assert.equal(result.screenshot,'data:image/jpeg;base64,YQ==');assert.equal(result.warning,'');
});
test('page change during capture rejects image rather than sending it',async()=>{
 let n=0;
 await assert.rejects(optionalScreenshot(tab,{tabs:{query:async()=>[++n===1?tab:{...tab,url:'https://other.org'}],captureVisibleTab:async()=> 'data:image/jpeg;base64,YQ=='}}),/page changed/);
});
