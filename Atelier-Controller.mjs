// Three.js GLTFLoader. One controller per cloned workshop. Times are seconds.
export function createAtelierDesk(workshop,onEvent=()=>{}){
 const node=n=>{const o=workshop.scene.getObjectByName(n);if(!o)throw Error(n);return o}
 const tracks=new Map(workshop.animations.map(c=>{
   const track=c.tracks[0], [name,prop]=track.name.split('.')
   const sampler=track.createInterpolant(), start=track.times[0]
   return [c.name,t=>node(name)[prop].fromArray(sampler.evaluate(start+Math.max(0,t)))]
 }))
 const mat=node('Laptop_Display').material=node('Laptop_Display').material.clone()
 mat.emissive.setRGB(1,1,1)
 const drawers=['Drawer_L_Top','Drawer_L_Bottom','Drawer_R_Top','Drawer_R_Bottom']
 const sample=(name,seconds)=>tracks.get(name)(seconds)
 let state='',seconds=0,target=false
 const values=[0,0,0,0],goals=[false,false,false,false]
 function pose(t){
   t=Math.max(0,Math.min(1.4,t))
   sample('Laptop_Open',t);sample('Laptop_PowerOn',t-1)
   mat.emissiveIntensity=node('Laptop_Power').position.z*.94
 }
 function setPower(on){target=!!on}
 function setDrawer(index,on){
   if(!(index in values))throw RangeError('Drawer index')
   goals[index]=!!on
 }
 function tick(dt){
   if(!Number.isFinite(dt)||dt<0)throw RangeError('dt')
   seconds=Math.max(0,Math.min(1.4,seconds+(target?dt:-dt)))
   if(target)pose(seconds)
   else {
    sample('Laptop_PowerOff',1.4-seconds);sample('Laptop_Close',1-seconds)
    mat.emissiveIntensity=seconds<=1?0:.94*node('Laptop_Power').position.z
   }
   const next=seconds===0?'closed':seconds===1.4?'on':seconds>1?(target?'powering-on':'powering-off'):(target?'opening':'closing')
   if(next!==state){state=next;onEvent('atelier:laptop',{state,level:mat.emissiveIntensity})}
   drawers.forEach((name,i)=>{
     const prev=values[i],now=values[i]=Math.max(0,Math.min(.5,prev+(goals[i]?dt:-dt)))
     sample(name+(goals[i]?'_Open':'_Close'),goals[i]?now:.5-now)
     if(prev!==now&&(now===0||now===.5))onEvent('atelier:drawer',{name,open:now!==0})
   })
 }
 function reset(){seconds=0;target=false;goals.fill(false);values.fill(0);tick(0)}
 reset()
 return {setPower,setDrawer,tick,reset,dispose(){mat.dispose()},get state(){return state},get level(){return mat.emissiveIntensity}}
}

// Local 1F space. Sample the same paired clip time and support height as the preview.
export function stairPose(layout,down,progress){
 const j=down?1:0, N=layout.stair[j].length-1
 const i=Math.round(N*Math.max(0,Math.min(1,progress))),u=i/N
 const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)}
 return {x:-.245-3.3*(down?1-u:u),y:layout.stair[j][i],z:0,
 yaw:down?-Math.PI/2:Math.PI/2,pitch:layout.pitch[j][i],
 name:down?'Stairs_Down':'Stairs_Up',cycles:u*7,
 weight:smooth(u/.09)*smooth((1-u)/.10),landed:i===N}
}
