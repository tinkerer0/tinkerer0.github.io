import * as THREE from 'three';
import {PLAYER, heatStage} from './sim.js';

// Soft, tapered exhaust and a short steering trail. No spawned particles.
const vertexShader=`varying vec2 vUv;
void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`;
function material(glow=false){return new THREE.ShaderMaterial({
  transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,toneMapped:false,
  uniforms:{opacity:{value:0},warm:{value:new THREE.Color(0xff873b)},core:{value:new THREE.Color(0xffe8b0)}},
  vertexShader,fragmentShader:glow?`
    varying vec2 vUv;uniform float opacity;uniform vec3 warm;
    void main(){float a=pow(max(0.0,1.0-length((vUv-.5)*2.0)),2.5);gl_FragColor=vec4(warm,a*opacity);
    #include <colorspace_fragment>
    }`:`
    varying vec2 vUv;uniform float opacity;uniform vec3 warm;uniform vec3 core;
    void main(){float edge=max(0.0,1.0-abs(vUv.x*2.0-1.0));float fade=pow(1.0-vUv.y,1.6);
    float a=pow(edge,1.3)*fade*opacity;vec3 c=mix(warm,core,pow(edge,5.0)*(1.0-vUv.y*.65));
    gl_FragColor=vec4(c,a);
    #include <colorspace_fragment>
    }`
});}
function ribbon(segments){
 const geometry=new THREE.BufferGeometry(),positions=new Float32Array((segments+1)*6),uvs=new Float32Array((segments+1)*4),indices=[];
 for(let i=0;i<=segments;i++){
  uvs.set([0,i/segments,1,i/segments],i*4);
  if(i<segments){const a=i*2;indices.push(a,a+2,a+1,a+1,a+2,a+3);}
 }
 geometry.setAttribute('position',new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));geometry.setAttribute('uv',new THREE.BufferAttribute(uvs,2));geometry.setIndex(indices);
 const mesh=new THREE.Mesh(geometry,material());mesh.frustumCulled=false;return mesh;
}
export class HeatEffect{
 constructor(scene){
  this.root=new THREE.Group();scene.add(this.root);
  this.glow=new THREE.Mesh(new THREE.PlaneGeometry(3,4.7),material(true));this.glow.rotation.x=-Math.PI/2;this.root.add(this.glow);
  this.trails=[ribbon(20),ribbon(20)];this.jets=[ribbon(14),ribbon(14)];this.root.add(...this.trails,...this.jets);
  // Fever has its own mint/cream signature; the selected car material stays intact.
  // Both halos sit below the car, so even the quiet setting stays identifiable.
  this.halo=new THREE.Group();this.root.add(this.halo);
  const ring=new THREE.RingGeometry(.94,1,64);
  for(const [color,x,z,y] of [[0x80ffce,1.38,2.48,.09],[0xffedc4,1.25,2.32,.095]]){
   const mesh=new THREE.Mesh(ring,new THREE.MeshBasicMaterial({color,transparent:true,opacity:.9,depthWrite:false,side:THREE.DoubleSide,toneMapped:false}));
   mesh.rotation.x=-Math.PI/2;mesh.scale.set(x,z,1);mesh.position.y=y;this.halo.add(mesh);
  }
  // Fixed roadside pool, always outside the drivable/target corridor.
  this.streams=new THREE.InstancedMesh(new THREE.PlaneGeometry(.10,1),new THREE.MeshBasicMaterial({color:0xb1ffdc,transparent:true,opacity:.72,depthWrite:false,side:THREE.DoubleSide,toneMapped:false}),48);
  this.streams.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.streams.frustumCulled=false;this.root.add(this.streams);this.streamDummy=new THREE.Object3D();
  this.historyX=new Float32Array(32);this.historyTime=new Float64Array(32);this.reset();
 }
 reset(){this.root.visible=false;this.level=0;this.fever=false;this.release=false;this.clock=0;this.streamDistance=0;this.releaseDistance=0;this.head=0;this.historyTime.fill(-1);this.trails.forEach(m=>m.visible=false);this.jets.forEach(m=>m.visible=false);this.halo.visible=false;this.streams.visible=false;}
 pastX(age,fallback){
  const wanted=this.clock-age;
  let recent=this.head;
  for(let i=1;i<32;i++){
   const old=(this.head-i+32)%32,t=this.historyTime[old];if(t<0)return this.historyX[recent];
   if(t<=wanted){const span=this.historyTime[recent]-t,u=span>0?THREE.MathUtils.clamp((wanted-t)/span,0,1):1;return this.historyX[old]+(this.historyX[recent]-this.historyX[old])*u;}
   recent=old;
  }
  return this.historyTime[recent]>=0?this.historyX[recent]:fallback;
 }
 update(s,dt,options){
  if(dt>0||this.historyTime[this.head]<0){this.clock+=dt;this.head=(this.head+1)%32;this.historyX[this.head]=s.x;this.historyTime[this.head]=this.clock;}
  const fever=this.fever=s.feverRemaining>0,release=this.release=!!(s.coasting&&s.clearAnnounced),level=this.level=fever||release?3:heatStage(s.combo),full=options.impact==='full';
  this.root.visible=level>0;
  // The booster is all rush: long glowing jets from the tailpipes and a trail that follows the steering.
  // The trails are how the booster and the open road read at all, so the system's
  // reduced-motion setting does not hide them; it only calms the camera and the flashes.
  this.trails.forEach(m=>m.visible=level>0&&full);this.jets.forEach(m=>m.visible=level>=2&&full&&!release);
  this.halo.visible=false;
  this.streams.visible=(fever||release)&&full&&options.speedfx;
  if(this.streams.visible){
   const travel=Math.max(0,s.speed)*dt*(release?2.7:1.5);
   this.streamDistance+=travel;if(release)this.releaseDistance+=travel;
   this.streams.count=release?48:24;
   this.streams.material.color.setHex(release?0xffedca:0xffd27a);this.streams.material.opacity=release?.62:.72;
   const d=this.streamDummy;
   for(let i=0;i<this.streams.count;i++){
    // Roadside perspective carries the rush; nothing crosses the car/target corridor.
    const row=Math.floor(i/2),band=row%4;
    d.position.set((i%2?-1:1)*(6.85+band*(release?1.05:.65)),release?.13+band*.42:.12,18-((row*(release?5.25:9.5)-this.streamDistance)%126+126)%126);
    d.rotation.set(-Math.PI/2,0,0);d.scale.set(release?1.25:1,release?10+band*3.2:3.6+(i%3)*1.1,1);d.updateMatrix();this.streams.setMatrixAt(i,d.matrix);
   }
   this.streams.instanceMatrix.needsUpdate=true;
  }
  if(!level)return;
  // Fever burns gold and wide; the open road after it stays cool.
  this.tint(this.glow,release,fever);for(let i=0;i<2;i++){this.tint(this.trails[i],release,fever);this.tint(this.jets[i],release,fever);}
  this.halo.children[0].material.color.setHex(0xffb23a);this.halo.children[1].material.color.setHex(0xfff3b8);
  this.glow.position.set(s.x,.065,PLAYER.z+.1);this.glow.material.uniforms.opacity.value=release?.22:fever?0:(full?.13+level*.04:.17);
  const length=release?10:fever?11:[0,.85,1.7,2.8][level],speed=Math.max(20,s.speed);
  for(let side=0;side<2;side++){
   const sign=side===0?-1:1,trail=this.trails[side],positions=trail.geometry.attributes.position;
   trail.material.uniforms.opacity.value=release?.95:fever?.92:[0,.3,.45,.62][level];
   for(let i=0;i<=20;i++){
    const u=i/20,x=this.pastX(u*length/speed,s.x)+sign*.68,w=(fever?.34:release?.36:.12+level*.035)*(1-u*.84),z=PLAYER.z+1.55+u*length;
    positions.setXYZ(i*2,x-w,.13,z);positions.setXYZ(i*2+1,x+w,.13,z);
   }
   positions.needsUpdate=true;
   const jet=this.jets[side],p=jet.geometry.attributes.position,len=fever?2.3:level===3?1.5:.8;
   jet.material.uniforms.opacity.value=level===3?1:.7;
   for(let i=0;i<=14;i++){
    const u=i/14,flutter=Math.sin(this.clock*18-u*8+side*2.7)*.025*u,w=(fever?.6:level===3?.30:.23)*Math.pow(1-u,.8)*(1+.09*Math.sin(this.clock*15+u*11)),x=s.x+sign*.53+flutter,y=.44+u*.08,z=PLAYER.z+1.68+u*len;
    p.setXYZ(i*2,x-w,y,z);p.setXYZ(i*2+1,x+w,y,z);
   }
   p.needsUpdate=true;
  }
 }
 tint(mesh,cool,gold=false){mesh.material.uniforms.warm.value.setHex(gold?0xffa51f:cool?0x80ffce:0xff873b);mesh.material.uniforms.core.value.setHex(gold?0xfffbe0:cool?0xfff3d6:0xffe8b0);}
 metrics(){return {heatLevel:this.level,embers:0,heatRibbons:this.root.visible?this.trails.filter(m=>m.visible).length:0,heatJets:this.root.visible?this.jets.filter(m=>m.visible).length:0,feverHalo:this.root.visible&&this.halo.visible,feverStreams:this.fever&&this.root.visible&&this.streams.visible?this.streams.count:0,feverStreamDistance:this.streamDistance,releaseActive:this.release,releaseStreams:this.release&&this.root.visible&&this.streams.visible?this.streams.count:0,releaseStreamDistance:this.releaseDistance};}
}
