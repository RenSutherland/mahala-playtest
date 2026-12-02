"use strict";
const canvas=document.querySelector("#game");
const launch=document.querySelector("#launch");
const statusText=document.querySelector("#status");
const loading=document.querySelector("#loading");
const touch=document.querySelector("#touch");
let engineError="";
const engine=new Engine({canvas,canvasResizePolicy:0,executable:"engine",onPrintError(line){console.error(line);if(/FATAL|Couldn't load project|Could not load project|Cannot open project|not ECFG/i.test(String(line))) engineError=String(line);}});
async function octPack(){
  const paths=["october-part-00.bin","october-part-01.bin"];
  const parts=await Promise.all(paths.map(async(path)=>{
    const response=await fetch(path);
    if(!response.ok) throw new Error("Game package download failed.");
    return new Uint8Array(await response.arrayBuffer());
  }));
  const all=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));
  let at=0;for(const part of parts){all.set(part,at);at+=part.length;}
  if(all.length!==38768940) throw new Error("Game package was incomplete ("+all.length+" bytes).");
  return all;
}
launch.addEventListener("click",async()=>{
  launch.disabled=true;
  try{
    const missing=Engine.getMissingFeatures({threads:false});
    if(missing.length)throw new Error("This browser is missing: "+missing.join(", "));
    statusText.textContent="Loading the playtest…";
    const nativeFetch=window.fetch.bind(window);
    const realFetch=window.fetch;
    window.fetch=async function(resource,options){
      const url=new URL(resource instanceof Request?resource.url:String(resource),location.href);
      if(url.origin===location.origin&&url.pathname===new URL("engine.wasm",location.href).pathname){
        const response=await nativeFetch("engine.wasm.gz",options);
        if(!response.ok)throw new Error("Browser engine download failed.");
        return new Response(response.body.pipeThrough(new DecompressionStream("gzip")),{headers:{"Content-Type":"application/wasm"}});
      }return nativeFetch(resource,options);
    };
    try{
      await Promise.race([Promise.all([engine.init("engine"),octPack().then(pack=>engine.preloadFile(pack,"october.pck"))]),new Promise((_,reject)=>setTimeout(()=>reject(new Error("The browser engine took too long to load.")),90000))]);
    }finally{window.fetch=realFetch;}
    await engine.start({canvas,args:["--main-pack","october.pck"]});
    if(engineError)throw new Error(engineError);
    loading.hidden=true;
    document.body.classList.add("playing");
    touch.hidden=false;
    if(!matchMedia("(pointer: coarse)").matches) document.querySelector("#show-touch").hidden=false;
    canvas.focus({preventScroll:true});
  }catch(e){statusText.textContent=e.message+" Refresh to try again, or use the desktop download.";console.error(e);}
});
const held=new Map();
function press(code,type){
 const key=code.startsWith("Key")?code.slice(3).toLowerCase():code;
 canvas.dispatchEvent(new KeyboardEvent(type,{code,key,bubbles:true,cancelable:true}));
}
touch.querySelectorAll("button").forEach(button=>{
 button.addEventListener("pointerdown",event=>{
   event.preventDefault();if(held.has(event.pointerId))return;
   canvas.focus({preventScroll:true});
   button.setPointerCapture(event.pointerId);
   const code=button.dataset.code;held.set(event.pointerId,code);press(code,"keydown");
 });
 for(const type of ["pointerup","pointercancel","lostpointercapture"])
   button.addEventListener(type,event=>{const code=held.get(event.pointerId);if(code){held.delete(event.pointerId);press(code,"keyup");}});
});
function releaseAll(){for(const code of held.values())press(code,"keyup");held.clear();}
window.addEventListener("blur",releaseAll);
document.addEventListener("visibilitychange",()=>{if(document.hidden) releaseAll();});

const toggle=document.querySelector("#show-touch");
toggle.addEventListener("click",()=>{const on=touch.classList.toggle("expanded");toggle.textContent=on?"Hide on-screen controls":"Show on-screen controls";toggle.setAttribute("aria-expanded",String(on));});
