// Процедурный звук на WebAudio — без файлов
export class SoundFX{
  constructor(){this.ctx=null;this.enabled=true;this.master=null}
  init(){if(this.ctx)return;try{this.ctx=new (window.AudioContext||window.webkitAudioContext)();this.master=this.ctx.createGain();this.master.gain.value=0.35;this.master.connect(this.ctx.destination)}catch(e){}}
  resume(){if(this.ctx&&this.ctx.state==='suspended')this.ctx.resume()}
  tone(freq,dur,type='square',vol=0.5,slide=0){
    if(!this.ctx||!this.enabled)return;
    const t=this.ctx.currentTime;const o=this.ctx.createOscillator();const g=this.ctx.createGain();
    o.type=type;o.frequency.setValueAtTime(freq,t);
    if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(20,freq+slide),t+dur);
    g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(0.001,t+dur);
    o.connect(g);g.connect(this.master);o.start(t);o.stop(t+dur);
  }
  noise(dur=0.15,vol=0.4,freq=1000){
    if(!this.ctx||!this.enabled)return;
    const t=this.ctx.currentTime;const len=this.ctx.sampleRate*dur;const buf=this.ctx.createBuffer(1,len,this.ctx.sampleRate);
    const d=buf.getChannelData(0);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*(1-i/len);
    const src=this.ctx.createBufferSource();src.buffer=buf;
    const f=this.ctx.createBiquadFilter();f.type='lowpass';f.frequency.value=freq;
    const g=this.ctx.createGain();g.gain.value=vol;
    src.connect(f);f.connect(g);g.connect(this.master);src.start(t);
  }
  shoot(){this.tone(880,0.08,'square',0.25,-600);this.noise(0.06,0.2,3000)}
  hit(){this.noise(0.12,0.5,800);this.tone(120,0.12,'sawtooth',0.4,-60)}
  kill(){this.tone(200,0.3,'sawtooth',0.5,-150);this.noise(0.25,0.5,500)}
  fatality(){this.tone(60,0.5,'sawtooth',0.7,-30);this.noise(0.4,0.7,400);setTimeout(()=>this.tone(40,0.6,'square',0.6,-20),120)}
  flask(){this.tone(600,0.15,'sine',0.3,400);this.noise(0.2,0.3,2000)}
  explosion(){this.noise(0.6,0.9,300);this.tone(50,0.6,'sine',0.8,-20)}
  hurt(){this.tone(180,0.15,'square',0.4,-80)}
  pickup(){this.tone(660,0.1,'sine',0.3,220);setTimeout(()=>this.tone(880,0.12,'sine',0.3,220),80)}
  ui(){this.tone(440,0.07,'sine',0.2,110)}
  roar(){this.tone(90,0.7,'sawtooth',0.6,40);this.noise(0.5,0.4,600)}
  lsd(){this.tone(300,0.4,'sine',0.2,600);setTimeout(()=>this.tone(500,0.4,'sine',0.2,-300),200)}
}
