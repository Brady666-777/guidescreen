import test from 'node:test';
import assert from 'node:assert/strict';
import {validatePlan,compareSnapshots,demoPlan,selectPageControls} from '../extension/core.js';
import {generatePlan,validateRequest} from '../server/provider.mjs';
import {readConfig} from '../server/config.mjs';
const snapshot={title:'Course',url:'https://example.org',text:'Assignment',elements:[{id:'e1',name:'Upload assignment',disabled:false}],focus:null};
test('reject unknown and duplicate targets without producing executable choices',()=>{
  assert.throws(()=>validatePlan({summary:'x',options:[{targetId:'evil',reason:'x'}]},snapshot));
  assert.throws(()=>validatePlan({summary:'x',options:[{targetId:'e1',reason:'x'},{targetId:'e1',reason:'x'}]},snapshot));
});
test('limit output and ignore model supplied code or action fields',()=>{
  const plan=validatePlan({summary:'s'.repeat(3000),options:[{targetId:'e1',reason:'x',action:'DELETE',code:'bad'}]},snapshot);
  assert.equal(plan.summary.length,2000);assert.deepEqual(plan.options,[{targetId:'e1',reason:'x'}]);
});
test('demo is identified as heuristic and supports Chinese upload goal',()=>{
  const plan=demoPlan('上传',snapshot);assert.equal(plan.options[0].targetId,'e1');assert.match(plan.summary,/not AI/);
});

test('content-based suggestion labels survive validation without executable fields',()=>{
  const result=validatePlan({summary:'The library is closed.',options:[{targetId:'e1',label:'查看该馆详细时间',reason:'核对日期',code:'bad'}]},snapshot);
  assert.equal(result.options[0].label,'查看该馆详细时间');
  assert.equal(result.options[0].code,undefined);
  assert.deepEqual(validatePlan({summary:'No further action needed.',options:[]},snapshot).options,[]);
});
test('observed changes never imply task completion',()=>{
  assert.match(compareSnapshots(snapshot,{...snapshot,url:'https://other.org'}),/does not confirm task completion/);
  assert.match(compareSnapshots(snapshot,snapshot),/No clear change/);
  assert.match(compareSnapshots(snapshot,{...snapshot,elements:[{...snapshot.elements[0],checked:true}]}),/state changed/);
});
test('reject malformed requests and non-image data URLs',()=>{
  assert.throws(()=>validateRequest({goal:'x',snapshot,screenshot:'data:text/html,evil'}));
  assert.throws(()=>validateRequest({goal:'',snapshot}));
});
test('compatible provider builds chat payload, parses fenced JSON and validates targets',async()=>{
  let sent;
  const fake=async(url,opts)=>{sent={url,...opts};return {ok:true,json:async()=>({choices:[{message:{content:'```json\n{"summary":"Upload is available","options":[{"targetId":"e1","reason":"Upload"}]}\n```'}}]})};};
  const config={key:'test-key',model:'provider-model',base:'https://example.org/v1'};
  const plan=await generatePlan({goal:'Upload',snapshot},config,fake);
  assert.equal(sent.url,'https://example.org/v1/chat/completions');
  assert.equal(JSON.parse(sent.body).model,'provider-model');assert.equal(plan.options[0].targetId,'e1');
});
test('provider errors omit sensitive upstream text',async()=>{
  await assert.rejects(generatePlan({goal:'x',snapshot},{key:'key',model:'x',base:'https://example.org'},async()=>({ok:false,status:401})),/HTTP 401/);
});
test('screenshots require configured vision support',async()=>{
  await assert.rejects(generatePlan({goal:'x',snapshot,screenshot:'data:image/jpeg;base64,YQ=='},{key:'key',model:'x',base:'https://example.org'}),/not enabled/);
});
test('Gemini is default and uses its own credentials; OpenAI is explicit',()=>{
  const config=readConfig({GEMINI_API_KEY:'gemini-key',GEMINI_MODEL:'test-model',OPENAI_API_KEY:'other-key'});
  assert.equal(config.provider,'gemini');assert.equal(config.key,'gemini-key');
  assert.equal(readConfig({GUIDESCREEN_PROVIDER:'openai',OPENAI_API_KEY:'other-key'}).key,'other-key');
  assert.throws(()=>readConfig({GUIDESCREEN_PROVIDER:'unknown'}),/GUIDESCREEN_PROVIDER must be gemini or openai/);
});
const geminiConfig={...readConfig({GEMINI_API_KEY:'test-secret',GEMINI_MODEL:'models/test-model'}),vision:true};
const geminiResult=text=>({ok:true,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{text:'internal',thought:true},{text}]}}]})});
test('Gemini sends native schema, header authentication and base64 image',async()=>{
  let sent;
  const fake=async(url,opts)=>{sent={url,...opts};return geminiResult('{"summary":"Ready","options":[{"targetId":"e1","reason":"Upload"}]}');};
  const plan=await generatePlan({goal:'Upload',snapshot,screenshot:'data:image/jpeg;base64,YQ=='},geminiConfig,fake);
  assert.equal(sent.url,'https://generativelanguage.googleapis.com/v1beta/models/test-model:generateContent');
  assert.equal(sent.headers['x-goog-api-key'],'test-secret');assert.ok(!sent.url.includes('test-secret'));
  const body=JSON.parse(sent.body);
  assert.equal(body.generationConfig.responseMimeType,'application/json');
  assert.deepEqual(body.generationConfig.responseSchema.required,['summary','options']);
  assert.deepEqual(body.contents[0].parts[1],{inlineData:{mimeType:'image/jpeg',data:'YQ=='}});
  assert.equal(plan.options[0].targetId,'e1');
});
test('Gemini rejects blocked, truncated, empty, invalid JSON and invented targets',async()=>{
  for(const result of [
    {promptFeedback:{blockReason:'SAFETY'}},
    {candidates:[{finishReason:'MAX_TOKENS',content:{parts:[{text:'{"summary":"x","options":[]}'}]}}]},
    {candidates:[]}
  ])await assert.rejects(generatePlan({goal:'x',snapshot},geminiConfig,async()=>({ok:true,json:async()=>result})));
  for(const text of ['not json','{"summary":"x","options":[{"targetId":"unknown","reason":"x"}]}'])
    await assert.rejects(generatePlan({goal:'x',snapshot},geminiConfig,async()=>geminiResult(text)));
});
test('Gemini missing configuration identifies the correct environment variables',async()=>{
  await assert.rejects(generatePlan({goal:'x',snapshot},readConfig({})),/GEMINI_API_KEY and GEMINI_MODEL/);
});
test('selectPageControls Main content links & items skips nav clutter and deduplicates repeated thumbnails and action menus',()=>{
  const ytSnap={elements:[
    {id:'nav1',name:'Home',tag:'a',role:'link',href:'https://youtube.com/',inNav:true,inMain:false},
    {id:'nav2',name:'Subscriptions',tag:'a',role:'link',href:'https://youtube.com/feed/subscriptions',inNav:true,inMain:false},
    {id:'v1-thumb',name:'2:28',tag:'a',role:'link',href:'https://youtube.com/watch?v=abc',inNav:false,inMain:true},
    {id:'v1-title',name:'How do visually impaired people browse websites!?',tag:'a',role:'link',href:'https://youtube.com/watch?v=abc#t=0',inNav:false,inMain:true,inHeading:true},
    {id:'m1',name:'Action menu',tag:'button',role:'button',inNav:false,inMain:true},
    {id:'v2-thumb',name:'Unnamed control',tag:'a',role:'link',href:'https://youtube.com/watch?v=def',inNav:false,inMain:true},
    {id:'v2-title',name:'Browsing the Internet for the Visually Impaired',tag:'a',role:'link',href:'https://youtube.com/watch?v=def',inNav:false,inMain:true,inHeading:true},
    {id:'m2',name:'Action menu',tag:'button',role:'button',inNav:false,inMain:true},
    {id:'dis',name:'Disabled action',tag:'button',role:'button',disabled:true,inNav:false,inMain:true}
  ]};
  const items=selectPageControls(ytSnap,{view:'items'});
  assert.equal(items.scope,'Main content links & items');
  assert.deepEqual(items.matches.map(e=>e.id),['v1-title','v2-title']);
  const searched=selectPageControls(ytSnap,{view:'items',query:'subscriptions'});
  assert.equal(searched.scope,'Searching all detected controls');
  assert.deepEqual(searched.matches.map(e=>e.id),['nav2']);
});
test('selectPageControls includes text fields and dropdowns in items, fields, all, and query while keeping buttons/links action-only',()=>{
  const formSnap={elements:[
    {id:'q',name:'Search box',tag:'input',role:'searchbox',type:'search',textInput:true,readOnly:false,inNav:false,inMain:true},
    {id:'ro',name:'Account ID',tag:'input',role:'textbox',type:'text',textInput:true,readOnly:true,inNav:false,inMain:true},
    {id:'sort',name:'Sort order',tag:'select',role:'combobox',dropdown:true,inNav:false,inMain:true},
    {id:'go',name:'Submit search',tag:'button',role:'button',inNav:false,inMain:true},
    {id:'lnk',name:'Help center',tag:'a',role:'link',href:'https://example.org/help',inNav:false,inMain:true}
  ]};
  assert.deepEqual(selectPageControls(formSnap,{view:'items'}).matches.map(e=>e.id),['q','sort','go','lnk']);
  const fields=selectPageControls(formSnap,{view:'fields'});
  assert.equal(fields.scope,'Text fields & dropdowns');
  assert.deepEqual(fields.matches.map(e=>e.id),['q','ro','sort']);
  assert.deepEqual(selectPageControls(formSnap,{view:'buttons'}).matches.map(e=>e.id),['go']);
  assert.deepEqual(selectPageControls(formSnap,{view:'suggested'}).matches.map(e=>e.id),['go']);
  assert.deepEqual(selectPageControls(formSnap,{view:'links'}).matches.map(e=>e.id),['lnk']);
  assert.deepEqual(selectPageControls(formSnap,{view:'all'}).matches.map(e=>e.id),['q','ro','sort','go','lnk']);
  assert.deepEqual(selectPageControls(formSnap,{view:'buttons',query:'sort'}).matches.map(e=>e.id),['sort']);
});
test('selectPageControls separates shopping filters from product items and supports filters view',()=>{
  const shopSnap={elements:[
    {id:'f-instock',name:'In Stock',tag:'input',role:'input',type:'checkbox',checked:true,inNav:false,inMain:true,inFilter:true},
    {id:'f-sale',name:'On Sale',tag:'div',role:'checkbox',checked:'false',inNav:true,inMain:false,inFilter:true},
    {id:'f-sort',name:'Sort by',tag:'select',role:'select',dropdown:true,inNav:false,inMain:true,inFilter:true},
    {id:'p1',name:'ASUS ROG Laptop',tag:'a',role:'link',href:'https://shop.test/p/1',inNav:false,inMain:true,inFilter:false,inHeading:true},
    {id:'save1',name:'Save',tag:'button',role:'button',inNav:false,inMain:true,inFilter:false},
    {id:'p2',name:'Brita Water Filter Pitcher',tag:'a',role:'link',href:'https://shop.test/p/2',inNav:false,inMain:true,inFilter:false,inHeading:true},
    {id:'save2',name:'Save',tag:'button',role:'button',inNav:false,inMain:true,inFilter:false}
  ]};
  const items=selectPageControls(shopSnap,{view:'items'});
  assert.equal(items.filterCount,3);
  assert.deepEqual(items.matches.map(e=>e.id),['p1','p2']);
  const filters=selectPageControls(shopSnap,{view:'filters'});
  assert.equal(filters.scope,'Filters & sort');
  assert.deepEqual(filters.matches.map(e=>e.id),['f-instock','f-sale','f-sort']);
  assert.deepEqual(selectPageControls(shopSnap,{view:'items',query:'stock'}).matches.map(e=>e.id),['f-instock']);
});
