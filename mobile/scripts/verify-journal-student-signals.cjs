const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const babel = require('@babel/core');
const root = path.resolve(__dirname, '..');
const tick = () => new Promise(resolve => setImmediate(resolve));

// Execute the real shipped hooks/screens and API wrappers with a small React/RN host.
function host() {
  const slots=[], effects=[], modules=new Map(), listeners=new Set(), calls=[];
  let cursor=0, dirty=false, renderFn, tree;
  const auth={token:'student-A'}, entrance={token:'applicant-A'};
  const state={currentState:'active',addEventListener(_name,fn){listeners.add(fn);return {remove:()=>listeners.delete(fn)};}};
  const equal=(a,b)=>a&&b&&a.length===b.length&&a.every((x,i)=>Object.is(x,b[i]));
  const react={
    useRef(value){const i=cursor++;return slots[i]??(slots[i]={current:value});},
    useState(value){const i=cursor++;if(!slots[i])slots[i]={value:typeof value==='function'?value():value};return [slots[i].value,v=>{slots[i].value=typeof v==='function'?v(slots[i].value):v;dirty=true;}];},
    useMemo(fn,deps){const i=cursor++;if(!equal(slots[i]?.deps,deps))slots[i]={deps,value:fn()};return slots[i].value;},
    useCallback(fn,deps){return react.useMemo(()=>fn,deps);},
    useEffect(fn,deps){const i=cursor++;if(equal(slots[i]?.deps,deps))return;const old=slots[i]?.cleanup;slots[i]={deps};effects.push(()=>{old?.();slots[i].cleanup=fn();});},
  };
  const jsx=(type,props)=>({type,props});react.createElement=(type,props,...children)=>jsx(type,{...props,children});
  let response=async(url,options)=>{
    if(url.includes('/interaction-sessions?'))return {id:'session'};
    if(url.includes('/interaction-sessions/'))return options.body.map(e=>({clientEventId:e.clientEventId,sequence:e.sequence,duplicate:false}));
  };
  const request=async(url,options)=>{calls.push({url,options});return response(url,options);};
  const components=new Proxy({}, {get:(_o,key)=>key});
  const screenCapture={preventScreenCaptureAsync:async()=>{},allowScreenCaptureAsync:async()=>{},addScreenshotListener:()=>({remove(){}})};
  const questions=[{id:7,type:'SINGLE_CHOICE',text:'Private question',options:[]},{id:8,type:'OPEN_TEXT',text:'Second question'}];
  function load(relative){
    const file=path.join(root,relative);if(modules.has(file))return modules.get(file);
    const mod={exports:{}};
    const required=id=>{
      if(id==='react')return react;
      if(id==='react/jsx-runtime')return {jsx,jsxs:jsx};
      if(id==='react-native')return {...components,View:'View',ScrollView:'ScrollView',Pressable:'Pressable',AppState:state,Platform:{OS:'ios',Version:'17'}};
      if(id==='expo-screen-capture')return screenCapture;
      if(id==='expo/virtual/env')return {env:{}};
      if(id==='@features/auth/AuthContext')return {useAuth:()=>auth};
      if(id==='@shared/theme/ThemeContext')return {useTheme:()=>({c:{ink:'#111'}})};
      if(id==='@shared/hooks/useHomework')return {useHomeworkTest:()=>({questions,loading:false,submit:async()=>{}})};
      if(id==='@react-native-async-storage/async-storage')return {getItem:async()=>null,setItem:async()=>{},removeItem:async()=>{}};
      if(id.includes('/components/')||id.includes('/math/')||id==='./AnswerPhotos')return components;
      if(id==='./client'||id==='@shared/api/client')return {request,requestMultipart:request};
      if(id==='./config')return {apiFileUrl:()=>'',API_BASE_URL:'http://localhost'};
      if(id==='./upload')return {};
      if(id==='./entranceSession'||id==='../api/entranceSession')return {getEntranceToken:async()=>entrance.token,clearEntranceSession:async()=>{entrance.token=null;},setEntranceToken:async t=>{entrance.token=t;}};
      if(id.startsWith('@babel/'))return require(id);
      if(id.startsWith('@shared/'))return load('src/shared/'+id.slice(8)+'.js');
      if(id.startsWith('.'))return load(path.relative(root,path.resolve(path.dirname(file),id+'.js')));
      throw new Error('Unexpected dependency '+id);
    };
    const {code}=babel.transformSync(fs.readFileSync(file,'utf8'),{filename:file,presets:['babel-preset-expo'],babelrc:false,configFile:false});
    new Function('require','module','exports',code)(required,mod,mod.exports);modules.set(file,mod.exports);return mod.exports;
  }
  function render(fn=renderFn){renderFn=fn;cursor=0;effects.length=0;dirty=false;tree=fn();effects.splice(0).forEach(fn=>fn());return tree;}
  async function flush(){for(let i=0;i<12;i++){await tick();if(dirty)render();}return tree;}
  return {load,render,flush,calls,auth,entrance,state,respond:fn=>{response=fn;},change:async next=>{state.currentState=next;listeners.forEach(fn=>fn(next));await flush();},unmount(){slots.forEach(slot=>slot?.cleanup?.());}};
}
function find(node,predicate){if(!node||typeof node!=='object')return; if(predicate(node))return node;for(const child of [node.props?.children].flat(Infinity)){const result=find(child,predicate);if(result)return result;}}

test('journal: old homework anti-cheat emits one leave and one return per native away episode',async()=>{
 const h=host(),{useHomeworkAnticheat}=h.load('src/features/homework/useHomeworkAnticheat.js');
 const ref={current:7};h.render(()=>useHomeworkAnticheat({enabled:true,homeworkId:42,questionIdRef:ref}));
 await h.change('inactive');await h.change('background');await h.change('active');
 assert.deepEqual(h.calls.map(c=>c.options.body.type),['APP_BACKGROUND','RE_ENTRY']);h.unmount();
});
test('journal: old admissions anti-cheat does not double count active -> inactive -> background',async()=>{
 const h=host(),{useAnticheat}=h.load('src/features/entrance/hooks/useAnticheat.js'),events=[];
 const onLogEvent=(...args)=>events.push(args),onPrivacy=()=>{};
 h.render(()=>useAnticheat({enabled:true,attemptId:42,onLogEvent,onPrivacy}));
 await h.change('inactive');await h.change('background');await h.change('active');
 assert.deepEqual(events.map(e=>e[0]),['app_background','focus_returned']);h.unmount();
});
test('journal: homework screen emits only actual question transitions and changed draft answers',async()=>{
 const h=host(),{StudentHomeworkTestScreen}=h.load('src/features/homework/StudentHomeworkTestScreen.js');
 const nav={back(){}};let tree=h.render(()=>StudentHomeworkTestScreen({nav,payload:{homeworkId:42,antiCheatEnabled:true}}));tree=await h.flush();
 const signals=()=>h.calls.filter(c=>c.url.includes('/interaction-sessions/')).flatMap(c=>c.options.body);
 assert.deepEqual(signals().map(e=>e.type),['QUESTION_OPENED']);
 h.render();await h.flush();assert.equal(signals().length,1);
 let body=find(tree,n=>n.type==='QuestionBody');assert.ok(body);
 body.props.onChange({selectedOptionIds:[10]});tree=await h.flush();
 body=find(tree,n=>n.type==='QuestionBody');body.props.onChange({selectedOptionIds:[10]});tree=await h.flush();
 assert.deepEqual(signals().map(e=>e.type),['QUESTION_OPENED','ANSWER_CHANGED']);
 const navigator=find(tree,n=>n.props?.onPick);assert.ok(navigator);navigator.props.onPick(1);await h.flush();
 assert.deepEqual(signals().map(e=>[e.type,e.questionId]),[['QUESTION_OPENED',7],['ANSWER_CHANGED',7],['QUESTION_OPENED',8]]);
 assert.ok(!JSON.stringify(signals()).includes('selectedOptionIds'));
 assert.equal(h.calls.filter(c=>c.url.includes('/anti-cheat-events')).length,0);
 h.unmount();
});
test('journal: disabled homework observations send nothing',async()=>{
 const h=host(),{StudentHomeworkTestScreen}=h.load('src/features/homework/StudentHomeworkTestScreen.js');
 h.render(()=>StudentHomeworkTestScreen({nav:{back(){}},payload:{homeworkId:42,antiCheatEnabled:false}}));await h.flush();assert.equal(h.calls.length,0);h.unmount();
});
test('journal: admissions screen observations isolate ownership and do not resend on rerender/resume',async()=>{
 const h=host(),{useQuestionObservations}=h.load('src/features/entrance/hooks/useQuestionObservations.js');let question=7;
 h.render(()=>useQuestionObservations(42,true,question));await h.flush();h.render();await h.flush();
 const signals=()=>h.calls.filter(c=>c.url.includes('/interaction-sessions/')).flatMap(c=>c.options.body);
 assert.equal(signals().length,1);await h.change('inactive');await h.change('active');assert.equal(signals().length,1);
 h.entrance.token='different-applicant';question=8;h.render();await h.flush();assert.equal(signals().length,1);h.unmount();
});
test('journal: actual mobile queue retries lost receipts with unchanged identity',async()=>{
 const h=host(),{createSupplementarySignals}=h.load('src/shared/journal/supplementaryTestSignals.js');
 let opens=0,fail=true;const sent=[];
 const q=createSupplementarySignals({open:async()=>{opens++;return {id:'s'};},send:async(_id,events)=>{sent.push(JSON.parse(JSON.stringify(events)));if(fail)throw new Error('lost response');return events;}});
 q.resume();q.record('QUESTION_OPENED',7);await h.flush();q.pause();fail=false;q.resume();await h.flush();
 assert.equal(opens,1);assert.deepEqual(sent[0],sent[1]);q.pause();
});
