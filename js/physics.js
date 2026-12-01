// Собственный физический движок: verlet-частицы, рэгдолл, столкновения
export class Particle{
  constructor(x,y,mass=1){this.x=x;this.y=y;this.px=x;this.py=y;this.mass=mass;this.vx=0;this.vy=0;this.pinned=false;this.radius=6}
  update(dt,gravity=900){
    if(this.pinned)return;
    const vx=(this.x-this.px)*0.99, vy=(this.y-this.py)*0.99;
    this.px=this.x;this.py=this.y;
    this.x+=vx;this.y+=vy+gravity*dt*dt*this.mass;
    this.vx=vx/dt;this.vy=vy/dt;
  }
  applyForce(fx,fy){this.x+=fx*0.016;this.y+=fy*0.016}
}
export class Constraint{
  constructor(a,b,rest){this.a=a;this.b=b;this.rest=rest}
  solve(){
    const dx=this.b.x-this.a.x,dy=this.b.y-this.a.y;
    const d=Math.hypot(dx,dy)||0.001;
    const diff=(d-this.rest)/d*0.5;
    if(!this.a.pinned){this.a.x+=dx*diff;this.a.y+=dy*diff}
    if(!this.b.pinned){this.b.x-=dx*diff;this.b.y-=dy*diff}
  }
}
export class Ragdoll{
  constructor(x,y,scale=1){
    this.parts=[];this.cons=[];
    const mk=(ox,oy)=>{const p=new Particle(x+ox*scale,y+oy*scale);p.radius=7*scale;this.parts.push(p);return p};
    this.head=mk(14,0);this.chest=mk(0,0);this.hip=mk(-12,0);
    this.armF=mk(2,14);this.armB=mk(2,-14);this.legF=mk(-16,10);this.legB=mk(-16,-10);this.tail=mk(-28,0);
    this.cons.push(new Constraint(this.head,this.chest,14*scale));
    this.cons.push(new Constraint(this.chest,this.hip,12*scale));
    this.cons.push(new Constraint(this.chest,this.armF,14*scale));
    this.cons.push(new Constraint(this.chest,this.armB,14*scale));
    this.cons.push(new Constraint(this.hip,this.legF,14*scale));
    this.cons.push(new Constraint(this.hip,this.legB,14*scale));
    this.cons.push(new Constraint(this.hip,this.tail,16*scale));
    this.life=6; // сек
  }
  explode(fx,fy,power=14){
    for(const p of this.parts){p.x+=fx*power*(0.5+Math.random());p.y+=fy*power*(0.5+Math.random())}
  }
  update(dt,W,H){
    for(const p of this.parts)p.update(dt,700);
    for(let i=0;i<3;i++)for(const c of this.cons)c.solve();
    for(const p of this.parts){
      p.x=Math.max(p.radius,Math.min(W-p.radius,p.x));
      p.y=Math.max(p.radius,Math.min(H-p.radius,p.y));
    }
    this.life-=dt;
  }
  draw(ctx){
    ctx.save();ctx.globalAlpha=Math.max(0,Math.min(1,this.life));
    ctx.strokeStyle='#7a1a1a';ctx.lineWidth=5;ctx.lineCap='round';
    for(const c of this.cons){ctx.beginPath();ctx.moveTo(c.a.x,c.a.y);ctx.lineTo(c.b.x,c.b.y);ctx.stroke()}
    ctx.fillStyle='#8a2a2a';
    for(const p of this.parts){ctx.beginPath();ctx.arc(p.x,p.y,p.radius,0,7);ctx.fill()}
    ctx.restore();
  }
}
export function circleCollide(a,b){
  const dx=b.x-a.x,dy=b.y-a.y;const d=Math.hypot(dx,dy);const min=a.r+b.r;
  if(d<min&&d>0){const push=(min-d)/d;const nx=dx*push,ny=dy*push;a.x-=nx*0.5;a.y-=ny*0.5;b.x+=nx*0.5;b.y+=ny*0.5;return true}
  return false;
}
export function clamp(v,a,b){return Math.max(a,Math.min(b,v))}
export function dist(a,b){return Math.hypot(b.x-a.x,b.y-a.y)}
export function angleTo(a,b){return Math.atan2(b.y-a.y,b.x-a.x)}
