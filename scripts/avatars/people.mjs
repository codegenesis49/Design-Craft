// Packs the shape, skeleton and expressions of each person.
//   node scripts/avatars/people.mjs <src> <out> Name Name …   (Business_Female_01 first: it lends its face)
import fs from 'node:fs';
import { T, load } from './fbx.mjs';

const [SRC, OUT, ...names] = process.argv.slice(2);
const FACE={smile:{AK_44:.85,AK_45:.85,AK_07:.5,AK_08:.5},blink:{AK_09:1,AK_10:1},sad:{AK_30:.9,AK_31:.9,AK_03:.8},open:{AK_25:1},brow:{AK_03:1,AK_04:1,AK_05:1},frown:{AK_01:1,AK_02:1}};
for(const name of names){
 const o=load(`${SRC}/${name}/${name}_facial.fbx`);o.updateMatrixWorld(true);
 const ms=[];o.traverse(n=>n.isSkinnedMesh&&ms.push(n));let m=ms.filter(x=>x.morphTargetDictionary).sort((a,b)=>b.geometry.attributes.position.count-a.geometry.attributes.position.count)[0];const lend=!m;if(lend)m=ms[0];if(ms.length>1)console.log(name,'meshes',ms.map(x=>x.name+x.geometry.attributes.position.count+!!x.morphTargetDictionary));
 const g=m.geometry,P=g.attributes.position,N=g.attributes.normal,U=g.attributes.uv,SI=g.attributes.skinIndex,SW=g.attributes.skinWeight;
 const mats=[].concat(m.material).map(x=>x.name);const kind=n=>/opacity/i.test(n)?2:/head/i.test(n)?1:0;
 const groups=g.groups.length?g.groups:[{start:0,count:P.count,materialIndex:0}];
 const key=new Map(),src=[],idx=[[],[],[]];const nm=new T.Matrix3().getNormalMatrix(m.bindMatrix);const v=new T.Vector3();
 for(const gr of groups){const k=kind(mats[gr.materialIndex]);for(let i=gr.start;i<gr.start+gr.count;i++){
  const id=k+'|'+[P.getX(i),P.getY(i),P.getZ(i)].map(a=>a.toFixed(3))+'|'+[U.getX(i),U.getY(i)].map(a=>a.toFixed(4))+'|'+[N.getX(i),N.getY(i),N.getZ(i)].map(a=>a.toFixed(1));
  let j=key.get(id);if(j===undefined){j=src.length;key.set(id,j);src.push(i)}idx[k].push(j)}}
 const n=src.length;const pos=new Int16Array(n*3),nor=new Int8Array(n*4),uv=new Uint16Array(n*2),si=new Uint8Array(n*4),sw=new Uint8Array(n*4);
 let lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];const uvs=[];
 src.forEach((i,j)=>{v.fromBufferAttribute(P,i).applyMatrix4(m.bindMatrix);v.toArray().forEach((c,a)=>{pos[j*3+a]=Math.round(c*100);lo[a]=Math.min(lo[a],c);hi[a]=Math.max(hi[a],c)});
  v.fromBufferAttribute(N,i).applyMatrix3(nm).normalize();v.toArray().forEach((c,a)=>nor[j*4+a]=Math.round(c*127));
  const u=U.getX(i),w=U.getY(i);uvs.push(u,w);
  const ws=[0,1,2,3].map(a=>SW.getComponent(i,a));const s=ws.reduce((a,b)=>a+b)||1;let left=255;ws.forEach((x,a)=>{const q=a===3?left:Math.min(left,Math.round(x/s*255));sw[j*4+a]=q;left-=q;si[j*4+a]=SI.getComponent(i,a)})});
 let umin=1e9,umax=-1e9;for(const x of uvs){umin=Math.min(umin,x);umax=Math.max(umax,x)}
 // wrap to 0..1 with range -1..2
 uvs.forEach((x,i)=>uv[i]=Math.round(Math.min(1,Math.max(0,x))*65535));
 const D=m.morphTargetDictionary,M=g.morphAttributes.position,morphs=[];
 if(lend){ // the one file with no expressions borrows them, by place in the shared face layout
  const from=globalThis.LEND;const hv=new Set(idx[1].concat(idx[2]));let miss=0;
  for(const f of from.morphs){const list=[],del=[];for(const j of hv){let b=1e9,bi=0;for(let i=0;i<from.uv.length/2;i++){if(!from.head.has(i))continue;const d=(from.uv[i*2]-uvs[j*2])**2+(from.uv[i*2+1]-uvs[j*2+1])**2;if(d<b){b=d;bi=i}}
   if(b>4e-4){miss++;continue}const w=f.map.get(bi);if(w){list.push(j);del.push(...w)}}morphs.push({name:f.name,list:Uint16Array.from(list),del:Int16Array.from(del)})}
  console.log(name,'borrowed, far',miss/6,'of',hv.size)}
 else for(const [f,parts] of Object.entries(FACE)){const list=[],del=[];const at=Object.entries(parts).map(([p,w])=>[M[D[Object.keys(D).find(x=>x.includes(p+'_'))]],w]);
  if(at.some(a=>!a[0]))throw f;
  src.forEach((i,j)=>{v.set(0,0,0);for(const [a,w] of at)v.x+=a.getX(i)*w,v.y+=a.getY(i)*w,v.z+=a.getZ(i)*w;
   const e=m.bindMatrix.elements;const d=new T.Vector3(e[0]*v.x+e[4]*v.y+e[8]*v.z,e[1]*v.x+e[5]*v.y+e[9]*v.z,e[2]*v.x+e[6]*v.y+e[10]*v.z);
   if(d.length()>.015){list.push(j);del.push(...d.toArray().map(c=>Math.round(c*1000)))}});morphs.push({name:f,list:Uint16Array.from(list),del:Int16Array.from(del)})}
 if(name==='Business_Female_01')globalThis.LEND={uv:uvs,head:new Set(idx[1]),morphs:morphs.map(f=>({name:f.name,map:new Map([...f.list].map((j,i)=>[j,[...f.del.slice(i*3,i*3+3)]]))}))};
 const B=[...m.skeleton.bones];const BI=[...m.skeleton.boneInverses];
 o.traverse(b=>{if(b.isBone&&!B.includes(b)){B.push(b);BI.push(b.matrixWorld.clone().invert());console.log(name,'added',b.name)}});
 {const pv=B.findIndex(b=>/Pelvis/.test(b.name));const e=BI[pv].clone().invert().elements,f=B[pv].matrixWorld.elements;const d=Math.max(...e.map((x,i)=>Math.abs(x-f[i])));if(d>.1)console.log(name,'bind differs from pose',d.toFixed(2))}
const bones=B.map((b,i)=>{let l=b.matrix.clone();let par=B.indexOf(b.parent);if(par<0){l=b.parent.matrixWorld.clone().multiply(b.matrix);let q=b.parent; }
  const p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3();
  // rest pose from the bind matrices, which every model shares
  const w=BI[i].clone().invert();const pw=par<0?new T.Matrix4():BI[par].clone();pw.multiply(w).decompose(p,q,s);
  return {n:b.name,p:par,at:p.toArray().map(x=>+x.toFixed(4)),q:q.toArray().map(x=>+x.toFixed(5)),s:s.x}});
 if(bones.filter(b=>b.p<0).length>1)console.log(name,'roots',bones.filter(b=>b.p<0).map(b=>b.n));
 const chunks=[],head={n,count:idx.map(a=>a.length),bones,morphs:[],parts:[]};let off=0;const add=(k,a)=>{const pad=(4-off%4)%4;chunks.push(Buffer.alloc(pad));off+=pad;head.parts.push([k,a.constructor.name,off,a.length]);const b=Buffer.from(a.buffer,a.byteOffset,a.byteLength);chunks.push(b);off+=b.length};
 add('position',pos);add('normal',nor);add('uv',uv);add('skinIndex',si);add('skinWeight',sw);add('index',Uint16Array.from(idx.flat()));
 for(const f of morphs){head.morphs.push(f.name);add('list:'+f.name,f.list);add('by:'+f.name,f.del)}
 let js=Buffer.from(JSON.stringify(head));js=Buffer.concat([js,Buffer.alloc((4-(js.length+4)%4)%4,32)]);const len=Buffer.alloc(4);len.writeUInt32LE(js.length);
 fs.writeFileSync(`${OUT}/${name}.bin`,Buffer.concat([len,js,...chunks]));
 fs.writeFileSync(`${OUT}/${name}.json`,JSON.stringify({mats,uv:uvs,idx,si:[...si],sw:[...sw],bones:bones.map(b=>b.n)}));
 console.log(name,'v',n,'tri',idx.map(a=>a.length/3)+'','uv',umin.toFixed(2),umax.toFixed(2),'y',lo.map(x=>x|0)+'',hi.map(x=>x|0)+'','morph',morphs.map(f=>f.list.length)+'','kb',(off+js.length)>>10,'scale',[...new Set(bones.map(b=>b.s.toFixed(3)))]+'');
}
