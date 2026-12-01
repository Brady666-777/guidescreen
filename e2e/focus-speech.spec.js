import {test,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('sidebar focus speech announces controls and latest focus without exposing protected values',async({page})=>{
  await page.route('https://focus-speech.test/**',async route=>{
    if(route.request().url().endsWith('/focus-speech.js'))return route.fulfill({body:await readFile(new URL('../extension/focus-speech.js',import.meta.url)),contentType:'text/javascript'});
    return route.fulfill({body:'<button id="analyze" aria-keyshortcuts="Alt+A">Analyze this page</button><label><input id="echo" type="checkbox" checked>Read characters as I type</label><label for="message">Message</label><textarea id="message">Hello world</textarea><label for="token">Local connection code</label><input id="token" type="password" value="SECRET_CODE"><label for="speed">Reading speed</label><select id="speed"><option>Normal</option><option>Faster</option></select><details><summary id="settings">Settings</summary></details><button id="search" aria-keyshortcuts="Control+Enter Alt+W">Search the internet (Ctrl+Enter)</button><button id="cancel" aria-keyshortcuts="Escape Alt+Z">Cancel step</button>',contentType:'text/html'});
  });
  await page.goto('https://focus-speech.test/');
  await page.evaluate(async()=>{
    const {installFocusSpeech,describeFocus}=await import('/focus-speech.js');
    globalThis.spoken=[];globalThis.stops=0;globalThis.enabled=true;globalThis.describe=describeFocus;
    globalThis.focusSpeech=installFocusSpeech({enabled:()=>enabled && !document.hidden,speak:text=>spoken.push(text),stop:()=>stops++});
  });
  await page.keyboard.press('Tab');
  await expect.poll(()=>page.evaluate(()=>spoken.at(-1))).toBe('Analyze this page. button. Alt plus A');
  await page.keyboard.press('Tab');
  await expect.poll(()=>page.evaluate(()=>spoken.at(-1))).toContain('checkbox. checked');
  await page.keyboard.press('Space');
  await expect.poll(()=>page.evaluate(()=>spoken.at(-1))).toContain('checkbox. not checked');
  await page.keyboard.press('Tab');
  await expect.poll(()=>page.evaluate(()=>spoken.at(-1))).toContain('Message. multiline text field. Current text: Hello world');
  await page.keyboard.press('Tab');
  await expect.poll(()=>page.evaluate(()=>spoken.at(-1))).toContain('protected text field. value not spoken');
  assert.ok(!(await page.evaluate(()=>spoken.join(' '))).includes('SECRET_CODE'));
  await page.keyboard.press('Tab');
  await expect.poll(()=>page.evaluate(()=>spoken.at(-1))).toContain('Reading speed. list. Normal');
  await page.keyboard.press('ArrowDown');
  await expect.poll(()=>page.evaluate(()=>spoken.at(-1))).toContain('list. Faster');
  await page.keyboard.press('Tab');
  await expect.poll(()=>page.evaluate(()=>spoken.at(-1))).toContain('Settings. section. collapsed');
  assert.equal(await page.evaluate(()=>describe(document.getElementById('search'))),'Search the internet (Ctrl+Enter). button. Alt plus W');
  assert.equal(await page.evaluate(()=>describe(document.getElementById('cancel'))),'Cancel step. button. Escape or Alt plus Z');
  await page.evaluate(()=>{spoken.length=0;document.getElementById('analyze').focus();document.getElementById('echo').focus();document.getElementById('message').focus();});
  await expect.poll(()=>page.evaluate(()=>spoken.length)).toBe(1);
  assert.match(await page.evaluate(()=>spoken[0]),/^Message/);
  // Long values have a bounded preview and disabling the preference is silent.
  assert.ok((await page.evaluate(()=>{const el=document.getElementById('message');el.value='x'.repeat(500);return describe(el);})).length<150);
  await page.evaluate(()=>{enabled=false;spoken.length=0;document.getElementById('analyze').focus();});
  await page.waitForTimeout(150);assert.equal(await page.evaluate(()=>spoken.length),0);
  await page.evaluate(()=>{enabled=true;document.getElementById('echo').focus();focusSpeech.cancel();});
  await page.waitForTimeout(150);assert.equal(await page.evaluate(()=>spoken.length),0);
});
