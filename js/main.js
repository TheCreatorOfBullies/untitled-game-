import { createSprites } from './sprites.js';
import { Ragdoll, clamp, dist, angleTo } from './physics.js';
import { SoundFX } from './audio.js';
import { CHAPTERS, UPGRADES, FLASKS, STORY_INTRO } from './story.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);
const sprites = createSprites();
const sfx = new SoundFX();

let W=0,H=0,DPR=1;
function resize(){
  DPR = Math.min(2, window.devicePixelRatio||1);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = W*DPR; canvas.height = H*DPR;
  canvas.style.width = W+'px'; canvas.style.height = H+'px';
  ctx.setTransform(DPR,0,0,DPR,0,0);
}
window.addEventListener('resize', resize); resize();

// ---------- STATE ----------
const G = {
  state:'menu', // menu, dialog, playing, upgrade, pause, over, win
  chapterIdx:0, wave:1, score:0, best:+(localStorage.getItem('lab404_best')||0),
  combo:1, comboTimer:0, kills:0, time:0, shake:0, slowmo:1, lsd:0, lsdTimer:18,
  spawnQueue:0, spawnTimer:0, waveActive:false, boss:null, fatalityTarget:null, fatalityTimer:0,
  dialogIdx:0, dialogCb:null,
};
const P = {
  x:200,y:300,r:18,hp:100,maxHp:100,speed:210,angle:0,fireCd:0,flaskCd:0,dashCd:0,dashT:0,dashVx:0,dashVy:0,
  meleeCd:0,meleeT:0,flasks:5,maxFlasks:5,flaskType:'acid',dmgMul:1,fireRate:1,meleeMul:1,regen:0,crit:0.05,armor:0,dashPow:1,invuln:0,walk:0,
};
let enemies=[], bullets=[], zones=[], particles=[], ragdolls=[], gibs=[], decals=[], floaters=[];
let input={mx:0,my:0,fire:false,joyId:null,joyCx:0,joyCy:0};
let keys={};

function resetGame(){
  enemies=[];bullets=[];zones=[];particles=[];ragdolls=[];gibs=[];decals=[];floaters=[];
  G.chapterIdx=0;G.wave=1;G.score=0;G.combo=1;G.kills=0;G.time=0;G.lsd=0;G.lsdTimer=18;G.boss=null;G.fatalityTarget=null;
  Object.assign(P,{x:W/2,y:H/2,hp:100,maxHp:100,speed:210,fireCd:0,flaskCd:0,dashCd:0,dashT:0,meleeCd:0,flasks:5,maxFlasks:5,flaskType:'acid',dmgMul:1,fireRate:1,meleeMul:1,regen:0,crit:0.05,armor:0,dashPow:1,invuln:0});
  startChapter(0);
}
function chapter(){return CHAPTERS[G.chapterIdx]}
function startChapter(idx){
  G.chapterIdx=idx;G.wave=1;
  const ch=chapter();
  showDialog(ch.dialog, ()=>{ startWave(); });
  updateHUD();
}
function startWave(){
  const ch=chapter();
  G.state='playing'; hideAllScreens(); $('hud').classList.remove('hidden'); $('touchUI').classList.remove('hidden');
  G.spawnQueue = Math.round(ch.enemies * (0.7 + G.wave*0.3));
  G.waveActive=true; G.spawnTimer=0;
  // босс на последней волне главы
  if(G.wave===ch.waves && !G.boss){
    spawnEnemy('alpha');
    toast('⚠️ АЛЬФА-РАПТОР!');
    sfx.roar();
  }
  toast(`ВОЛНА ${G.wave}/${ch.waves}`);
  updateHUD();
}
function waveCleared(){
  const ch=chapter();
  if(G.wave>=ch.waves){
    // глава пройдена
    if(G.chapterIdx>=CHAPTERS.length-1){ victory(); return; }
    openUpgrade();
  } else {
    G.wave++; startWave();
  }
}
function openUpgrade(){
  G.state='upgrade'; $('touchUI').classList.add('hidden');
  $('upScore').textContent = G.score;
  const grid=$('upGrid'); grid.innerHTML='';
  // 3 случайных улучшения
  const pool=[...UPGRADES]; const picks=[];
  for(let i=0;i<3&&pool.length;i++){const j=Math.floor(Math.random()*pool.length);picks.push(pool.splice(j,1)[0])}
  for(const u of picks){
    const d=document.createElement('div');d.className='up-card';
    d.innerHTML=`<div class="ico">${u.ico}</div><b>${u.name}</b><small>${u.desc}</small><div style="margin-top:8px;color:var(--lime)">${u.cost} очк.</div>`;
    d.onclick=()=>{ applyUpgrade(u); sfx.pickup(); $('upgrade').classList.add('hidden'); startChapter(G.chapterIdx+1); };
    grid.appendChild(d);
  }
  $('upgrade').classList.remove('hidden');
}
function applyUpgrade(u){
  if(u.id==='dmg')P.dmgMul*=1.3;
  if(u.id==='hp'){P.maxHp+=30;P.hp=Math.min(P.maxHp,P.hp+30)}
  if(u.id==='speed')P.speed*=1.2;
  if(u.id==='flask'){P.maxFlasks+=3;P.flasks=Math.min(P.maxFlasks,P.flasks+3)}
  if(u.id==='fire')P.fireRate*=1.25;
  if(u.id==='dash')P.dashPow*=1.4;
  if(u.id==='melee')P.meleeMul*=1.5;
  if(u.id==='regen')P.regen+=1;
  if(u.id==='crit')P.crit+=0.15;
  if(u.id==='armor')P.armor=Math.min(0.6,P.armor+0.2);
  toast(u.ico+' '+u.name);
}
function victory(){
  G.state='win'; $('touchUI').classList.add('hidden');
  localStorage.setItem('lab404_best', Math.max(G.best,G.score));
  $('winStats').innerHTML=`Очки: <b>${G.score}</b> • Убийств: <b>${G.kills}</b> • Рекорд: <b>${Math.max(G.best,G.score)}</b>`;
  $('victory').classList.remove('hidden');
}
function gameOver(){
  G.state='over'; $('touchUI').classList.add('hidden');
  localStorage.setItem('lab404_best', Math.max(G.best,G.score));
  $('goStats').innerHTML=`Ты продержался до главы ${G.chapterIdx+1}, волна ${G.wave}.<br>Очки: <b>${G.score}</b> • Убийств: <b>${G.kills}</b> • Рекорд: <b>${Math.max(G.best,G.score)}</b>`;
  const quotes=['«Он всё ещё видит динозавров. Потому что он — один из них.»','«Химия не прощает. И не забывает.»','«FATALITY... для тебя.»'];
  $('goQuote').textContent=quotes[Math.floor(Math.random()*quotes.length)];
  $('gameover').classList.remove('hidden');
  sfx.fatality();
}

// ---------- SPAWN ----------
function spawnEnemy(type='raptor'){
  const ch=chapter();
  const edge=Math.floor(Math.random()*4);
  let x,y;
  if(edge===0){x=Math.random()*W;y=-30}else if(edge===1){x=Math.random()*W;y=H+30}
  else if(edge===2){x=-30;y=Math.random()*H}else{x=W+30;y=Math.random()*H}
  const hpMul=ch.hp/30;
  if(type==='alpha'){
    const e={type,x,y,r:34,hp:600*hpMul,maxHp:600*hpMul,speed:95,angle:0,atkCd:0,stun:0,slow:0,poison:0,burn:0,flash:0,chargeCd:3};
    enemies.push(e);G.boss=e; $('bossBar').classList.remove('hidden'); return e;
  }
  if(type==='human'){
    const e={type,x,y,r:16,hp:70*hpMul,maxHp:70*hpMul,speed:70*ch.speed,angle:0,atkCd:0,stun:0,slow:0,poison:0,burn:0,flash:0};
    enemies.push(e);return e;
  }
  const e={type:'raptor',x,y,r:16,hp:35*hpMul,maxHp:35*hpMul,speed:(110+Math.random()*40)*ch.speed,angle:0,atkCd:0,stun:0,slow:0,poison:0,burn:0,flash:0};
  enemies.push(e);return e;
}

// ---------- FX ----------
function blood(x,y,n=12,pow=4){
  for(let i=0;i<n&&particles.length<700;i++){
    particles.push({x,y,vx:(Math.random()-.5)*pow*60,vy:(Math.random()-.5)*pow*60,life:.4+Math.random()*.6,max:1,r:2+Math.random()*4,color:Math.random()<.8?'#c00':'#ff3131',grav:300});
  }
}
function burst(x,y,color,n=16,pow=5){
  for(let i=0;i<n&&particles.length<700;i++){
    const a=Math.random()*Math.PI*2,s=pow*40*(0.3+Math.random());
    particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:.3+Math.random()*.5,max:1,r:2+Math.random()*5,color,grav:200});
  }
}
function gib(x,y){
  for(let i=0;i<5;i++)gibs.push({x,y,vx:(Math.random()-.5)*300,vy:(Math.random()-.5)*300,rot:Math.random()*6,vr:(Math.random()-.5)*10,life:2+Math.random()*2,w:6+Math.random()*10,h:4+Math.random()*8});
  decals.push({x,y,r:20+Math.random()*30,a:.5});
  if(decals.length>40)decals.shift();
}
function floater(x,y,text,color='#fff'){floaters.push({x,y,text,color,life:1})}
function shake(v){G.shake=Math.max(G.shake,v)}
function flash(op){const f=$('flash');f.style.opacity=op;setTimeout(()=>f.style.opacity=0,90)}
function toast(t){const el=$('toast');el.textContent=t;el.style.opacity=1;clearTimeout(el._t);el._t=setTimeout(()=>el.style.opacity=0,1800)}
function vibrate(ms){if(navigator.vibrate)try{navigator.vibrate(ms)}catch(e){}}

// ---------- COMBAT ----------
function nearestEnemy(maxD=500){
  let best=null,bd=maxD;
  for(const e of enemies){const d=dist(P,e);if(d<bd){bd=d;best=e}}
  return best;
}
function damageEnemy(e,dmg,src='acid',kx=0,ky=0){
  if(e.hp<=0)return;
  let crit=false;
  if(Math.random()<P.crit){dmg*=3;crit=true}
  e.hp-=dmg; e.flash=0.1;
  e.x+=kx; e.y+=ky;
  blood(e.x,e.y,crit?16:7,crit?6:3);
  if(crit)floater(e.x,e.y-20,'КРИТ!','#ff0');
  sfx.hit();
  // шаттер / фаталити шанс
  if(e.hp>0 && e.hp<e.maxHp*0.25 && !e.stun && Math.random()<0.35){
    e.stun=1.2; G.fatalityTarget=e; G.fatalityTimer=2.2;
    $('fatalityPrompt').classList.remove('hidden');
    toast('⚡ FATALITY!');
  }
  if(e.hp<=0) killEnemy(e,src);
}
function killEnemy(e,src){
  G.kills++; G.combo=Math.min(9,G.combo+0.2); G.comboTimer=3;
  const mult = G.lsd>0?3:1;
  const pts = Math.round((e.type==='alpha'?1000:e.type==='human'?150:100)*G.combo*mult);
  G.score+=pts; floater(e.x,e.y-24,'+'+pts,'#d1f042');
  // рэгдолл
  const rd=new Ragdoll(e.x,e.y,e.type==='alpha'?1.8:1);
  rd.explode((Math.random()-.5), (Math.random()-.5), 10);
  ragdolls.push(rd);
  gib(e.x,e.y); blood(e.x,e.y,30,7);
  if(e.type==='alpha'){G.boss=null;$('bossBar').classList.add('hidden');shake(14);flash(.5);sfx.explosion();burst(e.x,e.y,'#ff7a18',40,9)}
  sfx.kill(); vibrate(60);
  // дроп колб
  if(Math.random()<0.25){P.flasks=Math.min(P.maxFlasks,P.flasks+1);floater(P.x,P.y-30,'+🧪','#05d9e8')}
  enemies=enemies.filter(x=>x!==e);
  if(G.fatalityTarget===e){G.fatalityTarget=null;$('fatalityPrompt').classList.add('hidden')}
  updateHUD();
}
function doFatality(){
  const e=G.fatalityTarget; if(!e||e.hp<=0)return;
  G.fatalityTarget=null; $('fatalityPrompt').classList.add('hidden');
  G.slowmo=0.25; setTimeout(()=>G.slowmo=1,500);
  shake(16); flash(.7); vibrate([80,40,120]); sfx.fatality();
  G.score+=500; floater(e.x,e.y-30,'FATALITY +500','#ff2a6d');
  gib(e.x,e.y); blood(e.x,e.y,50,10);
  const rd=new Ragdoll(e.x,e.y,1.2); rd.explode((Math.random()-.5)*2,(Math.random()-.5)*2,22); ragdolls.push(rd);
  enemies=enemies.filter(x=>x!==e); G.kills++;
  if(e.type==='alpha'){G.boss=null;$('bossBar').classList.add('hidden')}
  updateHUD();
}
$('fatalityPrompt').addEventListener('click', doFatality);

function throwFlask(){
  if(P.flasks<=0||P.flaskCd>0)return;
  P.flasks--; P.flaskCd=0.5;
  const t=nearestEnemy(600);
  let tx,ty;
  if(t){tx=t.x;ty=t.y}else{tx=P.x+Math.cos(P.angle)*180;ty=P.y+Math.sin(P.angle)*180}
  const f=FLASKS[P.flaskType];
  zones.push({x:P.x,y:P.y,tx,ty,t:0,dur:0.45,type:P.flaskType,active:false,r:f.radius,dmg:f.dmg,life:f.dur});
  sfx.flask(); updateHUD();
}
function melee(){
  if(P.meleeCd>0)return;
  P.meleeCd=0.45; P.meleeT=0.18;
  sfx.noise(0.1,0.3,1500);
  for(const e of [...enemies]){
    if(dist(P,e)<70){
      const a=angleTo(P,e);
      damageEnemy(e,25*P.meleeMul,'melee',Math.cos(a)*22,Math.sin(a)*22);
      shake(4);
    }
  }
}
function dash(){
  if(P.dashCd>0)return;
  let dx=input.mx,dy=input.my;
  if(dx===0&&dy===0){dx=Math.cos(P.angle);dy=Math.sin(P.angle)}
  const len=Math.hypot(dx,dy)||1;
  P.dashVx=dx/len*620*P.dashPow; P.dashVy=dy/len*620*P.dashPow;
  P.dashT=0.18; P.dashCd=1.1; P.invuln=Math.max(P.invuln,0.25);
  burst(P.x,P.y,'#05d9e8',10,4); sfx.noise(0.15,0.3,2000);
}

// ---------- UPDATE ----------
function update(dt){
  G.time+=dt;
  if(G.comboTimer>0){G.comboTimer-=dt;if(G.comboTimer<=0)G.combo=1}
  // LSD
  G.lsdTimer-=dt;
  if(G.lsdTimer<=0&&G.lsd<=0){G.lsd=5;G.lsdTimer=22+Math.random()*10;sfx.lsd();toast('🌀 ЛСД-ВОЛНА x3 ОЧКИ!')}
  if(G.lsd>0)G.lsd-=dt;
  // фаталити таймер
  if(G.fatalityTarget){
    G.fatalityTimer-=dt;
    if(G.fatalityTimer<=0){G.fatalityTarget=null;$('fatalityPrompt').classList.add('hidden')}
  }
  // спавн
  if(G.waveActive&&G.spawnQueue>0){
    G.spawnTimer-=dt;
    if(G.spawnTimer<=0){
      G.spawnTimer=0.7;
      G.spawnQueue--;
      spawnEnemy(Math.random()<0.25?'human':'raptor');
    }
  }
  if(G.waveActive&&G.spawnQueue<=0&&enemies.length===0) waveCleared();

  // --- игрок ---
  let mx=input.mx,my=input.my;
  if(keys['a']||keys['arrowleft'])mx-=1; if(keys['d']||keys['arrowright'])mx+=1;
  if(keys['w']||keys['arrowup'])my-=1; if(keys['s']||keys['arrowdown'])my+=1;
  const ml=Math.hypot(mx,my); if(ml>1){mx/=ml;my/=ml}
  input.mx=mx;input.my=my;
  if(P.dashT>0){
    P.dashT-=dt; P.x+=P.dashVx*dt; P.y+=P.dashVy*dt;
  } else {
    P.x+=mx*P.speed*dt; P.y+=my*P.speed*dt;
    if(ml>0.1)P.walk+=dt*10;
  }
  P.x=clamp(P.x,P.r,W-P.r); P.y=clamp(P.y,P.r,H-P.r);
  P.fireCd-=dt;P.flaskCd-=dt;P.dashCd-=dt;P.meleeCd-=dt;P.meleeT-=dt;P.invuln-=dt;
  if(P.regen>0)P.hp=Math.min(P.maxHp,P.hp+P.regen*dt);
  if(keys[' '])input.fire=true;

  // прицел
  const tgt=nearestEnemy(520);
  if(tgt)P.angle=angleTo(P,tgt);
  else if(ml>0.1)P.angle=Math.atan2(my,mx);

  // огонь
  if(input.fire&&P.fireCd<=0){
    P.fireCd=0.12/P.fireRate;
    const a=P.angle+(Math.random()-.5)*0.12;
    bullets.push({x:P.x+Math.cos(a)*22,y:P.y+Math.sin(a)*22,vx:Math.cos(a)*520,vy:Math.sin(a)*520,life:0.7,dmg:14*P.dmgMul});
    burst(P.x+Math.cos(a)*26,P.y+Math.sin(a)*26,'#d1f042',2,2);
    sfx.shoot();
  }
  // пули
  for(const b of [...bullets]){
    b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;
    if(b.life<=0){bullets=bullets.filter(x=>x!==b);continue}
    for(const e of [...enemies]){
      if(dist(b,e)<e.r+4){damageEnemy(e,b.dmg,'acid',b.vx*0.02,b.vy*0.02);bullets=bullets.filter(x=>x!==b);break}
    }
  }
  // колбы-зоны
  for(const z of [...zones]){
    if(!z.active){
      z.t+=dt; const k=Math.min(1,z.t/z.dur);
      z.x=z.x+(z.tx-z.x)*k*0.3+ (z.tx-z.x)*0.05; z.y=z.y+(z.ty-z.y)*k*0.3+(z.ty-z.y)*0.05;
      // простая интерполяция полёта
      z.x = P.x + (z.tx-P.x)*k; z.y = P.y + (z.ty-P.y)*k - Math.sin(k*Math.PI)*60;
      if(k>=1){z.active=true;z.life=FLASKS[z.type].dur;sfx.flask();burst(z.tx,z.ty,FLASKS[z.type].color,24,6);shake(3)}
    } else {
      z.life-=dt;
      if(z.type==='bomb'&&z.life<=FLASKS.bomb.dur-0.1){/* мгновенно */}
      for(const e of [...enemies]){
        if(dist(z,e)<z.r){
          const f=FLASKS[z.type];
          if(z.type==='bomb'){damageEnemy(e,f.dmg*P.dmgMul,'bomb',(e.x-z.x)*0.3,(e.y-z.y)*0.3);sfx.explosion();shake(10);flash(.3)}
          else if(z.type==='frost'){e.slow=0.5;damageEnemy(e,f.dmg*dt*3,'frost')}
          else if(z.type==='toxin'){e.poison=1;damageEnemy(e,f.dmg*dt*2,'toxin')}
          else if(z.type==='fire'){e.burn=1;damageEnemy(e,f.dmg*dt*3,'fire')}
          else {damageEnemy(e,f.dmg*dt*3,'acid')}
        }
      }
      if(z.type==='bomb') z.life=0; // бомба одноразовая
      if(z.life<=0)zones=zones.filter(x=>x!==z);
    }
  }
  // --- враги ---
  for(const e of [...enemies]){
    if(e.flash>0)e.flash-=dt;
    if(e.stun>0){e.stun-=dt;continue}
    if(e.poison>0){e.poison-=dt;damageEnemy(e,6*dt,'toxin')}
    if(e.burn>0){e.burn-=dt;damageEnemy(e,8*dt,'fire');if(Math.random()<.3)burst(e.x,e.y,'#ff7a18',1,2)}
    const slowMul=e.slow>0?0.4:1; if(e.slow>0)e.slow-=dt;
    const a=angleTo(e,P); e.angle=a;
    // альфа чардж
    if(e.type==='alpha'){
      e.chargeCd-=dt;
      if(e.chargeCd<=0&&dist(e,P)<260){e.chargeCd=3.5;e.x+=Math.cos(a)*40;e.y+=Math.sin(a)*40;sfx.roar()}
    }
    e.x+=Math.cos(a)*e.speed*slowMul*dt; e.y+=Math.sin(a)*e.speed*slowMul*dt;
    // разделение
    for(const o of enemies){if(o!==e&&dist(e,o)<e.r+o.r){e.x+=(e.x-o.x)*0.02;e.y+=(e.y-o.y)*0.02}}
    e.x=clamp(e.x,e.r,W-e.r);e.y=clamp(e.y,e.r,H-e.r);
    e.atkCd-=dt;
    if(dist(e,P)<e.r+P.r+4&&e.atkCd<=0){
      e.atkCd=0.8;
      if(P.invuln<=0){
        const dmg=(e.type==='alpha'?22:10)*(1-P.armor);
        P.hp-=dmg; P.invuln=0.3; shake(6); flash(.25); sfx.hurt(); vibrate(80); blood(P.x,P.y,10,4);
        if(P.hp<=0){P.hp=0;gameOver()}
      }
    }
  }
  // частицы
  for(const p of [...particles]){
    p.life-=dt; p.x+=p.vx*dt; p.y+=p.vy*dt; p.vy+=(p.grav||0)*dt; p.vx*=0.98;
    if(p.life<=0)particles=particles.filter(x=>x!==p);
  }
  for(const g of [...gibs]){g.life-=dt;g.x+=g.vx*dt;g.y+=g.vy*dt;g.vy+=500*dt;g.vx*=0.96;g.rot+=g.vr*dt;if(g.life<=0)gibs=gibs.filter(x=>x!==g)}
  for(const r of [...ragdolls]){r.update(dt,W,H);if(r.life<=0)ragdolls=ragdolls.filter(x=>x!==r)}
  for(const f of [...floaters]){f.life-=dt;f.y-=30*dt;if(f.life<=0)floaters=floaters.filter(x=>x!==f)}
  if(G.shake>0)G.shake=Math.max(0,G.shake-dt*30);
  updateHUD();
}

// ---------- RENDER ----------
function draw(){
  ctx.clearRect(0,0,W,H);
  ctx.save();
  if(G.shake>0)ctx.translate((Math.random()-.5)*G.shake,(Math.random()-.5)*G.shake);
  if(G.lsd>0){ctx.filter=`hue-rotate(${Math.sin(G.time*3)*60}deg) saturate(1.6)`}
  // пол
  const pat=ctx.createPattern(sprites.floor,'repeat');
  ctx.fillStyle=pat; ctx.fillRect(-20,-20,W+40,H+40);
  // кровь на полу
  for(const d of decals){ctx.globalAlpha=d.a;ctx.drawImage(sprites.blood,d.x-d.r,d.y-d.r,d.r*2,d.r*2)}
  ctx.globalAlpha=1;
  // зоны химии
  for(const z of zones){
    if(!z.active){
      ctx.fillStyle=FLASKS[z.type].color;ctx.beginPath();ctx.arc(z.x,z.y,7,0,7);ctx.fill();
      ctx.fillStyle='rgba(255,255,255,.8)';ctx.fillRect(z.x-1,z.y-10,2,6);
    } else {
      const f=FLASKS[z.type];
      ctx.globalAlpha=0.35;ctx.fillStyle=f.color;ctx.beginPath();ctx.arc(z.x,z.y,z.r,0,7);ctx.fill();
      ctx.globalAlpha=0.5;ctx.drawImage(z.type==='fire'?sprites.glowFire:z.type==='frost'?sprites.glowFrost:z.type==='toxin'?sprites.glowToxin:sprites.glowAcid,z.x-z.r,z.y-z.r,z.r*2,z.r*2);
      ctx.globalAlpha=1;
    }
  }
  // рэгдоллы
  for(const r of ragdolls)r.draw(ctx);
  // гибы
  for(const g of gibs){ctx.save();ctx.translate(g.x,g.y);ctx.rotate(g.rot);ctx.fillStyle='#a00';ctx.fillRect(-g.w/2,-g.h/2,g.w,g.h);ctx.restore()}
  // враги
  for(const e of enemies){
    ctx.save();ctx.translate(e.x,e.y);ctx.rotate(e.angle);
    const spr=e.type==='alpha'?sprites.alpha:e.type==='human'?sprites.human:(e.flash>0?sprites.raptorHurt:sprites.raptor);
    const s=e.type==='alpha'?2.2:1.6;
    const w=spr.width*s*0.9,h=spr.height*s*0.9;
    // тень
    ctx.fillStyle='rgba(0,0,0,.4)';ctx.beginPath();ctx.ellipse(0,10,w*0.4,h*0.25,0,0,7);ctx.fill();
    ctx.drawImage(spr,-w/2,-h/2,w,h);
    if(e.stun>0){ctx.fillStyle='#ff0';ctx.font='14px monospace';ctx.fillText('💫',-7,-h/2-4)}
    if(e.burn>0){ctx.drawImage(sprites.glowFire,-20,-20,40,40)}
    ctx.restore();
    // HP
    if(e.hp<e.maxHp){
      ctx.fillStyle='#000';ctx.fillRect(e.x-20,e.y-e.r-12,40,5);
      ctx.fillStyle='#ff3131';ctx.fillRect(e.x-20,e.y-e.r-12,40*Math.max(0,e.hp/e.maxHp),5);
    }
  }
  // игрок
  if(G.state==='playing'||G.state==='pause'){
    ctx.save();ctx.translate(P.x,P.y);
    if(P.invuln>0&&Math.floor(G.time*20)%2===0)ctx.globalAlpha=0.5;
    ctx.fillStyle='rgba(0,0,0,.4)';ctx.beginPath();ctx.ellipse(0,12,16,7,0,0,7);ctx.fill();
    ctx.rotate(P.angle);
    const bob=Math.sin(P.walk)*2;
    ctx.drawImage(sprites.player,-24,-24+bob,48,48);
    // оружие
    ctx.fillStyle='#333';ctx.fillRect(14,-3,20,6);
    ctx.fillStyle='#d1f042';ctx.fillRect(30,-2,5,4);
    if(P.meleeT>0){ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.beginPath();ctx.arc(20,0,34,-0.6,0.6);ctx.stroke()}
    ctx.restore();
    ctx.globalAlpha=1;
  }
  // пули
  for(const b of bullets){ctx.fillStyle='#d1f042';ctx.beginPath();ctx.arc(b.x,b.y,4,0,7);ctx.fill();ctx.drawImage(sprites.glowAcid,b.x-10,b.y-10,20,20)}
  // частицы
  for(const p of particles){ctx.globalAlpha=Math.max(0,p.life/p.max);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,7);ctx.fill()}
  ctx.globalAlpha=1;
  // флоатеры
  ctx.font='bold 14px monospace';ctx.textAlign='center';
  for(const f of floaters){ctx.globalAlpha=f.life;ctx.fillStyle=f.color;ctx.fillText(f.text,f.x,f.y)}
  ctx.globalAlpha=1;ctx.textAlign='left';
  // LSD фейки
  if(G.lsd>0){
    ctx.globalAlpha=0.25;ctx.fillStyle='#ff2a6d';
    ctx.font='bold 20px monospace';ctx.fillText('🌀 ОНИ ВЕЗДЕ 🌀',W/2-80,80);
    ctx.globalAlpha=1;
  }
  ctx.restore();
  ctx.filter='none';
  // виньетка при низком HP
  if(P.hp<30&&G.state==='playing'){ctx.fillStyle=`rgba(255,0,0,${0.15+Math.sin(G.time*6)*0.08})`;ctx.fillRect(0,0,W,H)}
}

// ---------- HUD / UI ----------
function updateHUD(){
  $('hpFill').style.width=Math.max(0,P.hp/P.maxHp*100)+'%';
  $('hpText').textContent=`❤️ ${Math.ceil(P.hp)}/${P.maxHp}`;
  $('chemFill').style.width=(P.flasks/P.maxFlasks*100)+'%';
  $('chemText').textContent=`🧪 ${P.flasks}/${P.maxFlasks} • ${FLASKS[P.flaskType].icon}`;
  $('combo').textContent=`x${G.combo.toFixed(1)} COMBO`;
  $('waveLabel').textContent=`ВОЛНА ${G.wave}/${chapter().waves}`;
  $('scoreLabel').textContent=G.score;
  $('chapterLabel').textContent=chapter().title;
  if(G.boss)$('bossFill').style.width=Math.max(0,G.boss.hp/G.boss.maxHp*100)+'%';
}
function hideAllScreens(){
  for(const id of ['menu','how','storyScreen','dialog','upgrade','pause','gameover','victory'])$(id).classList.add('hidden');
}
function showDialog(lines,cb){
  G.state='dialog'; G.dialogIdx=0; G.dialogCb=cb;
  hideAllScreens(); $('dialog').classList.remove('hidden');
  $('hud').classList.add('hidden'); $('touchUI').classList.add('hidden');
  showDlgLine(lines);
}
function showDlgLine(lines){
  const ch=chapter();
  $('dlgChapter').textContent=ch.title;
  const l=lines[G.dialogIdx];
  $('dlgName').textContent=l.name; $('dlgText').textContent=l.text;
}
$('dialog').addEventListener('click',()=>{
  const lines=chapter().dialog; G.dialogIdx++;
  if(G.dialogIdx>=lines.length){$('dialog').classList.add('hidden');const cb=G.dialogCb;G.dialogCb=null;if(cb)cb()}
  else showDlgLine(lines);
});

// ---------- INPUT ----------
const joyBase=$('joyBase'),joyKnob=$('joyKnob');
function joyPos(e){
  const r=joyBase.getBoundingClientRect();const cx=r.left+r.width/2,cy=r.top+r.height/2;
  let dx=e.clientX-cx,dy=e.clientY-cy;const d=Math.hypot(dx,dy),max=45;
  if(d>max){dx=dx/d*max;dy=dy/d*max}
  joyKnob.style.transform=`translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  input.mx=dx/max;input.my=dy/max;
}
joyBase.addEventListener('pointerdown',e=>{input.joyId=e.pointerId;joyBase.setPointerCapture(e.pointerId);joyPos(e)});
joyBase.addEventListener('pointermove',e=>{if(e.pointerId===input.joyId)joyPos(e)});
const joyEnd=e=>{if(e.pointerId===input.joyId){input.joyId=null;input.mx=0;input.my=0;joyKnob.style.transform='translate(-50%,-50%)'}};
joyBase.addEventListener('pointerup',joyEnd);joyBase.addEventListener('pointercancel',joyEnd);

function bindHold(id,down,up){
  const el=$(id);
  el.addEventListener('pointerdown',e=>{e.preventDefault();down()});
  el.addEventListener('pointerup',()=>up&&up()); el.addEventListener('pointerleave',()=>up&&up());
}
bindHold('btnFire',()=>input.fire=true,()=>input.fire=false);
bindHold('btnFlask',()=>throwFlask());
bindHold('btnDash',()=>dash());
bindHold('btnMelee',()=>melee());

window.addEventListener('keydown',e=>{
  keys[e.key.toLowerCase()]=true;
  if(e.key===' ')e.preventDefault();
  if(e.key.toLowerCase()==='e')throwFlask();
  if(e.key.toLowerCase()==='f')melee();
  if(e.key==='Shift')dash();
  if(e.key.toLowerCase()==='p'&&G.state==='playing')pauseGame();
  const map={'1':'acid','2':'fire','3':'frost','4':'toxin','5':'bomb'};
  if(map[e.key])selectFlask(map[e.key]);
});
window.addEventListener('keyup',e=>{keys[e.key.toLowerCase()]=false;if(e.key===' ')input.fire=false});

function selectFlask(t){
  P.flaskType=t;
  document.querySelectorAll('.flask-btn').forEach(b=>b.classList.toggle('active',b.dataset.flask===t));
  sfx.ui();
}
document.querySelectorAll('.flask-btn').forEach(b=>b.addEventListener('click',()=>selectFlask(b.dataset.flask)));

function pauseGame(){if(G.state!=='playing')return;G.state='pause';$('pause').classList.remove('hidden')}
function resumeGame(){if(G.state!=='pause')return;G.state='playing';$('pause').classList.add('hidden')}
$('pauseBtn').addEventListener('click',pauseGame);
$('resumeBtn').addEventListener('click',resumeGame);
$('restartBtn').addEventListener('click',()=>{hideAllScreens();resetGame()});
$('quitBtn').addEventListener('click',toMenu);
$('soundBtn').addEventListener('click',()=>{sfx.enabled=!sfx.enabled;$('soundBtn').textContent=sfx.enabled?'🔊':'🔇'});

function toMenu(){
  G.state='menu';hideAllScreens();$('menu').classList.remove('hidden');
  $('hud').classList.add('hidden');$('touchUI').classList.add('hidden');
  enemies=[];ragdolls=[];particles=[];
}
$('playBtn').addEventListener('click',()=>{sfx.init();sfx.resume();sfx.ui();resetGame()});
$('howBtn').addEventListener('click',()=>{$('how').classList.remove('hidden')});
document.querySelector('.close-how').addEventListener('click',()=>$('how').classList.add('hidden'));
$('storyBtn').addEventListener('click',()=>{$('storyText').textContent=STORY_INTRO;$('storyScreen').classList.remove('hidden')});
document.querySelector('.close-story').addEventListener('click',()=>$('storyScreen').classList.add('hidden'));
$('retryBtn').addEventListener('click',()=>{hideAllScreens();resetGame()});
$('goMenuBtn').addEventListener('click',toMenu);
$('winAgainBtn').addEventListener('click',()=>{hideAllScreens();resetGame()});
$('winMenuBtn').addEventListener('click',toMenu);
document.addEventListener('pointerdown',()=>{sfx.init();sfx.resume()},{once:true});

// ---------- LOOP ----------
let last=performance.now();
function loop(now){
  requestAnimationFrame(loop);
  let dt=Math.min(0.033,(now-last)/1000); last=now;
  dt*=G.slowmo;
  if(G.state==='playing')update(dt);
  else if(G.state==='menu'){ // фоновая анимация меню
    if(Math.random()<0.02)particles.push({x:Math.random()*W,y:H,vx:0,vy:-40-Math.random()*40,life:3,max:3,r:2,color:'#ff2a6d',grav:0});
    for(const p of [...particles]){p.life-=dt;p.y+=p.vy*dt;if(p.life<=0)particles=particles.filter(x=>x!==p)}
  }
  draw();
}
requestAnimationFrame(loop);
updateHUD();
