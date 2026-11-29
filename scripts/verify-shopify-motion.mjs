import assert from 'node:assert/strict';
import * as actual from '../app/ShopifyMotion.ts';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
if (!process.argv[2]) throw new Error('Pass the local cases/shopify-editions directory');
const reference = name => pathToFileURL(resolve(process.argv[2], name)).href;
const motion = await import(reference('motion.mjs'));
const narrow = await import(reference('narrow-motion.mjs'));
import {terminalHinge as actualHinge} from '../app/EndpointPull.ts';
const { terminalHinge } = await import(reference('endpoint-pull.mjs'));
let samples=0;
for (let i=0;i<=100;i++) {
 const t=i/100;
 assert.equal(actual.activationEase(t),motion.activationEase(t));
 assert.equal(actual.perspectiveZoom(t),motion.perspectiveZoom(t));
 for(let index=0;index<6;index++) {
  assert.deepEqual(actual.narrowPose(index,2.4,t),narrow.narrowPose(index,2.4,t));
  assert.equal(actual.narrowIntro(index,6,i*20),narrow.narrowIntro(index,6,i*20));
  samples+=2;
 }
 assert.deepEqual(actual.returnPresentation(i*10,.73),motion.returnPresentation(i*10,.73));samples+=3;
}
const a=actualHinge(),b=terminalHinge();
for (let time=0;time<2500;time+=8) {
 if(time<400){a.touch(time/400,time);b.touch(time/400,time);}
 if(time===400){a.release(time);b.release(time);}
 if(time===560){a.touch(.5,time);b.touch(.5,time);}
 if(time===680){a.release(time);b.release(time);}
 assert.equal(a.pose(time),b.pose(time)); samples++;
}
console.log(`${samples} reference comparisons passed`);

let error=0;
for(const [width,height] of [[390,844],[600,844],[362,650]]) for(let i=0;i<6;i++) for(let step=0;step<=50;step++) {
 const pose=actual.narrowPose(i,2.4,step/50);
 const plane=actual.narrowPlane(pose,width,height);
 const angle=plane.tilt*Math.PI/180;
 const native=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>{
  const localY=y*plane.side/2*plane.scaleY, z=localY*Math.sin(angle);
  const k=plane.perspective/(plane.perspective-z);
  return [plane.x+x*plane.side/2*k,plane.y+localY*Math.cos(angle)*k];
 });
 const reference=narrow.albumCorners(pose,width,height);
 for(let c=0;c<4;c++)for(let axis=0;axis<2;axis++) error=Math.max(error,Math.abs(native[c][axis]-reference[c][axis]));
}
console.log('Maximum corner error:', error);

assert.ok(error < 1e-9);
