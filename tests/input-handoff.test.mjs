import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

test('field handoff validates before closing and refocuses after closing the sidebar',async()=>{
  const calls=[];let listener,valid=true;
  const chrome={runtime:{id:'extension',onMessage:{addListener:fn=>listener=fn}},
    sidePanel:{setPanelBehavior:async()=>{},close:async args=>calls.push(['close',args.windowId])},
    tabs:{query:async()=>[{id:1,windowId:2}],sendMessage:async()=>{calls.push(['focus']);return valid?{ok:true,result:{textInput:true}}:{ok:false,error:'Target changed'};}}};
  vm.runInNewContext(await readFile(new URL('../extension/background.js',import.meta.url),'utf8'),{chrome,console});
  const message={kind:'focus-input',tabId:1,request:{kind:'act',action:'focus',target:{textInput:true}}};
  const send=()=>new Promise(resolve=>listener(message,{id:'extension'},resolve));
  assert.equal((await send()).ok,true);
  assert.deepEqual(calls,[['focus'],['close',2],['focus']]);
  calls.length=0;valid=false;
  assert.equal((await send()).ok,false);
  assert.deepEqual(calls,[['focus']]);
});

test('browser confirm command routes to its window without executing webpage actions',async()=>{
  const calls=[];let command;
  const chrome={runtime:{onMessage:{addListener(){}},sendMessage:async message=>calls.push(JSON.parse(JSON.stringify(message)))},
    sidePanel:{setPanelBehavior:async()=>{}},commands:{onCommand:{addListener:fn=>command=fn}},windows:{getLastFocused:async()=>({id:9})}};
  vm.runInNewContext(await readFile(new URL('../extension/background.js',import.meta.url),'utf8'),{chrome,console});
  await command('confirm-guide-step',{windowId:4});
  await command('confirm-guide-step');
  await command('confirm-guide-step',{windowId:-1});
  await command('other-command',{windowId:5});
  await command('analyze-page',{windowId:4});
  assert.deepEqual(calls,[{kind:'confirm-guide-step',windowId:4},{kind:'confirm-guide-step',windowId:9},{kind:'confirm-guide-step',windowId:9},{kind:'analyze-page',windowId:4}]);
});
