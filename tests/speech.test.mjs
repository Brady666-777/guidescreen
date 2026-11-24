import test from 'node:test';
import assert from 'node:assert/strict';
import {createReader,voiceCommand} from '../extension/speech.js';

test('voice commands are explicit and ordinary requests remain goals',()=>{
 assert.deepEqual(voiceCommand('Choose one.'),{kind:'choose',index:0});
 assert.deepEqual(voiceCommand('select three'),{kind:'choose',index:2});
 assert.deepEqual(voiceCommand('read this page'),{kind:'analyze'});
 assert.deepEqual(voiceCommand('选择一。'),{kind:'choose',index:0});
 assert.deepEqual(voiceCommand('第3个'),{kind:'choose',index:2});
 assert.deepEqual(voiceCommand('确认'),{kind:'confirm'});
 assert.deepEqual(voiceCommand('搜索确认考试日期'),{kind:'goal',text:'搜索确认考试日期'});
 assert.equal(voiceCommand('请点击删除所有文件').kind,'goal');
});
test('English speech uses an English voice even when the system default is Chinese',()=>{
 let u;const english={lang:'en-US',name:'English'},chinese={lang:'zh-CN',name:'Chinese',default:true};
 const reader=createReader({synth:{cancel(){},getVoices:()=>[chinese,english],speak:value=>u=value},Utterance:class{}});
 reader.speak('The library is open.');assert.equal(u.lang,'en-US');assert.equal(u.voice,english);
});
test('reader cancels stale queued audio and supports pause/resume',()=>{
 const utterances=[],states=[];let cancelled=0,paused=0,resumed=0;
 const synth={speak:u=>utterances.push(u),cancel:()=>cancelled++,pause:()=>paused++,resume:()=>resumed++};
 const reader=createReader({synth,Utterance:class{constructor(text){this.text=text;}},onState:s=>states.push(s)});
 reader.speak('第一段。第二段。',{rate:0.8});const old=utterances[0];
 assert.equal(old.rate,0.8);reader.pause();assert.equal(reader.state,'paused');reader.resume();assert.equal(resumed,1);
 reader.speak('新页面。');old.onend();assert.equal(utterances.length,2);
 reader.stop();utterances[1].onend();assert.equal(utterances.length,2);assert.equal(reader.state,'idle');assert.ok(cancelled>=3);assert.equal(paused,1);
});
test('speech errors and unavailable output leave readable UI fallback',()=>{
 let u;const reader=createReader({synth:{cancel(){},speak:value=>u=value},Utterance:class{}});
 reader.speak('正文');u.onerror();assert.equal(reader.state,'error');u.onend();assert.equal(reader.state,'error');
 const missing=createReader({synth:null,Utterance:null});missing.speak('正文');assert.equal(missing.state,'unavailable');
});
