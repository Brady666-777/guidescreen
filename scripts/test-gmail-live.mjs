// Live, explicitly invoked test. Operates only GuideScreen UI; never Gmail directly.
// --send authorizes the final UI step for the fixed test message below.
import {chromium} from 'playwright';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {expect} from '@playwright/test';
const report={driver:'Playwright via CDP',startedAt:new Date().toISOString(),recipient:'bradywuu@gmail.com',subject:'testing subject run some test',body:'hello world',steps:[],sendAttempted:false};
const output=new URL('../test-results/gmail-live-playwright.json',import.meta.url);
let stage='connect',panel;
async function checkpoint(name){report.steps.push({name,at:new Date().toISOString()});console.log('PASS: '+name);await save();}
async function save(){await mkdir(new URL('../test-results/',import.meta.url),{recursive:true});await writeFile(output,JSON.stringify(report,null,2));}
async function step(name,fn){stage=name;await fn();await checkpoint(name);}
try{
  const lines=(await readFile(`${process.env.LOCALAPPDATA}/Google/Chrome/User Data/DevToolsActivePort`,'utf8')).trim().split(/\r?\n/);
  const browser=await chromium.connectOverCDP(`ws://127.0.0.1:${lines[0]}${lines[1]}`,{timeout:15000});
  const candidates=browser.contexts().flatMap(c=>c.pages()).filter(p=>p.url().includes('kkicbmfihnfnbjmpjcjbojhnnombkcie/panel.html'));
  const visible=[];for(const p of candidates)if(!await p.evaluate(()=>document.hidden))visible.push(p);
  if(visible.length!==1)throw Error(`Expected one visible GuideScreen sidebar; found ${visible.length}.`);
  panel=visible[0];panel.setDefaultTimeout(10000);
  await step('Prepare Gmail search',async()=>{
    await panel.keyboard.press('Alt+KeyQ');await expect(panel.locator('#goal')).toBeFocused();
    await panel.keyboard.press('Control+A');await panel.keyboard.insertText('Gmail');await panel.keyboard.press('Control+Enter');
    await expect(panel.locator('#search-query')).toHaveText('Gmail');
    if(await panel.locator('#search-analyze').isChecked()){
      await panel.keyboard.press('Shift+Tab');await expect(panel.locator('#search-analyze')).toBeFocused();await panel.keyboard.press('Space');
    }
    await expect(panel.locator('#search-analyze')).not.toBeChecked();
  });
  await step('Search Google through GuideScreen',async()=>{
    await panel.keyboard.press('Control+Enter');
    await expect.poll(()=>panel.evaluate(async()=>{const [tab]=await chrome.tabs.query({active:true,currentWindow:true});return tab?.url || '';}),{timeout:15000}).toMatch(/^https:\/\/www\.google\.[^/]+\/search\?/);
  });
  await step('Select Gmail from local page controls',async()=>{
    await panel.keyboard.press('Alt+KeyL');await expect(panel.locator('#controls-filter')).toBeFocused();
    await panel.keyboard.insertText('Gmail');
    const first=panel.locator('#page-controls button').first();await expect(first).toContainText('mail.google.com');
    await panel.keyboard.press('Tab');await expect(first).toBeFocused();await panel.keyboard.press('Enter');
    await expect(panel.locator('#proposal')).toBeVisible();await expect(panel.locator('#target')).toContainText('mail.google.com');
  });
  await step('Open Gmail through GuideScreen',async()=>{
    await panel.keyboard.press('Alt+KeyC');
    await expect.poll(()=>panel.evaluate(async()=>{const [tab]=await chrome.tabs.query({active:true,currentWindow:true});return tab?.url || '';}),{timeout:20000}).toMatch(/^https:\/\/mail\.google\.com\//);
    await expect(panel.locator('#list-controls')).toBeEnabled();
  });
  await step('Start email guide and open Compose',async()=>{
    if(await panel.locator('#email-welcome').isVisible())await panel.keyboard.press('Alt+Digit2');
    else await panel.keyboard.press('Alt+KeyE');
    await expect(panel.locator('#email-status')).toContainText('No compose window found');
    await panel.keyboard.press('Alt+Digit1');await expect(panel.locator('#email-confirm')).toBeVisible();
    await panel.keyboard.press('Alt+KeyC');await expect(panel.locator('#email-status')).toContainText('Next: enter recipient');
  });
  for(const [field,text,next] of [['recipient',report.recipient,'Next: enter subject'],['subject',report.subject,'Next: enter message'],['message',report.body,'Message fields are present']]){
    await step(`Enter and verify ${field}`,async()=>{
      await panel.keyboard.press('Alt+Digit1');await expect(panel.locator('#email-text')).toBeFocused();
      await expect(panel.locator('#email-text')).toHaveValue('');
      await panel.keyboard.insertText(text);await panel.keyboard.press('Alt+KeyC');
      await expect(panel.locator('#email-status')).toContainText(next);
    });
  }
  await step('Review exact test message',async()=>{
    await panel.keyboard.press('Alt+Digit1');
    await expect(panel.locator('#email-review')).toBeVisible();
    await expect(panel.locator('#email-review')).toContainText(`Recipients: ${report.recipient}.`);
    await expect(panel.locator('#email-review')).toContainText(`Subject: ${report.subject}.`);
    await expect(panel.locator('#email-review')).toContainText(`Message:\n${report.body}\n`);
  });
  if(process.argv.includes('--send')){
    await step('Prepare final Send confirmation',async()=>{
      await panel.keyboard.press('Alt+Digit3');await expect(panel.locator('#email-send-confirm')).toBeVisible();
      await expect(panel.locator('#email-review')).toContainText(`Recipients: ${report.recipient}.`);
      await expect(panel.locator('#email-review')).toContainText(`Subject: ${report.subject}.`);
      await expect(panel.locator('#email-review')).toContainText(`Message:\n${report.body}\n`);
    });
    await step('Send once and verify Gmail acknowledgement',async()=>{
      report.sendAttempted=true;await save();
      await panel.keyboard.press('Alt+Shift+KeyS');
      await expect(panel.locator('#email-status')).toContainText('Gmail reported Message sent.',{timeout:15000});
      report.sentAcknowledged=true;
    });
  }
  report.outcome=report.sentAcknowledged?'sent-acknowledged':'draft-verified';await save();
  console.log('RESULT: '+report.outcome);process.exit(0);
}catch(error){
  report.outcome='stopped-at-failure';report.failedStep=stage;report.error=error.message.split('\n')[0];
  if(panel)report.status=await panel.evaluate(()=>({main:document.getElementById('status')?.innerText,email:document.getElementById('email-status')?.innerText,workHidden:document.getElementById('email-work')?.hidden})).catch(()=>null);
  await save();console.log(JSON.stringify({outcome:report.outcome,failedStep:stage,status:report.status,sendAttempted:report.sendAttempted}));process.exit(1);
}
