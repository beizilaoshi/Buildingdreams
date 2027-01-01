import {PNG} from 'pngjs';

type Vec=number[];
type Face={texture:string;uv?:number[];rotation?:number;tintindex?:number};
type Element={from:Vec;to:Vec;faces:Record<string,Face>;rotation?:{axis:string;angle:number;origin:Vec}};
type Display={rotation?:Vec;scale?:Vec;translation?:Vec};
const size=48;
const radians=Math.PI/180;
function rotate(p:Vec,axis:number,angle:number){
  const i=(axis+1)%3,j=(axis+2)%3,c=Math.cos(angle*radians),s=Math.sin(angle*radians);
  [p[i],p[j]]=[p[i]*c-p[j]*s,p[i]*s+p[j]*c];
}
export function decodeTexture(bytes:Buffer){
  if(bytes.indexOf('IHDR',16)>=0)return;
  const image=PNG.sync.read(bytes);
  if(image.height>image.width&&image.height%image.width===0)image.height=image.width;
  return image;
}

// Orthographic projection of the model's GUI pose. Each cuboid face is a
// parallelogram, so a single inverse transform maps pixels to UV and depth.
export function drawItem(elements:Element[],gui:Display,texture:(key:string)=>PNG|undefined,id:string){
  const target=new PNG({width:size,height:size}),depth=new Float64Array(size*size).fill(-Infinity);
  const rot=gui.rotation??[0,0,0],translation=gui.translation??[0,0,0],scale=gui.scale??[1,1,1];
  let filled=false;
  for(const part of elements.slice(0,256)){
    const [x,y,z]=part.from,[X,Y,Z]=part.to;
    const project=(point:Vec)=>{
      const r=part.rotation;
      if(r&&r.angle&&'xyz'.includes(r.axis)){
        point=point.map((v,i)=>v-r.origin[i]);
        rotate(point,'xyz'.indexOf(r.axis),r.angle);
        point=point.map((v,i)=>v+r.origin[i]);
      }
      point=point.map((v,i)=>(v-8)*scale[i]);
      for(const axis of [2,1,0])rotate(point,axis,rot[axis]);
      return point.map((v,i)=>(8+(v+translation[i])*(i===1?-1:1))*size/16);
    };
    const faces:Record<string,Vec[]>={
      south:[[x,Y,Z],[X,Y,Z],[x,y,Z],[x,16-Y,X,16-y]],
      north:[[X,Y,z],[x,Y,z],[X,y,z],[16-X,16-Y,16-x,16-y]],
      east:[[X,Y,Z],[X,Y,z],[X,y,Z],[16-Z,16-Y,16-z,16-y]],
      west:[[x,Y,z],[x,Y,Z],[x,y,z],[z,16-Y,Z,16-y]],
      up:[[x,Y,z],[X,Y,z],[x,Y,Z],[x,z,X,Z]],
      down:[[x,y,Z],[X,y,Z],[x,y,z],[x,16-Z,X,16-z]]
    };
    for(const [side,[a,b,c,uv]] of Object.entries(faces)){
      const face=part.faces[side];
      if(!face||typeof face.texture!=='string')continue;
      const o=project(a),u=project(b).map((v,i)=>v-o[i]),v=project(c).map((v,i)=>v-o[i]);
      const det=u[0]*v[1]-u[1]*v[0];
      if(!(det>0.001))continue;
      const image=texture(face.texture);
      if(!image)continue;
      const [l,t,r,d]=face.uv??uv;
      const light=side==='up'?1:side==='down'?.56:side==='east'||side==='west'?.76:.91;
      const tint=face.tintindex===0&&/grass_block|leaves|fern/.test(id)?[.54,.78,.35]:[1,1,1];
      for(let py=0;py<size;py++)for(let px=0;px<size;px++){
        const dx=px+.5-o[0],dy=py+.5-o[1];
        let h=(dx*v[1]-dy*v[0])/det,k=(dy*u[0]-dx*u[1])/det;
        if(h<0||k<0||h>1||k>1)continue;
        const pos=py*size+px,z=o[2]+h*u[2]+k*v[2];
        if(z<depth[pos])continue;
        for(let n=0;n<((face.rotation??0)/90)%4;n++)[h,k]=[k,1-h];
        const sample=(coord:number,len:number)=>Math.max(0,Math.min(len-1,Math.floor(coord*len/16)));
        const at=(sample(t+k*(d-t),image.height)*image.width+sample(l+h*(r-l),image.width))*4;
        if(!image.data[at+3])continue;
        for(let i=0;i<3;i++)target.data[4*pos+i]=image.data[at+i]*light*tint[i];
        target.data[4*pos+3]=image.data[at+3];depth[pos]=z;filled=true;
      }
    }
  }
  if(filled)return PNG.sync.write(target);
}

export function sprite(layers:PNG[]){
  if(!layers.length)return;
  const width=Math.min(128,layers[0].width);
  const target=new PNG({width,height:width});
  for(const layer of layers)for(let y=0;y<width;y++)for(let x=0;x<width;x++){
    const at=(Math.floor(y*layer.height/width)*layer.width+Math.floor(x*layer.width/width))*4;
    if(layer.data[at+3])layer.data.copy(target.data,(y*width+x)*4,at,at+4);
  }
  return PNG.sync.write(target);
}

export function specialItem(id:string,texture:(key:string)=>PNG|undefined){
  const parts:Element[]=[];
  function cube(from:Vec,to:Vec,tex:string,side:Vec,front=side,top=side){
    const face=(uv:Vec)=>({texture:tex,uv});
    parts.push({from,to,faces:{south:face(front),north:face(front),east:face(side),west:face(side),up:face(top),down:face(top)}});
  }
  const wood='minecraft:entity/shield_base_nopattern';
  const pose={rotation:[25,38,0],scale:[.7,.7,.7]};
  if(id==='minecraft:shield'){
    cube([2,-3,8],[14,19,9],wood,[0,.25,.25,5.75],[.25,.25,3.25,5.75],[.25,0,3.25,.25]);
    cube([7,5,3],[9,11,8],wood,[0,7,1.5,8.5],[1.5,7,2,8.5]);
    pose.rotation=[16,-38,-20];pose.scale=[.59,.59,.59];
  }else if(['minecraft:chest','minecraft:trapped_chest','minecraft:ender_chest'].includes(id)){
    const tex='minecraft:entity/chest/'+(id==='minecraft:chest'?'normal':id.split(':')[1].split('_')[0]);
    cube([1,1,1],[15,11,15],tex,[0,10.75,3.5,8.25],[3.5,10.75,7,8.25]);
    cube([1,11,1],[15,16,15],tex,[0,4.75,3.5,3.5],[3.5,4.75,7,3.5],[3.5,0,7,3.5]);
    cube([7,9,15],[9,13,16],tex,[0,.25,.25,1.25],[.25,.25,.75,1.25]);
  }else if(id==='minecraft:decorated_pot'){
    for(const [lo,hi] of [[[1,0,1],[15,13,15]],[[5,13,5],[11,15,11]],[[4,15,4],[12,16,12]]])
      cube(lo,hi,'minecraft:entity/decorated_pot/decorated_pot_side',[1,1,15,15]);
  }else return;
  return drawItem(parts,pose,texture,id);
}
