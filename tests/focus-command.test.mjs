import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

test('recovery shortcut opens the correct window and requests focus without a page action',async()=>{
  const calls=[];let command;
  const chrome={
    sidePanel:{setPanelBehavior:async()=>{},open:async value=>calls.push(['open',value])},
    runtime:{onMessage:{addListener:()=>{}},sendMessage:async value=>calls.push(['message',value])},
    commands:{onCommand:{addListener:fn=>command=fn}}
  };
  vm.runInNewContext(await readFile(new URL('../extension/background.js',import.meta.url),'utf8'),{chrome,console});
  await command('focus-guidescreen',{id:7,windowId:3});
  assert.deepEqual(JSON.parse(JSON.stringify(calls)),[
    ['open',{windowId:3}],['message',{kind:'focus-guidescreen',windowId:3}]
  ]);
  const manifest=JSON.parse(await readFile(new URL('../extension/manifest.json',import.meta.url),'utf8'));
  assert.equal(manifest.commands['focus-guidescreen'].suggested_key.default,'Alt+Shift+F');
});
