import * as T from 'three';
import { random32 } from './course.ts';
import type { Row } from './course.ts';
import type { WorldId } from './content.ts';
import { WORLDS } from './content.ts';
import { common, group, mesh, paint } from './model.ts';

const leafGeometry = new T.BufferGeometry();
leafGeometry.setAttribute('position', new T.Float32BufferAttribute([
  0,0,0, -.19,.27,.15, -.23,.57,.24, -.14,.86,.12, 0,1.16,-.13,
  .14,.86,.12, .23,.57,.24, .19,.27,.15, 0,.59,.36,
],3));
leafGeometry.setIndex([0,1,8,1,2,8,2,3,8,3,4,8,4,5,8,5,6,8,6,7,8,7,0,8]);
leafGeometry.computeVertexNormals();

const foliage = new T.MeshStandardMaterial({color:0xffffff, roughness:1, side:T.DoubleSide});
const stone = new T.MeshStandardMaterial({color:0xffffff, roughness:.87});
const shiny = new T.MeshStandardMaterial({color:0xffffff, roughness:.46, metalness:.17});
const light = new T.MeshBasicMaterial({color:0xffffff});
type Surface = typeof stone | typeof light;
export const CHUNK_SIZE = 24;
const FLOOR_STEPS = 16;
const TILE = CHUNK_SIZE / FLOOR_STEPS;
const color = new T.Color();
const dummy = new T.Object3D();
const pyramid = new T.ConeGeometry(1, 1, 4, 1).rotateY(Math.PI/4);
const slab = new T.BoxGeometry(1,1,1,2,1,2);
{
  const vertex = slab.attributes.position;
  for(let i=0;i<vertex.count;i++) {
    const factor = Math.abs(vertex.getX(i)) > .4 && Math.abs(vertex.getZ(i)) > .4 ? .89 : 1;
    vertex.setXYZ(i,vertex.getX(i)*factor,vertex.getY(i),vertex.getZ(i)*factor);
  }
  slab.computeVertexNormals();
}

class Batches {
  private buckets = new Map<T.BufferGeometry, Map<Surface, {matrix:T.Matrix4; color:T.Color}[]>>();

  put(geo:T.BufferGeometry, tint:number, x:number,y:number,z:number,sx:number,sy:number,sz:number,
    rx=0,ry=0,rz=0, material:Surface=stone) {
    let surfaces = this.buckets.get(geo);
    if (!surfaces) { surfaces = new Map(); this.buckets.set(geo,surfaces); }
    let entries = surfaces.get(material);
    if (!entries) { entries = []; surfaces.set(material,entries); }
    dummy.position.set(x,y,z); dummy.rotation.set(rx,ry,rz); dummy.scale.set(sx,sy,sz); dummy.updateMatrix();
    entries.push({matrix:dummy.matrix.clone(), color:color.setHex(tint).clone()});
  }

  add(parent:T.Group) {
    for (const [geometry,surfaces] of this.buckets) {
      for (const [material,entries] of surfaces) {
        const instance = new T.InstancedMesh(geometry,material,entries.length);
        entries.forEach((entry,index)=>{
          instance.setMatrixAt(index,entry.matrix);
          instance.setColorAt(index,entry.color);
        });
        instance.receiveShadow = material !== light;
        instance.computeBoundingSphere();
        parent.add(instance);
      }
    }
  }
}

function plant(b:Batches, rnd:()=>number, x:number,y:number,z:number,size:number, colors:number[]) {
  for(let i=0;i<6;i++){
    const d = i*Math.PI/3 + rnd()*.4;
    const s = size*(.52+rnd()*.58);
    b.put(leafGeometry,colors[i%colors.length],x,y,z,.85*s,s,.9*s,.54+rnd()*.65,d,0,foliage);
  }
}

function palm(b:Batches, rnd:()=>number,x:number,z:number,height:number) {
  const bend = (rnd()-.5)*.60;
  const radius = (.18+height*.028);
  const topX = x+Math.sin(bend)*height/2;
  b.put(common.tube,0x664b34,x,-.25+height*.46,z,radius,height,radius,0,0,-bend*.57);
  for(let i=1;i<10;i++){
    const y = i*height/10;
    b.put(common.tube,i%3===0?0x86633a:0x584630,x+Math.sin(bend)*y*.5,y-.45,z,radius*1.05,.085,radius*1.05,0,0,-bend*.57);
  }
  const tints = [0x367447,0x61a259,0x45914f,0x2d7358,0x699e4d];
  for(let i=0;i<10;i++){
    const s = 2.2+rnd()*2.4;
    b.put(leafGeometry,tints[i%5],topX,height-.36,z,s*.9,s,s,1.27+rnd()*.56,i*Math.PI/5 + rnd()*.32,0,foliage);
  }
  b.put(common.stone,0x617543,topX,height-.37,z,.55,.42,.69);
}

function carvedPillar(b:Batches,x:number,z:number,h:number,c:number,cap:number, rune:number) {
  b.put(slab,cap,x,.27,z,1.42,.52,1.46);
  b.put(slab,c,x,h*.50,z,1.02,h-.4,1.03,0,.04,0);
  for(let i=1;i<5;i++)
    b.put(slab,cap,x,h*i/5,z,1.06,.082,1.069,0,.04,0);
  b.put(slab,cap,x,h-.08,z,1.34,.30,1.4);
  b.put(slab,c,x,h+.18,z,1.13,.24,1.16);
  b.put(slab,rune,x,h*.63,z+.54,.28,.28,.026,0,0,Math.PI/4,light);
}

function jungle(b:Batches,rnd:()=>number,variant:number) {
  for(const side of [-1,1]){
    for(let i=0;i<6;i++){
      const z = -i*4.2-rnd()*2;
      const x = side*(5.5+rnd()*7);
      b.put(common.stone,i%3===0?0x4b604b:0x36513f,x,-.36,z,1.4+rnd()*2,.72+rnd()*2.0,1.6+rnd()*2.2,rnd(),rnd()*6,rnd());
      plant(b,rnd,x*.71,-.08,z+1.1,1.1+rnd()*1.7,[0x718848,0x468444,0x426e3d,0x8da85b,0x215c46]);
      if(i%2===0) palm(b,rnd,x,z-1,5+rnd()*5.9);
      if(i%3!==2){
        const tx = side*(13+rnd()*11);
        const h = 5.8+rnd()*11;
        b.put(common.tube,0x60432b,tx,h*.41,z,.36,h,.45,0,0,(rnd()-.5)*.22);
        for(let j=0;j<3;j++){
          b.put(common.stone,[0x427544,0x32654d,0x568759][j],tx+(j-1)*2.1,h-(j%2)*1.2,z+1.5*j,3+rnd()*2,1.8+rnd()*1.2,3.4,rnd(),rnd()*6,rnd()*.3);
        }
      }
    }
    if(variant%2===0){
      const z=-9-rnd()*7;
      carvedPillar(b,side*5,z,2.7+rnd()*1.7,0x777a57,0x9d955f,0xc2a355);
      for(let i=0;i<4;i++){
        const s = 1-i*.14;
        b.put(slab,i%2 ? 0x676c53 : 0x77805e,side*(8.8+i*.13),i*.64+.29,z-1.9,4.5*s,.61,3.2*s,0,.06*i,0);
      }
    }
    for(let i=0;i<3;i++) {
      const z=-i*7.6-4;
      const x=side*4.43;
      b.put(common.stone,0x8f8052,x,.095,z,.47,.37,.71,rnd()*.25,rnd(),rnd());
      if(variant%3===1) plant(b,rnd,x+.35*side,.11,z+1,.72,[0x92934a,0x5c8337,0xb09d3c]);
    }
  }
  if(variant%4===1){
    const z=-13;
    carvedPillar(b,-4.75,z,5.5,0x626e55,0x988760,0xe0ae5c);
    carvedPillar(b,4.75,z,5.5,0x626e55,0x988760,0xe0ae5c);
    b.put(slab,0x737856,0,5.53,z,10.4,.55,.99);
    b.put(slab,0x9b8d5d,0,5.97,z,8.7,.34,1.10);
    b.put(slab,0x6f7856,0,6.32,z,7.1,.3,.79);
    b.put(slab,0xcba061,0,5.51,z+.52,.53,.53,.08,0,0,Math.PI/4);
    for(let i=0;i<7;i++) plant(b,rnd,-2.5+i*.84,6.45,z,.84,[0x5c8251,0x75954a,0x476e48]);
  }
  if(variant%4===2) {
    b.put(common.box,0x60b8ac,11.4,3.05,-15,1.76,7.5,.39,-.07,-.13,0,shiny);
    b.put(common.box,0xc3efcc,11.85,3.23,-14.72,.17,7.45,.06,-.07,-.13,0,light);
    b.put(common.stone,0x397b71,11.4,-.29,-11,6.5,.09,5.9,0,0,0,shiny);
  }
}

function urban(b:Batches,rnd:()=>number,variant:number,neon:boolean) {
  const tints = neon ? [0x2f294d,0x424171,0x54436a,0x243d57] : [0x986c62,0xaf8271,0xce9978,0x726a79];
  for(const side of [-1,1]){
    for(let i=0;i<4;i++){
      const x=side*(8.2+rnd()*5.4), z=-2-i*6.1;
      const h=3.2+rnd()*10.5, w=3.7+rnd()*2.9, d=4.7+rnd()*2;
      b.put(common.box,tints[i%4],x,h*.5-.95,z,w,h,d);
      b.put(common.box,neon?0x78528c:0xd6a889,x,h-.89,z,w+.45,.24,d+.4);
      for(let level=1;level<h-1;level+=1.1){
        for(let j=0;j<3;j++) {
          const glow=neon? (j%2?0xa65aee:0x65e6f6):(j%2?0x535360:0xf6bd85);
          b.put(common.box,glow,x-side*(w*.50+.015),level-.22,z+(j-1)*d*.27,.045,.56,.47,0,0,0,j%2?stone:light);
        }
      }
      b.put(common.box,tints[(i+1)%4],side*(17+rnd()*8),h*.65,z-3,w+2,h*1.55,d+3);
      if(i%2===0){
        const tint=neon?0xdb78ff:0xe1a451;
        b.put(common.tube,0x41485f,side*4.7,1.42,z,.082,3.25,.082);
        b.put(common.box,tint,side*(4.9+i*.02),2.95,z,.79,.21,.43,0,0,0,light);
      }
    }
    if(!neon&&variant%2===0){
      b.put(slab,0xa97052,side*6,.38,-13,2.7,1.2,2.8);
      b.put(pyramid,side>0?0xf5b64e:0xcb6b5b,side*6,2.12,-13,2.68,1.13,2.69);
    }
  }
  if(neon||variant%4===2) {
    b.put(slab,neon?0x433563:0x676574,0,5.55,-15,13,.6,2.2);
    b.put(common.box,neon?0x83eff4:0xf9bb6c,0,5.34,-13.84,7.2,.09,.05,0,0,0,light);
  }
}

function frost(b:Batches,rnd:()=>number,variant:number) {
  for(const side of [-1,1]){
    for(let i=0;i<6;i++) {
      const x=side*(6+rnd()*8),z=-i*4.3;
      const h=2.45+rnd()*5.3;
      b.put(common.stone,i%2?0x7eaac7:0xabcdd9,x,h*.12,z,3.0,h*.71,3.45,.25,rnd()*6,.16);
      b.put(common.stone,0xe0edf1,x,h*.58,z,2.24,h*.23,2.54,.21,rnd()*6,.17);
      if(i%2===0) for(let j=0;j<4;j++) {
        b.put(common.cone,j%2?0xc7e0e9:0x628eac,x+.3,1+j*.66,z-1.5,1.55-j*.22,2.3-j*.18,1.55-j*.22,.04,0,0);
      }
      b.put(common.cone,0xb9dcef,side*(18+rnd()*12),5,z,8,15,7,0,rnd()*6,0);
    }
    if(variant%3===2) for(let j=0;j<4;j++){
      const shape=b.put.bind(b,common.cone,j%2?0xbdebf2:0x6da9c2,side*(3.7+j*.5),1.1+j*.14,-10-j*.4,.30,2.43+j*.3,.38);
      shape(.03,j*.2,-side*.23,shiny);
    }
  }
}

function desert(b:Batches,rnd:()=>number,variant:number) {
  for(const side of [-1,1]){
    for(let i=0;i<4;i++){
      const x=side*(6+rnd()*5), z=-i*6.6-rnd()*2;
      const h = 3.8+rnd()*5.8;
      b.put(common.stone,0xd0a06f,x,-.25,z,4.3,1.2,4,.13,rnd()*6,.15);
      if(i%2===0) {
        b.put(pyramid,0xe4b77c,x+side*7,h*.36,z-6,6.5,h,7.8,0,.08,0);
        for(let step=0;step<5;step++){
          const s=1-step/5;
          b.put(slab,step%2?0xb48050:0xc88f56,x,.33+step*.53,z,3.8*s,.53,3.4*s,0,.04,0);
        }
      } else carvedPillar(b,x,z,2.7+rnd()*2.8,0xb18c5d,0xe0b982,0xf2d088);
    }
  }
  if(variant%3===1) {
    b.put(slab,0xc29863,0,5.42,-12,12.3,.79,2.13);
    b.put(slab,0xead290,0,6.06,-12,9.7,.32,1.85);
    carvedPillar(b,-4.7,-12,5.2,0xb88d5d,0xdeb883,0xf4d381);
    carvedPillar(b,4.7,-12,5.2,0xb88d5d,0xdeb883,0xf4d381);
  }
}

function volcanic(b:Batches,rnd:()=>number,variant:number) {
  for(const side of [-1,1]){
    for(let i=0;i<6;i++){
      const z=-i*4.6, x=side*(7+rnd()*10);
      const h=1.9+rnd()*8;
      b.put(common.stone,i%2?0x655459:0x4e3f46,x,h*.34,z,2.7,h*.71,2.9,.35,rnd()*6,.34);
      b.put(common.stone,0xf86b32,x-side*1.1,-.28,z,2.95,.088,2.3,0,rnd()*6,0,light);
      b.put(common.stone,0xbf4d2d,x-side*1.8,-.25,z,1.9,.088,1.75,0,rnd()*6,0,light);
      const xt=side*(4.5+rnd()*.67);
      b.put(common.stone,0x6f534c,xt,.03,z,.52,1.15,.85,.4,rnd()*6,.17);
    }
  }
  if(variant%3===0){
    b.put(common.cone,0xf58e54,8,1,-9,.95,3.3,.76,0,0,-.17,light);
    b.put(common.cone,0xffb272,8.4,1.88,-9,.42,3.4,.45,0,0,.17,light);
  }
}

export function buildChunk(id:WorldId, variant:number) {
  const world = WORLDS[id];
  const rnd = random32(811+variant*74321+id.length*527);
  const chunk = new T.Group();
  const b = new Batches();
  for(const side of [-1,1]) b.put(common.box,world.ground,side*27,-1.59,-12,46,2.15,CHUNK_SIZE);
  b.put(common.box,id==='volcano'?0xb84430:0x24322c,0,-2.95,-12,8.6,.4,CHUNK_SIZE);
  const planks = id==='jungle' && variant%4===3 || id==='frost' && variant%3===2 || id==='volcano' && variant%3===2;
  const floor = new T.InstancedMesh(slab,stone,FLOOR_STEPS*3);
  floor.receiveShadow=true;
  floor.instanceMatrix.setUsage(T.DynamicDrawUsage);
  floor.userData.planks=planks;
  chunk.userData.floor=floor;
  for(let step=0;step<FLOOR_STEPS;step++){
    for(let lane=0;lane<3;lane++){
      const base=step*3+lane;
      const tint=planks&&step%4!==0?world.edge:world.path;
      floor.setColorAt(base,color.setHex(tint).multiplyScalar(.94+rnd()*.13));
    }
  }
  syncFloor(chunk,0,[]);
  floor.computeBoundingSphere();
  chunk.add(floor);
  if(!planks) {
    for(let i=0;i<13;i++){
      const spread = 3.83+rnd()*.18;
      const z=-i*1.76-rnd();
      const x=(i%2?1:-1)*spread;
      const tint=color.setHex(world.path).multiplyScalar(.90+rnd()*.30).getHex();
      b.put(slab,tint,x,-.016,z,.52+rnd()*.95,.045,.34+rnd()*.55,0,rnd()*4,0);
    }
  }
  for(const side of [-1,1]){
    b.put(common.box,world.edge,side*4.18,-.045,-12,.21,.15,CHUNK_SIZE);
    if(planks) b.put(common.box,world.ground,side*4.1,.77,-12,.094,.095,24);
    for(let i=0;i<8;i++){
      const z=-1.5-i*3.0;
      b.put(slab,world.edge,side*4.05,-.002,z,.31,.15,1.22);
      if(planks) b.put(common.tube,world.ground,side*4.07,.44,z,.11,.94,.10);
    }
  }
  if(id==='jungle') jungle(b,rnd,variant);
  if(id==='city'||id==='neon') urban(b,rnd,variant,id==='neon');
  if(id==='frost') frost(b,rnd,variant);
  if(id==='egypt') desert(b,rnd,variant);
  if(id==='volcano') volcanic(b,rnd,variant);
  b.add(chunk);
  return chunk;
}

export function syncFloor(chunk:T.Group, index:number, rows:readonly Row[]) {
  const floor=chunk.userData.floor as T.InstancedMesh;
  const start=index*CHUNK_SIZE;
  const holes=rows.filter(row=>row.at>=start-3&&row.at<=start+CHUNK_SIZE+3&&row.cells.includes('gap'));
  const key=holes.length ? index+':'+holes.map(row=>row.at).join(',') : '';
  if(floor.userData.key===key) return;
  floor.userData.key=key;
  const planks=Boolean(floor.userData.planks);
  dummy.rotation.set(0,0,0);
  for(let step=0;step<FLOOR_STEPS;step++){
    const along=(step+.5)*TILE;
    for(let lane=0;lane<3;lane++){
      const hole=holes.some(row=>row.cells[lane]==='gap'&&Math.abs(row.at-start-along)<1.95);
      const width=lane===1?2.51:2.89;
      dummy.position.set((lane-1)*2.695,-.112,-along);
      dummy.scale.set(hole?0:width,hole?0:.224,hole?0:planks?TILE-.052:TILE+.012);
      dummy.updateMatrix();
      floor.setMatrixAt(step*3+lane,dummy.matrix);
    }
  }
  floor.instanceMatrix.needsUpdate=true;
}

export function stage(id:WorldId) {
  const world = WORLDS[id];
  const root = new T.Group();
  const platform = group(root,1.90,0,.18);
  const base = paint(id==='jungle'?0x535d46:world.ground);
  const edging = paint(id==='jungle'?0x9e8860:world.edge);
  const top = paint(id==='jungle'?0x767658:world.path);
  mesh(platform,common.disc,base,0,.08,0,1.61,.24,1.61);
  mesh(platform,common.disc,edging,0,.27,0,1.45,.16,1.45);
  mesh(platform,common.disc,top,0,.40,0,1.35,.14,1.35);
  mesh(platform,common.ring,edging,0,.475,0,.98,.98,.65).rotation.x=-Math.PI/2;
  const glyph=paint(world.accent,.34);
  for(let i=0;i<14;i++){
    const a=i/14*Math.PI*2;
    mesh(platform,common.box,glyph,Math.sin(a)*1.28,.473,Math.cos(a)*1.28,.036,.021,.19).rotation.y=a;
  }
  return root;
}
