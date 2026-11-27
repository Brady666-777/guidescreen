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
