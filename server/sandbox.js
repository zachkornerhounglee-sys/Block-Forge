// Host side of the script sandbox: QuickJS (WASM) with memory, stack and per-call CPU limits.
const fs=require('fs'),path=require('path'),{getQuickJS}=require('quickjs-emscripten');
const PRELUDE=fs.readFileSync(path.join(__dirname,'prelude.js'),'utf8');
async function createSandbox({objs,code,onCommand,log}){
  const Q=await getQuickJS(),rt=Q.newRuntime();rt.setMemoryLimit(32*1024*1024);rt.setMaxStackSize(512*1024);
  let deadline=Infinity;rt.setInterruptHandler(()=>Date.now()>deadline);
  const vm=rt.newContext();
  const hook=(name,fn)=>{const f=vm.newFunction(name,h=>{try{fn(vm.getString(h))}catch(e){}});vm.setProp(vm.global,name,f);f.dispose()};
  hook('__emit',s=>onCommand(JSON.parse(s)));hook('__log',s=>log('[script] '+s.slice(0,200)));
  let strikes=0,dead=false;
  function run(src,ms=40){
    if(dead)return false;deadline=Date.now()+ms;
    try{const r=vm.evalCode(src);if(r.error){const e=vm.dump(r.error);r.error.dispose();throw new Error(e&&e.message||JSON.stringify(e))}r.value.dispose();rt.executePendingJobs();return true}
    catch(e){log('[script error] '+e.message);if(++strikes>=5){dead=true;log('[script] disabled after repeated errors/timeouts')}return false}
    finally{deadline=Infinity}}
  run(PRELUDE,300);run('__init('+JSON.stringify(JSON.stringify(objs))+')',300);run('(function(){\n'+code+'\n})()',300);
  return{send:m=>run('__in('+JSON.stringify(JSON.stringify(m))+')'),dispose(){try{vm.dispose();rt.dispose()}catch(e){}},get dead(){return dead}};
}
module.exports={createSandbox};
