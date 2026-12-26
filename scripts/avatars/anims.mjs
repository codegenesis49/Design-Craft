// Samples recorded movements, 20 times a second, for pack-clips.mjs.
//   node scripts/avatars/anims.mjs <out> file.fbx file.fbx …
import fs from 'node:fs';
import path from 'node:path';
import { T, load } from './fbx.mjs';

const [OUT, ...files] = process.argv.slice(2);
const FPS=20;
for(const f of files){const o=load(f);const a=o.animations[0];const mix=new T.AnimationMixer(o);mix.clipAction(a).play();
 const bones=[];o.traverse(n=>n.isBone&&/Bip01($|_(Pelvis|Spine\d?|Neck|Head|[LR]_(Clavicle|UpperArm|Forearm|Hand|Finger\d+|Thigh|Calf|Foot|Toe0))$)/.test(n.name)&&bones.push(n));
 const n=Math.max(1,Math.floor(a.duration*FPS));const frames=[],root=[];
 for(let i=0;i<n;i++){mix.setTime(i/FPS);o.updateMatrixWorld(true);const fr=[];for(const b of bones){const q=new T.Quaternion();if(b.name==='Bip01'){const p=new T.Vector3(),s=new T.Vector3();b.matrixWorld.decompose(p,q,s);root.push(p.toArray().map(x=>+x.toFixed(2)))}else q.copy(b.quaternion);fr.push(...q.toArray().map(x=>+x.toFixed(4)))}frames.push(fr)}
 fs.writeFileSync(OUT+'/a_'+path.basename(f,'.fbx')+'.json',JSON.stringify({fps:FPS,stand:root[0][1],bones:bones.map(b=>b.name),root,frames}));
 console.log(path.basename(f,'.fbx'),a.duration.toFixed(1),bones.length,root[0]+'');}
