import test from 'node:test';
import assert from 'node:assert/strict';
import {createReader,voiceCommand,formatForSpeech,planAdvice,controlsAdvice,selectionAdvice} from '../extension/speech.js';

test('voice commands are explicit and ordinary requests remain goals',()=>{
 assert.deepEqual(voiceCommand('Choose one.'),{kind:'choose',index:0});
 assert.deepEqual(voiceCommand('select three'),{kind:'choose',index:2});
 assert.deepEqual(voiceCommand('read this page'),{kind:'analyze'});
 assert.deepEqual(voiceCommand('controls'),{kind:'controls'});
 assert.deepEqual(voiceCommand('browse items.'),{kind:'controls'});
 assert.deepEqual(voiceCommand('查看控件'),{kind:'controls'});
 assert.deepEqual(voiceCommand('filters'),{kind:'filters'});
 assert.deepEqual(voiceCommand('sort'),{kind:'filters'});
 assert.deepEqual(voiceCommand('筛选'),{kind:'filters'});
 assert.deepEqual(voiceCommand('items'),{kind:'items'});
 assert.deepEqual(voiceCommand('products'),{kind:'items'});
 assert.deepEqual(voiceCommand('商品'),{kind:'items'});
 assert.deepEqual(voiceCommand('fields'),{kind:'fields'});
 assert.deepEqual(voiceCommand('find fields'),{kind:'fields'});
 assert.deepEqual(voiceCommand('next'),{kind:'next'});
 assert.deepEqual(voiceCommand('more controls.'),{kind:'next'});
 assert.deepEqual(voiceCommand('下一页'),{kind:'next'});
 assert.deepEqual(voiceCommand('previous'),{kind:'prev'});
 assert.deepEqual(voiceCommand('go back'),{kind:'prev'});
 assert.deepEqual(voiceCommand('上一页'),{kind:'prev'});
 assert.deepEqual(voiceCommand('read page text'),{kind:'read-text'});
 assert.deepEqual(voiceCommand('朗读全文'),{kind:'read-text'});
 assert.equal(voiceCommand('next flight to toronto').kind,'goal');
 assert.equal(voiceCommand('controls for my thermostat').kind,'goal');
 assert.equal(voiceCommand('brita water filter pitcher').kind,'goal');
 assert.equal(voiceCommand('buy filters for air purifier').kind,'goal');
 assert.deepEqual(voiceCommand('scroll down'),{kind:'scroll',direction:'down'});
 assert.deepEqual(voiceCommand('Page Down.'),{kind:'scroll',direction:'down'});
 assert.deepEqual(voiceCommand('scroll up'),{kind:'scroll',direction:'up'});
 assert.deepEqual(voiceCommand('page up'),{kind:'scroll',direction:'up'});
 assert.deepEqual(voiceCommand('向下滚动'),{kind:'scroll',direction:'down'});
 assert.deepEqual(voiceCommand('向上滚动'),{kind:'scroll',direction:'up'});
 assert.deepEqual(voiceCommand('选择一。'),{kind:'choose',index:0});
 assert.deepEqual(voiceCommand('第3个'),{kind:'choose',index:2});
 assert.deepEqual(voiceCommand('确认'),{kind:'confirm'});
 assert.deepEqual(voiceCommand('搜索确认考试日期'),{kind:'goal',text:'搜索确认考试日期'});
 assert.equal(voiceCommand('请点击删除所有文件').kind,'goal');
 assert.deepEqual(voiceCommand('What are the shortcuts?'),{kind:'help',query:''});
 assert.deepEqual(voiceCommand('shortcuts'),{kind:'help',query:''});
 assert.deepEqual(voiceCommand('read shortcuts'),{kind:'help',query:''});
 assert.deepEqual(voiceCommand('How do I send this email?'),{kind:'help',query:'send email'});
 assert.deepEqual(voiceCommand('How do I read my email?'),{kind:'help',query:'read entire email'});
 assert.equal(voiceCommand('How do I bake a cake?').kind,'goal');
});
test('formatForSpeech expands keyboard shortcuts into clear spoken words',()=>{
 assert.equal(formatForSpeech('Press Ctrl+Enter or Alt+C. Esc cancels.'),'Press Control plus Enter or Alt plus C. Escape cancels.');
 assert.equal(formatForSpeech('Alt+Shift+G opens GuideScreen; Ctrl+Space pauses; Shift+Tab moves back.'),'Alt plus Shift plus G opens GuideScreen; Control plus Space pauses; Shift plus Tab moves back.');
 assert.equal(formatForSpeech('Scroll with Alt+PageUp or Alt+PageDown.'),'Scroll with Alt plus Page Up or Alt plus Page Down.');
});
test('planAdvice and selectionAdvice give accurate focus and shortcut instructions',()=>{
 const elements=[{id:'a',name:'Upload assignment'},{id:'b',name:'Course settings'}];
 const spokenPlan=planAdvice({summary:'Course page summary.',options:[{targetId:'a',reason:'Upload'},{targetId:'b',reason:'Settings'}],elements,voiceAvailable:true});
 assert.match(spokenPlan,/Alt plus 1 through Alt plus 2/);
 assert.match(spokenPlan,/Alt plus V/);
 assert.match(spokenPlan,/Control plus Space/);
 assert.match(spokenPlan,/Alt plus S to stop reading/);
 assert.match(spokenPlan,/Alt plus Q/);
 assert.match(spokenPlan,/Alt plus K/);
 assert.ok(!/[，。（）]/.test(spokenPlan));

 const emptyPlan=planAdvice({summary:'Answer ready.',options:[],elements,voiceAvailable:false});
 assert.match(emptyPlan,/No further action is needed/);
 assert.match(emptyPlan,/Alt plus Q/);
 assert.match(emptyPlan,/Alt plus A/);
 assert.match(emptyPlan,/Alt plus R/);
 assert.match(emptyPlan,/Alt plus S/);

 const linkAdvice=selectionAdvice({selected:{id:'a',name:'Hours',href:'https://lib.test/hours'},option:{reason:'Check hours'},clickLabel:'Confirm opening this link',voiceAvailable:true});
 assert.match(linkAdvice,/Focus is on Confirm opening this link/);
 assert.match(linkAdvice,/Enter or Alt plus C to open this link/);
 assert.match(linkAdvice,/Alt plus O or Shift plus Tab to focus without clicking/);
 assert.match(linkAdvice,/Escape or Alt plus Z to cancel/);

 const fieldAdvice=selectionAdvice({selected:{id:'q',name:'Search',textInput:true},option:{reason:'Search'},canFill:true});
 assert.match(fieldAdvice,/Focus is in the text box/);
 assert.match(fieldAdvice,/Alt plus C or Tab to Fill webpage field/);
 assert.match(fieldAdvice,/Alt plus O to type on the webpage/);
 assert.match(fieldAdvice,/Escape or Alt plus Z to cancel/);

 const dropdownAdvice=selectionAdvice({selected:{id:'s',name:'Size',dropdown:true},option:{reason:'Size'},canFill:true});
 assert.match(dropdownAdvice,/Up and Down Arrow/);
 assert.match(dropdownAdvice,/Alt plus C/);
 assert.match(dropdownAdvice,/Escape or Alt plus Z to cancel/);

 const passwordAdvice=selectionAdvice({selected:{id:'p',name:'Password',textInput:true,type:'password'},option:{reason:'Password'},canFill:false});
 assert.match(passwordAdvice,/manual entry/);
 assert.match(passwordAdvice,/Alt plus O/);
 assert.match(passwordAdvice,/Alt plus Shift plus G/);

 const regionAdvice=selectionAdvice({selected:{id:'r',name:'Overview',kind:'content'},option:{reason:'Read'},region:{label:'Google AI Overview',text:'Open until 10pm.',sources:[{targetId:'a',label:'Source'}]}});
 assert.match(regionAdvice,/Google AI Overview\. Open until 10pm\./);
 assert.match(regionAdvice,/Alt plus 1 through Alt plus 9/);
 assert.match(regionAdvice,/Alt plus O or Alt plus C/);
 assert.match(regionAdvice,/Control plus Space/);
 assert.match(regionAdvice,/Alt plus S/);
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

test('rapid character echo queues in order without cancelling, and stop clears pending letters',()=>{
 const spoken=[];let cancels=0;
 const reader=createReader({synth:{speak:u=>spoken.push(u),cancel:()=>cancels++,pause(){},resume(){}},Utterance:class{constructor(text){this.text=text;}}});
 reader.speak('a');const initialCancels=cancels;
 for(const letter of ['b','c','d'])reader.speak(letter,{append:true});
 assert.deepEqual(spoken.map(u=>u.text),['a']);assert.equal(cancels,initialCancels);
 spoken[0].onend();spoken[1].onend();spoken[2].onend();
 assert.deepEqual(spoken.map(u=>u.text),['a','b','c','d']);
 reader.pause();reader.speak('e',{append:true});assert.equal(reader.state,'paused');reader.resume();
 reader.stop();spoken[3].onend();assert.equal(spoken.length,4);
 reader.speak('New summary');assert.equal(spoken.at(-1).text,'New summary');
});
test('controlsAdvice reads visible items 1-8 aloud with pagination, scroll-more, filter separation, checked state, and Alt+R guidance',()=>{
  const text=controlsAdvice({
    scope:'Main content links & items',
    shown:[{name:'First Video'},{name:'Browsing the Internet for the Visually Impaired'}],
    start:1,total:12,hasPrev:false,hasNext:true,filterCount:5,truncated:true
  });
  assert.match(text,/Main content links & items\. Showing 1 to 2 of 12\./);
  assert.match(text,/1, First Video\. 2, Browsing the Internet for the Visually Impaired\./);
  assert.match(text,/Alt plus 1 through Alt plus 2/);
  assert.match(text,/Alt plus N for more/);
  assert.match(text,/5 filters separated; press Alt plus J for filters and sort\./);
  assert.match(text,/Alt plus R to read this list again/);
  assert.match(text,/Alt plus Page Down/);

  const filterList=controlsAdvice({
    scope:'Filters & sort',
    shown:[{name:'In Stock',checked:true},{name:'Free Shipping',checked:false}],
    start:1,total:2,hasPrev:false,hasNext:false
  });
  assert.match(filterList,/1, In Stock, checked\. 2, Free Shipping, unchecked\./);

  const scrollEnd=controlsAdvice({
    scope:'Main content links & items',
    shown:[{name:'Item 9'}],
    start:9,total:9,hasPrev:true,hasNext:false,canScrollMore:true,truncated:true
  });
  assert.match(scrollEnd,/Alt plus N to scroll down for more or Alt plus U for previous/);
  assert.ok(!/Alt plus Page Down/.test(scrollEnd));

  const empty=controlsAdvice({scope:'Main content links & items',shown:[],start:1,total:0});
  assert.match(empty,/No matching controls/);
  const emptyScrollable=controlsAdvice({scope:'Main content links & items',shown:[],start:1,total:0,canScrollMore:true});
  assert.match(emptyScrollable,/Alt plus N to scroll down and check more of the page/);
});
