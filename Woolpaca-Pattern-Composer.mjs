// Woolpaca • Pattern Studio 02C-B3.1 | WebGL2 • Three.js MeshStandardMaterial
const header = `uniform sampler2D stencil,otherMap,otherNormal,otherMask;
uniform vec4 inks[4],secondInk[4];
uniform float tones[4],secondTone[4];
uniform int audit,partID,editLayer;
uniform vec4 plan;
uniform vec2 metrics,ids;
vec3 tint(vec3 raw,vec3 cov,bool second){
 vec4 w=vec4(1.-cov.x,max(0.,cov.x-cov.y-cov.z),cov.y,cov.z);
 if(audit==2)return mix(vec3(.026,.019,.015),vec3(1.,.77,.34),((editLayer==1)==second)?w[partID]:0.);
 float lum=dot(raw,vec3(.2126,.7152,.0722));vec3 result=raw;
 for(int i=0;i<4;i++){
 vec4 ink=second?secondInk[i]:inks[i];
 float l=lum/(second?secondTone[i]:tones[i]);
 vec3 dy=ink.rgb*min(1.0,l)+vec3(max(l-1.,0.))*(.085+.22*ink.rgb);
 result+=w[i]*ink.a*(dy-raw);
 }
 return result;
}
`;
const fragment = `#include <map_fragment>
vec3 newNormal=texture2D(normalMap,vNormalMapUv).xyz;
vec2 xD=dFdx(vMapUv),yD=dFdy(vMapUv);
vec2 p=vMapUv*vec2(512.,1024.);
vec3 cov=texture2D(stencil,vMapUv).rgb;
if(audit!=1){
 if((plan.x==0. && plan.y==1.)||p.y<506.||p.y>968.){
 diffuseColor.rgb=tint(diffuseColor.rgb,cov,false);
 }else{
 vec2 clean=vMapUv-vec2(0.,.5);
 vec3 fabric=textureGrad(map,clean,xD,yD).rgb;
 vec3 plainN=textureGrad(normalMap,clean,xD,yD).xyz;
 float row=clamp(floor((p.y-514.)/plan.z),0.,plan.w-1.);
 float center=plan.w==1.?754.:514.+plan.z*(row+.5);
 bool other=plan.x==3.&&row<.5;
 float scale=plan.y*(other?metrics.y:metrics.x);
 vec2 q=(p-vec2(256.,center))/scale+vec2(256.,768.);
 float id=other?ids.y:ids.x;
 if(id==0.)q.x=mod(q.x,512.);
 if(id==3.)q.x=512.-abs(mod(q.x,1024.)-512.);
 if(id==2.||id==7.)q.x=p.x;
 if(id==1.&&plan.x==2.)q.x=(mod(p.x,512./3.)-256./3.)/scale+256.;
 if(id==1.&&plan.x==1.)q.x=(mod(p.x,256.)-128.)/scale+256.;
 if(plan.x==4.)q.x-=128.;
 vec2 coord=q/vec2(512.,1024.);
 vec2 dx=xD/scale,dy=yD/scale;
 vec3 art=other?textureGrad(otherMap,coord,dx,dy).rgb:textureGrad(map,coord,dx,dy).rgb;
 vec3 st=other?textureGrad(otherMask,coord,dx,dy).rgb:textureGrad(stencil,coord,dx,dy).rgb;
 vec3 nt=other?textureGrad(otherNormal,coord,dx,dy).rgb:textureGrad(normalMap,coord,dx,dy).rgb;
 float alpha=st.r;
 if(q.x<0.||q.x>(plan.x==4.?255.:512.)||q.y<530.||q.y>970.)alpha=0.;
 vec3 motif=tint(art,st/max(st.x,.001),other);
 diffuseColor.rgb=mix(tint(fabric,vec3(0.),false),motif,alpha);
 newNormal=mix(plainN,nt,alpha);
 }}
`;
export const version='02C-B3.1';
export const modes=Object.freeze(['border','double','repeat','duo','accent']);
export const sizes=Object.freeze(['small','classic','large']);
const names=['Mooring Knot','Hydrangea Puff','Mirror Bough','Ripple Stitch','Seafoam Stitch','Scallop Stitch','Cherry Kiss','Daisy Chain','Petal Waltz','Fiddlehead','Acorn Cap','Leaf Vein'];
const span=[58,196,90,71,106,83,82,55,93,146,126,109];
const widths=[1,1.46,1,1,1.12,1.105,1.16,1,1.02,1.06,1.11,1.09];
const check=(ok,msg)=>{if(!ok)throw Error('[Pattern Studio] '+msg)};
const ext='KHR_materials_variants';
export function validateGLTF(gltf){
 const json=gltf.parser.json,variants=json.extensions?.[ext]?.variants;
 check(variants?.length===12,'Expected 12 variants. Refresh the GLB cache.');
 const mesh=gltf.scene.getObjectByName('Scarf_Knit');
 check(mesh?.geometry?.getAttribute('uv2'),'Missing Scarf_Knit / TEXCOORD_2');
 const assoc=gltf.parser.associations.get(mesh);
 const primitive=json.meshes[assoc?.meshes??0].primitives[assoc?.primitives??0];
 const maps=primitive.extensions?.[ext]?.mappings;
 return names.map(name=>{
  const id=variants.findIndex(v=>v.name===name);
  const k=maps?.find(x=>x.variants.includes(id))?.material;
  const def=json.materials[k];
  check(id>=0&&def?.name===name&&def.normalTexture?.texCoord===2&&def.pbrMetallicRoughness?.baseColorTexture?.texCoord===2,'Invalid variant or UV channel: '+name);
  return k;
 });
}
// Use one parsed patterned scarf as the shared texture source. Caller owns GLTFs.
// Create once per resource lifetime. Never share an instance between independent slots.
export async function createPatternStudio({THREE:T,pack,gltf}){
 check(pack?.version===version&&pack.patterns?.length===12,'Incompatible mask pack');
 const normal=T.ShaderChunk.normal_fragment_maps;
 const sample=/texture2D\(\s*normalMap\s*,\s*vNormalMapUv\s*\)\.xyz/g;
 check(normal?.match(sample)?.length,'Unsupported Three.js normal chunk');
 const patched=normal.replace(sample,'newNormal');
 const entries=pack.patterns;
 const indices=validateGLTF(gltf);
 entries.forEach((e,i)=>check(e.name===names[i]&&e.tones.length===4&&e.zones.length===e.original.length&&e.mask.startsWith('data:image/png;base64,'),'Bad registry: '+names[i]));
 const mats=await Promise.all(indices.map(k=>gltf.parser.getDependency('material',k)));
 mats.forEach((m,i)=>check(m.isMeshStandardMaterial&&m.map?.channel===2&&m.normalMap?.channel===2,'Check texture channels: '+names[i]));
 const loaded=await Promise.allSettled(entries.map(e=>new T.TextureLoader().loadAsync(e.mask)));
 const masks=loaded.map(x=>x.value);
 if(masks.some(t=>t?.image.width!==512||t.image.height!==1024)){
  masks.forEach(t=>t?.dispose());throw Error('Invalid textile mask or blocked data image');
 }
 masks.forEach(t=>{t.flipY=false;t.colorSpace=T.NoColorSpace;t.anisotropy=4;t.needsUpdate=true});
 const live=new Set();let closed=false;
 function bind(mesh){
  check(!closed&&mesh?.isMesh&&mesh.name==='Scarf_Knit'&&mesh.geometry.getAttribute('uv2'),'Invalid garment instance');
  check(![...live].some(b=>b.mesh===mesh),'Mesh already bound');
  const original=mesh.material;
  const mat=mats[0].clone();
  const u={};
  const set=(key,value)=>{if(u[key])u[key].value=value;else u[key]={value}};
  for(const key of ['inks','secondInk'])set(key,Array.from({length:4},()=>new T.Vector4()));
  set('plan',new T.Vector4());set('ids',new T.Vector2());set('metrics',new T.Vector2());
  mat.customProgramCacheKey=()=>version;
  mat.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,u);
   check(shader.fragmentShader.includes('#include <map_fragment>')&&shader.fragmentShader.includes('#include <normal_fragment_maps>'),'Unsupported shader');
   shader.fragmentShader=header+shader.fragmentShader.replace('#include <map_fragment>',fragment).replace('#include <normal_fragment_maps>',patched);
  };
  function apply({pattern,mode='border',size='classic',partner=null,colors={},secondary={}}, {view='design',layer=0,zone='base'}={}){
   check(live.has(binding),'Disposed binding');
   const i=names.indexOf(pattern),m=modes.indexOf(mode),s=sizes.indexOf(size);
   check(i>=0&&m>=0&&s>=0,'Unknown pattern, mode or size');
   const e=entries[i],j=m===3?names.indexOf(partner):i;
   check(j>=0&&(m!==3||i!==j),'Choose another pattern for Duo');
   check(m!==4||e.accent,'Accent unavailable');
   check(m!==0||s!==2||e.largeBorder,'Border is at full width');
   const audit=['design','original','mask'].indexOf(view);
   check(audit>=0&&(layer===0||layer===1&&m===3),'Invalid preview');
   const z=entries[layer?j:i].zones.indexOf(zone);
   check(audit!==2||z>=layer,'Invalid mask zone');
   for(const [k,p] of [colors,secondary].entries()){
    check(p&&typeof p==='object'&&!Array.isArray(p),'Expected color dictionary');
    for(const [key,value] of Object.entries(p)){
     check((!k||m===3)&&entries[k?j:i].zones.indexOf(key)>=k&&(value===null||/^#[0-9a-f]{6}$/i.test(value)),'Invalid ink: '+key);
    }
   }
   const n=[1,2,3,2,1][m];
   function scale(a){
    const cap=Math.min((n===1?202:222/n-4)/span[a],m===4?1.85:widths[a]);
    return m===0?[.76,1,cap][s]:cap*[.67,.84,1][s];
   }
   u.plan.value.set(m,scale(i),448/n,n);u.ids.value.set(i,j);u.metrics.value.set(1,scale(j)/scale(i));
   set('audit',audit);set('editLayer',layer);set('partID',Math.max(0,z));
   set('stencil',masks[i]);set('otherMask',masks[j]);set('otherMap',mats[j].map);set('otherNormal',mats[j].normalMap);
   set('tones',e.tones);set('secondTone',entries[j].tones);
   for(const k of [0,1]){
    const entry=entries[k?j:i],ink=k?secondary:colors;
    u[k?'secondInk':'inks'].value.forEach((v,r)=>{
     const hex=ink[entry.zones[r]];
     if(!hex){v.set(0,0,0,0);return}
     const c=new T.Color(hex);v.set(c.r,c.g,c.b,1);
    });
   }
   mat.map=mats[i].map;mat.normalMap=mats[i].normalMap;mat.name=pattern;
   mesh.material=mat;
  }
  const binding={mesh,apply,dispose(){if(!live.delete(binding))return;if(mesh.material===mat)mesh.material=original;mat.dispose()}};
  live.add(binding);return binding;
 }
 return {bind,dispose(){if(closed)return;closed=true;for(const b of live)b.dispose();masks.forEach(t=>t.dispose())}};
}
