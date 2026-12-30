// Pass the same THREE module and GLTFLoader results used by the renderer.
export function homeControls(T,files,scene){
 const group=new T.Group();group.name='HomeFX';scene.add(group)
 const nodes={},tracks={},motion={},fx=[],effects=[],water=[],lamps=[]
 for(const f of files.slice(0,2)){
 f.scene.traverse(o=>{nodes[o.name]=o})
 for(let c of f.animations){
  const t=c.tracks[0], [n,k]=t.name.split('.'),s=t.createInterpolant(),a=t.times[0]
  tracks[c.name]=u=>{const value=s.evaluate(a+(t.times.at(-1)-a)*u);if(k==='morphTargetInfluences')nodes[n][k][0]=value[0];else nodes[n][k].fromArray(value)}
  motion[n]={p:0,target:0,d:c.duration-a}
 }}
 const smooth=x=>x*x*(3-2*x)
 function drive(n,u,reverse){
  let [a,b]=n.startsWith('Curtain')?['Close','Open']:n.startsWith('Stool')?['Deploy','Stow']:n=='Tap_Stream'?['On','Off']:['Open','Close']
  tracks[n+'_'+(reverse?b:a)](reverse?1-u:u)
 }
 const light=(x,y,z,p,d,col=0xffb568)=>{let l=new T.PointLight(col,p,d,1.65);group.add(l);l.position.set(x,y,z);return l}
 for(let [x,y,z,p] of [[3.589,1.53,-1.394,1.32],[-1.07,2.15,-2.93,.65],[1.07,2.15,-2.93,.65],[0,2.185,0,2.52]])lamps.push(light(x,y,z,p,3.8))
 const curtains=Object.keys(motion).filter(n=>n.startsWith('Curtain'))
 for(let side of ['Front','Rear'])for(let dir of ['West','Center','East']){
 let front=side=='Front',x={West:-3.18,Center:0,East:3.18}[dir],w=dir=='Center'?2.65:1.68,sign=front?-1:1,z=front?4:-3.6
 let lamp=light(x,1.94,z+1.18*sign,0,4.6,0xffdc98),pair=[]
 for(let leaf of ['L','R']){
 let n='Curtain_'+side+'_'+dir+'_'+leaf, k=(leaf=='L'?-1:1)*sign
 const m=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{amount:{value:1}},vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec2 v;uniform float amount;void main(){vec2 a=abs(fract(v*vec2(2.,3.))-.5);float f=(1.-smoothstep(.33,.50,a.x))*(1.-smoothstep(.33,.5,a.y));gl_FragColor=vec4(1.,.79,.48,amount*(.035+.15*f));}`})
 let geo=new T.PlaneGeometry(w*.49,1.61),pos=geo.attributes.position
 for(let i=0;i<pos.count;i++)pos.setX(i,pos.getX(i)-.24*pos.getY(i))
 let mesh=new T.Mesh(geo,m);mesh.rotation.x=-Math.PI/2;mesh.position.set(x+k*w*.245+.25,.066,z+sign*3.07);group.add(mesh)
 pair.push({n,m,mesh})
 }
 effects.push(day=>{
 let total=0
 for(let {n,m,mesh} of pair){let amount=(1-smooth(motion[n].p))*day;m.uniforms.amount.value=amount;mesh.visible=amount>.001;total+=amount}
 lamp.intensity=total*.87
 })
 }
 let stream=nodes.Tap_Stream
 const old=stream.material
 stream.material=new T.MeshPhysicalMaterial({color:0xa8e1e9,emissive:0x284954,roughness:.13,transparent:true,opacity:.66,depthWrite:false})
 let hit=nodes.Water_Hit.position,spout=nodes.Water_Sink.position
 for(let i=0;i<9;i++){
 let ring=i>=6
 let obj=new T.Mesh(ring?new T.RingGeometry(.91,1,36):new T.SphereGeometry(.006,6,5),new T.MeshBasicMaterial({color:0xe0ffff,transparent:true,depthWrite:false,side:T.DoubleSide}))
 obj.rotation.x=-Math.PI/2;group.add(obj);water.push(obj)
 }
 let clock=0
 function set(n,on){if(!motion[n])throw Error(n);motion[n].target=+on;if(n=='Tap_Lever')motion.Tap_Stream.target=+on}
 function update(dt,day=1){
 clock+=dt;let moved=false
 for(let [n,m] of Object.entries(motion)){
 if(n.startsWith('Stool')||m.p===m.target)continue
 let rev=m.target<m.p;m.p+=Math.sign(m.target-m.p)*Math.min(Math.abs(m.target-m.p),dt/m.d)
 drive(n,m.p,rev);moved=true
 }
 effects.forEach(fn=>fn(day))
 let f=motion.Tap_Stream.p
 stream.visible=f>0
 water.forEach((o,i)=>{
 let ring=i>=6,u=(clock*(ring?1.94:3.57)+i/(ring?3:6))%1
 o.visible=f>0&&(!ring||f>.87)
 if(ring){o.position.copy(hit);o.position.y+=.003;o.scale.setScalar(.014+.114*u);o.material.opacity=.76*(1-u)*f}
 else{o.position.copy(spout);o.position.x+=.019*Math.cos(2.4*i);o.position.z+=.019*Math.sin(i*2.4);o.position.y-=u*.245*smooth(f);o.scale.set(1,1,1.9)}
 })
 return moved||f>0
 }
 update(0)
 return {motion,set,drive,update,group,dispose(){scene.remove(group);group.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}});stream.material.dispose();stream.material=old}}
}
export function sitPose(T,t,stool){
 const deploy=stool?2/3:0
 let u=Math.min(1,Math.max(0,(t-deploy)/1.1)),p=T.MathUtils.smoothstep(u,.25,.70)
 return {u,p,travel:T.MathUtils.smoothstep(u,.21,.79),height:.53*T.MathUtils.smoothstep(u,0,.47)+.16*Math.sin(Math.PI*u)**2,draw:stool?Math.min(1,t/deploy):0}
}
