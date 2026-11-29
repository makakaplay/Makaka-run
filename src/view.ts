import * as T from 'three';
import { DECKS, laneHeight, laneX, random32 } from './course.ts';
import type { Boost, Branch, Deck, Hazard, Row } from './course.ts';
import { POWERS, SKINS, WORLDS } from './content.ts';
import type { Skin, WorldId } from './content.ts';
import { bananaGeometry, bananaMaterial, common, group, Macaque, mesh, paint } from './model.ts';
import type { Pose } from './model.ts';
import { buildChunk, CHUNK_SIZE, stage, syncFloor } from './scenery.ts';
import type { Run, RunEvent } from './run.ts';
import type { Settings } from './save.ts';
import { icon } from './icons.ts';

const MENU_RADIUS = 7;
const FAR_TRACK = 130;
const SUN_DIRECTIONS = [
  [8,14,6], [-13,10,2], [11,6,-12], [-6,15,10],
] as const;
const boostMaterial = Object.fromEntries(Object.entries(POWERS).map(([id,power]) =>
  [id,paint(Number('0x'+power.tint.slice(1)),.57,.18)]));
const particlesMax = 170;
const boostBadges = new Map<Boost,T.SpriteMaterial>();

function boostBadge(id:Boost) {
  const cached=boostBadges.get(id);
  if(cached) return cached;
  const power=POWERS[id];
  const symbol=icon(power.icon,60).replace('viewBox=', 'x="10" y="12" viewBox=').replaceAll('currentColor',power.tint);
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 310 88" width="620" height="176">
    <rect x="4" y="4" width="302" height="80" rx="19" fill="#101921" stroke="${power.tint}" stroke-width="5"/>
    ${symbol}<text x="80" y="55" font-size="29" font-weight="bold" fill="#fffdfa" font-family="Arial,sans-serif">${power.name}</text>
  </svg>`;
  const map=new T.TextureLoader().load('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg));
  map.colorSpace=T.SRGBColorSpace;
  const material=new T.SpriteMaterial({map,transparent:true,depthWrite:false,toneMapped:false});
  boostBadges.set(id,material);
  return material;
}

function deckModel(kind:Deck['kind'], id:WorldId) {
  const root=new T.Group();
  const {width,height,length}=DECKS[kind];
  const world=WORLDS[id];
  const trim=paint(world.edge);
  mesh(root,common.box,paint(world.ground),0,height*.43,0,width*.96,height*.86,length*.98);
  mesh(root,common.box,trim,0,height-.10,0,width,.20,length);
  for(const side of [-1,1]){
    mesh(root,common.box,trim,side*width*.44,height*.42,0,.16,height*.83,length);
    if(kind==='terrace'){
      const panel=mesh(root,common.box,paint(world.accent,.22),side*.43,height*.45,length*.494,.34,.34,.08);
      panel.rotation.z=Math.PI/4;
    }
  }
  for(let i=0;i<6;i++){
    mesh(root,common.box,paint(world.accent,.10),0,height-.011,length*(.46-i*.18),width*.84,.024,.045);
  }
  return root;
}

function shadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const fill = ctx.createRadialGradient(32,32,2,32,32,31);
  fill.addColorStop(0,'rgba(22,16,13,.86)');
  fill.addColorStop(.48,'rgba(22,16,13,.40)');
  fill.addColorStop(1,'rgba(22,16,13,0)');
  ctx.fillStyle=fill;
  ctx.fillRect(0,0,64,64);
  return new T.CanvasTexture(canvas);
}

function hazardModel(type: Hazard,id: WorldId) {
  const theme = WORLDS[id];
  const model = new T.Group();
  const tint = paint(theme.edge);
  const mark = paint(id==='neon'?0x82ece7:0xfda850,.32);
  const dark = paint(theme.ground);
  const surface = paint(id==='jungle'?0x806743:id==='frost'?0x9ac3dd:id==='city'?0xa47666:id==='egypt'?0xc1955a:id==='neon'?0x4e4166:0x685354);
  if(type==='barrel'){
    for(const x of [-.53,.53]){
      mesh(model,common.disc,surface,x,.35,0,.43,.70,.43);
      mesh(model,common.disc,tint,x,.703,0,.40,.045,.40);
      for(const y of [.15,.54]) mesh(model,common.disc,dark,x,y,0,.444,.083,.444);
      mesh(model,common.box,mark,x,.35,.43,.32,.15,.04);
    }
  }
  if(type==='beam'){
    for(const x of [-1.13,1.13]){
      mesh(model,common.box,dark,x,1.14,0,.15,2.27,.37);
      mesh(model,common.stone,tint,x,2.25,0,.21,.23,.29);
    }
    mesh(model,common.box,surface,0,1.65,0,2.42,.39,.56);
    for(const x of [-.74,0,.74]){
      mesh(model,common.box,mark,x,1.62,.29,.31,.072,.042).rotation.z=-.42;
      mesh(model,common.box,mark,x,1.62,.29,.31,.072,.042).rotation.z=.42;
    }
  }
  if(type==='pillar'){
    mesh(model,common.box,dark,0,.17,0,2.12,.32,1.3);
    mesh(model,common.box,surface,0,1.25,0,1.94,2.14,1.13);
    mesh(model,common.box,tint,0,2.32,0,2.09,.2,1.27);
    for(const x of [-.59,0,.59]) mesh(model,common.box,mark,x,1.18,.58,.21,.21,.046).rotation.z=Math.PI/4;
  }
  if(type==='wall') {
    if (id==='city'||id==='neon') {
      mesh(model,common.box,surface,0,1.04,0,2.10,1.84,2.25);
      mesh(model,common.box,tint,0,2.11,-.07,1.91,.40,1.65);
      mesh(model,common.box,paint(0x365068,.11),0,1.98,1.065,1.55,.55,.07);
      for(const side of [-1,1]) {
        mesh(model,common.box,mark,side*.65,.66,1.16,.48,.19,.07);
        for(const z of [-.66,.66]) mesh(model,common.disc,dark,side*.976,.28,z,.30,.27,.30).rotation.z=Math.PI/2;
      }
    } else {
      for(let i=0;i<4;i++){
        const size=1-i*.095;
        const b=mesh(model,common.stone,i%3===0?tint:surface,0,.33+i*.55,(i%2-.5)*.09,1.24*size,.56,.74);
        b.rotation.set(.05*i,.31*i,.06*i);
      }
      mesh(model,common.box,mark,0,1.48,.72,.45,.45,.062).rotation.z=Math.PI/4;
      mesh(model,common.box,dark,0,.11,0,2.39,.20,1.68);
    }
  }
  if(type==='log') {
    const log=mesh(model,common.tube,surface,0,.36,0,.405,2.12,.405);
    log.rotation.z=Math.PI/2;
    for (const side of [-1,1]) {
      const cap=mesh(model,common.disc,tint,side*1.049,.36,0,.356,.037,.356);
      cap.rotation.z=Math.PI/2;
      for(const s of [.19,.27]) mesh(model,common.ring,dark,side*1.068,.36,0,s,s,.60).rotation.y=Math.PI/2;
    }
    for(let i=0;i<3;i++) mesh(model,common.box,mark,(i-1)*.52,.29,.403,.29,.12,.047).rotation.z=.38;
  }
  if(type==='gate') {
    for(const side of [-1,1]) {
      mesh(model,common.box,dark,side*1.11,.98,0,.23,1.93,.28);
      mesh(model,common.box,tint,side*1.11,1.9,0,.34,.25,.36);
    }
    mesh(model,common.box,surface,0,1.69,0,2.43,.54,.56);
    for(let i=0;i<5;i++) mesh(model,common.box,mark,(i-2)*.39,1.70,.293,.19,.31,.043).rotation.z=-.52;
  }
  if(type==='gap'){
    mesh(model,common.box,paint(id==='volcano'?0xf14620:0x1b241d,id==='volcano'?.34:0),0,-.53,0,2.49,.026,3.74);
    for(const side of [-1,1]){
      for(let i=0;i<4;i++){
        const edge=mesh(model,common.box,tint,(i-1.5)*.605,.095,side*(1.91+i%3*.08),.61,.12,.21+i%2*.12);
        edge.rotation.y=(i-1.5)*.16;
      }
    }
  }
  return model;
}

function routeModel(route: Branch,id:WorldId) {
  const root = new T.Group();
  const height = route.end-route.start;
  const world=WORLDS[id];
  const edge=paint(world.edge), floor=paint(world.path), trim=paint(world.accent,.28);
  if(route.kind==='roof') {
    for(let i=0;i<24;i++) {
      const along=(i+.5)*height/24;
      const at=route.start+along;
      const y=laneHeight(at,laneX(route.lane),[route]);
      const previous=laneHeight(at-.15,laneX(route.lane),[route]);
      const next=laneHeight(at+.15,laneX(route.lane),[route]);
      const plank=mesh(root,common.box,i%4===0?edge:floor,0,y-.06,-along,2.08,.12,height/24+.025);
      plank.rotation.x=Math.atan2(next-previous,.30);
      if(i%4===1&&y>.35) {
        for(const side of [-1,1]) {
          mesh(root,common.box,edge,side*1.01,y*.5,-along,.13,y,.18);
          mesh(root,common.stone,trim,side*1.04,y+.11,-along,.11,.14,.14);
        }
      }
    }
  } else if(route.kind==='vine') {
    for(let i=0;i<5;i++){
      const y=5.1-Math.sin(i/4*Math.PI)*.58;
      const knot=mesh(root,common.tube,paint(0x618756),0,y*.5+1.42,-5-i*4.5,.071,y-1.2,.071);
      knot.rotation.z=Math.sin(i*1.3)*.15;
      mesh(root,common.ball,trim,.05,2.07,-5-i*4.5,.17,.18,.15);
    }
    mesh(root,common.box,edge,0,5.73,-height*.5,.27,.26,height*.7);
  } else {
    mesh(root,common.box,edge,0,.02,-height*.5,1.86,.06,height*.62);
    for(const side of [-1,1]){
      for(let i=0;i<5;i++) mesh(root,common.stone,trim,side*.96,.16,-6-i*4,.12,.21,.13);
    }
  }
  return root;
}

function pursuer(id: WorldId) {
  const model = new T.Group();
  const world=WORLDS[id];
  const shell=paint(world.edge);
  const eye=paint(0xff5e3f,.65);
  const body=id==='city'||id==='neon'?common.box:id==='egypt'?common.fine:common.stone;
  const main=mesh(model,body,shell,0,1.05,0,1.07,.76,1.08);
  main.rotation.y=.13;
  mesh(model,common.stone,paint(world.ground),0,1.69,-.23,.72,.67,.66);
  for(const side of [-1,1]){
    mesh(model,common.stone,eye,side*.26,1.73,-.77,.12,.11,.12);
    mesh(model,body,shell,side*1.04,1.19,.03,.44,.53,.59).rotation.z=side*.49;
    if(id==='city'||id==='neon'||id==='egypt') mesh(model,common.ring,eye,side*1.09,1.28,0,.49,.49,.49).rotation.x=Math.PI/2;
    else mesh(model,common.stone,shell,side*.53,.38,-.18,.31,.47,.46);
  }
  return model;
}

export class View {
  readonly renderer: T.WebGLRenderer;
  readonly scene = new T.Scene();
  readonly camera = new T.PerspectiveCamera(46, 1, .07, 230);
  readonly mascot: Macaque;
  quality = 1;
  fps = 60;
  averageMs = 16.7;
  private readonly routeContainer = group(this.scene);
  private readonly track = group(this.scene);
  private readonly key = new T.DirectionalLight(0xffe2a8,2.41);
  private readonly fill = new T.HemisphereLight(0xd4e7bd,0x493422,1.84);
  private readonly rim = new T.DirectionalLight(0xa1dbb4,1.02);
  private readonly heroLight = new T.PointLight(0xffd0a0,23,7.5,2);
  private readonly sunMarker = new T.Mesh(common.ball,new T.MeshBasicMaterial({color:0xffedaa,fog:false}));
  private readonly marker = new T.Object3D();
  private readonly stageSlot = group(this.scene);
  private readonly pursuerSlot = group(this.scene);
  private readonly shadow: T.Mesh;
  private readonly boostAura: T.Mesh<T.TorusGeometry,T.MeshBasicMaterial>;
  private readonly dust: T.Points;
  private readonly sparks: T.Points;
  private readonly sparkPositions = new Float32Array(particlesMax*3);
  private readonly sparkVelocity = new Float32Array(particlesMax*3);
  private readonly sparkLives = new Float32Array(particlesMax);
  private readonly dustPositions = new Float32Array(120*3);
  private readonly chunks: {index:number; root:T.Group}[] = [];
  private readonly templates: T.Group[] = [];
  private readonly hazardTemplates = new Map<Hazard,T.Group>();
  private readonly routeTemplates = new Map<string,T.Group>();
  private readonly deckTemplates = new Map<Deck['kind'],T.Group>();
  private readonly rows = new Map<Row,{root:T.Group; items:T.Object3D[]}>();
  private readonly background = new T.Color();
  private readonly fog = new T.FogExp2(0x699570,.019);
  private readonly rand = random32(348565);
  private nextParticle = 0;
  private hitFlash = 0;
  private land = 0;
  private trick = 0;
  private time = 0;
  private targetFov = 46;
  private frameCount = 0;
  private tuneAt = 0;
  private medianFrames = 0;
  private lastMenu = true;
  private worldId: WorldId = 'jungle';
  private result: Pose = 'idle';
  private viewAngle = -.20;
  private targetAngle = -.20;
  private modelY = .45;
  private cameraRoll = 0;
  private settings: Settings;

  constructor(canvas: HTMLCanvasElement, settings: Settings) {
    this.settings = settings;
    this.renderer = new T.WebGLRenderer({canvas,alpha:false,antialias:true,powerPreference:'high-performance'});
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.24;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1024,1024);
    this.key.shadow.camera.left = -9; this.key.shadow.camera.right = 9;
    this.key.shadow.camera.top = 10; this.key.shadow.camera.bottom = -9;
    this.key.shadow.camera.near = .5; this.key.shadow.camera.far = 60;
    this.key.shadow.normalBias = .035;
    this.key.shadow.bias = -.00032;
    this.key.target = this.marker;
    this.rim.position.set(1,4,-6);
    this.scene.add(this.fill,this.key,this.marker,this.rim,this.sunMarker,this.heroLight);
    this.heroLight.position.set(2.6,3.15,2.75);
    this.scene.background = this.background;
    this.scene.fog = this.fog;
    this.mascot = new Macaque(SKINS[0]);
    this.scene.add(this.mascot.root);
    const geometry = new T.PlaneGeometry(2.8,2.8);
    const material = new T.MeshBasicMaterial({map:shadowTexture(),transparent:true,opacity:.67,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
    this.shadow = mesh(this.scene,geometry,material,0,.014,0);
    this.shadow.rotation.x=-Math.PI/2;
    this.boostAura = mesh(this.scene,common.ring,new T.MeshBasicMaterial({color:0xffe15d,transparent:true,opacity:.75}),0,.02,0);
    this.boostAura.rotation.x=-Math.PI/2;
    const dustGeometry=new T.BufferGeometry();
    for(let i=0;i<120;i++){
      this.dustPositions[i*3]=(this.rand()-.5)*32;
      this.dustPositions[i*3+1]=this.rand()*11+.09;
      this.dustPositions[i*3+2]=-this.rand()*88+9;
    }
    dustGeometry.setAttribute('position',new T.BufferAttribute(this.dustPositions,3).setUsage(T.DynamicDrawUsage));
    this.dust=new T.Points(dustGeometry,new T.PointsMaterial({color:0xffd571,size:.086,transparent:true,opacity:.66,depthWrite:false}));
    this.dust.frustumCulled=false;
    this.scene.add(this.dust);
    const sparkGeometry=new T.BufferGeometry();
    sparkGeometry.setAttribute('position',new T.BufferAttribute(this.sparkPositions,3).setUsage(T.DynamicDrawUsage));
    this.sparkPositions.fill(-150);
    this.sparks=new T.Points(sparkGeometry,new T.PointsMaterial({color:0xffd259,size:.13,transparent:true,opacity:.95,depthWrite:false,blending:T.AdditiveBlending}));
    this.sparks.frustumCulled=false;
    this.scene.add(this.sparks);
    this.setWorld('jungle');
    this.setSettings(settings);
    this.resize();
  }

  get metrics() {
    return {fps:this.fps, draws:this.renderer.info.render.calls, triangles:this.renderer.info.render.triangles, geometries:this.renderer.info.memory.geometries};
  }

  setSettings(settings: Settings) {
    this.settings=settings;
    this.quality=({low:.66,medium:.86,high:1.0,ultra:1.30,auto:1.0})[settings.quality];
    this.renderer.shadowMap.enabled=settings.quality==='high'||settings.quality==='ultra';
    this.resize();
  }

  resize() {
    const canvas=this.renderer.domElement;
    const w=canvas.clientWidth, h=canvas.clientHeight;
    if(!w||!h) return;
    this.camera.aspect=w/h;
    this.camera.updateProjectionMatrix();
    const limit=innerWidth<800 ? 1.42 : 1.65;
    this.renderer.setPixelRatio(Math.max(.65,Math.min(limit,devicePixelRatio)*this.quality));
    this.renderer.setSize(w,h,false);
  }

  setWorld(id: WorldId) {
    this.worldId=id;
    const world=WORLDS[id];
    this.background.setHex(world.sky);
    this.fog.color.setHex(world.fog);
    this.fog.density=id==='jungle'?.026:id==='neon'?.023:.017;
    this.fill.color.setHex(world.ambient);
    this.key.color.setHex(world.sun);
    this.rim.color.setHex(world.sky);
    this.key.position.set(...SUN_DIRECTIONS[0]);
    this.sunMarker.position.set(32,31,-95);
    this.sunMarker.scale.setScalar(id==='egypt'?7:5.5);
    this.sunMarker.visible=id!=='neon';
    (this.dust.material as T.PointsMaterial).color.setHex(id==='frost'?0xebfaff:world.accent);
    (this.dust.material as T.PointsMaterial).size=id==='frost'?.13:.082;
    this.track.clear();
    this.chunks.length=0;
    for(const template of this.templates) template.traverse(node=>{
      if(node instanceof T.InstancedMesh) node.dispose();
    });
    this.templates.length=0;
    for(let i=0;i<8;i++) this.templates.push(buildChunk(id,i));
    this.stageSlot.clear(); this.stageSlot.add(stage(id));
    this.pursuerSlot.clear(); this.pursuerSlot.add(pursuer(id));
    this.pursuerSlot.visible=false;
    this.hazardTemplates.clear();this.routeTemplates.clear();
    this.deckTemplates.clear();
    this.reset();
  }

  setSkin(skin: Skin) { this.mascot.paint(skin); }
  setResult(pose: Pose) { this.result=pose; }
  spin(delta: number) { this.targetAngle-=delta*.013; }
  resetAngle() { this.targetAngle=-.20; }
  reset() {
    this.rows.clear(); this.routeContainer.clear(); this.result='idle';
    this.lastMenu=true; this.modelY=.46; this.land=0; this.trick=0;this.hitFlash=0;
    this.sparkLives.fill(0);
    this.sparkPositions.fill(-150);
  }

  private updateChunks(distance:number,rows:readonly Row[] = []) {
    const first=Math.floor((distance-10)/CHUNK_SIZE);
    const count=this.quality<.8 ? 5 : 7;
    for(let i=this.chunks.length-1;i>=0;i--){
      const item=this.chunks[i];
      if(item.index<first||item.index>=first+count){
        item.root.removeFromParent();
        this.chunks.splice(i,1);
      }
    }
    for(let index=first;index<first+count;index++){
      if(this.chunks.some(chunk=>chunk.index===index)) continue;
      const slot=((index%8)+8)%8;
      const root=this.templates[slot];
      this.track.add(root);
      this.chunks.push({index,root});
    }
    for(const chunk of this.chunks) {
      chunk.root.position.z=distance-chunk.index*CHUNK_SIZE;
      syncFloor(chunk.root,chunk.index,rows);
    }
  }

  private createRow(row:Row) {
    const root=group(this.routeContainer);
    for(const deck of row.decks??[]){
      if(!this.deckTemplates.has(deck.kind)) this.deckTemplates.set(deck.kind,deckModel(deck.kind,this.worldId));
      const model=this.deckTemplates.get(deck.kind)!.clone();
      model.position.set(laneX(deck.lane),0,row.at-deck.at);
      root.add(model);
    }
    row.cells.forEach((hazard,ln)=>{
      if(hazard==='open') return;
      if(!this.hazardTemplates.has(hazard)) this.hazardTemplates.set(hazard,hazardModel(hazard,this.worldId));
      const clone=this.hazardTemplates.get(hazard)!.clone();
      clone.position.x=laneX(ln);
      root.add(clone);
    });
    if(row.route){
      const key=row.route.kind;
      if(!this.routeTemplates.has(key)) this.routeTemplates.set(key,routeModel(row.route,this.worldId));
      const route=this.routeTemplates.get(key)!.clone();
      route.position.set(laneX(row.route.lane),0,row.at-row.route.start);
      root.add(route);
    }
    const items=row.items.map(item=>{
      const node=group(root,laneX(item.lane),item.y,row.at-item.at);
      if(item.kind==='banana'||item.kind==='gold'){
        const size=item.kind==='gold'?1.06:.79;
        mesh(node,bananaGeometry,bananaMaterial,0,0,0,size,size,size);
        if(item.kind==='gold') mesh(node,common.ring,paint(0xffd461,.68),0,0,0,.49,.49,.49);
      } else {
        mesh(node,common.stone,boostMaterial[item.kind],0,-.10,0,.27,.32,.27);
        const badge=new T.Sprite(boostBadge(item.kind));
        badge.position.y=.46;
        badge.scale.set(2.3,.66,1);
        node.add(badge);
      }
      return node;
    });
    const renderRow={root,items};
    this.rows.set(row,renderRow);
    return renderRow;
  }

  private rollTrack(run: Run) {
    const range=this.quality<.8?96:FAR_TRACK;
    for(const [row,models] of this.rows){
      if(row.at<run.distance-30){ models.root.removeFromParent();this.rows.delete(row); }
    }
    for(const row of run.rows){
      if(row.at>run.distance+range) continue;
      const models=this.rows.get(row)??this.createRow(row);
      models.root.position.z=run.distance-row.at;
      row.items.forEach((item,i)=>{
        const model=models.items[i];
        model.visible=!item.taken;
        if(!model.visible) return;
        model.position.y=item.y+laneHeight(item.at,laneX(item.lane),run.routes)+Math.sin(this.time*4+i*.46)*.115;
        model.rotation.y=this.time*(item.kind==='gold'?5:3.5)+.35*i;
      });
    }
  }

  burst(x:number,y:number,count:number) {
    if(!this.settings.motion) return;
    for(let i=0;i<count;i++){
      const j=this.nextParticle++%particlesMax;
      const at=j*3;
      this.sparkPositions[at]=x;this.sparkPositions[at+1]=y;this.sparkPositions[at+2]=0;
      this.sparkVelocity[at]=(this.rand()-.5)*6;
      this.sparkVelocity[at+1]=this.rand()*4.7+.60;
      this.sparkVelocity[at+2]=(this.rand()-.5)*6;
      this.sparkLives[j]=.24+this.rand()*.42;
    }
  }

  event(event: RunEvent, run: Run, specialJump: boolean) {
    if(event==='hit') { this.hitFlash=.35; this.burst(run.x,run.height+.8,15); }
    if(event==='land') { this.land=.14;this.burst(run.x,.14,7); }
    if(event==='banana'||event==='gold'||event==='boost'||event==='record'||event==='win') {
      this.burst(run.x,run.height+1.05,event==='banana'?9:34);
    }
    if(event==='trick') this.trick=.28;
    if(event==='jump'&&specialJump) this.burst(run.x,.24,24);
  }

  private atmosphere(dt:number, speed:number) {
    const snow=this.worldId==='frost';
    const rain=this.worldId==='jungle'&&this.time%105>83;
    const sand=this.worldId==='egypt'&&this.time%70>45;
    const ash=this.worldId==='volcano';
    const points=this.dust.material as T.PointsMaterial;
    points.color.setHex(snow||rain?0xe2faff:WORLDS[this.worldId].accent);
    points.opacity=rain?.66:sand?.45:.66;
    points.size=snow?.13:rain?.052:sand?.18:.082;
    this.dust.visible=this.settings.motion;
    this.dust.geometry.setDrawRange(0,this.quality<.8?38:this.quality>1?120:72);
    if(this.dust.visible){
      for(let i=0;i<120;i++){
        this.dustPositions[i*3]+=(sand?3.6:snow||rain?.47:Math.sin(this.time*.46+i)*.27)*dt;
        this.dustPositions[i*3+1]+=(rain?-8.1:snow?-1.04:ash?.56:.115)*dt;
        this.dustPositions[i*3+2]+=(speed*.72+1.5)*dt;
        if(this.dustPositions[i*3+2]>12) this.dustPositions[i*3+2]-=91;
        if(this.dustPositions[i*3+1]<.12) this.dustPositions[i*3+1]=10;
        if(this.dustPositions[i*3+1]>12) this.dustPositions[i*3+1]=.12;
        if(this.dustPositions[i*3]>17) this.dustPositions[i*3]-=34;
      }
      this.dust.geometry.attributes.position.needsUpdate=true;
    }
    for(let i=0;i<particlesMax;i++){
      if(this.sparkLives[i]<=0) continue;
      this.sparkLives[i]-=dt;
      const at=i*3;
      this.sparkPositions[at]+=this.sparkVelocity[at]*dt;
      this.sparkPositions[at+1]+=this.sparkVelocity[at+1]*dt;
      this.sparkPositions[at+2]+=this.sparkVelocity[at+2]*dt;
      this.sparkVelocity[at+1]-=9*dt;
      if(this.sparkLives[i]<=0) this.sparkPositions[at+1]=-150;
    }
    this.sparks.geometry.attributes.position.needsUpdate=true;
  }

  render(dt:number,run:Run|undefined,menu:boolean,trail:boolean,frameSeconds:number,crash?:number) {
    const tall=this.camera.aspect<.94;
    this.time+=dt;
    this.frameCount++;
    this.tuneAt+=Math.min(.5,frameSeconds);
    this.averageMs+=((frameSeconds*1000)-this.averageMs)*.045;
    if(this.tuneAt>=2) {
      this.fps=Math.round(this.frameCount/this.tuneAt); this.frameCount=0; this.tuneAt=0;
      if(this.settings.quality==='auto'){
        this.medianFrames=this.medianFrames?this.medianFrames*.55+this.fps*.45:this.fps;
        const next=this.medianFrames<43?Math.max(.66,this.quality-.12):this.medianFrames>57?Math.min(1.1,this.quality+.07):this.quality;
        if(next!==this.quality){this.quality=next;this.resize();}
      }
    }
    const blending=1-Math.exp(-7*dt);
    this.stageSlot.visible=menu;
    this.routeContainer.visible=!menu;
    if(menu||!run){
      this.updateChunks(0);
      this.viewAngle=T.MathUtils.lerp(this.viewAngle,this.targetAngle,blending);
      const hero=this.mascot.root;
      hero.position.set(1.90,.47,.18);
      hero.rotation.set(0,this.viewAngle,0);
      hero.scale.setScalar(1.16);
      this.camera.position.set(tall?2.48:2.20,tall?2.27:2.65,tall?7.40:7.10);
      this.camera.lookAt(tall?1.94:-.78,tall?1.21:1.81,.0);
      this.targetFov=tall?42:44;
      this.shadow.position.set(1.90,.475,.20);
      this.shadow.scale.set(1.03,1.03,1);
      this.mascot.animate(this.result,dt);
      this.boostAura.visible=false;
      this.pursuerSlot.visible=false;
    } else {
      this.updateChunks(run.distance,run.rows);
      this.rollTrack(run);
      const shift=laneX(run.lane)-run.x;
      if(this.lastMenu){
        this.modelY=run.height;
        this.camera.position.set(0,3.4,6.8);
        this.cameraRoll=0;
      }
      this.modelY=T.MathUtils.lerp(this.modelY,run.height,1-Math.exp(-17*dt));
      const hero=this.mascot.root;
      hero.scale.setScalar(1);
      hero.position.set(run.x,this.modelY+(run.effects.wings ? Math.sin(this.time*6)*.071 : 0),0);
      hero.rotation.set(0,Math.PI+shift*.135,0);
      this.land=Math.max(0,this.land-dt); this.trick=Math.max(0,this.trick-dt);
      const pose=run.over?'crash':run.effects.wings?'flight':run.swing?'swing':run.slide?'slide':run.airborne?'jump':
        run.stumble?'stumble':this.land?'land':this.trick||run.onDeck||run.ground>.7?'parkour':run.effects.rush?'rush':'run';
      this.mascot.animate(pose,dt,shift);
      this.shadow.position.set(run.x,run.shadowHeight+.028,0);
      this.shadow.scale.setScalar(1+run.altitude*.14);
      this.hitFlash=Math.max(0,this.hitFlash-dt);
      const shake=this.settings.motion ? this.hitFlash*.29*Math.sin(this.time*99):0;
      const cameraX=run.x*(tall?.18:.29);
      this.camera.position.lerp(new T.Vector3(cameraX+shake,3.53+this.modelY*.33,tall?7.25:6.85),blending);
      this.camera.lookAt(cameraX*.54,1.30+this.modelY*.31,-10.8);
      this.cameraRoll=T.MathUtils.lerp(this.cameraRoll,this.settings.motion ? -shift*.025:0,blending);
      this.camera.rotateZ(this.cameraRoll);
      this.targetFov=(tall?58:48)+Math.max(0,run.speed-18)*.45;
      this.pursuerSlot.visible=run.chase>0;
      this.pursuerSlot.position.set(run.x*.60,Math.sin(this.time*13)*.16,run.chase>7?2.55:3.7);
      this.boostAura.visible=Object.keys(run.effects).length>0;
      if(this.boostAura.visible){
      const active=run.activeBoost&&run.effects[run.activeBoost]?run.activeBoost:Object.keys(run.effects)[0] as keyof typeof POWERS;
        this.boostAura.material.color.set(POWERS[active].tint);
        this.boostAura.position.set(run.x,run.ground+.034,0);
        this.boostAura.scale.setScalar(1.0+Math.sin(this.time*10)*.1);
      }
      if(trail&&this.frameCount%3===0) this.burst(run.x,run.height+.38,1);
      const palette=Math.floor(run.distance/1000)%4;
      const world=WORLDS[this.worldId];
      this.key.position.lerp(new T.Vector3(...SUN_DIRECTIONS[palette]),dt*.45);
      this.key.intensity=T.MathUtils.lerp(this.key.intensity,palette===2?1.48:2.41,dt*.6);
      this.background.lerp(new T.Color(world.sky).multiplyScalar(palette===2?.67:1),dt*.38);
      if(crash!==undefined){
        const gap=run.crashHazard==='gap';
        const rise=Math.sin(Math.PI*Math.min(1,crash*1.5))*.66;
        const settle=T.MathUtils.smoothstep(crash,.22,.80);
        const slideOut=T.MathUtils.smoothstep(crash,0,.83);
        const direction=run.x>1?-1:1;
        hero.position.x+=direction*.83*slideOut;
        hero.position.y+=gap?-2.6*settle:rise-.12*settle;
        hero.position.z+=gap?-.9*slideOut:1.55*slideOut;
        hero.rotation.set(gap?-.8*settle:-.54*settle,Math.PI*(1-.77*slideOut),direction*1.26*settle);
        this.pursuerSlot.visible=!gap;
        this.pursuerSlot.position.set(run.x-direction*.7,.1,4.9-3.1*slideOut);
        this.camera.position.lerp(new T.Vector3(run.x+direction*2.7,2.87,5.65),slideOut*.79);
        this.camera.lookAt(hero.position.x,Math.max(-.36,hero.position.y+.65),-.32);
        this.targetFov=tall?55:44;
        this.shadow.position.x=hero.position.x;
        this.shadow.position.z=hero.position.z;
      }
    }
    this.camera.fov=T.MathUtils.lerp(this.camera.fov,this.targetFov,blending);
    const targetFog=(this.worldId==='jungle'?.026:this.worldId==='neon'?.023:.017)+(this.quality<.8?.007:0);
    this.fog.density=T.MathUtils.lerp(this.fog.density,targetFog,dt*3);
    this.heroLight.visible=menu||crash!==undefined;
    this.camera.updateProjectionMatrix();
    this.atmosphere(dt,menu ? 0 : run?.speed??0);
    this.renderer.render(this.scene,this.camera);
    this.lastMenu=menu;
  }
}
