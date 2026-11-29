import * as T from 'three';
import type { Skin } from './content.ts';

export type Pose = 'idle' | 'run' | 'rush' | 'jump' | 'land' | 'slide' | 'stumble' | 'crash' | 'swing' | 'parkour' | 'flight' | 'record' | 'lose';

export const common = {
  ball: new T.SphereGeometry(1, 18, 13),
  fine: new T.SphereGeometry(1, 28, 20),
  stone: new T.IcosahedronGeometry(1, 1),
  box: new T.BoxGeometry(1, 1, 1),
  cone: new T.ConeGeometry(1, 1, 7),
  tube: new T.CylinderGeometry(1, 1, 1, 9),
  disc: new T.CylinderGeometry(1, 1, 1, 36),
  ring: new T.TorusGeometry(1, .045, 6, 34),
};
const materials = new Map<string, T.MeshStandardMaterial>();
export function paint(color: number, glow = 0, metallic = 0) {
  const key = [color, glow, metallic].join('/');
  let material = materials.get(key);
  if (!material) {
    material = new T.MeshStandardMaterial({ color, roughness: .79 - metallic * .35, metalness: metallic, emissive: color, emissiveIntensity: glow });
    materials.set(key, material);
  }
  return material;
}

export function mesh<Geometry extends T.BufferGeometry, Material extends T.Material>(parent: T.Object3D, geometry: Geometry, material: Material, x: number, y: number, z: number,
  sx = 1, sy = 1, sz = 1) {
  const part = new T.Mesh(geometry, material);
  part.position.set(x, y, z);
  part.scale.set(sx, sy, sz);
  parent.add(part);
  return part;
}

export function group(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const node = new T.Group();
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

const headForm = new T.SphereGeometry(1, 32, 24);
const headPos = headForm.attributes.position;
for (let i = 0; i < headPos.count; i++) {
  const y = headPos.getY(i);
  const x = headPos.getX(i), z = headPos.getZ(i);
  headPos.setXYZ(i, x * (.88 + .16 * Math.cos(y * 2.4)), y, z * (1 + .05 * y));
}
headForm.computeVertexNormals();

const furTuft = new T.LatheGeometry([
  new T.Vector2(0, -.16), new T.Vector2(.085, -.1), new T.Vector2(.073, .03),
  new T.Vector2(.045, .15), new T.Vector2(0, .25),
], 10);
const bodyForm = new T.LatheGeometry([
  new T.Vector2(0,-.55), new T.Vector2(.23,-.5), new T.Vector2(.37,-.37),
  new T.Vector2(.405,-.14), new T.Vector2(.43,.12), new T.Vector2(.37,.33),
  new T.Vector2(.26,.48), new T.Vector2(0,.5),
], 26);
const bandana = new T.Shape();
bandana.moveTo(-.23,.04);
bandana.quadraticCurveTo(-.06,.008,.234,.04);
bandana.quadraticCurveTo(.16,-.087,.077,-.265);
bandana.quadraticCurveTo(-.116,-.225,-.23,.04);
const bandanaForm = new T.ExtrudeGeometry(bandana,{depth:.036,bevelSegments:2,steps:1,bevelThickness:.017,bevelSize:.019});

function bananaShape() {
  const curve = new T.CatmullRomCurve3([
    new T.Vector3(-.47, .10, 0), new T.Vector3(-.33, -.06, .028), new T.Vector3(-.10, -.16, .075),
    new T.Vector3(.16, -.105, .036), new T.Vector3(.34, .04, -.015), new T.Vector3(.41, .27, -.045),
  ]);
  const geometry = new T.BufferGeometry();
  const positions: number[] = [], indices: number[] = [], colors: number[] = [];
  const rings = 20, sides = 9;
  const frames = curve.computeFrenetFrames(rings, false);
  for (let ring = 0; ring <= rings; ring++) {
    const fraction = ring / rings;
    const position = curve.getPointAt(fraction);
    const taper = .020 + .106 * Math.pow(Math.sin(Math.PI * fraction), .65);
    for (let side = 0; side < sides; side++) {
      const angle = side / sides * Math.PI * 2;
      const sideRadius = taper * (1 + Math.cos(angle * 4) * .10);
      const vertex = position.clone().addScaledVector(frames.normals[ring], Math.cos(angle) * sideRadius)
        .addScaledVector(frames.binormals[ring], Math.sin(angle) * sideRadius);
      positions.push(vertex.x, vertex.y, vertex.z);
      const tone = new T.Color(ring < 1 || ring === rings ? 0x925227 : side % 2 ? 0xffda41 : 0xfbb225);
      colors.push(tone.r, tone.g, tone.b);
      if (ring < rings) {
        const a = ring * sides + side, b = ring * sides + (side + 1) % sides;
        indices.push(a, a+sides, b, b, a+sides, b+sides);
      }
    }
  }
  geometry.setIndex(indices);
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}
export const bananaGeometry = bananaShape();
export const bananaMaterial = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .47, metalness: .1, emissive: 0xffb920, emissiveIntensity: .27, vertexColors: true, side: T.DoubleSide });

const skinFace = paint(0xd88b60);
const muzzle = paint(0xffbd83);
const innerEar = paint(0xc36a44);
const inky = paint(0x261a24);
const chest = paint(0xd78750);
const bright = paint(0xfff4d7);
const iris = paint(0x784822);
const gold = paint(0xffc140, .16, .22);

function line(parent: T.Object3D, points: number[][], radius: number, material: T.Material) {
  const path = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
  return mesh(parent, new T.TubeGeometry(path, 16, radius, 6, false), material, 0,0,0);
}

export class Macaque {
  readonly root = new T.Group();
  private readonly rig = group(this.root, 0, 1.00);
  private readonly body = group(this.rig);
  private readonly head = group(this.body, 0, .82, .04);
  private readonly eyes: T.Group[] = [];
  private readonly upperArms: T.Group[] = [];
  private readonly forearms: T.Group[] = [];
  private readonly thighs: T.Group[] = [];
  private readonly calves: T.Group[] = [];
  private readonly brows: T.Mesh[] = [];
  private readonly tailTip = new T.Mesh(common.ball);
  private readonly tail = new T.Mesh(new T.BufferGeometry());
  private readonly tailAttribute: T.BufferAttribute;
  private readonly tailPoints = new Float32Array(23 * 8 * 3);
  private readonly tailBase = group(this.body, 0, -.36, -.26);
  private readonly jetpack = group(this.body,0,.12,-.35);
  private readonly exhaust: T.Mesh[] = [];
  private readonly costume = group(this.head);
  private readonly cloth = group(this.body, 0, .47, 0);
  private readonly furMeshes: T.Mesh[] = [];
  private readonly shadowFur: T.Mesh[] = [];
  private readonly trimParts: T.Mesh[] = [];
  private readonly accessories = new Map<string, T.Group>();
  private elapsed = 0;

  constructor(skin: Skin) {
    mesh(this.jetpack,common.box,paint(0x263957,.05,.35),0,0,.02,.52,.57,.24);
    for(const side of [-1,1]){
      const x=side*.24;
      mesh(this.jetpack,common.tube,paint(0x84bced,.12,.42),x,-.02,-.16,.12,.52,.12);
      mesh(this.jetpack,common.ball,paint(0xc9efff,.20,.28),x,.235,-.16,.105,.095,.105);
      mesh(this.jetpack,common.tube,paint(0x34415a),x,-.27,-.16,.14,.13,.14);
      const flame=mesh(this.jetpack,common.cone,new T.MeshBasicMaterial({color:0x6be7ff}),x,-.56,-.16,.105,.51,.105);
      flame.rotation.z=Math.PI;
      this.exhaust.push(flame);
    }
    this.jetpack.visible=false;
    const fur = paint(skin.fur);
    const shade = paint(new T.Color(skin.fur).multiplyScalar(.72).getHex());
    const furPart = (parent: T.Object3D, geometry: T.BufferGeometry, x: number,y: number,z: number,sx: number,sy: number,sz: number, dark = false) => {
      const result = mesh(parent, geometry, dark ? shade : fur, x,y,z,sx,sy,sz);
      (dark ? this.shadowFur : this.furMeshes).push(result);
      return result;
    };

    furPart(this.body, bodyForm, 0, 0, 0, 1, 1, .79);
    mesh(this.body, common.fine, chest, 0, -.06, .238, .29, .38, .128);
    furPart(this.head, headForm, 0, .03, .00, .575, .55, .475);
    mesh(this.head, common.fine, skinFace, 0, -.15, .295, .468, .337, .244);
    mesh(this.head, common.fine, muzzle, 0, -.245, .453, .326, .214, .184);
    mesh(this.head, common.fine, skinFace, 0, -.33, .497, .22, .10, .111);
    mesh(this.head, common.fine, inky, 0, -.142, .613, .116, .066, .053).rotation.z = -.07;
    mesh(this.head, common.ball, paint(0x915947), -.034, -.115, .653, .037, .012, .012);
    line(this.head, [[-.165,-.274,.585],[-.066,-.295,.620],[.055,-.297,.63],[.148,-.267,.601],[.208,-.209,.555]], .013, inky);
    mesh(this.head, common.ball, bright, .099,-.275,.609,.033,.018,.017);

    for (const side of [-1, 1]) {
      const ear = group(this.head, side * .51, .027, -.018);
      ear.rotation.y = side * .37;
      furPart(ear, common.fine, 0, 0, 0, .172, .224, .112);
      mesh(ear, common.fine, skinFace, side * .022, 0,.079,.119,.165,.067);
      mesh(ear, common.ball, innerEar, side * .014,-.023,.132,.068,.104,.026);
      mesh(ear, common.ball, muzzle, -side * .026,-.075,.139,.040,.055,.029);
      for (let i = 0; i < 4; i++) {
        const cheek = furPart(this.head, furTuft, side * (.431 - i*.035), -.12 - i*.06, .034+i*.018, 1.42, .9, .95, i%2===0);
        cheek.rotation.z = side * (-2.02 + i * .24);
      }
      const eye = group(this.head, side * .213, .033, .397);
      eye.rotation.y = side * .29;
      mesh(eye, common.fine, skinFace, 0,.003,0,.232,.247,.108);
      mesh(eye, common.fine, muzzle, 0,.014,.041,.186,.205,.105);
      mesh(eye, common.fine, bright, 0,.003,.102,.137,.155,.073);
      mesh(eye, common.fine, iris, -side*.018,.007,.167,.077,.097,.037);
      mesh(eye, common.ball, inky, -side*.020,.008,.198,.046,.066,.023);
      mesh(eye, common.ball, bright, -side*.039,.041,.219,.026,.026,.010);
      mesh(eye, common.ball, bright, side*.006,-.018,.217,.010,.012,.006);
      this.eyes.push(eye);
      const brow = furPart(this.head, common.ball, side*.207,.224,.402,.184,.055,.075,true);
      brow.rotation.z = side * -.19;
      this.brows.push(brow);

      const arm = group(this.body, side*.335,.27,.04);
      const forearm = group(arm, 0,-.38,0);
      furPart(arm, common.fine, side*.039,-.16,0,.156,.281,.152);
      furPart(forearm, common.fine, side*.023,-.145,.024,.127,.235,.131);
      mesh(forearm, common.fine, skinFace, side*.017,-.307,.040,.137,.133,.12);
      mesh(forearm, common.ball, muzzle, -side*.08,-.278,.098,.049,.08,.053);
      for (let f=0; f<3; f++) mesh(forearm, common.ball, skinFace, side*.008 + (f-1)*.059,-.373,.076,.035,.065,.043);
      this.upperArms.push(arm); this.forearms.push(forearm);

      const thigh = group(this.rig, side*.185,-.27,.005);
      const calf = group(thigh, 0,-.36,0);
      furPart(thigh, common.fine, 0,-.154,0,.173,.239,.164);
      furPart(calf, common.fine, 0,-.13,-.012,.117,.202,.128,true);
      mesh(calf, common.fine, skinFace, 0,-.279,.078,.133,.093,.193);
      for (let toe=0; toe<3; toe++) mesh(calf, common.ball, muzzle, (toe-1)*.066,-.281,.203 - toe * .02,.045,.064,.067);
      this.thighs.push(thigh); this.calves.push(calf);
    }
    for (let i = 0; i < 6; i++) {
      const tuft = furPart(this.head, furTuft, (i-2.6)*.106,.401+Math.sin(i/5*Math.PI)*.105,.010+i*.018, 1.32, .78+(i%3)*.19, 1.22,i%4===0);
      tuft.rotation.z = -.50+i*.16;
      tuft.rotation.x = -.37;
    }
    const clothMaterial = paint(skin.trim, .09);
    this.trimParts.push(mesh(this.cloth, common.disc, clothMaterial, 0, 0, 0, .324,.149,.302));
    this.trimParts.push(mesh(this.cloth,bandanaForm,clothMaterial,0,-.025,.321));
    const ribbon = mesh(this.cloth, common.fine, clothMaterial, -.249,-.178,-.209,.097,.29,.05);
    ribbon.rotation.z = -.39;
    this.trimParts.push(ribbon);
    mesh(this.cloth, common.disc, gold, .031,.005,.301,.106,.048,.106).rotation.x = Math.PI/2;
    mesh(this.cloth, common.fine, paint(0xffe26e), .031,.005,.335,.049,.054,.013);
    for (const name of ['band','visor','patch','hat','helmet','crown']) this.accessories.set(name, group(this.costume));
    const trim = (name: string, geo: T.BufferGeometry, x: number,y:number,z:number,sx:number,sy:number,sz:number) => {
      const m = mesh(this.accessories.get(name)!, geo, clothMaterial,x,y,z,sx,sy,sz);
      this.trimParts.push(m);
      return m;
    };
    trim('band', common.disc, 0,.241,.043,.53,.12,.44);
    trim('visor', common.box, 0,.06,.523,.81,.15,.212).rotation.z = -.04;
    mesh(this.accessories.get('visor')!, common.box, paint(0x84fefd,.48,.18), 0,.08,.64,.68,.03,.04);
    mesh(this.accessories.get('patch')!, common.fine, inky, -.216,.055,.563,.163,.151,.046);
    trim('patch', common.disc, 0,.31,.015,.53,.12,.44);
    trim('hat', common.disc, 0,.388,-.023,.685,.095,.536);
    trim('hat', common.fine, 0,.479,-.051,.461,.258,.426);
    trim('helmet', common.fine, 0,.365,-.082,.616,.35,.473);
    for (const side of [-1,1]) trim('helmet',common.ball, side*.515,.034,0,.152,.259,.17);
    trim('crown', common.disc,0,.371,.018,.471,.14,.426);
    for (let i=0;i<7;i++) {
      const angle = i/7*Math.PI*2;
      trim('crown',common.cone,Math.sin(angle)*.416,.52,Math.cos(angle)*.38,.146,.32,.146);
    }
    mesh(this.accessories.get('crown')!, common.stone, paint(0xe9554c,.25), 0,.415,.468,.088,.092,.04);

    const tailIndices: number[] = [];
    for (let i = 0; i < 22; i++) {
      for (let s = 0; s < 8; s++) {
        const a = i*8+s, b = i*8+((s+1)%8);
        tailIndices.push(a,b,a+8,b,b+8,a+8);
      }
    }
    this.tailAttribute = new T.BufferAttribute(this.tailPoints, 3).setUsage(T.DynamicDrawUsage);
    this.tail.geometry.setIndex(tailIndices);
    this.tail.geometry.setAttribute('position', this.tailAttribute);
    this.tail.frustumCulled = false;
    this.tailBase.add(this.tail, this.tailTip);
    this.paint(skin);
    this.root.traverse(obj => { if (obj instanceof T.Mesh) obj.castShadow = true; });
    this.animate('idle', .016);
  }

  paint(skin: Skin) {
    const fur = paint(skin.fur);
    const dark = paint(new T.Color(skin.fur).multiplyScalar(.72).getHex());
    const trim = paint(skin.trim, .11, skin.id === 'golden' ? .34 : 0);
    this.furMeshes.forEach(part => part.material = fur);
    this.shadowFur.forEach(part => part.material = dark);
    this.trimParts.forEach(part => part.material = trim);
    this.accessories.forEach((part, id) => { part.visible = id === skin.prop; });
    this.tail.material = fur; this.tailTip.material = dark;
  }

  animate(pose: Pose, dt: number, lean = 0) {
    this.elapsed += dt * (pose === 'rush' ? 1.43 : 1);
    const t = this.elapsed;
    const phase = t * 15;
    const running = pose === 'run' || pose === 'rush' || pose === 'stumble' || pose === 'parkour';
    const flight = pose === 'flight';
    const airborne = pose === 'jump' || pose === 'swing';
    const slide = pose === 'slide';
    const crash = pose === 'crash' || pose === 'lose';
    const record = pose === 'record';
    const blend = 1 - Math.exp(-15*dt);
    const lerp = T.MathUtils.lerp;
    const bodyY = flight ? .74 : slide ? .61 : crash ? .72 : pose === 'land' ? .91 : running ? 1 + Math.abs(Math.cos(phase))*.12 : 1.03+Math.sin(t*3)*.031;
    this.rig.position.y = lerp(this.rig.position.y,bodyY,blend);
    this.rig.rotation.x = lerp(this.rig.rotation.x,flight ? 1.20+Math.sin(t*6)*.035 : 0,blend);
    this.body.rotation.x = lerp(this.body.rotation.x,flight ? .08 : slide ? -.83 : crash ? .72 : pose === 'stumble' ? .44 : running ? .27 : airborne ? -.17 : -.035,blend);
    this.rig.rotation.z = lerp(this.rig.rotation.z,-lean*(flight?.33:.18) + (crash ? -.32 : 0),blend);
    this.jetpack.visible=flight;
    if(flight) this.exhaust.forEach((flame,i)=>{
      flame.scale.y=.55+Math.sin(t*33+i)*.11;
      flame.position.y=-.32-flame.scale.y*.46;
    });
    this.body.rotation.y = lerp(this.body.rotation.y,running ? Math.sin(phase)*.14 : Math.sin(t*2)*.065,blend);
    this.head.rotation.x = lerp(this.head.rotation.x,flight ? -.76 : slide ? .22 : airborne ? -.13 : .018 + Math.sin(t * 3.4)*.06,blend);
    this.head.rotation.y = lerp(this.head.rotation.y, running ? -this.body.rotation.y*.46 : Math.sin(t*1.55)*.18,blend);
    this.head.rotation.z = lerp(this.head.rotation.z,record ? Math.sin(t*8)*.2 : Math.sin(t*1.9)*.06,blend);
    this.cloth.rotation.x = -.05 + Math.sin(t*(running?16:3))*(running?.16:.055);
    for (let i=0;i<2;i++) {
      const side = i === 0 ? -1 : 1;
      const stride = Math.sin(phase + i*Math.PI);
      const wave = Math.sin(t*10+i);
      this.upperArms[i].rotation.x = lerp(this.upperArms[i].rotation.x,
        flight ? -2.07+wave*.09 : record ? -2.45+wave*.37 : pose === 'swing' ? -2.54 : airborne ? -1.12 : slide ? -.62 : running ? stride*.96 : -.14,blend);
      this.upperArms[i].rotation.z = lerp(this.upperArms[i].rotation.z,side*(flight ? .42 : record ? .56 : airborne ? .67 : slide ? .60 : .23),blend);
      this.forearms[i].rotation.x = lerp(this.forearms[i].rotation.x, running ? -.89-Math.max(0,-stride)*.43 : airborne ? -.78 : -.29,blend);
      this.thighs[i].rotation.x = lerp(this.thighs[i].rotation.x,
        flight ? .17+wave*.1 : slide ? -1.25+side*.25 : airborne ? -.91+side*.26 : running ? stride*1.04 : side*.06,blend);
      this.calves[i].rotation.x = lerp(this.calves[i].rotation.x,flight ? .48+wave*.15 : slide ? .35 : airborne ? .96 : running ? Math.max(.08,.36-stride*.69) : .16,blend);
      const blink = t%4.3;
      this.eyes[i].scale.y = Math.max(.12, 1 - Math.max(0, 1-Math.abs(blink-.12)/.12)*.91);
      this.brows[i].position.y = .224 + (record ? .04 : 0) + Math.sin(t*2.1+i)*.018;
    }
    for (let r=0;r<23;r++) {
      const f = r/22;
      const x = Math.sin(f*3.6+t*(running?6:2.3))*f*.46;
      const y = Math.sin(f*2.5)*f*.70 + Math.sin(f*4-t*3)*f*.10;
      const z = -1.5*f + .24*f**3;
      const radius = .091 * (1 - f*.78);
      for (let s=0;s<8;s++) {
        const angle = s*Math.PI/4;
        const vertex = (r*8+s)*3;
        this.tailPoints[vertex] = x+Math.cos(angle)*radius;
        this.tailPoints[vertex+1] = y+Math.sin(angle)*radius;
        this.tailPoints[vertex+2] = z;
      }
      if (r === 22) { this.tailTip.position.set(x,y,z); this.tailTip.scale.setScalar(.029); }
    }
    this.tailAttribute.needsUpdate = true;
    this.tail.geometry.computeVertexNormals();
  }
}
