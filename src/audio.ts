import { WORLDS } from './content.ts';
import type { WorldId } from './content.ts';
import type { Settings } from './save.ts';
import type { RunEvent } from './run.ts';

const SWING = [0, .56, 1, 1.54, 2, 2.50, 3, 3.55];
const bass = [0,0,2,0,3,0,4,2];
const notes = [0,-1,2,1,4,-1,3,1,0,2,-1,4,3,1,-1,2];
const base = { jungle:146.83,city:164.81,frost:196,egypt:130.81,neon:110,volcano:98 };
const patterns = {
  jungle: {tempo:108,wave:'sine', drum:105},
  city: {tempo:112,wave:'triangle',drum:124},
  frost: {tempo:84,wave:'sine',drum:152},
  egypt: {tempo:100,wave:'triangle',drum:87},
  neon: {tempo:128,wave:'sawtooth',drum:68},
  volcano: {tempo:98,wave:'triangle',drum:47},
} as const;

export class Sound {
  private context?: AudioContext;
  private music?: GainNode;
  private effects?: GainNode;
  private noise?: AudioBuffer;
  private world:WorldId='jungle';
  private next=0;
  private beat=0;
  private enabled=false;
  private lastPickup=-1;
  private settings:Settings;

  constructor(settings:Settings) { this.settings=settings; }

  async unlock() {
    try {
      if(!this.context){
        const AudioClass=window.AudioContext??(window as Window & {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
        if(!AudioClass) return;
        const context=new AudioClass();
        this.context=context;
        this.music=context.createGain();this.effects=context.createGain();
        this.music.connect(context.destination);this.effects.connect(context.destination);
        this.noise=context.createBuffer(1,context.sampleRate,context.sampleRate);
        const data=this.noise.getChannelData(0);
        for(let i=0;i<data.length;i++) data[i]=Math.random()*2-1;
        this.setSettings(this.settings);
      }
      await this.context.resume();
      this.next=this.context.currentTime+.035;
    } catch { /* The next interaction can retry unlocking audio. */ }
  }

  setSettings(settings:Settings) {
    this.settings=settings;
    const ctx=this.context;
    if(!ctx||!this.music||!this.effects) return;
    this.music.gain.setTargetAtTime(settings.mute?0:settings.music*.54,ctx.currentTime,.035);
    this.effects.gain.setTargetAtTime(settings.mute?0:settings.effects*.55,ctx.currentTime,.035);
  }

  setWorld(world:WorldId) { this.world=world;this.beat=0;this.next=this.context?.currentTime??0; }

  pause(paused:boolean) {
    this.enabled=!paused;
    if(paused&&this.context) void this.context.suspend().catch(()=>{});
    if(!paused&&this.context) {
      this.next=this.context.currentTime+.036;
      void this.context.resume().catch(()=>{});
    }
  }

  private tone(from:number,to:number,start:number,duration:number,gain:number,wave:OscillatorType,music=false) {
    if(!this.context||!this.music||!this.effects) return;
    const osc=this.context.createOscillator();
    const envelope=this.context.createGain();
    osc.type=wave;
    osc.frequency.setValueAtTime(from,start);
    osc.frequency.exponentialRampToValueAtTime(to,start+duration*.8);
    envelope.gain.setValueAtTime(.0001,start);
    envelope.gain.exponentialRampToValueAtTime(gain,start+.009);
    envelope.gain.exponentialRampToValueAtTime(.0001,start+duration);
    osc.connect(envelope).connect(music?this.music:this.effects);
    osc.start(start);osc.stop(start+duration+.015);
    osc.onended=()=>{osc.disconnect();envelope.disconnect();};
  }

  private air(start:number,duration:number,gain:number,frequency:number,music=false) {
    if(!this.context||!this.noise||!this.music||!this.effects) return;
    const source=this.context.createBufferSource();
    const filter=this.context.createBiquadFilter();
    const envelope=this.context.createGain();
    source.buffer=this.noise;
    filter.type='bandpass';filter.frequency.value=frequency;filter.Q.value=.76;
    envelope.gain.setValueAtTime(gain,start);
    envelope.gain.exponentialRampToValueAtTime(.0001,start+duration);
    source.connect(filter).connect(envelope).connect(music?this.music:this.effects);
    source.start(start,Math.random()*.33,duration);
    source.onended=()=>{source.disconnect();filter.disconnect();envelope.disconnect();};
  }

  step() {
    if(!this.enabled||!this.context||this.context.state!=='running'||this.settings.mute) return;
    const now=this.context.currentTime;
    const world=WORLDS[this.world];
    const pattern=patterns[this.world];
    if(this.next<now-.13) this.next=now+.018;
    while(this.next<now+.13){
      const n=this.beat++%32;
      const sequence=notes[(n+(this.world==='frost'?3:0))%notes.length];
      if(sequence>=0){
        const note=base[this.world]*2**(1+world.music[sequence]/12);
        this.tone(note,note*.991,this.next,.24,.094,pattern.wave,true);
        if(this.world==='frost'||this.world==='jungle') this.tone(note*2,note*1.99,this.next+.027,.19,.028,'sine',true);
      }
      if(n%4===0){
        const note=base[this.world]*2**(world.music[bass[n/4]]/12);
        this.tone(note,note*.98,this.next,.31,.103,this.world==='neon'?'triangle':'sine',true);
        this.tone(pattern.drum,pattern.drum*.35,this.next,.12,.15,'sine',true);
      }
      if(n%4===2) this.air(this.next,.13,.075,this.world==='frost'?3900:850,true);
      if(n%8===5) this.tone(1270,950,this.next,.13,.031,'sine',true);
      const a=n%8;
      this.next+=(a===7?4-SWING[7]:SWING[a+1]-SWING[a])*60/pattern.tempo;
    }
  }

  foot() {
    if(!this.context||this.context.state!=='running'||this.settings.mute) return;
    const pitch = {jungle:360,city:1420,frost:1180,egypt:720,neon:1850,volcano:220};
    this.air(this.context.currentTime,.078,.079,pitch[this.world]);
  }

  effect(event:RunEvent) {
    if(!this.context||this.context.state!=='running'||this.settings.mute) return;
    const t=this.context.currentTime;
    switch(event){
      case 'banana':
        if(t-this.lastPickup>.045){ this.tone(740,1110,t,.13,.16,'sine'); this.lastPickup=t; }
        break;
      case 'gold': case 'record': case 'win':
        [523,659,784,1047].forEach((f,i)=>this.tone(f,f*1.007,t+i*.084,.36,.17,'triangle'));
        break;
      case 'boost': this.tone(260,960,t,.30,.12,'triangle'); this.tone(440,1100,t+.07,.28,.12,'sine'); break;
      case 'jump': case 'vine': this.tone(148,420,t,.19,.13,'triangle'); break;
      case 'land': this.air(t,.20,.20,440); break;
      case 'slide': this.air(t,.24,.25,490); break;
      case 'hit': this.air(t,.27,.37,270);this.tone(127,42,t,.28,.27,'triangle'); break;
      case 'chase': this.tone(180,76,t,.32,.12,'sawtooth'); break;
      case 'trick': this.tone(390,520,t,.16,.11,'sine'); break;
    }
  }
}
