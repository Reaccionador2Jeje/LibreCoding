/* LibreCoding workbench UI. All learner code stays out of the application origin. */
(function(){
"use strict";
const LC=window.LC, C=window.LCIDE, $=id=>document.getElementById(id);
const root=$("main"), editor=$("code-editor"), preview=$("web-preview"), consoleEl=$("console");
const key="lc.ide.projects.v1", params=new URLSearchParams(location.search);
if(params.has("snippet")){location.replace("playground.html"+location.search+location.hash);return;}
let saved=LC.store.get(key,null), projects=[], current=null, running=null, previewToken=null, previewCount=0, saveTimer=null, runtimeAllowed=new Set(), indentation=true;
function log(text,kind="log"){
 const line=document.createElement("div");line.className=kind;line.textContent=String(text).slice(0,5000);
 consoleEl.appendChild(line);while(consoleEl.childElementCount>300)consoleEl.firstElementChild.remove();consoleEl.scrollTop=consoleEl.scrollHeight;
}
function error(e){ log(e?.message||e,"error"); $("run-status").textContent="Error"; }
function notice(msg){$("run-status").textContent=msg;}
function safe(fn){return async (...args)=>{try{await fn(...args);}catch(e){error(e);}};}
function bind(id,fn){$(id).addEventListener("click",safe(fn));}
function save(){
 clearTimeout(saveTimer);saveTimer=null;
 const ok=LC.store.set(key,{projects,active:current?.id});
 $("save-status").textContent=ok?"Guardado en este dispositivo":"No se pudo guardar · exporta una copia";
 return ok;
}
function queueSave(){ $("save-status").textContent="Guardando…"; clearTimeout(saveTimer);saveTimer=setTimeout(save,250); }
function makeProject(name,fs){return C.project({name,files:fs});}
function setProject(p){stop();clearPreview();current=p;render();save();}
try{
 if(saved&&Array.isArray(saved.projects))projects=saved.projects.slice(0,50).map(C.project);
}catch(e){projects=[];log("No se pudieron cargar proyectos guardados: "+e.message,"error");}
if(!projects.length){
 const legacy=LC.store.get("lc.playground",null);
 let fs=C.template("web");
 if(legacy&&typeof legacy.html==="string")fs={"index.html":legacy.html+"\n<link rel='stylesheet' href='estilos.css'>\n<script src='script.js'><"+"/script>","estilos.css":String(legacy.css||""),"script.js":String(legacy.js||"")};
 try{projects.push(makeProject("Mi proyecto",fs));}catch{projects.push(makeProject("Mi proyecto",C.template("web")));}
}
current=projects.find(p=>p.id===saved?.active)||projects[0];
const requested=LC.data.getLesson(params.get("lesson"));
if(requested){
 let p=projects.find(p=>p.lessonId===requested.id);
 if(!p&&projects.length<50){p=C.lessonProject(requested);projects.push(p);}
 if(p)current=p;else log("Hay demasiados proyectos. Elimina uno o exporta una copia.","error");
}
function updateSelect(){
 const el=$("project-select");el.replaceChildren();
 for(const p of projects){const o=document.createElement("option");o.value=p.id;o.textContent=p.name;el.appendChild(o);}el.value=current.id;
}
function node(tag,text,cls){
 const n=document.createElement(tag);n.textContent=text||"";if(cls)n.className=cls;return n;
}
function activeFile(path){
 if(running?.mode==="debug")stop();
 if(!Object.hasOwn(current.files,path))return;
 current.active=path;if(!current.tabs.includes(path))current.tabs.push(path);render();queueSave();editor.focus();
}
function renderTree(){
 const host=$("file-tree");host.replaceChildren();
 let folders=new Set();
 for(const path of Object.keys(current.files).sort()){
  const parts=path.split("/");
  for(let i=0;i<parts.length-1;i++){
   const folder=parts.slice(0,i+1).join("/");
   if(!folders.has(folder)){folders.add(folder);let row=node("div","▾ "+parts[i],"ide-folder-label");row.style.paddingLeft=(9+i*14)+"px";host.appendChild(row);}
  }
  const btn=node("button",parts.at(-1),"ide-file");btn.type="button";btn.style.paddingLeft=(12+(parts.length-1)*14)+"px";btn.title=path;
  if(current.active===path)btn.setAttribute("aria-current","true");
  btn.addEventListener("click",()=>activeFile(path));host.appendChild(btn);
 }
}
function renderTabs(){
 const host=$("file-tabs");host.replaceChildren();
 for(const path of current.tabs){
  const wrap=node("div","","ide-tab-wrap"+(path===current.active?" active":""));
  const btn=node("button",path.split("/").at(-1),"ide-tab");btn.setAttribute("role","tab");btn.setAttribute("aria-selected",String(path===current.active));btn.title=path;btn.onclick=()=>activeFile(path);
  const close=node("button","×","ide-close-tab");close.setAttribute("aria-label","Cerrar "+path);
  close.onclick=()=>{
   current.tabs=current.tabs.filter(t=>t!==path);
   if(current.active===path){current.active=current.tabs.at(-1)||Object.keys(current.files).find(p=>p!==path)||path;if(!current.tabs.includes(current.active))current.tabs.push(current.active);}
   render();queueSave();
  };
  wrap.append(btn,close);host.appendChild(wrap);
 }
}
const keywords=/\b(?:const|let|var|function|return|if|else|for|while|class|new|async|await|import|export|from|try|catch|throw|true|false|null|undefined|def|print|elif|pass|None|True|False|in|range|with|as|fn|mut|pub|struct|enum|impl|int|float|double|void|bool|string|public|private|static|select|where|join|SELECT|FROM|WHERE|JOIN|GROUP|ORDER|INSERT|UPDATE|DELETE)\b/g;
const tokenRegex=/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\/\/[^\n]*|\/\*[\s\S]*?\*\/|#[^\n]*|\b\d+(?:\.\d+)?\b|\b[a-zA-Z_][\w]*\b)/g;
function colorCode(){
 const text=editor.value, h=$("highlight"), nums=$("line-numbers");
 if(text.length>120000){h.textContent=text+"\n";}
 else{
  const frag=document.createDocumentFragment();let start=0;
  for(const match of text.matchAll(tokenRegex)){
   const t=match[0],i=match.index;if(i>start)frag.append(document.createTextNode(text.slice(start,i)));
   const type=t.startsWith("//")||t.startsWith("/*")||t.startsWith("#")?"com":t[0]==="'"||t[0]==='"'?"str":/^\d/.test(t)?"num":(t.match(keywords)?"kw":"");
   frag.append(type?node("span",t,type):document.createTextNode(t));start=i+t.length;
  }
  frag.append(document.createTextNode(text.slice(start)+"\n"));h.replaceChildren(frag);
 }
 const count=text.split("\n").length;
 nums.textContent=Array.from({length:count},(_,i)=>i+1).join("\n")+"\n";
 syncScroll();position();
}
function syncScroll(){$("highlight").scrollTop=editor.scrollTop;$("highlight").scrollLeft=editor.scrollLeft;$("line-numbers").scrollTop=editor.scrollTop;}
function position(){const before=editor.value.slice(0,editor.selectionStart);$("cursor-status").textContent="Ln "+before.split("\n").length+", Col "+(before.length-before.lastIndexOf("\n"));}
function renderLesson(){
 const lesson=LC.data.getLesson(current.lessonId);$("lesson-panel").hidden=!lesson;$("test-code").hidden=!lesson?.checks?.length;
 if(lesson){
  $("lesson-title").textContent=lesson.title;$("lesson-challenge").textContent=lesson.challenge;
  $("lesson-hint-box").hidden=!lesson.hint;$("lesson-hint").textContent=lesson.hint||"";
  $("lesson-back").href="aprender.html?lesson="+encodeURIComponent(lesson.id);
  if(LC.progress.isDone(lesson.id))$("lesson-title").textContent+=" ✓";
 }
}
function render(){
 updateSelect();renderTree();renderTabs();renderLesson();
 $("active-path").textContent=current.active;
 editor.value=current.files[current.active];editor.scrollTop=0;editor.scrollLeft=0;
 $("file-status").textContent=current.active.split(".").at(-1).toUpperCase()+" · UTF-8";
 colorCode();$("run-mode").value="auto";
}
function addProject(name,fs){
 if(projects.length>=50)throw Error("Máximo de 50 proyectos. Exporta y elimina uno antes de crear otro.");
 const p=makeProject(name,fs);projects.push(p);setProject(p);
}
function changedFiles(next){current.files=C.files(next);queueSave();}
function promptPath(label,value){const v=prompt(label,value);return v===null?null:C.path(v);}
function renameFile(){
 const from=current.active,to=promptPath("Nueva ruta del archivo",from);if(to===null||to===from)return;
 if(Object.hasOwn(current.files,to))throw Error("Ya existe ese archivo");
 const next={...current.files,[to]:current.files[from]};delete next[from];changedFiles(next);
 current.tabs=current.tabs.map(t=>t===from?to:t);current.active=to;render();save();
}
function download(name,bytes,type){
 const url=URL.createObjectURL(new Blob([bytes],{type}));const a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function filename(){return current.name.replace(/[^\p{L}\p{N}_-]+/gu,"-").slice(0,80)||"proyecto";}
function clearPreview(){previewToken=null;previewCount=0;preview.hidden=true;preview.removeAttribute("srcdoc");$("preview-empty").hidden=false;}
function stop(){
 if(running){const old=running;running=null;clearTimeout(old.timer);if(old.frame)old.frame.remove();if(old.controller){old.controller.abort();if(old.cancel)old.cancel();}}
 $("debug-next").disabled=true;$("debug-continue").disabled=true;$("debug-code").disabled=false;editor.readOnly=false;
 $("stop-code").disabled=true;$("run-code").disabled=false;
 if(!$("test-code").hidden)$("test-code").disabled=false;
}
function finish(msg){if(running?.mode==="debug")$("debug-location").textContent=msg;stop();notice(msg);}
function runWorker(mode,entry,checks){
 const token=C.randomId(),frame=document.createElement("iframe");
 frame.hidden=true;frame.setAttribute("sandbox","allow-scripts");frame.setAttribute("referrerpolicy","no-referrer");frame.title="Ejecutor aislado";
 const payload={mode,entry,code:current.files[entry],checks:checks||[],stdin:$("stdin").value.split("\n"),files:["python","typescript","modules"].includes(mode)?current.files:undefined,breakpoints:$("debug-breakpoints").value.split(",").map(x=>parseInt(x.trim(),10)).filter(n=>Number.isInteger(n)&&n>0)};
 if(mode==="debug"){editor.readOnly=true;$("debug-panel").hidden=false;$("debug-location").textContent="Cargando analizador…";$("debug-vars").textContent="";}
 else $("debug-panel").hidden=true;
 const timer=setTimeout(()=>{log("Tiempo de ejecución agotado. Se detuvo el programa.","error");finish("Tiempo agotado");},mode==="js"?5000:90000);
 running={token,frame,payload,timer,lessonId:current.lessonId,checks:!!checks?.length,count:0,mode,entry};
 $("stop-code").disabled=false;$("run-code").disabled=true;$("test-code").disabled=true;$("debug-code").disabled=true;
 frame.srcdoc=C.runnerSource(mode,token);document.body.appendChild(frame);
}
function webEntry(){
 if(/\.html?$/i.test(current.active))return current.active;
 const names=Object.keys(current.files).filter(p=>/\.html?$/i.test(p));return names.includes("index.html")?"index.html":names[0];
}
function setPanel(show,kind){
 root.classList.toggle("no-"+kind,!show);$("toggle-"+kind).setAttribute("aria-pressed",String(show));
}
const nativeLang={c:"c",cpp:"cpp",cc:"cpp",cxx:"cpp",rs:"rust",go:"go",java:"java",rb:"ruby",php:"php",sh:"bash",swift:"swift",cs:"csharp",kt:"kotlin",asm:"assembly"};
async function runNative(){
 if(!["localhost","127.0.0.1"].includes(location.hostname)){notice("Compilador local requerido");log("Inicia python tools/runner/server.py en tu equipo con Docker y abre http://127.0.0.1:8766/editor.html. Exporta/importa tu ZIP para mover proyectos entre orígenes.");return;}
 const ext=current.active.split(".").pop().toLowerCase(),language=nativeLang[ext];
 if(!language)throw Error("Abre un archivo fuente compatible con el compilador local.");
 const project=current, entry=current.active, source={...current.files}, job=C.randomId(), controller=new AbortController();
 running={mode:"native",controller,count:0};const local=running;
 $("stop-code").disabled=false;$("run-code").disabled=true;$("debug-code").disabled=true;$("test-code").disabled=true;
 notice("Conectando al compilador local…");
 try{
  const response=await fetch("api/ide/runtime",{cache:"no-store",signal:controller.signal,credentials:"same-origin"});
  if(!response.ok)throw Error("Inicia el servidor local con python tools/runner/server.py");
  const config=await response.json();if(running!==local)return;
  if(!config.languages?.[language]||typeof config.token!=="string")throw Error("Compilador local incompatible");
  if(!confirm("¿Ejecutar "+entry+" en Docker con la imagen "+config.languages[language].image+"? Solo se comparte este proyecto con el servidor local.")){finish("Ejecución cancelada");return;}
  const headers={"Content-Type":"application/json","X-LC-Runner-Token":config.token};
  local.cancel=()=>fetch("api/ide/cancel",{method:"POST",headers,body:JSON.stringify({job}),keepalive:true}).catch(()=>{});
  local.timer=setTimeout(()=>{if(running===local){log("Tiempo de espera del compilador agotado","error");finish("Tiempo agotado");}},(config.timeout+15)*1000);
  notice("Compilando en Docker…");
  const res=await fetch("api/ide/run",{method:"POST",headers,body:JSON.stringify({job,language,entry,files:source,stdin:$("stdin").value}),signal:controller.signal});
  const result=await res.json();if(!res.ok)throw Error(result.error||"Error de compilación");
  if(running!==local)return;
  local.cancel=null;log(result.output||"(sin salida)",result.exitCode===0?"log":"error");
  log("Estado: "+result.status+" · código "+result.exitCode);
  finish(result.status==="completed"&&result.exitCode===0?"Ejecución terminada":result.status);
 }catch(err){if(running===local){finish("Error de compilación");if(err.name!=="AbortError")log(err.message,"error");}}
}
function execute(test=false,debug=false){
 stop();consoleEl.replaceChildren();const lesson=LC.data.getLesson(current.lessonId);
 let mode=$("run-mode").value;if(mode==="auto")mode=C.detect(current);
 if(debug)mode="debug";
 if(test){
  if(!lesson?.checks?.length)throw Error("No hay comprobaciones automáticas para esta lección");
  mode="js";
 }
 if(mode==="text"){notice("Solo edición");log("Este lenguaje requiere un compilador o intérprete externo. Exporta tu proyecto para ejecutarlo.");return;}
 if(mode==="web"){
  const file=webEntry();if(!file)throw Error("Crea un archivo HTML antes de ejecutar la vista web.");
  clearPreview();setPanel(true,"preview");previewToken=C.randomId();preview.srcdoc=C.previewSource(current,file,previewToken);preview.hidden=false;$("preview-empty").hidden=true;
  $("stop-code").disabled=false;notice("Vista web: "+file);log("Vista web aislada · "+file,"ok");return;
 }
 clearPreview();
 if(mode==="native"){return runNative();}
 if(["python","sql","typescript","modules","debug"].includes(mode)&&!runtimeAllowed.has(mode)){
  const names={python:"Pyodide",sql:"SQLite (sql.js)",typescript:"transpilador esbuild",modules:"empaquetador esbuild",debug:"analizador Acorn"};
  if(!confirm("Este entorno necesita descargar "+names[mode]+" desde cdn.jsdelivr.net. El código se ejecuta en un worker aislado con acceso al CDN. ¿Continuar?")){notice("Ejecución cancelada");return;}
  runtimeAllowed.add(mode);
 }
 const suffix=mode==="python"?/\.py$/i:mode==="sql"?/\.sql$/i:mode==="typescript"?/\.tsx?$/i:/\.(?:js|mjs)$/i;
 const entry=suffix.test(current.active)?current.active:Object.keys(current.files).find(p=>suffix.test(p));
 if(!entry)throw Error("No hay archivo compatible para ejecutar.");
 if((mode==="js"||mode==="debug")&&/^\s*(?:import|export)\s/m.test(current.files[entry]))throw Error("Para import/export usa el entorno de módulos; el depurador funciona con JS de consola sin módulos.");
 notice(["python","sql","typescript","modules","debug"].includes(mode)?"Cargando entorno…":"Ejecutando "+entry+"…");log("> "+entry);
 runWorker(mode,entry,test?lesson.checks:null);
}
addEventListener("message",e=>{
 if(e.source===preview.contentWindow&&previewToken&&e.data?.lcPreview===previewToken){
  if(++previewCount>300){clearPreview();log("Salida de vista previa limitada.","error");notice("Límite alcanzado");$("stop-code").disabled=true;return;}
  log(e.data.text,e.data.kind==="error"?"error":"log");return;
 }
 const r=running;if(!r||!r.frame||e.source!==r.frame.contentWindow||e.data?.lcRun!==r.token)return;
 const d=e.data;
 if(d.kind==="ready"){r.frame.contentWindow.postMessage({type:"run",token:r.token,payload:r.payload},"*");return;}
 if(d.kind==="pause"&&r.mode==="debug"){
  clearTimeout(r.timer);r.paused=true;$("debug-next").disabled=false;$("debug-continue").disabled=false;
  $("debug-location").textContent=d.line?"Antes de la línea "+d.line:"Estado final";
  $("debug-vars").textContent=Object.entries(d.vars||{}).map(([k,v])=>k+" = "+v).join("\n")||"No hay variables declaradas";
  if(d.line&&current.active===r.entry){const lines=editor.value.split("\n");let start=lines.slice(0,d.line-1).join("\n").length+(d.line>1?1:0);editor.focus();editor.setSelectionRange(start,start+(lines[d.line-1]||"").length);editor.scrollTop=Math.max(0,(d.line-4)*22);syncScroll();}
  notice("Depurador en pausa");return;
 }
 if(d.kind==="done"){
  if(r.checks&&d.passed===true){const l=LC.data.getLesson(r.lessonId);if(l&&!LC.progress.isDone(l.id)){LC.progress.toggle(l.id);LC.syncStats();}renderLesson();log("Todas las pruebas pasaron. Lección completada.","ok");finish("Pruebas superadas");}
  else if(r.checks){log("Revisa el resultado y vuelve a intentar.","error");finish("Pruebas pendientes");}
  else finish(d.error?"Error de ejecución":"Ejecución terminada");return;
 }
 if(++r.count>300){log("Salida limitada; se detuvo la ejecución.","error");finish("Límite alcanzado");return;}
 log(d.text,d.kind==="error"?"error":d.kind==="ok"?"ok":"log");
 if(d.fatal)finish("Error de ejecución");
});
editor.addEventListener("input",()=>{
 const old=current.files[current.active];
 try{changedFiles({...current.files,[current.active]:editor.value});colorCode();}catch(e){editor.value=old;colorCode();error(e);}
});
editor.addEventListener("scroll",syncScroll);editor.addEventListener("click",position);editor.addEventListener("keyup",position);editor.addEventListener("select",position);
editor.addEventListener("keydown",e=>{
 if(e.key==="Escape"){indentation=false;notice("Tab mueve el foco hasta la próxima edición");return;}
 if(e.key==="Tab"&&editor.readOnly)return;
 if(e.key==="Tab"&&indentation){e.preventDefault();const start=editor.selectionStart,end=editor.selectionEnd;editor.setRangeText("  ",start,end,"end");editor.dispatchEvent(new Event("input"));}
 else if(e.key==="Enter"&&indentation&&!editor.readOnly){const p=editor.selectionStart,before=editor.value.slice(0,p),line=before.split("\n").at(-1),space=line.match(/^\s*/)[0];if(space||/[{:][ \t]*$/.test(line)){e.preventDefault();editor.setRangeText("\n"+space+(/[{:][ \t]*$/.test(line)?"  ":""),p,editor.selectionEnd,"end");editor.dispatchEvent(new Event("input"));}}
 else if(e.key!=="Tab")indentation=true;
});
function find(){
 const q=$("find-text").value;if(!q)return;const value=editor.value;
 let pos=value.indexOf(q,editor.selectionEnd);if(pos<0)pos=value.indexOf(q);
 if(pos<0){notice("Sin coincidencias");return;}
 editor.focus();editor.setSelectionRange(pos,pos+q.length);position();notice("Coincidencia encontrada");
}
function openFind(){ $("find-bar").hidden=false;$("find-text").focus(); }
bind("find-toggle",openFind);bind("find-next",find);bind("find-close",()=>{$("find-bar").hidden=true;editor.focus();});
$("find-text").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();find();}});
bind("replace-all",()=>{
 const q=$("find-text").value;if(!q)return;const text=editor.value,parts=text.split(q);
 if(parts.length===1){notice("Sin coincidencias");return;}if(!confirm("¿Reemplazar "+(parts.length-1)+" coincidencias en este archivo?"))return;
 editor.value=parts.join($("replace-text").value);editor.dispatchEvent(new Event("input"));notice("Reemplazo terminado");
});
bind("new-project",()=>{
 const name=prompt("Nombre del nuevo proyecto","Mi proyecto");if(name===null||!name.trim())return;
 const kind=prompt("Plantilla: web, js, python, sql, ts, c, cpp, rust, go o vacío","web");if(kind===null)return;
 const mode=kind.trim().toLowerCase();if(!["web","js","python","sql","ts","c","cpp","rust","go","vacío","vacio",""].includes(mode))throw Error("Elige una plantilla de la lista.");
 addProject(name.trim(),C.template(mode));
});
$("project-select").addEventListener("change",()=>{const p=projects.find(p=>p.id===$("project-select").value);if(p)setProject(p);});
bind("rename-project",()=>{const n=prompt("Nombre del proyecto",current.name);if(n?.trim()){current.name=n.trim().slice(0,100);render();save();}});
bind("delete-project",()=>{
 if(!confirm("¿Eliminar el proyecto "+current.name+" de este dispositivo? Exporta primero si necesitas conservarlo."))return;
 projects=projects.filter(p=>p!==current);if(!projects.length)projects.push(makeProject("Mi proyecto",C.template("web")));setProject(projects[0]);
});
bind("new-file",()=>{
 const name=promptPath("Ruta del nuevo archivo (puedes incluir carpetas)","src/main.js");if(!name)return;if(Object.hasOwn(current.files,name))throw Error("Ya existe ese archivo");
 changedFiles({...current.files,[name]:""});activeFile(name);save();
});
bind("rename-file",renameFile);
bind("delete-file",()=>{
 const path=current.active;if(!confirm("¿Eliminar "+path+"?"))return;
 const next={...current.files};delete next[path];if(!Object.keys(next).length)next["README.md"]="# Proyecto\n";
 changedFiles(next);current.tabs=current.tabs.filter(t=>t!==path);current.active=current.tabs[0]||Object.keys(next)[0];if(!current.tabs.includes(current.active))current.tabs.push(current.active);render();save();
});
bind("export-project",()=>{download(filename()+".zip",C.zip(current.files),"application/zip");notice("ZIP preparado");});
bind("backup-project",()=>{download(filename()+".json",JSON.stringify({version:1,project:current},null,2),"application/json");notice("Copia preparada");});
bind("import-project",()=>$("import-file").click());
$("import-file").addEventListener("change",safe(async()=>{
 const f=$("import-file").files[0];$("import-file").value="";if(!f)return;
 if(f.size>C.MAX_TOTAL+300000)throw Error("Archivo de proyecto demasiado grande.");
 if(f.name.toLowerCase().endsWith(".zip")){addProject(f.name.slice(0,-4),await C.unzip(new Uint8Array(await f.arrayBuffer())));}
 else{
  const data=JSON.parse(await f.text());if(data.version!==1||!data.project)throw Error("Copia JSON no compatible");
  if(projects.length>=50)throw Error("Máximo de 50 proyectos");
  const p=C.project({...data.project,id:C.randomId()});projects.push(p);setProject(p);
 }
 notice("Proyecto importado. No se ejecutó ningún archivo.");
}));
bind("open-file",()=>$("source-files").click());
$("source-files").addEventListener("change",safe(async()=>{
 const selected=Array.from($("source-files").files);$("source-files").value="";if(!selected.length)return;const target=current,next={...target.files};
 for(const f of selected){if(f.size>C.MAX_FILE)throw Error("Archivo demasiado grande: "+f.name);const name=C.path(f.name);if(Object.hasOwn(next,name)&&!confirm("¿Reemplazar "+name+"?"))continue;next[name]=new TextDecoder("utf-8",{fatal:true}).decode(await f.arrayBuffer());}
 if(target!==current)throw Error("El proyecto cambió durante la importación.");
 changedFiles(next);render();save();
}));
bind("run-code",()=>execute(false));bind("test-code",()=>execute(true));bind("debug-code",()=>execute(false,true));
function resumeDebug(action){const r=running;if(!r?.paused||r.mode!=="debug")return;r.paused=false;$("debug-next").disabled=true;$("debug-continue").disabled=true;notice("Depurando…");r.timer=setTimeout(()=>{log("Tiempo máximo entre pausas superado.","error");finish("Tiempo agotado");},5000);r.frame.contentWindow.postMessage({type:"resume",token:r.token,action},"*");}
bind("debug-next",()=>resumeDebug("step"));bind("debug-continue",()=>resumeDebug("continue"));
bind("stop-code",()=>{stop();clearPreview();notice("Detenido");log("Ejecución detenida.");});
bind("clear-console",()=>consoleEl.replaceChildren());
bind("toggle-preview",()=>setPanel(root.classList.contains("no-preview"),"preview"));
bind("toggle-explorer",()=>setPanel(root.classList.contains("no-explorer"),"explorer"));
bind("focus-mode",()=>{const enabled=root.classList.toggle("focus");$("focus-mode").setAttribute("aria-pressed",String(enabled));});
$("preview-device").addEventListener("change",()=>$("preview-stage").dataset.device=$("preview-device").value);
$("terminal-form").addEventListener("submit",safe(e=>{
 e.preventDefault();const input=$("terminal-input"),cmd=input.value.trim();input.value="";if(!cmd)return;
 log("lc> "+cmd);const [name,...args]=cmd.split(/\s+/),arg=args.join(" ");
 if(name==="help")log("help · ls · pwd · cat <archivo> · open <archivo> · run · check · clear\nConsola del proyecto: no ejecuta comandos del sistema.");
 else if(name==="ls")log(Object.keys(current.files).sort().join("\n"));
 else if(name==="pwd")log("/"+current.name);
 else if(name==="cat"){if(!Object.hasOwn(current.files,arg))throw Error("Archivo no encontrado");log(current.files[arg]);}
 else if(name==="open"){if(!Object.hasOwn(current.files,arg))throw Error("Archivo no encontrado");activeFile(arg);}
 else if(name==="clear")consoleEl.replaceChildren();
 else if(name==="run")execute(false);
 else if(name==="check")execute(true);
 else log("Comando desconocido. Escribe help.","error");
}));
function splitter(id,prop,right){
 const el=$(id);el.addEventListener("pointerdown",e=>{if(e.button!==0)return;el.setPointerCapture(e.pointerId);e.preventDefault();});
 el.addEventListener("pointermove",e=>{if(!el.hasPointerCapture(e.pointerId))return;const bounds=root.getBoundingClientRect();const value=right?bounds.right-e.clientX:e.clientX-bounds.left;root.style.setProperty(prop,Math.max(170,Math.min(bounds.width*.5,value))+"px");});
 el.addEventListener("keydown",e=>{if(!["ArrowLeft","ArrowRight"].includes(e.key))return;e.preventDefault();const pane=$(right?"preview-pane":"explorer");const diff=e.key==="ArrowRight"?20:-20;root.style.setProperty(prop,Math.max(170,Math.min(root.clientWidth*.5,pane.clientWidth+(right?-diff:diff)))+"px");});
}
splitter("left-split","--files-width",false);splitter("right-split","--preview-width",true);
document.addEventListener("keydown",e=>{
 if((e.ctrlKey||e.metaKey)&&e.key==="Enter"){e.preventDefault();safe(()=>execute(false))();}
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="s"){e.preventDefault();save();notice("Guardado");}
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="f"&&root.contains(document.activeElement)){e.preventDefault();openFind();}
 if(e.key==="Escape"&&root.classList.contains("focus")&&document.activeElement!==editor){root.classList.remove("focus");$("focus-mode").setAttribute("aria-pressed","false");}
});
window.addEventListener("pagehide",()=>{if(saveTimer)save();stop();});
window.LCIDEUI={
 getActive:()=>({path:current.active,code:current.files[current.active]}),
 getProjectWords:()=>[...new Set(Object.values(current.files).join(" ").match(/[a-zA-Z_$][\w$]{2,}/g)||[])].slice(0,1500),
 addGenerated:(files,active)=>{if(Object.keys(files).some(p=>Object.hasOwn(current.files,p))&&!confirm("¿Reemplazar los archivos de bloques ya existentes?"))return false;changedFiles({...current.files,...files});activeFile(active);save();return true;}
};
render();save();log("IDE preparado. Escribe help para consultar los comandos de proyecto.");
})();
