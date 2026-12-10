// Blockforge game server: authoritative multiplayer + sandboxed server-side scripts.
const http=require('http'),fs=require('fs'),{WebSocketServer}=require('ws'),{createSandbox}=require('./sandbox');
const PORT=process.env.PORT||8080,SB=(process.env.SUPABASE_URL||'').replace(/\/$/,''),KEY=process.env.SUPABASE_ANON_KEY||'',CAP=+process.env.ROOM_CAP||16;
const BAD=(process.env.BLOCKLIST||'fuck,shit').split(',').filter(Boolean),games=new Map();
const clamp=(v,a,b)=>Math.max(a,Math.min(b,Number.isFinite(+v)?+v:0)),vec=a=>Array.isArray(a)&&a.length===3&&a.every(v=>typeof v==='number'&&isFinite(v));
const v3=(a,d,m)=>vec(a)?a.map(v=>clamp(v,-m,m)):d,log=(...a)=>console.log(new Date().toISOString(),...a);
const bx=o=>{const q=Math.round(o.rot[1]/90)%2!==0,s=o.size;return{c:o.pos,h:[(q?s[2]:s[0])/2,s[1]/2,(q?s[0]:s[2])/2]}};
const U=SB?SB+'/storage/v1/object/public/assets/':'',okU=u=>typeof u==='string'&&u.length<400&&(!!process.env.LOCAL_GAME||(U&&u.startsWith(U)));
const nums=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(v=>typeof v==='number'&&isFinite(v));
function cleanAnim(a){if(!a||!Array.isArray(a.keys))return undefined;const keys=a.keys.slice(0,64).filter(k=>k&&nums(k.pos,3)&&nums(k.rot,3)&&nums(k.size,3)&&typeof k.t==='number'&&isFinite(k.t)).map(k=>({t:clamp(k.t,0,600),pos:k.pos.map(v=>clamp(v,-1e4,1e4)),rot:k.rot.slice(),size:k.size.map(v=>Math.max(.01,Math.min(1e3,Math.abs(v))))})).sort((x,y)=>x.t-y.t);return keys.length?{dur:clamp(a.dur,.1,600),loop:!!a.loop,auto:!!a.auto,keys}:undefined}
function cleanEnv(e){e=e||{};return{sky:/^#[0-9a-f]{6}$/i.test(e.sky)?e.sky:'#10151d',fog:clamp(e.fog||70,20,500),sun:clamp(e.sun==null?.8:e.sun,0,3),amb:clamp(e.amb==null?.95:e.amb,0,3),bright:clamp(e.bright||1,.3,2),contrast:clamp(e.contrast||1,.3,2),sat:clamp(e.sat==null?1:e.sat,0,2)}}
function pose(a,t){const k=a.keys;if(a.loop&&a.dur>0)t=t%a.dur;else t=Math.min(t,a.dur);let i=0;while(i<k.length-1&&k[i+1].t<=t)i++;const A=k[i],B=k[Math.min(i+1,k.length-1)],f=B.t>A.t?Math.max(0,Math.min(1,(t-A.t)/(B.t-A.t))):0,L=(x,y)=>x.map((v,j)=>v+(y[j]-v)*f);return{pos:L(A.pos,B.pos),rot:L(A.rot,B.rot),size:L(A.size,B.size)}}
function terrainH(o,x,z){const N=Math.round(Math.sqrt(o.hm.length)),u=(x-o.pos[0])/o.size[0]+.5,v=(z-o.pos[2])/o.size[2]+.5;if(u<0||u>1||v<0||v>1)return -Infinity;const gx=u*(N-1),gz=v*(N-1),x0=Math.min(N-2,gx|0),z0=Math.min(N-2,gz|0),fx=gx-x0,fz=gz-z0,H=(i,j)=>o.hm[j*N+i];return o.pos[1]+o.size[1]*((H(x0,z0)*(1-fx)+H(x0+1,z0)*fx)*(1-fz)+(H(x0,z0+1)*(1-fx)+H(x0+1,z0+1)*fx)*fz)}
function clean(o,i){let type=['box','sphere','cyl','model','terrain'].includes(o.type)?o.type:'box',hm;
  if(type==='terrain'){const n=Array.isArray(o.hm)?Math.round(Math.sqrt(o.hm.length)):0;if(n>=2&&n*n===o.hm.length&&o.hm.length<=4096&&o.hm.every(v=>typeof v==='number'))hm=o.hm.map(v=>clamp(v,0,1));else type='box'}
  if(type==='model'&&!okU(o.url))type='box';
  return{id:i+1,type,name:String(o.name||'Part').slice(0,40),tag:String(o.tag||'').slice(0,40),pos:v3(o.pos,[0,0,0],1e4),rot:v3(o.rot,[0,0,0],1e4),size:v3(o.size,[1,1,1],1e3).map(v=>Math.max(.01,Math.abs(v))),color:/^#[0-9a-f]{6}$/i.test(o.color)?o.color:'#8ea2c0',alpha:clamp(o.alpha==null?1:o.alpha,0,1),glow:!!o.glow,collide:o.collide!==false,hm,url:type==='model'?o.url:undefined,mtl:type==='model'&&okU(o.mtl)?o.mtl:undefined,ori:nums(o.ori,3)?o.ori.slice():undefined,clip:typeof o.clip==='string'?o.clip.slice(0,60):undefined,tex:okU(o.tex)?o.tex:undefined,anim:cleanAnim(o.anim)}}
async function fetchGame(id){
  if(process.env.LOCAL_GAME)return JSON.parse(fs.readFileSync(process.env.LOCAL_GAME,'utf8'));
  if(!/^[0-9a-f-]{36}$/i.test(id)||!SB)throw new Error('bad game');
  const r=await fetch(`${SB}/rest/v1/games?id=eq.${id}&published=eq.true&select=title,data`,{headers:{apikey:KEY,Authorization:'Bearer '+KEY}});
  const j=await r.json();if(!j[0])throw new Error('not found');return j[0]}
async function passesFor(token,gid){if(!token||!SB||!/^[0-9a-f-]{36}$/i.test(gid))return[];try{const r=await fetch(`${SB}/rest/v1/purchases?select=game_passes!inner(name,game_id)&game_passes.game_id=eq.${gid}`,{headers:{apikey:KEY,Authorization:'Bearer '+token}});const j=await r.json();return Array.isArray(j)?j.map(x=>String(x.game_passes.name)):[]}catch(e){return[]}}
async function who(token){if(!token||!SB)return null;try{const r=await fetch(SB+'/auth/v1/user',{headers:{apikey:KEY,Authorization:'Bearer '+token}});if(!r.ok)return null;const u=await r.json();return u.user_metadata&&u.user_metadata.username||null}catch(e){return null}}
class Room{
  constructor(gid,g){this.gid=gid;const d=g.data||{};this.objs=(Array.isArray(d.objs)?d.objs:[]).slice(0,2000).map(clean);this.byId=new Map(this.objs.map(o=>[o.id,o]));
    this.code=String(d.code||'').slice(0,50000);this.env=cleanEnv(d.env);this.terrs=this.objs.filter(o=>o.type==='terrain');this.anims=this.objs.filter(o=>o.anim);this.time=0;this.players=new Map();this.watch=new Set();this.dirty=new Set();this.labels=new Map();this.n=0;this.nid=1;this.tickN=0;this.idle=0;this.spawnI=0}
  async init(){
    try{this.sb=await createSandbox({objs:this.objs.map(o=>({id:o.id,name:o.name,tag:o.tag,pos:o.pos,rot:o.rot,color:o.color,collide:o.collide})),code:this.code,onCommand:c=>this.cmd(c),log})}catch(e){log('sandbox failed',e.message);this.sb=null}
    this.last=Date.now();this.timer=setInterval(()=>{try{this.step()}catch(e){log('step error',e)}},33)}
  send(m){return this.sb&&this.sb.send(m)}
  bcast(m){const s=JSON.stringify(m);for(const p of this.players.values())if(p.ws.readyState===1&&p.ws.bufferedAmount<1e6)p.ws.send(s)}
  ps(p){return{id:p.id,name:p.name,passes:p.passes,health:p.health,speed:p.speed,jump:p.jump,x:p.p[0],y:p.p[1],z:p.p[2]}}
  cmd(c){if(++this.n>600)return;
    if(c.t==='set'){const o=this.byId.get(c.id),p=c.p;if(!o||!p)return;if(vec(p.pos))o.pos=p.pos.map(v=>clamp(v,-1e4,1e4));if(vec(p.rot))o.rot=p.rot.slice();if(typeof p.color==='string'&&/^#[0-9a-f]{6}$/i.test(p.color))o.color=p.color;if(typeof p.vis==='boolean')o.vis=p.vis;if(typeof p.collide==='boolean')o.collide=p.collide;if(p.dead===true)o.dead=true;this.dirty.add(o.id)}
    else if(c.t==='watch'){if(this.byId.has(c.id))this.watch.add(c.id)}
    else if(c.t==='pl'){const p=this.players.get(c.id),q=c.p;if(!p||!q)return;if(q.health!=null)p.health=clamp(q.health,0,100);if(q.speed!=null)p.speed=clamp(q.speed,0,40);if(q.jump!=null)p.jump=clamp(q.jump,0,40);if(vec(q.pos)){p.p=q.pos.map(v=>clamp(v,-1e4,1e4));p.v=[0,0,0]}if(q.respawn)this.respawn(p)}
    else if(c.t==='ui'){const id=String(c.id).slice(0,32),text=String(c.text).slice(0,80);this.labels.set(id,text);this.bcast({t:'ui',id,text})}
    else if(c.t==='uic'){this.labels.clear();this.bcast({t:'uic'})}}
  respawn(p){const sp=this.objs.filter(o=>o.tag==='spawn'&&!o.dead),s=sp[this.spawnI++%Math.max(1,sp.length)];p.p=s?[s.pos[0]+(Math.random()-.5)*s.size[0]*.6,s.pos[1]+s.size[1]/2+1.05,s.pos[2]+(Math.random()-.5)*s.size[2]*.6]:[0,3,0];p.v=[0,0,0];p.health=100;p.touching.clear()}
  add(ws,name,passes=[]){const p={id:this.nid++,name,passes,ws,p:[0,0,0],v:[0,0,0],ry:0,health:100,speed:16,jump:18,ground:false,touching:new Set(),in:{f:0,r:0,j:0,yaw:0}};this.respawn(p);this.players.set(p.id,p);ws.pl=p;ws.room=this;
    ws.send(JSON.stringify({t:'init',id:p.id,name,objs:this.objs.map(o=>({id:o.id,type:o.type,name:o.name,tag:o.tag,pos:o.pos,rot:o.rot,size:o.size,color:o.color,alpha:o.alpha,glow:o.glow,collide:o.collide,url:o.url,mtl:o.mtl,ori:o.ori,clip:o.clip,tex:o.tex,hm:o.hm,vis:o.vis!==false&&!o.dead})),players:[...this.players.values()].map(q=>({id:q.id,name:q.name,pos:q.p})),labels:[...this.labels],env:this.env}));
    this.bcast({t:'pj',id:p.id,name,pos:p.p});this.send({t:'join',p:this.ps(p)});this.idle=0;return p}
  remove(p){if(!this.players.delete(p.id))return;this.send({t:'leave',p:{id:p.id}});this.bcast({t:'pq',id:p.id})}
  step(){const now=Date.now(),dt=Math.min(.05,(now-this.last)/1000);this.last=now;this.n=0;this.tickN++;this.time+=dt;
    for(const o of this.anims){if(!o.anim.auto||o.dead)continue;const q=pose(o.anim,this.time);o.pos=q.pos;o.rot=q.rot;o.size=q.size;this.dirty.add(o.id)}
    const cols=this.objs.filter(o=>o.collide&&!o.dead&&o.type!=='terrain').map(bx);
    for(const p of this.players.values()){const i=p.in,fx=-Math.sin(i.yaw),fz=-Math.cos(i.yaw);let mx=fx*i.f-fz*i.r,mz=fz*i.f+fx*i.r;const l=Math.hypot(mx,mz);if(l>0){mx/=l;mz/=l;p.ry=Math.atan2(mx,mz)}
      p.v[0]=mx*p.speed;p.v[2]=mz*p.speed;if(i.j&&p.ground)p.v[1]=p.jump;p.v[1]-=50*dt;p.ground=false;
      for(let a=0;a<3;a++){p.p[a]+=p.v[a]*dt;const ph=a===1?1:.5;for(const b of cols){if(!(Math.abs(p.p[0]-b.c[0])<.5+b.h[0]&&Math.abs(p.p[1]-b.c[1])<1+b.h[1]&&Math.abs(p.p[2]-b.c[2])<.5+b.h[2]))continue;
        if(p.v[a]>0)p.p[a]=b.c[a]-b.h[a]-ph;else if(p.v[a]<0){p.p[a]=b.c[a]+b.h[a]+ph;if(a===1)p.ground=true}if(a===1)p.v[1]=0}}
      for(const t of this.terrs){if(!t.collide||t.dead)continue;const th=terrainH(t,p.p[0],p.p[2]);if(th>-Infinity&&p.p[1]-1<th){p.p[1]=th+1;if(p.v[1]<0)p.v[1]=0;p.ground=true}}
      if(p.p[1]<-40)p.health=0;
      for(const id of this.watch){const o=this.byId.get(id);if(!o||o.dead)continue;const b=bx(o),hit=Math.abs(p.p[0]-b.c[0])<.6+b.h[0]&&Math.abs(p.p[1]-b.c[1])<1.1+b.h[1]&&Math.abs(p.p[2]-b.c[2])<.6+b.h[2];
        if(hit&&!p.touching.has(id)){p.touching.add(id);this.send({t:'touch',obj:id,p:this.ps(p)})}else if(!hit)p.touching.delete(id)}}
    this.send({t:'tick',dt});
    for(const p of this.players.values())if(p.health<=0){this.send({t:'died',p:this.ps(p)});if(p.health<=0||true)this.respawn(p)}
    if(this.tickN%2===0&&this.players.size){const pl=[...this.players.values()].map(p=>[p.id,+p.p[0].toFixed(2),+p.p[1].toFixed(2),+p.p[2].toFixed(2),+p.ry.toFixed(2),p.health]);
      const ob=[...this.dirty].map(id=>{const o=this.byId.get(id);return{id,pos:o.pos,rot:o.rot,color:o.color,size:o.size,vis:o.vis!==false&&!o.dead,collide:o.collide}});this.dirty.clear();this.bcast({t:'s',pl,ob})}
    if(!this.players.size&&++this.idle>900)this.close()}
  close(){clearInterval(this.timer);if(this.sb)this.sb.dispose();const l=games.get(this.gid)||[];games.set(this.gid,l.filter(r=>r!==this));log('room closed',this.gid)}
}
async function getRoom(gid){
  for(;;){const l=games.get(gid)||[];const r=l.find(r=>r.players.size<CAP);if(r)return r;
    const g=await fetchGame(gid),room=new Room(gid,g);await room.init();const l2=games.get(gid)||[];l2.push(room);games.set(gid,l2);log('room opened',gid,g.title);return room}}
const server=http.createServer((q,s)=>{if(q.url==='/health'){s.writeHead(200);s.end('ok')}else{s.writeHead(404);s.end()}});
const wss=new WebSocketServer({server,maxPayload:4096}),perIp=new Map();
wss.on('connection',(ws,req)=>{
  const ip=(req.headers['x-forwarded-for']||req.socket.remoteAddress||'').split(',')[0].trim(),c=(perIp.get(ip)||0)+1;perIp.set(ip,c);if(c>10){ws.close();perIp.set(ip,c-1);return}
  let msgs=0,lastChat=0;const iv=setInterval(()=>msgs=0,1000);
  ws.on('message',async raw=>{if(++msgs>60){if(msgs>200)ws.terminate();return}let m;try{m=JSON.parse(raw)}catch(e){return}if(!m||typeof m!=='object')return;
    if(m.t==='join'&&!ws.pl&&!ws.joining){ws.joining=true;try{const room=await getRoom(String(m.game||'')),nm=await who(m.token)||'Guest'+Math.floor(1000+Math.random()*9000);const ps=await passesFor(m.token,room.gid);if(ws.readyState===1)room.add(ws,nm,ps)}catch(e){ws.send(JSON.stringify({t:'err',text:'Game unavailable'}));ws.close()}}
    else if(m.t==='in'&&ws.pl){const i=ws.pl.in;i.f=clamp(m.f,-1,1);i.r=clamp(m.r,-1,1);i.j=m.j?1:0;i.yaw=clamp(m.yaw,-1e3,1e3)}
    else if(m.t==='chat'&&ws.pl&&typeof m.text==='string'&&Date.now()-lastChat>800){lastChat=Date.now();let t=m.text.replace(/[\u0000-\u001f]/g,'').trim().slice(0,120);if(!t)return;for(const w of BAD)t=t.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi'),'*'.repeat(w.length));ws.room.bcast({t:'chat',from:ws.pl.name,text:t})}});
  ws.on('close',()=>{clearInterval(iv);perIp.set(ip,Math.max(0,(perIp.get(ip)||1)-1));if(ws.pl)ws.room.remove(ws.pl)});ws.on('error',()=>{});
});
process.on('uncaughtException',e=>log('uncaught',e));process.on('unhandledRejection',e=>log('unhandled',e));
server.listen(PORT,()=>log('Blockforge server on :'+PORT));
