/* LibreCoding IDE: project format, ZIP and isolated execution helpers.
   No dependencies; classic script works on a static host. */
(function(root){
"use strict";
const MAX_FILES=200,MAX_FILE=300000,MAX_TOTAL=2000000;
const encoder=new TextEncoder(), decoder=new TextDecoder("utf-8",{fatal:true});
function path(value){
 if(typeof value!=="string") throw Error("Ruta inválida");
 const p=value.trim().replace(/\\/g,"/");
 const parts=p.split("/");
 if(!p||p.length>240||parts.length>16||parts.some(x=>!x||x==="."||x===".."||/[\u0000-\u001f<>:"|?*]/.test(x)||["__proto__","constructor","prototype"].includes(x))) throw Error("Usa una ruta relativa válida, por ejemplo src/main.js");
 return p;
}
function files(input){
 if(!input||typeof input!=="object"||Array.isArray(input)) throw Error("Archivos inválidos");
 const out=Object.create(null);let size=0;
 for(const [name,content] of Object.entries(input)){
  const p=path(name);if(Object.hasOwn(out,p)||typeof content!=="string"||content.includes("\0"))throw Error("Archivo inválido o duplicado: "+p);
  const bytes=encoder.encode(content).length;
  if(bytes>MAX_FILE||Object.keys(out).length>=MAX_FILES||(size+=bytes)>MAX_TOTAL)throw Error("El proyecto supera los límites de tamaño (200 archivos, 300 KB por archivo, 2 MB en total)");
  out[p]=content;
 }
 for(const name of Object.keys(out)){const parts=name.split("/");for(let i=1;i<parts.length;i++)if(Object.hasOwn(out,parts.slice(0,i).join("/")))throw Error("Un archivo no puede ser también una carpeta");}
 return out;
}
function project(value){
 if(!value||typeof value!=="object")throw Error("Proyecto inválido");
 const fs=files(value.files);
 if(!Object.keys(fs).length)fs["README.md"]="# Nuevo proyecto\n";
 const paths=Object.keys(fs);
 const id=typeof value.id==="string"&&/^[a-zA-Z0-9_-]{1,100}$/.test(value.id)?value.id:randomId();
 const tabs=Array.isArray(value.tabs)?[...new Set(value.tabs.filter(t=>Object.hasOwn(fs,t)))]:[];
 const active=Object.hasOwn(fs,value.active)?value.active:paths[0];
 if(!tabs.includes(active))tabs.push(active);
 return {id,name:String(value.name||"Mi proyecto").slice(0,100),files:fs,active,tabs,lessonId:typeof value.lessonId==="string"?value.lessonId:null};
}
function randomId(){return Math.random().toString(36).slice(2)+Date.now().toString(36);}
function template(kind){
 if(kind==="web")return {"index.html":'<!doctype html>\n<html lang="es">\n<head><meta charset="utf-8"><link rel="stylesheet" href="estilos.css"></head>\n<body>\n  <h1>Mi primera página</h1>\n  <button id="saludo">Saludar</button>\n  <script src="script.js"><'+ '/script>\n</body>\n</html>',"estilos.css":"body { font-family: system-ui, sans-serif; padding: 24px; }\nh1 { color: #286e55; }\n","script.js":'document.querySelector("#saludo").addEventListener("click", () => {\n  console.log("¡Hola, mundo!");\n});\n'};
 if(kind==="js")return {"main.js":'const nombre = "LibreCoding";\nconsole.log("¡Hola, " + nombre + "!");\n'};
 if(kind==="sql")return {"main.sql":"CREATE TABLE tareas(id INTEGER PRIMARY KEY, titulo TEXT);\nINSERT INTO tareas VALUES (1, 'Practicar');\nSELECT * FROM tareas;\n"};
 if(kind==="ts")return {"main.ts":"function doble(n: number): number {return n*2;}\nconsole.log(doble(4));\n"};
 if(kind==="c")return {"main.c":"#include <stdio.h>\nint main(void){puts(\"Hola LibreCoding\");return 0;}\n"};
 if(kind==="cpp")return {"main.cpp":"#include <iostream>\nint main(){std::cout << \"Hola LibreCoding\\n\";}\n"};
 if(kind==="rust")return {"main.rs":"fn main(){println!(\"Hola LibreCoding\");}\n"};
 if(kind==="go")return {"main.go":"package main\nimport \"fmt\"\nfunc main(){fmt.Println(\"Hola LibreCoding\")}\n"};
 if(kind==="python")return {"main.py":'print("¡Hola, LibreCoding!")\n'};
 return {"README.md":"# Mi proyecto\n"};
}
function detect(p){
 const ext=p.active.split(".").pop().toLowerCase();
 if(ext==="py")return "python";
 if(ext==="sql")return "sql";
 if(ext==="ts"||ext==="tsx")return "typescript";
 if(ext==="mjs"||(ext==="js"&&/^\s*(?:import|export)\s/m.test(p.files[p.active])))return "modules";
 if(["c","cpp","cc","cxx","rs","go","java","rb","php","sh","swift","cs","kt","asm"].includes(ext))return "native";
 if(ext==="html"||ext==="htm"||ext==="css"||((ext==="js"||ext==="mjs")&&Object.keys(p.files).some(x=>/\.html?$/i.test(x))))return "web";
 if(ext==="js"||ext==="mjs")return "js";
 return "text";
}
const extByLang={html:"html",css:"css",js:"js",python:"py",scratch:"txt",lua:"lua",java:"java",c:"c",cpp:"cpp",csharp:"cs",sql:"sql",typescript:"ts",ruby:"rb",php:"php",go:"go",kotlin:"kt",swift:"swift",rust:"rs",terminal:"sh",assembly:"asm"};
function lessonProject(lesson){
 if(lesson.files)return project({name:lesson.title,lessonId:lesson.id,files:lesson.files});
 if(lesson.practice){
  const {html="",css="",js=""}=lesson.practice;
  const p=project({name:lesson.title,lessonId:lesson.id,files:{"index.html":html+"\n<link rel='stylesheet' href='estilos.css'>\n<script src='script.js'><"+"/script>","estilos.css":css,"script.js":js},active:lesson.lang==="css"?"estilos.css":lesson.lang==="js"?"script.js":"index.html"});
  return p;
 }
 const code=lesson.body.find(b=>b.t==="code");
 return project({name:lesson.title,lessonId:lesson.id,files:{["ejemplo."+(extByLang[lesson.lang]||"txt")]:code?.text||lesson.challenge}});
}
function crc32(data){let crc=0xffffffff;for(const b of data){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^0xffffffff)>>>0;}
function concat(parts){const total=parts.reduce((s,p)=>s+p.length,0);const out=new Uint8Array(total);let pos=0;for(const p of parts){out.set(p,pos);pos+=p.length;}return out;}
function header(size,fn){const a=new Uint8Array(size);const view=new DataView(a.buffer);fn((p,x)=>view.setUint16(p,x,true),(p,x)=>view.setUint32(p,x,true));return a;}
function zip(input){
 const fs=files(input),chunks=[],central=[];let offset=0;
 for(const [name,content] of Object.entries(fs)){
  const n=encoder.encode(name),b=encoder.encode(content),crc=crc32(b);
  const local=header(30,(w,d)=>{d(0,0x04034b50);w(4,20);w(6,0x800);w(12,33);d(14,crc);d(18,b.length);d(22,b.length);w(26,n.length);});
  const record=header(46,(w,d)=>{d(0,0x02014b50);w(4,20);w(6,20);w(8,0x800);w(14,33);d(16,crc);d(20,b.length);d(24,b.length);w(28,n.length);d(42,offset);});
  chunks.push(local,n,b);central.push(record,n);offset+=local.length+n.length+b.length;
 }
 const dir=concat(central),count=Object.keys(fs).length;
 const end=header(22,(w,d)=>{d(0,0x06054b50);w(8,count);w(10,count);d(12,dir.length);d(16,offset);});
 return concat([...chunks,dir,end]);
}
async function unzip(bytes){
 if(bytes.length>MAX_TOTAL+300000||bytes.length<22)throw Error("ZIP demasiado grande o incompleto");
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const w=i=>v.getUint16(i,true),d=i=>v.getUint32(i,true);
 let end=-1;
 for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(d(i)===0x06054b50&&i+22+w(i+20)===bytes.length){end=i;break;}
 if(end<0||w(end+4)||w(end+6)||w(end+8)!==w(end+10)||w(end+10)>MAX_FILES+40)throw Error("ZIP no compatible");
 let pos=d(end+16),total=0;const limit=pos+d(end+12),out=Object.create(null);
 if(limit!==end)throw Error("Directorio ZIP inválido");
 for(let i=0;i<w(end+10);i++){
  if(pos+46>limit||d(pos)!==0x02014b50)throw Error("Entrada ZIP inválida");
  const flags=w(pos+8),method=w(pos+10),crc=d(pos+16),size=d(pos+20),plain=d(pos+24),nameLen=w(pos+28),extra=w(pos+30),comment=w(pos+32),off=d(pos+42);
  if(pos+46+nameLen+extra+comment>limit||flags&1||![0,8].includes(method)||plain>MAX_FILE||(total+=plain)>MAX_TOTAL)throw Error("ZIP cifrado, grande o con compresión no compatible");
  const name=decoder.decode(bytes.subarray(pos+46,pos+46+nameLen));pos+=46+nameLen+extra+comment;
  if(name.endsWith("/")){path(name.slice(0,-1));continue;}
  const p=path(name);
  if(Object.hasOwn(out,p)||off+30>limit||d(off)!==0x04034b50)throw Error("Archivo ZIP inválido");
  const start=off+30+w(off+26)+w(off+28);
  if(start+size>limit)throw Error("Contenido ZIP fuera de rango");
  let data=bytes.subarray(start,start+size);
  if(method===8){
   if(typeof DecompressionStream==="undefined")throw Error("Tu navegador no admite ZIP comprimidos");
   const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
   const chunks=[];let read=0;
   while(true){const item=await reader.read();if(item.done)break;if((read+=item.value.length)>plain){await reader.cancel();throw Error("Tamaño descomprimido inválido");}chunks.push(item.value);}
   data=concat(chunks);
  }
  if(data.length!==plain||crc32(data)!==crc)throw Error("Archivo ZIP dañado");
  out[p]=decoder.decode(data);
 }
 return files(out);
}
function resolve(from,target){
 if(!target||/^[a-z][a-z\d+.-]*:|^\/|^#/i.test(target))return null;
 const parts=from.split("/").slice(0,-1);
 for(const piece of target.split(/[?#]/)[0].split("/")){
  if(piece==="."||!piece)continue;
  if(piece===".."){if(!parts.length)return null;parts.pop();}else parts.push(piece);
 }
 try{return path(parts.join("/"));}catch{return null;}
}
function previewSource(p,entry,token){
 const template=document.createElement("template");template.innerHTML=p.files[entry];
 const fragment=template.content;
 fragment.querySelectorAll("base,meta[http-equiv],iframe,object,embed").forEach(n=>n.remove());
 const policy=document.createElement("meta");policy.httpEquiv="Content-Security-Policy";
 policy.content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-src 'none'; object-src 'none'";
 const bridge=document.createElement("script");
 bridge.textContent="("+function(t){
  const send=(kind,args)=>{try{parent.postMessage({lcPreview:t,kind,text:args.map(a=>{try{return typeof a==="string"?a:JSON.stringify(a)??String(a)}catch{return String(a)}}).join(" ").slice(0,3000)},"*");}catch{}};
  for(const kind of ["log","info","warn","error","debug"]){const old=console[kind];console[kind]=(...a)=>{send(kind,a);old.apply(console,a)};}
  addEventListener("error",e=>send("error",[e.message]));addEventListener("unhandledrejection",e=>send("error",[String(e.reason)]));
  addEventListener("click",e=>{const a=e.target.closest?.("a[href]");if(a&&!a.getAttribute("href").startsWith("#"))e.preventDefault();},true);
  addEventListener("submit",e=>e.preventDefault(),true);
 } .toString()+")("+JSON.stringify(token)+")";
 for(const link of [...fragment.querySelectorAll("link[href]")]){
  const file=resolve(entry,link.getAttribute("href"));
  if(link.rel==="stylesheet"&&file&&Object.hasOwn(p.files,file)){
   const style=document.createElement("style");style.textContent=p.files[file].replace(/<\/style/gi,"<\\/style");link.replaceWith(style);
  }else link.remove();
 }
 for(const script of [...fragment.querySelectorAll("script[src]")]){
  const file=resolve(entry,script.getAttribute("src"));
  if(file&&Object.hasOwn(p.files,file)){
   script.removeAttribute("src");script.textContent=p.files[file].replace(/<\/script/gi,"<\\/script");
  }else script.remove();
 }
 return "<!doctype html><html lang=es><head>"+policy.outerHTML+bridge.outerHTML+"</head><body>"+template.innerHTML+"</body></html>";
}
// This frame has an opaque origin. Only the worker runs console programs;
// its CSP denies network access unless the user explicitly requests Pyodide.
function workerMain(){
 const post=globalThis.postMessage.bind(globalThis);
 const output=(kind,args)=>{try{post({kind,text:args.map(a=>{try{return typeof a==="string"?a:JSON.stringify(a)??String(a)}catch{return String(a)}}).join(" ").slice(0,4000)});}catch{}};
 let waiting=null, continuous=false, started=false;
 onmessage=async e=>{
  if(e.data?.type==="resume"){continuous=e.data.action==="continue";if(waiting){const fn=waiting;waiting=null;fn();}return;}
  if(started)return;started=true;
  const {mode,code,checks,stdin,files,entry,breakpoints}=e.data;
  const c=Object.create(null);
  for(const kind of ["log","info","warn","error","debug"])c[kind]=(...args)=>output(kind,args);
  c.assert=(condition,...args)=>{if(!condition)output("error",["Aserción fallida",...args]);};
  try{
   if(mode==="python"){
    importScripts("https://cdn.jsdelivr.net/pyodide/v0.27.7/full/pyodide.js");
    let i=0;
    const py=await loadPyodide({indexURL:"https://cdn.jsdelivr.net/pyodide/v0.27.7/full/",stdout:s=>output("log",[s]),stderr:s=>output("error",[s]),stdin:()=>stdin[i++]??null});
    py.FS.mkdir("/workspace");py.FS.chdir("/workspace");
    for(const [name,text] of Object.entries(files)){const dir=name.split("/").slice(0,-1).join("/");if(dir)py.FS.mkdirTree(dir);py.FS.writeFile(name,text);}
    await py.runPythonAsync("import sys\nsys.path.insert(0, '/workspace')");
    await py.runPythonAsync(code);
    post({kind:"done",passed:null});
   }else if(mode==="sql"){
    importScripts("https://cdn.jsdelivr.net/npm/sql.js@1.13.0/dist/sql-wasm.js");
    const SQL=await initSqlJs({locateFile: f=>"https://cdn.jsdelivr.net/npm/sql.js@1.13.0/dist/"+f});
    const db=new SQL.Database();
    try{const results=db.exec(code);for(const table of results){output("log",[table.columns.join(" | ")]);for(const row of table.values.slice(0,150))output("log",[row.map(v=>v===null?"NULL":String(v)).join(" | ")]);if(table.values.length>150)output("warn",["… "+(table.values.length-150)+" filas omitidas"]);}if(!results.length)output("ok",["SQL ejecutado; base de datos temporal en memoria."]);}finally{db.close();}
    post({kind:"done",passed:null});
   }else{
    let source=code.replace(/^#![^\n]*/,m=>"//"+m.slice(2));
    if(mode==="typescript"||mode==="modules"){
     importScripts("https://cdn.jsdelivr.net/npm/esbuild-wasm@0.25.5/lib/browser.min.js");
     await esbuild.initialize({wasmURL:"https://cdn.jsdelivr.net/npm/esbuild-wasm@0.25.5/esbuild.wasm",worker:false});
     function find(from,name){
      if(!name.startsWith(".")&&from)return null;
      const parts=from?from.split("/").slice(0,-1):[];
      for(const x of name.split("/")){if(!x||x===".")continue;if(x===".."){if(!parts.length)return null;parts.pop();}else parts.push(x);}
      const base=parts.join("/");
      return [base,base+".js",base+".mjs",base+".ts",base+"/index.js",base+"/index.ts"].find(p=>Object.hasOwn(files,p))||null;
     }
     const build=await esbuild.build({entryPoints:[entry],bundle:true,write:false,format:"iife",platform:"browser",target:"es2020",plugins:[{name:"librecoding-files",setup(build){
      build.onResolve({filter:/.*/},args=>{const p=find(args.kind==="entry-point"?"":args.importer,args.path);return p?{path:p,namespace:"lc-project"}:{errors:[{text:"Solo se permiten módulos locales: "+args.path}]};});
      build.onLoad({filter:/.*/,namespace:"lc-project"},args=>({contents:files[args.path],loader:args.path.endsWith(".tsx")?"tsx":args.path.endsWith(".ts")?"ts":args.path.endsWith(".json")?"json":"js"}));
     }}]});
     source=build.outputFiles[0].text;
     if(mode==="typescript")output("info",["TypeScript transpilado; no se comprueban todos los tipos del proyecto."]);
    }
    const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
    let passed=0;
    const check=async (label,actual,expected)=>{
     try{const val=await actual();if(JSON.stringify(val)===JSON.stringify(expected)){passed++;output("ok",["✓ "+label]);}else output("error",["✗ "+label+" · esperado:",expected,"· obtenido:",val]);}catch(err){output("error",["✗ "+label+": "+err.message]);}
    };
    const suffix=(checks||[]).map(c=>"\nawait __lcCheck("+JSON.stringify(c.label)+", async()=>("+c.expr+"), "+JSON.stringify(c.expected)+");").join("");
    if(mode==="debug"){
     importScripts("https://cdn.jsdelivr.net/npm/acorn@8.14.1/dist/acorn.js");
     const ast=acorn.parse(source,{ecmaVersion:"latest",sourceType:"script",allowAwaitOutsideFunction:true,locations:true});
     const names=new Set();
     function collect(pattern){if(!pattern)return;if(pattern.type==="Identifier")names.add(pattern.name);else if(pattern.type==="ArrayPattern")pattern.elements.forEach(collect);else if(pattern.type==="ObjectPattern")pattern.properties.forEach(p=>collect(p.type==="RestElement"?p.argument:p.value));else if(pattern.type==="AssignmentPattern")collect(pattern.left);else if(pattern.type==="RestElement")collect(pattern.argument);}
     for(const n of ast.body){if(n.type==="VariableDeclaration")n.declarations.forEach(v=>collect(v.id));if(n.type==="FunctionDeclaration"||n.type==="ClassDeclaration")collect(n.id);}
     const watched=[...names].slice(0,40),snap="["+watched.map(n=>"["+JSON.stringify(n)+",()=>"+n+"]").join(",")+"]";
     const pauseName="__lcPause_"+Math.random().toString(36).slice(2);
     let instrumented="",pos=0;
     for(const n of ast.body){if(n.directive)continue;instrumented+=source.slice(pos,n.start)+"\nawait "+pauseName+"("+n.loc.start.line+","+snap+");\n";pos=n.start;}
     instrumented+=source.slice(pos)+"\n;await "+pauseName+"(0,"+snap+");";
     const breaks=new Set(breakpoints||[]);
     const pause=async(line,readers)=>{
      if(line!==0&&continuous&&!breaks.has(line))return;
      const vars=Object.create(null);
      for(const [name,get] of readers){try{const v=get();vars[name]=typeof v==="undefined"?"undefined":typeof v==="function"?"[función]":JSON.stringify(v)?.slice(0,300)??String(v);}catch{vars[name]="[aún no disponible]";}}
      post({kind:"pause",line,vars});await new Promise(resolve=>waiting=resolve);
     };
     await new AsyncFunction("console",pauseName,instrumented)(c,pause);
    }else await new AsyncFunction("console","__lcCheck",source+"\n"+suffix)(c,check);
    post({kind:"done",passed:checks?.length?passed===checks.length:null});
   }
  }catch(e){output("error",[e?.stack||e?.message||String(e)]);post({kind:"done",passed:false,error:true});}
 };
}
function frameBridge(workerSource,token){
 let worker=null;
 addEventListener("message",e=>{
  if(e.source!==parent||e.data?.token!==token)return;
  if(e.data?.type==="resume"&&worker){worker.postMessage({type:"resume",action:e.data.action});return;}
  if(e.data?.type!=="run"||worker)return;
  try{
   const url=URL.createObjectURL(new Blob([workerSource],{type:"text/javascript"}));
   worker=new Worker(url);URL.revokeObjectURL(url);
   worker.onmessage=ev=>parent.postMessage({lcRun:token,...ev.data},"*");
   worker.onerror=ev=>parent.postMessage({lcRun:token,kind:"error",text:ev.message||"Falló el worker",fatal:true},"*");
   worker.postMessage(e.data.payload);
  }catch(err){parent.postMessage({lcRun:token,kind:"error",text:err.message,fatal:true},"*");}
 });
 parent.postMessage({lcRun:token,kind:"ready"},"*");
}
function runnerSource(mode,token){
 const cdn=["python","sql","typescript","modules","debug"].includes(mode)?" https://cdn.jsdelivr.net":"";
 const csp="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:"+cdn+"; worker-src blob:; connect-src "+(cdn.trim()||"'none'")+"; base-uri 'none'; object-src 'none'; form-action 'none'";
 const js="("+frameBridge.toString()+")("+JSON.stringify("("+workerMain.toString()+")()")+","+JSON.stringify(token)+")";
 return '<!doctype html><meta http-equiv="Content-Security-Policy" content="'+csp+'"><script>'+js.replace(/<\/script/gi,"<\\/script")+'<'+ '/script>';
}
root.LCIDE={path,files,project,template,detect,lessonProject,zip,unzip,resolve,previewSource,runnerSource,randomId,MAX_TOTAL,MAX_FILE};
})(typeof window==="undefined"?globalThis:window);
