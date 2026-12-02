import test from 'node:test';
import assert from 'node:assert/strict';
import {readPageSnapshot, scrollPage} from '../extension/page-access.js';
test('restricted pages are rejected before injection',async()=>{
  let called=false;
  await assert.rejects(readPageSnapshot({id:1,url:'chrome://extensions'},{scripting:{executeScript:()=>{called=true;}}}),/not an ordinary/);
  assert.equal(called,false);
});
test('missing permission is distinguished from extraction failures',async()=>{
  await assert.rejects(readPageSnapshot({id:1},{scripting:{executeScript:async()=>{throw Error('Cannot access contents of url. Extension manifest must request permission');}}}),/not authorized/);
  await assert.rejects(readPageSnapshot({id:1},{scripting:{executeScript:async()=>{}},tabs:{sendMessage:async()=>({ok:false,error:'broken DOM'})}}),/Page extraction failed. Details: broken DOM/);
});
test('stale extension connection gives refresh instructions',async()=>{
  await assert.rejects(readPageSnapshot({id:1},{scripting:{executeScript:async()=>{}},tabs:{sendMessage:async()=>{throw Error('Could not establish connection. Receiving end does not exist.');}}}),/Page connection expired/);
});
test('snapshot is requested from the main frame',async()=>{
  const api={scripting:{executeScript:async args=>assert.deepEqual(args.target,{tabId:1,frameIds:[0]})},tabs:{sendMessage:async(id,message,options)=>{assert.deepEqual(options,{frameId:0});return {ok:true,result:{title:'Test'}};}}};
  assert.deepEqual(await readPageSnapshot({id:1,url:'https://example.org'},api),{title:'Test'});
});
test('scrollPage injects content script into frame 0 and sends scroll command',async()=>{
  const calls=[];
  const api={
    scripting:{executeScript:async args=>{calls.push(['inject',args]);}},
    tabs:{sendMessage:async(id,message,options)=>{calls.push(['msg',id,message,options]);return {ok:true,result:{direction:'down',percent:45,moved:true,message:'Scrolled down (45% of page).'}};}}
  };
  const result=await scrollPage({id:9,url:'https://example.org'},'down',api);
  assert.equal(result.percent,45);
  assert.deepEqual(calls,[
    ['inject',{target:{tabId:9,frameIds:[0]},files:['content.js']}],
    ['msg',9,{scope:'guidescreen',kind:'scroll',direction:'down'},{frameId:0}]
  ]);
  await assert.rejects(scrollPage({id:9,url:'chrome://settings'},'down',api),/not an ordinary/);
});
