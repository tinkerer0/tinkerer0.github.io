import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TYPES, PLAYER, feverLength } from './sim.js';
import { vehicleById } from './catalog.js';
import {HeatEffect} from './heat.js';

const palette={cream:0xffe9be,orange:0xf58a21,rubber:0x303739,glass:0x273e44,chrome:0x9dafa5};
const materials=new Map(),geometries=new Map();
function mat(color){if(!materials.has(color))materials.set(color,new THREE.MeshStandardMaterial({color,roughness:.78,metalness:.03}));return materials.get(color);}
function rounded(w,h,d,r=.14){const key=[w,h,d,r].join('/');if(!geometries.has(key))geometries.set(key,new RoundedBoxGeometry(w,h,d,2,r));return geometries.get(key);}
function part(group,w,h,d,color,x,y,z,r=.1){const m=new THREE.Mesh(rounded(w,h,d,r),mat(color));m.position.set(x,y,z);m.castShadow=true;group.add(m);return m;}
// Event-local hash: scatter never consumes the simulation's random stream.
function scatterSeed(id,index){let n=(Number(id)||0)^Math.imul(index+1,0x45d9f3b);n=Math.imul(n^(n>>>16),0x45d9f3b);return (n^(n>>>16))>>>0;}

export function createCar(type='compact',isPlayer=false,vehicle=null){
  const cfg=TYPES[type],g=new THREE.Group(),visual=new THREE.Group();g.add(visual);
  const color=vehicle?.color??(isPlayer?palette.orange:cfg.color),w=isPlayer?PLAYER.width:cfg.width,l=isPlayer?PLAYER.length:cfg.length;
  part(visual,w,.38,l-.1,0x46514d,0,.5,0,.15);
  const bus=type==='bus',truck=type==='truck'&&isPlayer,roofZ=type==='van'?.1:bus?0:.18;
  const body=part(visual,w,bus?.9:.65,l,color,0,bus?1.0:.89,0,.24);
  if(bus){
    // The traffic bus in small: glass all round, a pillar between windows, a cream roof.
    part(visual,w*.95,.6,l*.95,palette.glass,0,1.72,0,.16);part(visual,w,.26,l,palette.cream,0,2.13,0,.13);
    for(const z of [-l*.5+.12,-l*.25,0,l*.25,l*.5-.12])part(visual,w,.6,.18,color,0,1.72,z,.05);
    part(visual,w*.6,.18,.08,palette.cream,0,1.22,l/2+.02,.04);
    for(const z of [-l/2-.02,l/2+.02])part(visual,w*.8,.42,.1,palette.glass,0,1.72,z,.05);
  }else if(truck){
    // The traffic truck in small: a cab up front, a grey box behind, the yellow rear board.
    part(visual,w,.9,l*.32,color,0,1.6,-l*.34,.18);part(visual,w*.86,.4,.1,palette.glass,0,1.74,-l*.5+.0,.05);
    for(const x of [-w*.5,w*.5])part(visual,.08,.36,l*.16,palette.glass,x,1.74,-l*.36,.03);
    part(visual,w*.98,1.3,l*.6,0x7d8b93,0,1.78,l*.17,.12);part(visual,w,.16,l*.6+.04,palette.cream,0,1.2,l*.17,.05);
    part(visual,w*.84,.62,.08,0xf2c14e,0,1.72,l*.47+.03,.04);for(const x of [-w*.25,0,w*.25])part(visual,.16,.64,.1,0x39423f,x,1.72,l*.47+.04,.02);
  }else{
    part(visual,w*.87,.62,type==='van'?l*.66:l*.46,palette.glass,0,1.47,roofZ,.17);
    part(visual,w*.84,.13,type==='van'?l*.60:l*.37,color,0,1.82,roofZ,.11);
    for(const x of [-w*.46,w*.46])part(visual,.12,.58,.14,color,x,1.44,roofZ+.30,.035);
  }
  if(isPlayer&&!bus&&!truck){
    for(const x of [-.23,.23]){
      part(visual,.16,.025,l*.26,palette.cream,x,1.225,-l*.35,.01);
      part(visual,.16,.018,l*.34,palette.cream,x,1.894,roofZ,.008);
      part(visual,.16,.025,l*.19,palette.cream,x,1.225,l*.39,.01);
    }
  }
  const wheels=[];
  const wheelGeo=new THREE.CylinderGeometry(.43,.43,.27,16),hubGeo=new THREE.CylinderGeometry(.23,.23,.285,12);
  for(const x of [-w*.52,w*.52])for(const z of [-l*.30,l*.30]){
    const wheel=new THREE.Group();const tire=new THREE.Mesh(wheelGeo,mat(palette.rubber)),hub=new THREE.Mesh(hubGeo,mat(palette.cream));
    tire.rotation.z=hub.rotation.z=Math.PI/2;tire.castShadow=true;wheel.add(tire,hub);wheel.position.set(x,.44,z);visual.add(wheel);wheels.push(wheel);
  }
  for(const x of [-w*.32,w*.32]){
    part(visual,.36,.22,.08,0xffeec4,x,.98,-l*.5-.015,.05);
    part(visual,.31,.16,.09,0xe96048,x,.88,l*.5+.02,.04);
  }
  part(visual,w*.81,.14,.16,palette.chrome,0,.59,-l*.5-.035,.04);
  part(visual,w*.81,.14,.16,palette.chrome,0,.59,l*.5+.035,.04);
  part(visual,.63,.17,.04,0x394340,0,.85,-l*.5-.061,.035);
  if(type==='van')part(visual,w*.86,.13,l*.65,0xd4d7be,0,1.97,.1,.03);
  if(type==='patrol'){
    // Black bonnet and boot, red and blue roof bar: reads as police from behind and above.
    part(visual,w*.92,.05,l*.24,0x2b3236,0,1.225,-l*.37,.02);part(visual,w*.92,.05,l*.2,0x2b3236,0,1.225,l*.39,.02);
    part(visual,w*.8,.1,.42,0x2b3236,0,1.93,roofZ,.04);
    part(visual,w*.36,.26,.36,0xe2483d,-w*.2,2.07,roofZ,.08);part(visual,w*.36,.26,.36,0x3b78e0,w*.2,2.07,roofZ,.08);
  }
  if(type==='fuel'){
    // A yellow drum on the roof: the refuel.
    const drum=new THREE.Mesh(new THREE.CylinderGeometry(.56,.56,l*.5,18),mat(0xffd84d));drum.rotation.x=Math.PI/2;drum.position.set(0,2.38,roofZ);drum.castShadow=true;visual.add(drum);
    for(const z of [roofZ-l*.16,roofZ+l*.16]){const band=new THREE.Mesh(new THREE.CylinderGeometry(.6,.6,.2,18),mat(color));band.rotation.x=Math.PI/2;band.position.set(0,2.38,z);visual.add(band);}
    part(visual,w*.7,.14,l*.4,0x46514d,0,1.86,roofZ,.04);
    if(!isPlayer){
      // An oil drop standing over the car, big enough to read from the camera.
      const drop=new THREE.Mesh(new THREE.SphereGeometry(.62,18,14),mat(0xffc928));drop.position.set(0,4.05,roofZ);drop.scale.set(1,1.05,1);visual.add(drop);
      const tip=new THREE.Mesh(new THREE.ConeGeometry(.5,1.0,18),mat(0xffc928));tip.position.set(0,4.95,roofZ);visual.add(tip);
      const shine=new THREE.Mesh(new THREE.SphereGeometry(.17,10,8),mat(0xfff6cf));shine.position.set(-.22,4.25,roofZ+.48);visual.add(shine);
    }
  }
  if(vehicle?.id==='ranger'){
    part(visual,w*.72,.15,l*.34,palette.cream,0,1.98,.25,.07);
    part(visual,w*.62,.26,.55,color,0,2.13,.25,.1);
  }
  if(vehicle?.id==='bulldog'){
    part(visual,w*.94,.3,.35,0x687970,0,.75,-l*.5-.06,.12);
    for(const x of [-.48,0,.48])part(visual,.2,.17,.15,palette.cream,x,2.08,-.7,.04);
  }
  if(vehicle?.id==='dozer'){
    // A wide yellow blade on dark arms, and a beacon on the roof.
    part(visual,w+1.0,.78,.26,0xf2c14e,0,.72,-l*.5-.42,.1);part(visual,w+1.0,.16,.34,0x46514d,0,1.14,-l*.5-.4,.06);
    for(const x of [-w*.36,w*.36])part(visual,.2,.24,.56,0x46514d,x,.72,-l*.5-.16,.06);
    for(const x of [-w*.5,-w*.17,w*.17,w*.5])part(visual,.16,.8,.05,0x46514d,x,.72,-l*.5-.56,.02);
    part(visual,.34,.24,.34,0xf58a21,0,2.02,roofZ,.1);
  }
  if(vehicle?.id==='rocket'){
    // Two boosters on the boot and a tail fin.
    for(const x of [-.42,.42]){
      const tube=new THREE.Mesh(new THREE.CylinderGeometry(.27,.27,1.5,14),mat(palette.cream));tube.rotation.x=Math.PI/2;tube.position.set(x,1.5,l*.5-.55);tube.castShadow=true;visual.add(tube);
      const nozzle=new THREE.Mesh(new THREE.CylinderGeometry(.2,.31,.3,14),mat(0x46514d));nozzle.rotation.x=Math.PI/2;nozzle.position.set(x,1.5,l*.5+.3);visual.add(nozzle);
      const tip=new THREE.Mesh(new THREE.ConeGeometry(.27,.45,14),mat(palette.orange));tip.rotation.x=-Math.PI/2;tip.position.set(x,1.5,l*.5-1.52);visual.add(tip);
    }
    part(visual,.1,.62,.8,palette.cream,0,2.16,roofZ+.3,.04);
  }
  if(vehicle?.id==='taxi'){
    // A roof sign and a chequered belt.
    part(visual,.78,.3,.36,palette.cream,0,2.04,roofZ,.09);part(visual,.5,.14,.38,0x2b3236,0,2.04,roofZ,.04);
    for(let i=0;i<6;i++)for(const side of [-1,1])part(visual,.03,.14,l*.1,i%2?palette.cream:0x2b3236,side*(w*.5+.005),1.02,-l*.3+i*l*.1,.01);
  }
  if(vehicle?.id==='racer'){
    // A rear wing, a front splitter and side skirts.
    for(const x of [-w*.36,w*.36])part(visual,.1,.5,.14,0x46514d,x,1.45,l*.5-.24,.03);
    part(visual,w*1.14,.1,.52,color,0,1.74,l*.5-.22,.04);
    part(visual,w*1.06,.1,.3,0x46514d,0,.5,-l*.5-.1,.04);
    for(const side of [-1,1])part(visual,.1,.16,l*.5,0x46514d,side*w*.52,.56,0,.04);
  }
  if(vehicle?.id==='monster'){
    // Jacked up on huge tyres, with a roll bar.
    for(const child of visual.children)if(!wheels.includes(child))child.position.y+=.42;
    for(const wheel of wheels){wheel.scale.set(1.5,1.62,1.62);wheel.position.y=.7;wheel.position.x*=1.14;}
    for(const x of [-w*.4,w*.4])part(visual,.12,.5,.12,palette.chrome,x,2.5,roofZ-.2,.04);
    part(visual,w*.92,.12,.12,palette.chrome,0,2.76,roofZ-.2,.04);
    for(const x of [-.34,.34])part(visual,.26,.03,l*.3,palette.orange,x,1.66,-l*.34,.01);
  }
  const signals=[];
  for(const side of [-1,1])for(const z of [-l*.5-.025,l*.5+.025]){
    const lamp=part(visual,.13,.13,.07,0xffbd32,side*w*.43,.98,z,.02);
    lamp.visible=false;signals.push({lamp,side});
  }
  g.userData={visual,wheels,body,type,signals};return g;
}

// Trucks and tankers: seen from behind, so the load and its rear markings carry the read.
export function createHauler(type){
  const cfg=TYPES[type],g=new THREE.Group(),visual=new THREE.Group();g.add(visual);
  const w=cfg.width,l=cfg.length,cab=1.9,front=-l/2,load=l-cab-.3,loadZ=front+cab+.2+load/2;
  part(visual,w,.42,l-.1,0x3d4744,0,.55,0,.15);
  part(visual,w,1.45,cab,cfg.color,0,1.48,front+cab/2,.24);
  part(visual,w*.86,.5,.12,palette.glass,0,1.85,front-.01,.05);
  for(const x of [-w*.3,w*.3])part(visual,.38,.22,.08,0xffeec4,x,1.0,front-.02,.05);
  if(type==='truck'){
    part(visual,w*.98,2.05,load,0x7d8b93,0,1.86,loadZ,.14);
    part(visual,w,.2,load+.04,palette.cream,0,1.2,loadZ,.05);
    // Yellow-and-dark rear board: this one is a wall.
    part(visual,w*.86,.9,.08,0xf2c14e,0,1.75,l/2+.02,.04);
    for(const x of [-w*.26,0,w*.26])part(visual,.2,.92,.1,0x39423f,x,1.75,l/2+.03,.02);
  }else{
    const tank=new THREE.Mesh(new THREE.CylinderGeometry(.98,.98,load,20),mat(0xf3e6c8));tank.rotation.x=Math.PI/2;tank.position.set(0,1.68,loadZ);tank.castShadow=true;visual.add(tank);
    for(const z of [loadZ-load*.28,loadZ+load*.28]){const band=new THREE.Mesh(new THREE.CylinderGeometry(1.02,1.02,.42,20),mat(cfg.color));band.rotation.x=Math.PI/2;band.position.set(0,1.68,z);visual.add(band);}
    const cap=new THREE.Mesh(new THREE.CylinderGeometry(.5,.5,.1,16),mat(0xffb347));cap.rotation.x=Math.PI/2;cap.position.set(0,1.68,l/2-.03);visual.add(cap);
    part(visual,.5,.28,.5,0xffb347,0,2.72,loadZ,.1);
  }
  for(const x of [-w*.3,w*.3])part(visual,.34,.18,.09,0xe96048,x,.9,l/2+.02,.04);
  const wheelGeo=new THREE.CylinderGeometry(.5,.5,.3,16);
  for(const x of [-w*.5,w*.5])for(const z of [front+.95,l/2-1.75,l/2-.7]){const tire=new THREE.Mesh(wheelGeo,mat(palette.rubber));tire.rotation.z=Math.PI/2;tire.position.set(x,.5,z);tire.castShadow=true;visual.add(tire);}
  g.userData={visual,wheels:[],body:null,type,signals:[]};return g;
}
// A long bus with a cream roof: the one to send bowling down its lane.
export function createBus(){
  const cfg=TYPES.bus,g=new THREE.Group(),visual=new THREE.Group();g.add(visual);
  const w=cfg.width,l=cfg.length;
  part(visual,w,.42,l-.1,0x3d4744,0,.55,0,.15);
  part(visual,w,1.05,l,cfg.color,0,1.28,0,.26);
  part(visual,w*.95,.72,l*.95,palette.glass,0,2.08,0,.16);
  part(visual,w,.3,l,palette.cream,0,2.56,0,.14);
  for(const z of [-l*.5+.12,-l*.25,0,l*.25,l*.5-.12])part(visual,w,.72,.2,cfg.color,0,2.08,z,.05);
  part(visual,w*.6,.2,.08,palette.cream,0,1.5,l/2+.02,.04);
  for(const x of [-w*.33,w*.33]){part(visual,.36,.22,.08,0xffeec4,x,1.05,-l/2-.02,.05);part(visual,.34,.2,.09,0xe96048,x,1.0,l/2+.02,.04);}
  part(visual,w*.84,.14,.16,palette.chrome,0,.62,l/2+.035,.04);part(visual,w*.84,.14,.16,palette.chrome,0,.62,-l/2-.035,.04);
  const wheelGeo=new THREE.CylinderGeometry(.5,.5,.3,16);
  for(const x of [-w*.5,w*.5])for(const z of [-l*.3,l*.3]){const tire=new THREE.Mesh(wheelGeo,mat(palette.rubber));tire.rotation.z=Math.PI/2;tire.position.set(x,.5,z);tire.castShadow=true;visual.add(tire);}
  g.userData={visual,wheels:[],body:null,type:'bus',signals:[]};return g;
}
// A low sports car with a rear wing: the one that goes pinballing.
export function createRacer(){
  const cfg=TYPES.racer,g=new THREE.Group(),visual=new THREE.Group();g.add(visual);
  const w=cfg.width,l=cfg.length;
  part(visual,w,.3,l-.1,0x46514d,0,.42,0,.12);
  part(visual,w,.46,l,cfg.color,0,.72,0,.2);
  part(visual,w*.78,.4,l*.38,palette.glass,0,1.1,.25,.16);
  part(visual,w*.74,.09,l*.3,cfg.color,0,1.32,.25,.05);
  for(const x of [-.28,.28])part(visual,.2,.03,l*.98,palette.cream,x,.96,0,.01);
  for(const x of [-w*.38,w*.38])part(visual,.1,.36,.12,0x46514d,x,1.08,l*.5-.22,.03);
  part(visual,w*1.08,.1,.5,cfg.color,0,1.3,l*.5-.2,.04);
  for(const x of [-w*.3,w*.3]){part(visual,.34,.16,.08,0xffeec4,x,.78,-l*.5-.02,.04);part(visual,.36,.14,.09,0xe96048,x,.76,l*.5+.02,.04);}
  const wheelGeo=new THREE.CylinderGeometry(.46,.46,.34,16);
  for(const x of [-w*.52,w*.52])for(const z of [-l*.3,l*.3]){const tire=new THREE.Mesh(wheelGeo,mat(palette.rubber));tire.rotation.z=Math.PI/2;tire.position.set(x,.46,z);tire.castShadow=true;visual.add(tire);}
  g.userData={visual,wheels:[],body:null,type:'racer',signals:[]};return g;
}
// v0.12 road cars, all read from behind like the haulers.
const tyres=(visual,w,zs,r=.5)=>{const geo=new THREE.CylinderGeometry(r,r,.3,16);for(const x of [-w*.5,w*.5])for(const z of zs){const tire=new THREE.Mesh(geo,mat(palette.rubber));tire.rotation.z=Math.PI/2;tire.position.set(x,r,z);tire.castShadow=true;visual.add(tire);}};
const tails=(visual,w,z,y=.9)=>{for(const x of [-w*.3,w*.3])part(visual,.34,.18,.09,0xe96048,x,y,z+.02,.04);};
// A small car as cargo: body and cabin only.
const toy=(visual,color,x,y,z,s=1)=>{part(visual,1.5*s,.5*s,2.6*s,color,x,y,z,.16);part(visual,1.3*s,.42*s,1.3*s,palette.glass,x,y+.42*s,z+.1,.14);part(visual,1.24*s,.1*s,1.1*s,color,x,y+.66*s,z+.1,.05);};
export function createSpecial(type){
  const cfg=TYPES[type],g=new THREE.Group(),visual=new THREE.Group();g.add(visual);
  const w=cfg.width,l=cfg.length,front=-l/2,back=l/2;
  if(type==='carrier'||type==='rack'){
    // Two decks of cars behind a short cab: wreck it and they all come loose.
    part(visual,w,.36,l-.1,0x3d4744,0,.55,0,.12);part(visual,w,1.5,1.7,cfg.color,0,1.5,front+.85,.24);part(visual,w*.86,.5,.12,palette.glass,0,1.9,front-.01,.05);
    for(const y of [.82,2.25])part(visual,w*.94,.12,l-2,0x7d8b93,0,y,front+1.8+(l-2)/2,.04);
    for(const x of [-w*.46,w*.46])for(const z of [front+2,0,back-.2])part(visual,.12,1.6,.12,0x5c6a64,x,1.6,z,.03);
    const colours=[0x42b69e,0xe9bd51,0xe2553d,0x7d5bd6];
    // The empty rack is the same truck with its cars gone.
    if(type==='carrier')[[.9,front+3.2],[.9,back-1.5],[2.33,front+3.2],[2.33,back-1.5]].forEach(([y,z],i)=>toy(visual,colours[i],0,y+.3,z,.92));
    tails(visual,w,back);tyres(visual,w,[front+.9,back-2.2,back-1]);
  }else if(type==='mixer'){
    // A fat striped drum, tilted up towards the back.
    part(visual,w,.42,l-.1,0x3d4744,0,.55,0,.15);part(visual,w,1.4,1.7,cfg.color,0,1.46,front+.85,.24);part(visual,w*.86,.5,.12,palette.glass,0,1.84,front-.01,.05);
    const drum=new THREE.Mesh(new THREE.CylinderGeometry(1.0,1.28,l-2.3,20),mat(0xe9e2d0));drum.rotation.x=Math.PI/2-.16;drum.position.set(0,2.0,front+1.9+(l-2.3)/2);drum.castShadow=true;visual.add(drum);
    for(const k of [-.28,.05,.36]){const band=new THREE.Mesh(new THREE.CylinderGeometry(1.2,1.26,.34,20),mat(cfg.color));band.rotation.x=Math.PI/2-.16;band.position.set(0,2.0-k*.6,front+1.9+(l-2.3)*(.5+k));visual.add(band);}
    part(visual,.7,.16,1.0,0x7d8b93,0,1.5,back-.1,.05).rotation.x=.5;
    tails(visual,w,back);tyres(visual,w,[front+.9,back-2,back-.85]);
  }else if(type==='tow'||type==='towcab'){
    // A yellow truck with a boom, and a car hanging nose-up from its hook. `towcab` is the truck alone.
    const tl=4.3,tz=front+tl/2;
    part(visual,w,.4,tl,0x3d4744,0,.55,tz,.14);part(visual,w,1.35,1.7,cfg.color,0,1.42,front+.85,.24);part(visual,w*.86,.48,.12,palette.glass,0,1.8,front-.01,.05);
    part(visual,w*.96,.5,tl-1.9,cfg.color,0,1.0,front+1.8+(tl-1.9)/2,.1);
    const boom=part(visual,.26,.26,2.6,0x39423f,0,2.0,front+tl-.6,.06);boom.rotation.x=.55;
    for(const x of [-w*.34,w*.34])part(visual,.2,.2,.2,0xff9d2e,x,2.2,front+.9,.08);
    if(type==='tow'){const hooked=new THREE.Group();toy(hooked,0xe2553d,0,0,0,1.05);hooked.position.set(0,1.05,back-1.75);hooked.rotation.x=.24;visual.add(hooked);}
    const tw=new THREE.CylinderGeometry(.4,.4,.26,14);if(type==='tow')for(const x of [-.8,.8]){const tire=new THREE.Mesh(tw,mat(palette.rubber));tire.rotation.z=Math.PI/2;tire.position.set(x,.4,back-.75);tire.castShadow=true;visual.add(tire);}
    tyres(visual,w,[front+.9,front+tl-.9]);
  }else if(type==='ambulance'){
    // Sky-blue box, white band, red cross, blue light: the one that mends the car. Not white (the patrol car) and not pink or red (read as danger, 2026-11-16 playtest).
    part(visual,w,.4,l-.1,0x3d4744,0,.55,0,.14);part(visual,w,1.75,l*.66,cfg.color,0,1.6,back-l*.33,.22);part(visual,w,1.2,l*.36,cfg.color,0,1.32,front+l*.18,.22);
    part(visual,w*.86,.46,.12,palette.glass,0,1.62,front-.01,.05);part(visual,w+.04,.3,l*.66,0xffffff,0,1.3,back-l*.33,.04);
    part(visual,.9,.28,.08,0xe2553d,0,1.95,back+.02,.03);part(visual,.28,.9,.08,0xe2553d,0,1.95,back+.03,.03);
    part(visual,.7,.22,.36,0x3f8fe0,0,2.58,back-l*.5,.08);
    tails(visual,w,back,.95);tyres(visual,w,[front+.95,back-.95],.46);
  }else if(type==='cash'){
    // A navy armoured box with a gold band and a coin on the doors (navy, so it is never mistaken for the grey truck).
    part(visual,w,.4,l-.1,0x3d4744,0,.55,0,.14);part(visual,w,1.7,l*.68,cfg.color,0,1.58,back-l*.34,.16);part(visual,w,1.15,l*.34,cfg.color,0,1.3,front+l*.17,.2);
    part(visual,w*.8,.34,.12,palette.glass,0,1.6,front-.01,.05);part(visual,w+.04,.24,l*.68,0xe6bf6e,0,1.75,back-l*.34,.04);
    const coin=new THREE.Mesh(new THREE.CylinderGeometry(.46,.46,.1,20),mat(0xf2c14e));coin.rotation.x=Math.PI/2;coin.position.set(0,1.5,back+.03);visual.add(coin);
    part(visual,.1,1.5,.06,0x2c3632,0,1.58,back+.02,.02);
    tails(visual,w,back,.9);tyres(visual,w,[front+.95,back-.95]);
  }else if(type==='barrier'){
    // A striped board on two feet, with a lamp at each end.
    for(const x of [-w*.38,w*.38]){part(visual,.2,1.3,.2,0x5c6a64,x,.65,0,.05);part(visual,.6,.14,.9,0x5c6a64,x,.08,0,.04);const lamp=new THREE.Mesh(new THREE.SphereGeometry(.17,10,8),mat(0xffb347));lamp.position.set(x,1.42,0);visual.add(lamp);}
    part(visual,w,.5,.16,0xfff3dc,0,1.0,0,.06);for(let i=0;i<4;i++)part(visual,w/8,.52,.18,cfg.color,-w/2+w/8*(2*i+.5)+w/16,1.0,0,.03);
    part(visual,w,.3,.14,cfg.color,0,.45,0,.05);
  }else{
    // The loose drum, lying across the road.
    const drum=new THREE.Mesh(new THREE.CylinderGeometry(1.15,1.15,w,22),mat(cfg.color));drum.rotation.z=Math.PI/2;drum.position.y=1.15;drum.castShadow=true;visual.add(drum);
    for(const x of [-w*.3,0,w*.3]){const band=new THREE.Mesh(new THREE.CylinderGeometry(1.19,1.19,.4,22),mat(0xe0a93b));band.rotation.z=Math.PI/2;band.position.set(x,1.15,0);visual.add(band);}
    for(const a of [0,2.1,4.2])part(visual,w*.94,.16,.3,0xc9bfa8,0,1.15+Math.cos(a)*1.12,Math.sin(a)*1.12,.05).rotation.x=a;
    // Centred on its axis so it can spin in place.
    visual.position.y=-1.15;
  }
  g.userData={visual,wheels:[],body:null,type,signals:[]};return g;
}
// Jammed traffic is drawn as one mesh per car: every part is baked into a
// shared vertex-coloured geometry per type, so a full road stays cheap.
const SPECIAL=new Set(['carrier','rack','mixer','tow','towcab','ambulance','cash','barrier','drum']);
const baked=new Map(),bakedMaterial=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.78,metalness:.03});
const goMaterial=bakedMaterial.clone();goMaterial.emissive=new THREE.Color(0x4fe07a);goMaterial.emissiveIntensity=.22;
// The one rule for what to avoid: a warning sign floats over every car that costs hull (truck, patrol car,
// roadworks barrier). Everything without it can be rammed. It drops away while the booster runs.
const warnTexture=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');
  g.lineJoin='round';g.beginPath();g.moveTo(64,10);g.lineTo(120,112);g.lineTo(8,112);g.closePath();
  g.fillStyle='#ffd23f';g.fill();g.lineWidth=12;g.strokeStyle='#d8392b';g.stroke();
  g.fillStyle='#2b2620';g.beginPath();g.roundRect(56,40,16,44,8);g.fill();g.beginPath();g.arc(64,98,8.5,0,Math.PI*2);g.fill();
  const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;return tex;})();
const warnMaterial=new THREE.SpriteMaterial({map:warnTexture,transparent:true,depthWrite:false});
const WARN_HEIGHT={truck:4.3,patrol:3.4,barrier:3};
export function createTrafficCar(type){
  if(!baked.has(type)){
    const source=SPECIAL.has(type)?createSpecial(type):type==='bus'?createBus():type==='racer'?createRacer():TYPES[type].heavy||TYPES[type].explosive?createHauler(type):createCar(type);
    source.updateMatrixWorld(true);const parts=[];
    source.traverse(o=>{
      if(!o.isMesh||!o.visible)return;
      // Parts mix indexed and plain geometry: flatten to position/normal/colour only.
      const geo=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();geo.applyMatrix4(o.matrixWorld);
      for(const name of Object.keys(geo.attributes))if(name!=='position'&&name!=='normal')geo.deleteAttribute(name);
      const c=o.material.color,n=geo.attributes.position.count,colors=new Float32Array(n*3);
      for(let i=0;i<n;i++){colors[i*3]=c.r;colors[i*3+1]=c.g;colors[i*3+2]=c.b;}
      geo.setAttribute('color',new THREE.BufferAttribute(colors,3));parts.push(geo);
    });
    baked.set(type,mergeGeometries(parts));
  }
  const g=new THREE.Group(),visual=new THREE.Group(),mesh=new THREE.Mesh(baked.get(type),bakedMaterial);
  mesh.castShadow=true;visual.add(mesh);g.add(visual);g.userData={visual,wheels:[],body:mesh,type,signals:[]};return g;
}

// How each stretch of road looks: sky, ground, leaves (hue, saturation, lightness), kerb stones,
// and the roadside blocks behind the trees (size, colours, distance from the road, how many).
const LOOKS={
  city:{sky:0xb9d1b5,ground:0x9aaf75,leaf:[.22,.38,.42],rock:0xd7c6a1,block:{w:[4,6],h:[6,13],x:[11,18],every:1,colours:[0xf1e3c6,0xe9c9a8,0xcfd9c2,0xe7d3d0]}},
  industry:{sky:0xcbc6b6,ground:0xa7a089,leaf:[.14,.2,.4],rock:0x8d8f8c,block:{w:[5,8],h:[4,7],x:[13,20],every:1,colours:[0x9aa3a0,0xb4ada0,0x7f8a8c],chimney:0xc9694b}},
  highway:{sky:0xaed6e8,ground:0xc7bc8c,leaf:[.2,.34,.46],rock:0xe2d6b8,block:{w:[.3,.3],h:[5,5],x:[7.6,7.6],every:3,colours:[0xdfe5e0]}},
  works:{sky:0xe6d3ac,ground:0xc49f6a,leaf:[.1,.42,.45],rock:0xf08a2e,block:{w:[1.1,1.1],h:[1.3,1.3],x:[7.5,7.5],every:1,colours:[0xf08a2e,0xfff3dc]}},
  checkpoint:{sky:0xa3b6d2,ground:0x7c977f,leaf:[.4,.24,.34],rock:0xb9c2d0,block:{w:[.35,.35],h:[7,7],x:[7.5,7.5],every:2,colours:[0x4d5a66]}},
};
export class World {
  constructor(container){
    this.container=container;this.time=0;this.trauma=0;this.kick=0;this.flying=[];this.cars=new Map();this.pool=Object.fromEntries(Object.keys(TYPES).map(type=>[type,[]]));this.fireballs=[];this.particles=[];this.rings=[];
    // Phones: no multisampling (the dense screen hides the steps) and a lower resolution ceiling.
    const phone=matchMedia('(pointer: coarse)').matches;
    this.renderer=new THREE.WebGLRenderer({antialias:!phone,alpha:false,powerPreference:'high-performance'});
    // Quality steps down by itself when frames run long, and stays down for the session.
    this.quality={tier:0,ratios:phone?[1.5,1.2,1]:[1.6,1.3,1],slow:0,ms:16,last:0};
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio,this.quality.ratios[0]));
    this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFShadowMap;
    this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.22;
    container.appendChild(this.renderer.domElement);
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color(0xb9d1b5);this.scene.fog=new THREE.Fog(0xb9d1b5,52,140);
    this.camera=new THREE.PerspectiveCamera(52,1,.1,220);
    this.scene.add(new THREE.HemisphereLight(0xfff5dc,0x596d46,2.2));
    const sun=this.sun=new THREE.DirectionalLight(0xffefd3,2.7);sun.position.set(-20,35,15);sun.target.position.set(0,0,-15);sun.castShadow=true;
    Object.assign(sun.shadow.camera,{left:-22,right:22,top:36,bottom:-36,near:1,far:100});sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.00025;sun.shadow.normalBias=.035;
    this.scene.add(sun,sun.target);
    const roadStart=this.scene.children.length;
    const ground=this.ground=new THREE.Mesh(new THREE.PlaneGeometry(500,500),mat(0x9aaf75).clone());ground.rotation.x=-Math.PI/2;ground.position.z=-80;ground.receiveShadow=true;this.scene.add(ground);
    this.buildRoad();this.buildScenery();
    this.roadObjects=this.scene.children.slice(roadStart);this.buildGarage();
    this.playerModels=new Map();this.setVehicle('starter');this.buildHeat();this.buildFeverBar();
    // Effects are bounded pools. No per-frame geometry/material allocation.
    this.shards=new THREE.InstancedMesh(rounded(1,1,1,.13),mat(0xffffff),160);this.shards.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.shards.count=0;this.scene.add(this.shards);
    this.dummy=new THREE.Object3D();this.point=new THREE.Vector3();
    // Tow chains: a few dark bars, stretched between a tow truck and the car swinging round it.
    this.chains=[0,1,2].map(()=>{const m=new THREE.Mesh(rounded(.3,.3,1,.08),mat(0xfff3dc));m.visible=false;this.scene.add(m);return m;});
    for(let i=0;i<3;i++){
      const ring=new THREE.Mesh(new THREE.RingGeometry(.65,.8,32),new THREE.MeshBasicMaterial({color:0xffe1a1,transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide}));
      ring.rotation.x=-Math.PI/2;ring.visible=false;this.scene.add(ring);this.rings.push({mesh:ring,age:1});
    }
    // Fireballs for tanker blasts: a few reusable soft spheres.
    for(let i=0;i<4;i++){
      const ball=new THREE.Mesh(new THREE.SphereGeometry(1,18,12),new THREE.MeshBasicMaterial({color:0xff9a3d,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending}));
      ball.visible=false;this.scene.add(ball);this.fireballs.push({mesh:ball,age:1,life:.4,size:1});
    }
    this.resize();this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(container);
  }
  resize(){const w=this.container.clientWidth,h=this.container.clientHeight;if(!w||!h)return;this.renderer.setSize(w,h);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.garageDirty=true;}
  buildGarage(){
    const g=this.garage=new THREE.Group();this.scene.add(g);g.visible=false;
    const floor=part(g,24,.16,24,0xe6d4b3,0,-.12,0,.05);floor.receiveShadow=true;
    part(g,14,6,.35,0xf5dfb9,0,2.9,4.5,.12);
    part(g,.35,6,8,0xf0d5ac,-6.8,2.9,.5,.12);part(g,.35,6,8,0xf0d5ac,6.8,2.9,.5,.12);
    part(g,13.6,.7,.05,0x579e89,0,1.5,4.29,.02);
    const stand=new THREE.Mesh(new THREE.CylinderGeometry(2.65,2.8,.3,48),mat(0xf8e2bb));stand.position.y=.12;stand.receiveShadow=true;stand.castShadow=true;g.add(stand);
    // Fixed props and fixed car silhouettes; levels never need new art.
    part(g,1.8,1.75,1.25,0x579e89,-3.6,.85,1.9,.14);
    for(const y of [.35,.85,1.35]){part(g,1.6,.4,.05,0x6aaf97,-3.6,y,1.25,.05);part(g,.7,.055,.08,0xf6dfb7,-3.6,y+.03,1.2,.02);}
    part(g,2.5,1.5,.08,0xc9b38b,-3.6,3.2,4.25,.07);
    for(let i=0;i<3;i++){const tire=new THREE.Mesh(new THREE.TorusGeometry(.56,.18,8,20),mat(palette.rubber));tire.rotation.x=Math.PI/2;tire.position.set(3.5,.2+i*.37,2);tire.castShadow=true;g.add(tire);}
    part(g,2.9,1.6,.06,0xbcd8ca,2.6,3.6,4.27,.03);part(g,.10,1.7,.09,palette.cream,2.6,3.6,4.20,.02);part(g,3,.10,.09,palette.cream,2.6,3.6,4.20,.02);part(g,3.2,.20,.35,palette.cream,2.6,2.75,4.15,.04);
    // Rounded workbench, tools and floor inlays make the garage a miniature set.
    part(g,2.1,.22,1.6,palette.cream,-3.6,1.86,1.9,.09);
    for(let i=0;i<3;i++){
      const tool=part(g,.16,.68,.13,0x5b8178,-4.35+i*.7,3.15,4.14,.05);
      tool.rotation.z=(i-1)*.2;part(g,.4,.17,.16,0x668c82,-4.35+i*.7,3.52,4.13,.06);
    }
    for(const x of [-3.5,3.5])for(let i=0;i<5;i++){
      const mark=part(g,.24,.018,.7,0xf7e8cd,x,.002,-2.5+i*.9,.015);mark.rotation.y=.35;
    }
    part(g,.58,.7,.55,0xe98952,-4.1,2.28,1.9,.12);
    part(g,.27,.2,.27,0x547d70,-4.1,2.72,1.9,.05);
    const lamp=part(g,2.4,.24,.7,0xfff3d6,0,5.3,3.8,.1);
    lamp.material=mat(0xfff3d6);
  }
  buildFeverBar(){
    const group=new THREE.Group();const back=part(group,3.5,.2,1.0,0x5a2a12,0,0,0,.1),fill=part(group,3.2,.24,.7,0xffc93c,0,.06,0,.1);
    back.castShadow=fill.castShadow=false;group.rotation.x=.55;group.visible=false;this.scene.add(group);this.feverBar={group,fill};
  }
  setVehicle(id){
    if(this.vehicleId===id)return;
    // A newly chosen car turns once on the stand as it settles.
    if(this.vehicleId&&this.garageMode)this.garageSpin=1;
    if(this.player)this.player.visible=false;
    const spec=vehicleById(id);this.vehicleId=spec.id;
    if(!this.playerModels.has(spec.id)){
      const car=createCar(spec.model,true,spec);this.playerModels.set(spec.id,car);this.scene.add(car);
    }
    this.player=this.playerModels.get(spec.id);this.player.visible=true;this.player.position.z=PLAYER.z;this.garageDirty=true;
  }
  buildHeat(){
    this.heatEffect=new HeatEffect(this.scene);this.driveLift=0;this.releaseLift=0;this.feverSize=0;
    // Fever gear is made of the same clay as the cars: a bull bar with horns on the
    // nose and streaks left behind along both flanks. The jets themselves are light (heat.js), not clay.
    this.plow=new THREE.Group();this.plow.visible=false;
    const nose=-PLAYER.length/2;
    part(this.plow,2.25,.5,.42,palette.cream,0,.78,nose-.3,.16);
    part(this.plow,2.05,.2,.36,0x46514d,0,1.2,nose-.24,.08);
    for(const x of [-.72,.72])part(this.plow,.24,.78,.3,0x46514d,x,.92,nose-.14,.08);
    for(const x of [-.66,0,.66])part(this.plow,.3,.5,.06,palette.orange,x,.78,nose-.52,.03);
    for(const side of [-1,1]){
      const horn=new THREE.Mesh(new THREE.ConeGeometry(.2,.95,14),mat(0xfff6dd));horn.rotation.set(-Math.PI/2,0,-side*.5);horn.position.set(side*1.08,.98,nose-.62);horn.castShadow=true;this.plow.add(horn);
    }
    this.flames=[];
    for(const side of [-1,1])for(const [color,size] of [[palette.orange,1],[0xffd24a,.66],[0xfff6dd,.36]]){
      const flame=new THREE.Mesh(new THREE.ConeGeometry(.3,1.25,10),mat(color));flame.rotation.x=Math.PI/2;flame.position.set(side*.5,.52,PLAYER.length/2+.5);flame.userData={size,side};flame.visible=false;this.plow.add(flame);this.flames.push(flame);
    }
    this.puffs=new THREE.InstancedMesh(new THREE.SphereGeometry(.5,10,8),mat(0xfff3dc),18);this.puffs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.puffs.count=0;this.puffs.castShadow=true;this.scene.add(this.puffs);
    this.puffList=[];this.puffClock=0;
    this.aimGuide=new THREE.Group();this.scene.add(this.aimGuide);this.aimGuide.visible=false;
    this.aimPaint=new THREE.MeshBasicMaterial({color:0xffdb8e,transparent:true,opacity:.88,depthWrite:false});
    for(const [x,z,w,d] of [[-.66,0,.11,1.4],[.66,0,.11,1.4],[0,.65,1.4,.11],[0,-.2,.12,.5]]){
      const m=new THREE.Mesh(new THREE.PlaneGeometry(w,d),this.aimPaint);m.rotation.x=-Math.PI/2;m.position.set(x,0,z);this.aimGuide.add(m);
    }
  }
  setGarage(on){
    this.garageMode=on;this.garageDirty=true;this.garage.visible=on;this.roadObjects.forEach(o=>o.visible=!on);
    if(on){this.heatEffect.reset();this.driveLift=0;this.releaseLift=0;this.aimGuide.visible=false;}
    this.scene.background.set(on?0xe9d7b7:LOOKS[this.zone||'city'].sky);this.scene.fog.color.copy(this.scene.background);
  }
  renderGarage(dt=0){
    if(this.garageSpin>0){this.garageSpin=Math.max(0,this.garageSpin-dt/.7);this.garageDirty=true;}
    if(!this.garageDirty)return;
    // Ease-out turn with a small hop that lands as the turn ends.
    const k=this.garageSpin>0?this.garageSpin*this.garageSpin*this.garageSpin:0,hop=this.garageSpin>0?Math.sin((1-this.garageSpin)*Math.PI)*.35:0;
    this.player.position.set(0,.29+hop,0);this.player.rotation.set(0,-.15+k*Math.PI*2,0);this.player.userData.visual.position.y=0;this.player.userData.wheels.forEach(w=>w.rotation.x=0);
    const short=this.container.clientHeight<360;
    this.camera.position.set(6,5.8,-10);this.camera.lookAt(0,short?.2:.95,0);this.camera.fov=short?44:36;this.camera.updateProjectionMatrix();this.renderer.render(this.scene,this.camera);this.garageDirty=false;
  }
  buildRoad(){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=128;const c=canvas.getContext('2d');
    c.fillStyle='#77817e';c.fillRect(0,0,128,128);let seed=91;
    for(let i=0;i<1800;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const x=seed%128;seed=(Math.imul(seed,1664525)+1013904223)>>>0;const y=seed%128;c.fillStyle=i%2?'#838c89':'#6d7975';c.fillRect(x,y,1,1);}
    this.roadTexture=new THREE.CanvasTexture(canvas);this.roadTexture.wrapS=this.roadTexture.wrapT=THREE.RepeatWrapping;this.roadTexture.repeat.set(3,45);this.roadTexture.colorSpace=THREE.SRGBColorSpace;
    const road=new THREE.Mesh(new THREE.PlaneGeometry(12,240),new THREE.MeshStandardMaterial({color:0x82918d,map:this.roadTexture,roughness:1}));road.rotation.x=-Math.PI/2;road.position.set(0,.025,-85);road.receiveShadow=true;this.scene.add(road);
    this.lines=new THREE.InstancedMesh(new THREE.BoxGeometry(.13,.018,2.4),mat(0xfff0d1),64);this.scene.add(this.lines);
    this.curbs=new THREE.InstancedMesh(rounded(.48,.26,2.02,.07),mat(0xffffff),160);this.curbs.receiveShadow=true;this.scene.add(this.curbs);
    for(let i=0;i<160;i++)this.curbs.setColorAt(i,new THREE.Color(i%2?0xe97e59:0xf6dfb5));
    this.dummyRoad=new THREE.Object3D();
  }
  buildScenery(){
    this.scenery=[];let seed=341;
    const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    this.trees=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),mat(0xffffff),96);this.trunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.16,.25,1.4,6),mat(0x987b4d),48);
    this.scene.add(this.trees,this.trunks);
    for(let i=0;i<48;i++){
      const side=i%2?-1:1;
      // `tint` and `far` are each tree's own variation; setZone turns them into colours and blocks.
      this.scenery.push({x:side*(8+rnd()*12),z:-i/48*160,size:.7+rnd()*1.4,tint:[rnd(),rnd(),rnd()],far:rnd(),tall:rnd()});
    }
    this.rocks=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1,0),mat(0xd7c6a1).clone(),24);this.scene.add(this.rocks);
    this.blocks=new THREE.InstancedMesh(rounded(1,1,1,.06),mat(0xffffff),48);this.blocks.castShadow=false;this.blocks.frustumCulled=false;this.scene.add(this.blocks);
    this.zone=null;this.setZone('city');
  }
  // Each stretch of road has its own sky, ground, leaves and roadside.
  setZone(id){
    if(!LOOKS[id]||this.zone===id)return;this.zone=id;const look=LOOKS[id],color=new THREE.Color();
    if(!this.garageMode){this.scene.background.set(look.sky);this.scene.fog.color.set(look.sky);}
    this.ground.material.color.set(look.ground);this.rocks.material.color.set(look.rock);
    this.scenery.forEach((item,i)=>{
      color.setHSL(look.leaf[0]+item.tint[0]*.035,look.leaf[1]+item.tint[1]*.12,look.leaf[2]+item.tint[2]*.1);this.trees.setColorAt(i*2,color);this.trees.setColorAt(i*2+1,color.clone().multiplyScalar(1.1));
      const b=look.block,shown=i%b.every===0,chimney=b.chimney&&i%4===0;
      item.block=shown?{w:chimney?1.3:b.w[0]+(b.w[1]-b.w[0])*item.far,h:chimney?15:b.h[0]+(b.h[1]-b.h[0])*item.tall,x:Math.sign(item.x)*(b.x[0]+(b.x[1]-b.x[0])*item.far)}:null;
      this.blocks.setColorAt(i,color.set(chimney?b.chimney:b.colours[i%b.colours.length]));
    });
    this.trees.instanceColor.needsUpdate=true;this.blocks.instanceColor.needsUpdate=true;
  }
  updateRoad(distance){
    const d=this.dummyRoad;
    for(let i=0;i<64;i++){d.position.set(i%2?-2:2,.05,16-(Math.floor(i/2)*6-distance%192+192)%192);d.rotation.set(0,0,0);d.scale.set(1,1,1);d.updateMatrix();this.lines.setMatrixAt(i,d.matrix);}this.lines.instanceMatrix.needsUpdate=true;
    for(let i=0;i<160;i++){d.position.set(i<80?-6.2:6.2,.15,18-((i%80)*2-distance%160+160)%160);d.updateMatrix();this.curbs.setMatrixAt(i,d.matrix);}this.curbs.instanceMatrix.needsUpdate=true;
    this.scenery.forEach((item,i)=>{
      const z=18-(-item.z-distance%160+160)%160,s=item.size;
      d.position.set(item.x,.8,z);d.scale.set(s,s,s);d.updateMatrix();this.trunks.setMatrixAt(i,d.matrix);
      d.position.set(item.x,1.8*s,z);d.scale.set(1.5*s,1.6*s,1.35*s);d.updateMatrix();this.trees.setMatrixAt(i*2,d.matrix);
      d.position.set(item.x+.65*s,1.5*s,z+.65*s);d.scale.set(1.1*s,1.15*s,1.1*s);d.updateMatrix();this.trees.setMatrixAt(i*2+1,d.matrix);
      if(i<24){d.position.set(Math.sign(item.x)*7.4,.2,z+4);d.scale.set(.45,.38,.6);d.rotation.y=i;d.updateMatrix();this.rocks.setMatrixAt(i,d.matrix);d.rotation.y=0;}
      const b=item.block;if(b){d.position.set(b.x,b.h/2,z-2);d.scale.set(b.w,b.h,b.w);}else{d.position.set(0,-50,0);d.scale.set(.01,.01,.01);}d.updateMatrix();this.blocks.setMatrixAt(i,d.matrix);
    });
    this.trees.instanceMatrix.needsUpdate=true;this.trunks.instanceMatrix.needsUpdate=true;this.rocks.instanceMatrix.needsUpdate=true;this.blocks.instanceMatrix.needsUpdate=true;
    this.roadTexture.offset.y=(distance/5)%1;
  }
  acquire(type){
    const car=this.pool[type].pop()||createTrafficCar(type);if(!car.parent)this.scene.add(car);car.userData.body.material=bakedMaterial;
    if(TYPES[type].block&&!car.userData.warn){const warn=new THREE.Sprite(warnMaterial);warn.scale.set(2.2,2.2,1);warn.renderOrder=5;car.add(warn);car.userData.warn=warn;}
    if(car.userData.warn){car.userData.warn.visible=true;car.userData.warn.position.set(0,WARN_HEIGHT[type]??3,0);}
    car.visible=true;car.rotation.set(0,0,0);car.scale.set(1,1,1);car.userData.visual.scale.set(1,1,1);car.userData.wheels.forEach(w=>w.visible=true);car.userData.signals.forEach(({lamp})=>lamp.visible=false);return car;
  }
  release(car){car.visible=false;this.pool[car.userData.type].push(car);}
  reset(){for(const car of this.cars.values())this.release(car);for(const f of this.flying)this.release(f.car);this.cars.clear();this.flying=[];this.particles=[];this.trauma=this.kick=0;this.heatEffect.reset();this.feverSize=0;this.plow.visible=false;this.puffList=[];this.puffs.count=0;this.player.scale.set(1,1,1);this.aimGuide.visible=false;for(const f of this.fireballs){f.age=1;f.mesh.visible=false;}this.driveLift=0;this.releaseLift=0;for(const r of this.rings){r.age=1;r.mesh.visible=false;}this.shards.count=0;}
  // A wrecked car keeps its model: the simulation moves it as a wreck.
  hit(event,options){
    const full=options.impact==='full',direct=event.by==='ram',cfg=TYPES[event.type];
    const car=this.cars.get(event.id);if(car)car.userData.visual.scale.z=.85;
    this.trauma=Math.max(this.trauma,full?(direct?.45:.22):.08);
    if(direct)this.kick=Math.max(this.kick,(full?.42:.1)*Math.min(2,cfg.mass));
    this.burst(event,options,direct?9:5);
    if(direct){const ring=this.rings.find(r=>r.age>=.35)||this.rings[0];ring.age=0;ring.mesh.position.set(event.x,.1,event.z+1);ring.mesh.visible=true;}
  }
  smash(event,options){
    this.trauma=Math.max(this.trauma,options.impact==='full'?.8:.2);this.kick=Math.max(this.kick,.7);
    this.burst(event,options,26);
    const f=this.fireballs.find(f=>f.age>=f.life)||this.fireballs[0];f.age=0;f.life=.3;f.size=3.4;f.mesh.position.set(event.x,1.2,event.z);f.mesh.visible=true;
  }
  crash(event,options){
    this.trauma=Math.max(this.trauma,options.impact==='full'?1:.3);this.kick=Math.max(this.kick,1.1);
    this.burst(event,options,14);
  }
  boom(event,options){
    const big=!event.small;
    this.trauma=Math.max(this.trauma,options.impact==='full'?(big?1:.5):.15);if(big)this.kick=Math.max(this.kick,.5);
    const f=this.fireballs.find(f=>f.age>=f.life)||this.fireballs[0];
    f.age=0;f.life=big?.45:.28;f.size=event.radius;f.mesh.position.set(event.x,1.1,event.z);f.mesh.visible=true;
    const ring=this.rings.find(r=>r.age>=.35)||this.rings[0];ring.age=0;ring.mesh.position.set(event.x,.1,event.z);ring.mesh.visible=true;
    if(options.impact!=='full'||options.reduced)return;
    for(let i=0,n=big?36:12;i<n;i++){
      if(this.particles.length>=160)break;
      const a=i/n*Math.PI*2,v=6+Math.random()*(big?16:9);
      this.particles.push({x:event.x,y:1,z:event.z,vx:Math.cos(a)*v,vy:5+Math.random()*12,vz:Math.sin(a)*v,age:0,life:.6+Math.random()*.8,scale:.14+Math.random()*.3,spin:Math.random()*8,color:i%3===0?0xffb347:i%3===1?0xe2553d:palette.cream});
    }
  }
  // Each pin the bus knocks over: a shove on the camera and a puff at the bumper.
  strike(event,options){
    this.trauma=Math.max(this.trauma,options.impact==='full'?.3:.08);
    const ring=this.rings.find(r=>r.age>=.35)||this.rings[0];ring.age=0;ring.mesh.position.set(event.x,.1,event.z);ring.mesh.visible=true;
  }
  refuel(event,options){
    const ring=this.rings.find(r=>r.age>=.35)||this.rings[0];ring.age=0;ring.mesh.position.set(event.x,.1,event.z);ring.mesh.visible=true;
    if(options.impact!=='full'||options.reduced)return;
    for(let i=0;i<30;i++){
      if(this.particles.length>=160)break;
      const a=i/30*Math.PI*2,v=4+Math.random()*7;
      this.particles.push({x:event.x,y:2.2,z:event.z,vx:Math.cos(a)*v,vy:9+Math.random()*10,vz:Math.sin(a)*v+7,age:0,life:.7+Math.random()*.6,scale:.2+Math.random()*.26,spin:Math.random()*6,color:i%4?0xffc928:0xfff6cf});
    }
    const f=this.fireballs.find(f=>f.age>=f.life)||this.fireballs[0];f.age=0;f.life=.32;f.size=2.6;f.mesh.position.set(event.x,1.6,event.z);f.mesh.visible=true;
  }
  burst(event,options,count=12){
    if(options.impact!=='full'||options.reduced)return;
    const cfg=TYPES[event.type];
    for(let i=0;i<count;i++){
      if(this.particles.length>=160)break;
      this.particles.push({x:event.x,y:.9,z:event.z+cfg.length*.2,vx:(Math.random()-.5)*13,vy:3+Math.random()*9,vz:(Math.random()-.7)*13,age:0,life:.55+Math.random()*.7,scale:.10+Math.random()*.23,spin:Math.random()*8,color:i%4===0?palette.rubber:(i%5===0?palette.cream:cfg.color)});
    }
  }
  // Watches real frame time while driving. Two seconds under ~48fps drops one step:
  // first resolution, then resolution again and the shadows.
  adapt(running){
    const q=this.quality,now=performance.now(),ms=now-q.last;q.last=now;
    if(!running||ms>250||ms<=0)return;
    q.ms+=(ms-q.ms)*.08;q.slow=q.ms>21?q.slow+ms:Math.max(0,q.slow-ms*2);
    if(q.slow<2000||q.tier>=q.ratios.length-1)return;
    q.tier++;q.slow=0;q.ms=16;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio,q.ratios[q.tier]));this.resize();
    if(q.tier===q.ratios.length-1&&this.sun){this.sun.castShadow=false;this.renderer.shadowMap.needsUpdate=true;}
  }
  update(s,dt,options,animate=true){
    this.adapt(animate&&s.status==='running');
    if(this.garageMode){this.renderGarage(dt);return;}
    if(animate)this.time+=dt;
    const effectDt=animate?dt*(s.freeze>0?.03:1):0;
    this.trauma*=Math.exp(-dt*9);this.kick*=Math.exp(-dt*7);
    const wrecks=s.wrecks||[],ids=new Set(s.targets.map(t=>t.id));for(const w of wrecks)ids.add(w.id);
    for(const [id,car] of this.cars)if(!ids.has(id)){this.release(car);this.cars.delete(id);}
    const feverOn=s.feverRemaining>0;goMaterial.emissiveIntensity=.4+.15*Math.sin(this.time*9);
    for(const t of s.targets){
      let car=this.cars.get(t.id);if(!car){car=this.acquire(t.type);this.cars.set(t.id,car);}
      car.position.set(t.x,0,t.z);
      // During the booster the ⚠ cars turn green: they can be rammed now. Their ⚠ drops away at the same time.
      // (Orange read as "avoid"; green on every car was invisible on the mint traffic. 2026-11-16 playtest.)
      const skin=feverOn&&TYPES[t.type].block?goMaterial:bakedMaterial;if(car.userData.body.material!==skin)car.userData.body.material=skin;
      const warn=car.userData.warn;if(warn){warn.visible=!feverOn;warn.position.y=(WARN_HEIGHT[t.type]??3)+.18*Math.sin(this.time*5+t.id);}
      // A patrol car leans into its sweep, so its next move can be read.
      if(t.weave)car.rotation.y=-Math.max(-.5,Math.min(.5,t.weave.amp*t.weave.rate*Math.cos(t.weave.phase+t.weave.rate*s.time)/14));
    }
    // Wrecks follow the simulation exactly: what you see hit is what scored.
    let chained=0;for(const chain of this.chains)chain.visible=false;
    for(const w of wrecks){
      let car=this.cars.get(w.id);
      // A wreck can be a different model from the car it was (a carrier without its cars, a tow truck off the hook).
      if(car&&car.userData.type!==w.type){this.release(car);car=null;}
      if(!car){car=this.acquire(w.type);this.cars.set(w.id,car);}
      if(car.userData.warn)car.userData.warn.visible=false;
      if(w.shoved){car.position.set(w.x,0,w.z);car.rotation.set(0,Math.sign(w.vx||1)*Math.min(.55,w.age*1.6),Math.min(.12,w.age*.4));car.scale.setScalar(Math.max(.01,Math.min(1,w.fade/.3)));continue;}
      // The loose drum spins about its own axis as it rolls up the road.
      if(w.type==='drum'&&w.bowlTime>0){car.position.set(w.x,1.15+Math.abs(Math.sin(this.time*19))*.1,w.z);car.rotation.set(-this.time*9,0,0);car.scale.setScalar(1);continue;}
      if(w.bowlTime>0){
        // A bowling bus stays on its wheels: nose up, rattling, charging down the lane.
        car.position.set(w.x+Math.sin(this.time*31)*.05,.06+Math.abs(Math.sin(this.time*26))*.1,w.z);
        car.rotation.set(.07,Math.sin(this.time*17)*.04,Math.sin(this.time*23)*.05);car.scale.setScalar(1.08);continue;
      }
      if(w.pinTime>0){
        // A patrol car sent ahead keeps its wheels down and points where it is going.
        if(w.type==='patrol'){car.position.set(w.x,.12,w.z);car.rotation.set(0,Math.atan2(-w.vx,30),Math.sin(this.time*30)*.05);car.scale.setScalar(1.1);continue;}
        // A pinballing sports car stays flat and spins like a top.
        car.position.set(w.x,.12,w.z);car.rotation.set(0,this.time*30*(w.id%2?1:-1),Math.sin(this.time*40)*.06);car.scale.setScalar(1.1);continue;
      }
      const t=w.spent?1:Math.min(1,w.age/.78),flip=w.id%2?1:-1,tumble=Math.min(1,w.roll*.5);
      // A tow truck and its car spin round the middle of their chain: both flat, nose along the swing.
      if(w.orbit){
        car.position.set(w.x,.4,w.z);car.rotation.set(0,Math.atan2(-w.vx,w.vf-w.orbit.vf),.2*w.orbit.dir);car.scale.setScalar(w.type==='towcab'?1.1:1.35);
        const mate=w.type==='towcab'?null:wrecks.find(o=>o.id===w.orbit.mate&&o.orbit),chain=mate&&this.chains[chained++];
        if(chain){const dx=w.x-mate.x,dz=w.z-mate.z,len=Math.hypot(dx,dz);chain.visible=true;chain.position.set(mate.x+dx/2,1.0,mate.z+dz/2);chain.rotation.set(0,Math.atan2(dx,dz),0);chain.scale.set(1,1,len);}
        continue;
      }
      // A car thrown off a carrier starts at deck height and comes down in a long arc.
      if(w.spilled&&!w.spent){const a=Math.min(1,w.age/1.0);car.position.set(w.x,2.2*(1-a)+9*a*(1-a)+.55*a,w.z);car.rotation.set(w.age*7*flip,w.age*2.5,w.age*4*-flip);car.scale.setScalar(w.fade!==undefined?Math.max(.01,Math.min(1,w.fade/.45)):1.15);continue;}
      car.position.set(w.x,w.hop*7.4*t*(1-t)+.55*tumble,w.z);
      car.rotation.set(w.roll*1.5*flip,w.roll*.8*(w.id%3-1),w.roll*1.1*-flip);
      if(w.fade!==undefined)car.scale.setScalar(Math.max(.01,Math.min(1,w.fade/.45)));
    }
    // The car swells while the fever lasts and shrinks back as it runs out.
    this.feverSize+=((feverOn?1:0)-this.feverSize)*(1-Math.exp(-dt*9));
    const ending=feverOn&&s.feverRemaining<1.5,swell=1+.22*this.feverSize*(ending?.75+.25*Math.sin(this.time*26):1);
    this.player.scale.set((1+.12*(s.perks?.wide||0))*swell,swell,swell);
    // Stop-motion feel: the gear pops on, the flames flicker on twelves.
    if(this.plow.parent!==this.player)this.player.add(this.plow);
    this.plow.visible=this.feverSize>.05;
    if(this.plow.visible){
      const pop=this.feverSize*(1+.3*Math.sin(Math.min(1,this.feverSize)*Math.PI)),frame=Math.floor(this.time*12);
      this.plow.scale.setScalar(pop);
      // Long tapered jets, stretched straight back: a burner at full pull, not a campfire.
      this.flames.forEach((flame,i)=>{const k=flame.userData.size*(.8+.35*((frame*7+i*5)%4)/3)*(ending&&frame%2?.5:1),len=k*1.75;flame.scale.set(k*.8,len,k*.8);flame.position.z=PLAYER.length/2+.05+.625*len;});
    }
    if(animate&&feverOn&&options.impact==='full'){
      this.puffClock-=dt;
      if(this.puffClock<=0&&this.puffList.length<18){this.puffClock=.045;const n=this.puffSerial=(this.puffSerial||0)+1,side=n%2?1:-1;
        // Streaks torn off both flanks and left behind: the road rushing past the car.
        this.puffList.push({x:s.x+side*(1.12+((n*37)%5)*.11),y:.22+((n*53)%7)*.12,z:PLAYER.z+.2+((n*29)%4)*.5,age:0,life:.34,size:.5+((n*41)%5)*.08,drift:side*.5});}
    }
    let puffs=0;
    for(let i=this.puffList.length-1;i>=0;i--){
      const p=this.puffList[i];p.age+=effectDt;if(p.age>p.life){this.puffList.splice(i,1);continue;}
      p.z+=36*effectDt;p.x+=p.drift*effectDt;const k=p.age/p.life;
      this.dummy.position.set(p.x,p.y,p.z);this.dummy.rotation.set(0,0,0);{const w=p.size*.22*(1-k*k);this.dummy.scale.set(w,w,p.size*(2.2+k*4.5));}this.dummy.updateMatrix();this.puffs.setMatrixAt(puffs++,this.dummy.matrix);
    }
    this.puffs.count=puffs;if(puffs)this.puffs.instanceMatrix.needsUpdate=true;
    this.player.position.set(s.x,.02+Math.sin(s.distance*2.7)*.014,PLAYER.z+this.kick*.48);
    // Fever time left, as a clay bar on the road right behind the car.
    const bar=this.feverBar,left=s.feverRemaining>0?Math.min(1,s.feverRemaining/feverLength(s)):0;
    bar.group.visible=left>0;
    if(left>0){
      bar.group.position.set(s.x,.55,PLAYER.z+PLAYER.length/2+2.5);bar.fill.scale.x=Math.max(.03,left);bar.fill.position.x=-1.6*(1-left);
      bar.fill.material=mat(s.feverRemaining<=1.5?0xe2483d:0xffc93c);
    }
    this.player.rotation.set(this.kick*.11,-s.vx*.012,-s.vx*.016);
    this.player.userData.visual.position.y=this.kick*.08;this.player.userData.wheels.forEach(w=>w.rotation.x=s.distance*2.2);
    this.heatEffect.update(s,effectDt,options);
    this.aimGuide.visible=false;
    const feverMotion=options.speedfx&&options.impact==='full'&&!options.reduced;
    if(!feverMotion){this.driveLift=0;this.releaseLift=0;}
    else if(animate){
      const release=!!(s.coasting&&s.clearAnnounced),ease=1-Math.exp(-dt*5);
      this.driveLift+=((s.feverRemaining>0?1:0)-this.driveLift)*ease;
      this.releaseLift+=((release?1:0)-this.releaseLift)*ease;
    }
    for(let i=this.flying.length-1;i>=0;i--){
      const f=this.flying[i];if(f.delay>0){f.delay=Math.max(0,f.delay-effectDt);if(f.delay>0)continue;}
      if(f.pendingBurst){this.burst(f.pendingBurst.event,f.pendingBurst.options);f.pendingBurst=null;}
      f.age+=effectDt;f.car.position.x+=f.vx*effectDt;f.car.position.z+=f.vz*effectDt;f.vy-=18*effectDt;f.car.position.y+=f.vy*effectDt;
      f.car.rotation.x+=f.spin*effectDt;f.car.rotation.y+=f.spinY*effectDt;f.car.rotation.z+=f.spinZ*effectDt;
      if(f.car.position.y<0){f.car.position.y=0;if(!f.bounced){f.vy=Math.abs(f.vy)*.3;f.bounced=true;}else{f.vy=0;f.spin*=Math.exp(-effectDt*7);f.vx*=Math.exp(-effectDt*2);}}
      if(f.age>1.25){const size=Math.max(0,1-(f.age-1.25)/.5);f.car.scale.setScalar(size);}
      if(f.age>1.75){this.release(f.car);this.flying.splice(i,1);}
    }
    const dummy=this.dummy;let count=0;
    for(let i=this.particles.length-1;i>=0;i--){
      const p=this.particles[i];p.age+=effectDt;if(p.age>p.life){this.particles.splice(i,1);continue;}
      p.x+=p.vx*effectDt;p.z+=p.vz*effectDt;p.vy-=20*effectDt;p.y+=p.vy*effectDt;if(p.y<.1){p.y=.1;p.vy=Math.abs(p.vy)*.28;p.vx*=.85;}
      dummy.position.set(p.x,p.y,p.z);dummy.rotation.set(p.age*p.spin,p.age*p.spin*.7,p.age*3);dummy.scale.setScalar(p.scale*Math.min(1,(p.life-p.age)*5));dummy.updateMatrix();this.shards.setMatrixAt(count,dummy.matrix);this.shards.setColorAt(count,new THREE.Color(p.color));count++;
    }
    this.shards.count=count;if(count){this.shards.instanceMatrix.needsUpdate=true;this.shards.instanceColor.needsUpdate=true;}
    for(const f of this.fireballs){if(f.age>=f.life){f.mesh.visible=false;continue;}f.age+=effectDt;const k=Math.min(1,f.age/f.life);f.mesh.scale.setScalar(f.size*(.25+.75*Math.sqrt(k)));f.mesh.material.opacity=(1-k)*(1-k)*.8;}
    for(const r of this.rings){r.age+=effectDt;if(r.age<.35){r.mesh.visible=true;r.mesh.scale.setScalar(1+r.age*11);r.mesh.material.opacity=(1-r.age/.35)*.75;}else r.mesh.visible=false;}
    this.updateRoad(s.distance);
    const shake=options.shake?this.trauma*this.trauma:0;
    const camX=s.x*.20+Math.sin(this.time*91)*shake*.24;
    this.camera.position.set(camX,18-this.releaseLift*3.5+Math.cos(this.time*77)*shake*.18,26-this.releaseLift*4+this.kick*.2);
    this.camera.lookAt(s.x*.10,0,-5);
    this.camera.fov=52+(feverMotion?Math.min(s.speed,100)/44*5:0)+this.driveLift*5+this.releaseLift*15;this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene,this.camera);
  }
  screenPoint(x,z){this.point.set(x,1.4,z).project(this.camera);return {x:(this.point.x*.5+.5)*100,y:(-.5*this.point.y+.5)*100};}
  metrics(){return {...this.heatEffect.metrics(),qualityTier:this.quality.tier,frameMs:+this.quality.ms.toFixed(1),cameraFov:this.camera.fov,feverFovExpansion:this.driveLift*5,releaseFovExpansion:this.releaseLift*15,vehicleId:this.vehicleId,drawCalls:this.renderer.info.render.calls,triangles:this.renderer.info.render.triangles,geometries:this.renderer.info.memory.geometries,cars:this.cars.size,flying:this.flying.length,particles:this.particles.length,flyingSides:this.flying.map(f=>Math.sign(f.vx)),flights:this.flying.map(f=>({x:f.car.position.x,y:f.car.position.y,z:f.car.position.z,vx:f.vx,vy:f.vy,launchVy:f.launchVy,vz:f.vz,spin:f.spin,spinY:f.spinY,spinZ:f.spinZ,chain:f.chain,delay:f.delay})),signals:[...this.cars.values()].reduce((n,car)=>n+car.userData.signals.filter(({lamp})=>lamp.visible).length,0)};}
}
