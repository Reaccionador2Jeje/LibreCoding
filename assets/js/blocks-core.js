/* Original structured visual language for LibreCoding. No external Blockly dependency. */
(function(root){
"use strict";
const defs={
 say:{label:"Decir",fields:{text:"¡Hola!"}},
 set:{label:"Fijar variable",fields:{name:"puntos",value:0}},
 add:{label:"Cambiar variable",fields:{name:"puntos",value:1}},
 repeat:{label:"Repetir",fields:{count:4},body:true},
 if:{label:"Si variable",fields:{name:"puntos",op:">=",value:3},body:true},
 move:{label:"Avanzar",fields:{distance:50}},
 turn:{label:"Girar",fields:{angle:90}},
 pen:{label:"Lápiz",fields:{down:true}},
 color:{label:"Color",fields:{color:"#286e55"}},
 clear:{label:"Limpiar dibujo",fields:{}}
};
const id=()=>Math.random().toString(36).slice(2)+Date.now().toString(36);
function newBlock(type){if(!defs[type])throw Error("Bloque desconocido");return {id:id(),type,...defs[type].fields,...(defs[type].body?{body:[]}:{})};}
function number(x,min,max){const n=Number(x);return Number.isFinite(n)?Math.min(max,Math.max(min,n)):0;}
function variable(x){return /^[a-zA-Z_][a-zA-Z0-9_]{0,30}$/.test(String(x))?String(x):"variable";}
function validate(source){
 let count=0;const ids=new Set();
 function walk(list,depth){
  if(!Array.isArray(list)||depth>6)throw Error("Máximo de 6 niveles de bloques");
  return list.map(raw=>{
   if(!raw||!Object.hasOwn(defs,raw.type)||++count>200)throw Error("Máximo de 200 bloques válidos");
   const b=newBlock(raw.type);
   if(typeof raw.id==="string"&&/^[a-z0-9_-]{1,100}$/i.test(raw.id)&&!ids.has(raw.id))b.id=raw.id;
   ids.add(b.id);
   for(const k of Object.keys(defs[b.type].fields)){
    const val=raw[k];
    if(k==="name")b[k]=variable(val??b[k]);
    else if(k==="text")b[k]=String(val??b[k]).slice(0,150);
    else if(k==="op")b[k]=["==","!=",">","<",">=","<="].includes(val)?val:">=";
    else if(k==="color")b[k]=/^#[0-9a-f]{6}$/i.test(val)?val:"#286e55";
    else if(k==="down")b[k]=val!==false;
    else if(k==="count")b[k]=Math.trunc(number(val??b[k],0,100));
    else b[k]=number(val??b[k],-10000,10000);
   }
   if(defs[b.type].body)b.body=walk(raw.body||[],depth+1);
   return b;
  });
 }
 return walk(source,0);
}
function state(){return {vars:Object.create(null),x:0,y:0,angle:0,pen:true,color:"#286e55",segments:[],output:[],steps:0};}
function compare(a,op,b){switch(op){case "==":return a===b;case "!=":return a!==b;case ">":return a>b;case "<":return a<b;case ">=":return a>=b;case "<=":return a<=b;}return false;}
function* interpret(program,s=state()){
 const clean=validate(program);
 function* walk(list){
  for(const b of list){
   if(++s.steps>10000)throw Error("El programa alcanzó el límite de 10.000 pasos");
   switch(b.type){
    case "say":if(s.output.length<200)s.output.push(b.text);break;
    case "set":s.vars[b.name]=b.value;break;
    case "add":s.vars[b.name]=(s.vars[b.name]??0)+b.value;break;
    case "move":{const angle=s.angle*Math.PI/180,nx=s.x+Math.cos(angle)*b.distance,ny=s.y+Math.sin(angle)*b.distance;if(s.pen&&s.segments.length<10000)s.segments.push({x:s.x,y:s.y,nx,ny,color:s.color});s.x=nx;s.y=ny;break;}
    case "turn":s.angle=(s.angle+b.angle)%360;break;
    case "pen":s.pen=b.down;break;
    case "color":s.color=b.color;break;
    case "clear":s.segments=[];break;
   }
   yield {id:b.id,type:b.type};
   if(b.type==="repeat")for(let i=0;i<b.count;i++){if(++s.steps>10000)throw Error("Límite de pasos");yield* walk(b.body);}
   if(b.type==="if"&&compare(s.vars[b.name]??0,b.op,b.value))yield* walk(b.body);
  }
 }
 yield* walk(clean);
 return s;
}
function generate(program){
 const clean=validate(program);
 let i=0;const lines=["// Generado por LibreCoding · programación visual","const variables = Object.create(null);","let x = 0, y = 0, angulo = 0, lapiz = true, color = '#286e55';","let trazos = [];","let pasos = 0;","function limite(){ if(++pasos > 10000) throw Error('Límite de pasos'); }","function avanzar(d) {","  const nx = x + Math.cos(angulo * Math.PI / 180) * d;","  const ny = y + Math.sin(angulo * Math.PI / 180) * d;","  if (lapiz && trazos.length < 10000) trazos.push({x,y,nx,ny,color});","  x = nx; y = ny;","}"];
 const q=JSON.stringify;
 function walk(list,depth){
  const pad="  ".repeat(depth);
  for(const b of list){
   lines.push(pad+"limite();");
   switch(b.type){
    case "say":lines.push(pad+"console.log("+q(b.text)+");");break;
    case "set":lines.push(pad+"variables["+q(b.name)+"] = "+b.value+";");break;
    case "add":lines.push(pad+"variables["+q(b.name)+"] = (variables["+q(b.name)+"] ?? 0) + "+b.value+";");break;
    case "move":lines.push(pad+"avanzar("+b.distance+");");break;
    case "turn":lines.push(pad+"angulo = (angulo + "+b.angle+") % 360;");break;
    case "pen":lines.push(pad+"lapiz = "+b.down+";");break;
    case "color":lines.push(pad+"color = "+q(b.color)+";");break;
    case "clear":lines.push(pad+"trazos = [];");break;
    case "repeat":{const j="i"+(++i);lines.push(pad+"for(let "+j+"=0; "+j+"<"+b.count+"; "+j+"++){",pad+"  limite();");walk(b.body,depth+1);lines.push(pad+"}");break;}
    case "if":lines.push(pad+"if((variables["+q(b.name)+"] ?? 0) "+(b.op==="=="?"===":b.op==="!="?"!==":b.op)+" "+b.value+"){");walk(b.body,depth+1);lines.push(pad+"}");break;
   }
  }
 }
 walk(clean,0);lines.push("console.log('Variables:', variables);","if (typeof document !== 'undefined') {","  const canvas = document.querySelector('canvas');","  if(canvas){","    const ctx=canvas.getContext('2d');","    for(const t of trazos){ctx.strokeStyle=t.color;ctx.beginPath();ctx.moveTo(canvas.width/2+t.x,canvas.height/2+t.y);ctx.lineTo(canvas.width/2+t.nx,canvas.height/2+t.ny);ctx.stroke();}","  }","}");
 return lines.join("\n")+"\n";
}
const sample=()=>{const repeat=newBlock("repeat");repeat.body=[newBlock("move"),newBlock("turn"),newBlock("add")];return [newBlock("set"),repeat,newBlock("say")];};
root.LCBlocks={defs,newBlock,validate,state,interpret,generate,sample};
})(typeof window==="undefined"?globalThis:window);
