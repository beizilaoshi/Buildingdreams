import {PNG} from 'pngjs';
import {it,expect} from 'vitest';
import {drawItem,decodeTexture,sprite} from '../src/main/services/item-render';

it('samples the visible face UV instead of displaying the atlas',()=>{
  const atlas=new PNG({width:16,height:16});
  for(let i=0;i<256;i++)atlas.data.set(i%16<8?[255,0,0,255]:[0,255,0,255],i*4);
  const bytes=drawItem([{from:[0,0,0],to:[16,16,16],faces:{
    north:{texture:'#all',uv:[0,0,8,16]},south:{texture:'#all',uv:[8,0,16,16]}
  }}],{},()=>atlas,'example:test');
  const image=PNG.sync.read(bytes!);
  expect(image.data[0]).toBe(0);
  expect(image.data[1]).toBeGreaterThan(200);
});
it('uses one animation frame and overlays additional sprite layers',()=>{
  const strip=new PNG({width:2,height:4}),overlay=new PNG({width:2,height:2});
  strip.data.fill(255,0,16);
  overlay.data.set([10,20,30,255]);
  const image=PNG.sync.read(sprite([decodeTexture(PNG.sync.write(strip))!,overlay])!);
  expect([...image.data.slice(0,8)]).toEqual([10,20,30,255,255,255,255,255]);
});
