const test=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm");
const fs=require("node:fs");
const {Worker}=require("node:worker_threads");
global.window={};
require("../assets/js/lessons-data.js");
require("../assets/js/lessons-extra.js");
const d=window.LC.data;
const oldIds=d.LESSONS.map(l=>l.id);
require("../assets/js/curriculum-v2.js");
const v2Ids=d.LESSONS.map(l=>l.id);
require("../assets/js/curriculum-v3.js");
require("../assets/js/blocks-core.js");
require("../assets/js/ide-core.js");
const C=window.LCIDE;

test("1000 lessons, 27 courses, preserve all 540 IDs",()=>{
 assert.equal(oldIds.length,204);assert.equal(d.total,1000);assert.equal(d.LANGUAGES.length,27);
 assert.equal(new Set(d.LESSONS.map(l=>l.id)).size,d.total);
 assert.equal(d.LESSONS.filter(l=>l.format==="v2").length,336);
 assert.ok(oldIds.every(id=>d.getLesson(id)));assert.equal(v2Ids.length,540);assert.ok(v2Ids.every(id=>d.getLesson(id)));
 for(const l of d.LESSONS){
  assert.ok(d.getLanguage(l.lang));assert.ok(l.title&&l.summary&&l.body.length&&l.challenge);
  if(l.format==="v2"||l.format==="v3"){assert.ok(l.hint);assert.ok(Object.keys(l.files).length);assert.ok(l.body.find(b=>b.t==="code"));assert.equal(l.body.find(b=>b.t==="code").text.includes("~n"),false);}
  const p=C.lessonProject(l);assert.equal(p.lessonId,l.id);assert.ok(Object.hasOwn(p.files,p.active));
 }
});
test("20 assessed exercises with meaningful checks",()=>{
 const lessons=d.LESSONS.filter(l=>l.checks);
 assert.equal(lessons.length,20);
 for(const l of lessons){
  assert.ok(l.checks.length>=2);assert.ok(l.files["main.js"]);assert.ok(l.challenge.includes("("));
  for(const c of l.checks){assert.ok(c.label&&c.expr&&Object.hasOwn(c,"expected"));new Function("return ("+c.expr+")");}
 }
});
test("project paths and resource limits",()=>{
 assert.equal(C.path("src/util.js"),"src/util.js");
 for(const p of ["../x","/a","a/../b","a//b","a\\..\\b","constructor","a:x","__proto__/x","a\0b"])assert.throws(()=>C.path(p),/ruta/i);
 assert.throws(()=>C.files({"a":"","a-foo":"","a/b":""}),/carpeta/);
 assert.throws(()=>C.files({"big.txt":"x".repeat(C.MAX_FILE+1)}),/límites/);
 assert.throws(()=>C.files({"bad.txt":"x\0"}),/inválido/);
 const p=C.project({name:"test",files:{"src/app.js":"let a=1"},active:"missing",tabs:["missing"]});
 assert.equal(p.active,"src/app.js");assert.deepEqual(p.tabs,["src/app.js"]);assert.equal(C.detect(p),"js");
 assert.equal(C.detect(C.project({files:C.template("web")})),"web");
 assert.equal(C.detect(C.project({files:C.template("python")})),"python");
});
test("ZIP round-trip, UTF-8, corruption and traversal defense",async()=>{
 const files={"src/main.js":"console.log('¡Hola!');","README.md":"# Hola 😀"};
 const bytes=C.zip(files);assert.equal(bytes[0],0x50);
 const out=await C.unzip(bytes);assert.deepEqual({...out},files);
 const damaged=bytes.slice();damaged[30+"src/main.js".length]^=1;
 await assert.rejects(C.unzip(damaged),/dañado/);
 assert.throws(()=>C.zip({"../file":"oops"}),/ruta/i);
 // Compressed ZIP made by Python / external utility is tested via browser smoke test.
});
test("resolve project-relative resources without escape",()=>{
 assert.equal(C.resolve("public/index.html","../src/a.js"),"src/a.js");
 assert.equal(C.resolve("index.html","style.css?test=1"),"style.css");
 for(const href of ["https://example.com","//example.com","/admin","../escape.js","data:text/plain,x","#a"])assert.equal(C.resolve("index.html",href),null);
});
test("runner HTML uses an opaque-origin compatible CSP without network for JS",()=>{
 const js=C.runnerSource("js","token");
 assert.match(js,/connect-src 'none'/);assert.match(js,/worker-src blob:/);assert.doesNotMatch(js,/https:\/\/cdn\.jsdelivr\.net; worker-src/);
 const python=C.runnerSource("python","token");assert.match(python,/connect-src https:\/\/cdn\.jsdelivr\.net/);
});
// Test the actual worker source (not a reimplemented evaluator) using a Node
// worker-thread adapter. CSP and browser-specific APIs are exercised by Chromium CI.
function workerSource(){
 let src;
 const context={
  parent:{postMessage(){}},addEventListener(name,fn){context.onmessage=fn;},
  URL:{createObjectURL(blob){src=blob.parts.join("");return "blob:test";},revokeObjectURL(){}},
  Blob:class{constructor(parts){this.parts=parts;}},
  Worker:class{postMessage(){}}
 };
 vm.runInNewContext(C.runnerSource("js","test").split("<script>")[1].split("</script>")[0],context);
 context.onmessage({source:context.parent,data:{token:"test",type:"run",payload:{}}});
 assert.ok(src);
 return src;
}
function run(code,checks=[]){
 return new Promise((resolve,reject)=>{
  const worker=new Worker("const {parentPort}=require('node:worker_threads'); globalThis.postMessage=x=>parentPort.postMessage(x);globalThis.onmessage=null;"+workerSource()+";parentPort.on('message',data=>globalThis.onmessage({data}));",{eval:true});
  const output=[];const timer=setTimeout(()=>{worker.terminate();reject(Error("timeout"));},1500);
  worker.on("error",e=>{clearTimeout(timer);reject(e);});
  worker.on("message",m=>{output.push(m);if(m.kind==="done"){clearTimeout(timer);worker.terminate();resolve(output);}});
  worker.postMessage({mode:"js",code,checks,stdin:[]});
 });
}
test("actual execution engine logs, catches errors and verifies tests",async()=>{
 let out=await run("console.log('hola', 42);");assert.ok(out.some(m=>m.text==="hola 42"));assert.equal(out.at(-1).kind,"done");
 const checks=d.getLesson("js-v2-03").checks;
 out=await run("function media(...n){return n.length?n.reduce((s,x)=>s+x,0)/n.length:null;}",checks);
 assert.equal(out.at(-1).passed,true);assert.equal(out.filter(m=>m.kind==="ok").length,3);
 out=await run("function media(){return 0;}",checks);assert.equal(out.at(-1).passed,false);
 out=await run("throw new Error('fallo esperado');");assert.equal(out.at(-1).error,true);
});
test("actual console worker can be terminated for a runaway program",async()=>{
 await assert.rejects(run("while(true){}"),/timeout/);
});

test("115 new topic modules each have four distinct learning activities",()=>{
 const added=d.LESSONS.filter(l=>l.format==="v3");assert.equal(added.length,460);
 const groups=new Map();
 for(const l of added){if(!groups.has(l.module))groups.set(l.module,[]);groups.get(l.module).push(l);}
 assert.equal(groups.size,115);
 for(const list of groups.values()){
  assert.equal(list.length,4);assert.deepEqual(list.map(l=>l.activity).sort(),["build","fix","read","trace"]);
  assert.equal(new Set(list.map(l=>l.title)).size,4);
  const build=list.find(x=>x.activity==="build");
  assert.ok(build.files["RETO.md"].includes("Criterio:"));
 }
});
test("visual block interpreter and generated JavaScript agree",()=>{
 const B=window.LCBlocks;
 const program=B.sample(),state=B.state();
 const iterator=B.interpret(program,state);let steps=0;
 for(const item of iterator){assert.ok(item.id);steps++;}
 assert.equal(state.vars.puntos,4);assert.equal(state.segments.length,4);assert.ok(steps>10);
 assert.ok(Math.abs(state.x)<1e-8&&Math.abs(state.y)<1e-8);
 const logs=[];const sandbox={console:{log:(...a)=>logs.push(a)}};
 vm.runInNewContext(B.generate(program),sandbox);
 assert.equal(logs.at(-1)[1].puntos,4);
 const set=B.newBlock("set");set.name="n";set.value=2;
 const cond=B.newBlock("if");cond.name="n";cond.op="==";cond.value=2;cond.body=[B.newBlock("say")];
 const state2=B.state();for(const _ of B.interpret([set,cond],state2)){}
 assert.deepEqual(state2.output,["¡Hola!"]);
 assert.throws(()=>B.validate([{type:"evil"}]),/bloques/);
 const loop=B.newBlock("repeat");loop.count=100;const inner=B.newBlock("repeat");inner.count=100;inner.body=[B.newBlock("say")];loop.body=[inner];
 assert.throws(()=>{for(const _ of B.interpret([loop],B.state())){}},/límite|Límite/);
});
test("extended runtime detection and external consent policy",()=>{
 const expected={"main.sql":"sql","main.ts":"typescript","main.mjs":"modules","main.c":"native","main.rs":"native","main.kt":"native","main.asm":"native"};
 for(const [file,mode] of Object.entries(expected))assert.equal(C.detect(C.project({files:{[file]:""}})),mode);
 for(const mode of ["sql","modules","typescript","debug"])assert.match(C.runnerSource(mode,"x"),/connect-src https:\/\/cdn\.jsdelivr\.net/);
 assert.match(C.runnerSource("js","x"),/connect-src 'none'/);
});
