// Runs INSIDE the QuickJS sandbox. No access to Node, files, network or the host except __emit/__log.
var __O=new Map(),__S=new Map(),__PWs=new Map(),__cur=null,__H={upd:[],died:[],join:[],touch:new Map(),tm:[]};
function __e(c){__emit(JSON.stringify(c))}
function __ok(f,a){try{f(a)}catch(e){__log(String(e&&e.message||e))}}
function __OW(d){var o={id:d.id,name:d.name,tag:d.tag,pos:d.pos.slice(),rot:d.rot.slice(),color:d.color,vis:true,collide:d.collide};
 return {get name(){return o.name},get tag(){return o.tag},get position(){return{x:o.pos[0],y:o.pos[1],z:o.pos[2]}},
  setPosition:function(x,y,z){o.pos=[+x,+y,+z];__e({t:'set',id:o.id,p:{pos:o.pos}})},
  get color(){return o.color},set color(c){o.color=String(c);__e({t:'set',id:o.id,p:{color:o.color}})},
  get visible(){return o.vis},set visible(v){o.vis=!!v;__e({t:'set',id:o.id,p:{vis:o.vis}})},
  get collide(){return o.collide},set collide(v){o.collide=!!v;__e({t:'set',id:o.id,p:{collide:o.collide}})},
  spin:function(d){o.rot[1]+=+d||0;__e({t:'set',id:o.id,p:{rot:o.rot}})},
  destroy:function(){__e({t:'set',id:o.id,p:{dead:true}})},
  touched:{connect:function(f){if(!__H.touch.has(o.id)){__H.touch.set(o.id,[]);__e({t:'watch',id:o.id})}__H.touch.get(o.id).push(f)}}}}
function __PW(s){return {get id(){return s.id},get name(){return s.name},
 get health(){return s.health},set health(v){s.health=Math.max(0,Math.min(100,+v||0));__e({t:'pl',id:s.id,p:{health:s.health}})},
 get walkSpeed(){return s.speed},set walkSpeed(v){s.speed=Math.max(0,Math.min(40,+v||0));__e({t:'pl',id:s.id,p:{speed:s.speed}})},
 get jumpPower(){return s.jump},set jumpPower(v){s.jump=Math.max(0,Math.min(40,+v||0));__e({t:'pl',id:s.id,p:{jump:s.jump}})},
 get position(){return{x:s.x,y:s.y,z:s.z}},setPosition:function(x,y,z){__e({t:'pl',id:s.id,p:{pos:[+x,+y,+z]}})},
 ownsPass:function(n){return (s.passes||[]).indexOf(String(n))>=0},respawn:function(){__e({t:'pl',id:s.id,p:{respawn:1}})}}}
var player=new Proxy({},{get:function(_,k){if(k==='died')return{connect:function(f){__H.died.push(f)}};var w=__cur!==null&&__PWs.get(__cur);if(!w)return undefined;var v=w[k];return typeof v==='function'?v.bind(w):v},
 set:function(_,k,v){var w=__cur!==null&&__PWs.get(__cur);if(w)w[k]=v;return true}});
var Players={playerAdded:{connect:function(f){__H.join.push(f)}},get all(){return Array.from(__PWs.values())}};
var workspace={find:function(n){var r=null;__O.forEach(function(w,id){if(!r&&w.name===n&&!w._dead)r=w});return r},findAll:function(t){var r=[];__O.forEach(function(w){if(w.tag===t)r.push(w)});return r}};
var ui={label:function(id,t){__e({t:'ui',id:String(id),text:String(t)})},clear:function(){__e({t:'uic'})}};
function onUpdate(f){__H.upd.push(f)}function after(s,f){__H.tm.push({t:+s||0,f:f})}
function print(){__log(Array.prototype.join.call(arguments,' '))}var console={log:print};
function __init(j){JSON.parse(j).forEach(function(d){__O.set(d.id,__OW(d))})}
function __in(j){var m=JSON.parse(j);
 if(m.p){var s=__S.get(m.p.id);if(!s){s={};__S.set(m.p.id,s);__PWs.set(m.p.id,__PW(s))}for(var k in m.p)s[k]=m.p[k]}
 var prev=__cur;__cur=m.p?m.p.id:null;
 try{if(m.t==='join')__H.join.slice().forEach(function(f){__ok(f,__PWs.get(m.p.id))});
  else if(m.t==='touch'){var hs=__H.touch.get(m.obj);if(hs)hs.slice().forEach(function(f){__ok(f,__PWs.get(m.p.id))})}
  else if(m.t==='died')__H.died.slice().forEach(function(f){__ok(f,__PWs.get(m.p.id))});
  else if(m.t==='tick'){__H.tm=__H.tm.filter(function(t){t.t-=m.dt;if(t.t<=0){__ok(t.f);return false}return true});__H.upd.forEach(function(f){__ok(f,m.dt)})}
  else if(m.t==='leave'){__S.delete(m.p.id);__PWs.delete(m.p.id)}
 }finally{__cur=prev}}
