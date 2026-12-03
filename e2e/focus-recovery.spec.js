import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

test('explicit focus recovery preserves text and selection and respects manual page entry',async({page})=>{
  await page.route('https://recovery.test/**',async route=>{
    if(route.request().url().endsWith('/focus.js'))return route.fulfill({body:await readFile(new URL('../extension/focus.js',import.meta.url)),contentType:'text/javascript'});
    return route.fulfill({body:'<main><textarea id="text">123 Example Street</textarea><button id="fallback">Continue</button></main><button id="outside">Website popup</button>',contentType:'text/html'});
  });
  await page.goto('https://recovery.test/');
  await page.evaluate(async()=>{
    const {installSidebarFocus}=await import('/focus.js');
    window.enabled=true;window.focusManager=installSidebarFocus({root:document.querySelector('main'),enabled:()=>enabled,fallback:()=>document.querySelector('#fallback')});
    const input=document.querySelector('#text');input.focus();input.setSelectionRange(4,11);focusManager.remember();
    document.querySelector('#outside').focus();
    focusManager.restore();
  });
  await expect(page.locator('#text')).toBeFocused();
  expect(await page.locator('#text').evaluate(el=>[el.value,el.selectionStart,el.selectionEnd])).toEqual(['123 Example Street',4,11]);
  await page.evaluate(()=>{enabled=false;document.querySelector('#outside').focus();focusManager.restore();});
  await expect(page.locator('#outside')).toBeFocused();
  await page.evaluate(()=>focusManager.restore({force:true}));
  await expect(page.locator('#text')).toBeFocused();
});

test('delayed address suggestions are returned without clicking or submitting',async({page})=>{
  await page.route('https://example.com/**',route=>route.fulfill({body:'<html></html>',contentType:'text/html'}));
  await page.goto('https://example.com');
  await page.setContent('<label>Address<input role="combobox" aria-controls="suggestions"></label><div id="suggestions" role="listbox"></div>');
  await page.evaluate(()=>{
    window.chrome={runtime:{id:'test',onMessage:{addListener:fn=>window.listener=fn}}};
    window.clicks=0;
    document.querySelector('input').addEventListener('input',()=>setTimeout(()=>{
      document.querySelector('#suggestions').innerHTML='<button role="option">123 Example Street</button>';
      document.querySelector('button').onclick=()=>clicks++;
    },500));
  });
  await page.addScriptTag({path:fileURLToPath(new URL('../extension/content.js',import.meta.url))});
  const send=request=>page.evaluate(request=>new Promise(resolve=>listener({scope:'guidescreen',...request},{id:'test'},resolve)),request);
  const before=(await send({kind:'snapshot'})).result;
  const response=await send({kind:'act',action:'fill',text:'123',target:before.elements.find(e=>e.textInput),documentId:before.documentId,snapshotId:before.snapshotId,url:before.url});
  expect(response.ok).toBe(true);
  expect(response.result.formActions[0]).toMatchObject({label:'123 Example Street',suggestion:true});
  expect(await page.evaluate(()=>clicks)).toBe(0);
});
