import {useEffect,useRef} from 'react'
export type PortraitMap={origin:number[];radius:number[];eyes:number[][];mouth:number[]}
const vertex = 'attribute vec2 p; varying vec2 uv; void main(){uv=vec2((p.x+1.)*.5,(1.-p.y)*.5);gl_Position=vec4(p,0.,1.);}'
const fragment = `
precision highp float;
varying vec2 uv;
uniform sampler2D art;
uniform vec2 size,origin,radius,mouth,patchStart,patchSize;
uniform vec4 eyeA,eyeB;
uniform vec2 angles;
uniform float t,greet;
vec2 eyelid(vec2 p,vec4 eye,float slope,float close){
  vec2 d=p-eye.xy;
  float y=d.y-d.x*slope;
  float mask=1.-smoothstep(.75,1.24,length(vec2(d.x/eye.z,y/eye.w)));
  float sourceY=y<0.?mix(y,-eye.w,close):mix(y,eye.w*1.55,close);
  p.y+=(sourceY-y)*mask*close;
  return p;
}
void main(){
  vec2 p=patchStart+uv*patchSize;
  vec2 d=(p-origin)/radius;
  float weight=1.-smoothstep(.35,1.,length(d));
  float breath=sin(t*1.38);
  p.y+=weight*(1.85*breath+4.*greet);
  p.x+=weight*(.6*breath-2.4*greet);
  float corner=exp(-dot((p-mouth)/vec2(29.,12.),(p-mouth)/vec2(29.,12.)));
  p.y+=corner*greet*2.;
  float close=1.-smoothstep(.018,.105,abs(mod(t+1.7,4.7)-2.35));
  p=eyelid(p,eyeA,angles.x,close);
  p=eyelid(p,eyeB,angles.y,close);
  gl_FragColor=texture2D(art,p/size);
}`

export function Portrait({src,map,greeting,still}:{src:string;map:PortraitMap;greeting:boolean;still:boolean}){
 const canvas=useRef<HTMLCanvasElement>(null)
 const greet=useRef(greeting)
 useEffect(()=>{greet.current=greeting},[greeting])
 useEffect(()=>{
   const node=canvas.current
   if(!node||still)return
   const gl=node.getContext('webgl',{alpha:true,antialias:false,depth:false,preserveDrawingBuffer:false})
   if(!gl)return
   function shader(type:number,source:string){
     const item=gl!.createShader(type)!
     gl!.shaderSource(item,source);gl!.compileShader(item)
     return item
   }
   const vert=shader(gl.VERTEX_SHADER,vertex),frag=shader(gl.FRAGMENT_SHADER,fragment)
   const program=gl.createProgram()!
   gl.attachShader(program,vert);gl.attachShader(program,frag);gl.linkProgram(program)
   gl.deleteShader(vert);gl.deleteShader(frag)
   if(!gl.getProgramParameter(program,gl.LINK_STATUS)){gl.deleteProgram(program);return}
   gl.useProgram(program)
   const buffer=gl.createBuffer(),tex=gl.createTexture()
   gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW)
   const pos=gl.getAttribLocation(program,'p')
   gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0)
   gl.bindTexture(gl.TEXTURE_2D,tex)
   for(const param of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,param,gl.LINEAR)
   for(const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,param,gl.CLAMP_TO_EDGE)
   const u=(key:string)=>gl.getUniformLocation(program,key)
   gl.uniform2fv(u('origin'),map.origin);gl.uniform2fv(u('radius'),map.radius);gl.uniform2fv(u('mouth'),map.mouth)
   gl.uniform4fv(u('eyeA'),map.eyes[0].slice(0,4));gl.uniform4fv(u('eyeB'),map.eyes[1].slice(0,4))
   gl.uniform2f(u('angles'),map.eyes[0][4],map.eyes[1][4])
   const clock=u('t'),expression=u('greet'),img=new Image()
   let frame=0,last=-100,amount=0
   function draw(now:number){
     if(now-last>=30){
       amount+=(Number(greet.current)-amount)*.13
       gl!.uniform1f(clock,now*.001);gl!.uniform1f(expression,amount)
       gl!.drawArrays(gl!.TRIANGLE_STRIP,0,4);last=now
     }
     frame=requestAnimationFrame(draw)
   }
   img.onload=()=>{
     const width=img.naturalWidth,height=img.naturalHeight
     const x=Math.max(0,Math.floor(map.origin[0]-map.radius[0]-2))
     const y=Math.max(0,Math.floor(map.origin[1]-map.radius[1]-2))
     const w=Math.min(width-x,Math.ceil(2*map.radius[0]+4))
     const h=Math.min(height-y,Math.ceil(2*map.radius[1]+4))
     node.style.left=x/width*100+'%';node.style.top=y/height*100+'%'
     node.style.width=w/width*100+'%';node.style.height=h/height*100+'%'
     node.width=w;node.height=h;gl.viewport(0,0,w,h)
     gl.uniform2f(u('patchStart'),x,y);gl.uniform2f(u('patchSize'),w,h)
     gl.uniform2f(u('size'),width,height)
     gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img)
     frame=requestAnimationFrame(draw)
   }
   img.src=src
   return ()=>{img.onload=null;cancelAnimationFrame(frame);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.deleteTexture(tex);gl.deleteBuffer(buffer);gl.deleteProgram(program)}
 },[src,map,still])
 return still?null:<canvas ref={canvas} aria-hidden="true"/>
}
