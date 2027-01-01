import { test, expect, _electron as electron } from '@playwright/test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PNG } from 'pngjs';

// A moving pink petal brightens both red and blue. Warm windows brighten red
// alone, and blue cloud highlights don't add this excess of red over green.
function movingPetal(a: Buffer, b: Buffer, i: number) {
  const [light, dark] = a[i] > b[i] ? [a, b] : [b, a];
  const red = light[i] - dark[i];
  const green = light[i+1] - dark[i+1];
  const blue = light[i+2] - dark[i+2];
  return red > 20 && blue > 6 && red > green + 8 &&
    light[i] > light[i+1] + 6 && light[i+2] > light[i+1] + 3;
}

// Coordinates refer to the original artwork, including parts cropped by background-size: cover.
function moonLakeChanges(a: PNG, b: PNG, box: { x:number; y:number; width:number; height:number }) {
  expect([b.width, b.height]).toEqual([a.width, a.height]);
  const scale = Math.max(box.width / 1659, box.height / 948);
  const left = box.x + (box.width - 1659 * scale) / 2;
  const top = box.y + (box.height - 948 * scale) / 2;
  return (x0:number, y0:number, x1:number, y1:number, threshold: number | 'petal' = 3) => {
    const startX = Math.max(0, Math.ceil(left + x0 * scale));
    const startY = Math.max(0, Math.ceil(top + y0 * scale));
    const endX = Math.min(a.width, Math.floor(left + x1 * scale));
    const endY = Math.min(a.height, Math.floor(top + y1 * scale));
    // A fully cropped anchor must not silently pass as stationary.
    expect(endX - startX).toBeGreaterThan(5);
    expect(endY - startY).toBeGreaterThan(5);
    let count = 0;
    for (let y = startY; y < endY; y++) {
      for (let x = startX; x < endX; x++) {
        const i = (y * a.width + x) * 4;
        if (threshold === 'petal') {
          if (movingPetal(a.data, b.data, i)) count++;
          continue;
        }
        const delta = Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i+1] - b.data[i+1]) + Math.abs(a.data[i+2] - b.data[i+2]);
        if (delta > threshold) count++;
      }
    }
    return count;
  };
}

test('home idles until keyboard or pointer activity and protects other pages',async()=>{
 const data=await mkdtemp(join(tmpdir(),'zhumeng-idle-'));
 await writeFile(join(data,'settings.json'),JSON.stringify({
   openingEnabled:false,checkUpdatesOnStartup:false,homeIdleMinutes:.04,
 }));
 const app=await electron.launch({args:['.'],env:{...process.env,ZHUMENG_DATA_DIR:data}});
 try {
   const page=await app.firstWindow();
   await page.waitForSelector('.home-intro');
   await page.keyboard.press('Escape');
   const clock=page.locator('.home-idle-clock');
   await expect(clock).toBeVisible({timeout:6000});
   await expect(page.locator('#app')).toBeHidden();
   await expect(clock.locator('time')).toHaveText(/^\d{2}:\d{2}:\d{2}$/);
   const stamp=await clock.locator('span').innerText();
   await expect(clock.locator('span')).not.toHaveText(stamp);
   const sample=async()=>PNG.sync.read(await page.screenshot({scale:'css'}));
   const a=await sample();await page.waitForTimeout(450);
   const box=await page.locator('#wallpaper').boundingBox();
   expect(moonLakeChanges(a,await sample(),box!)(300,260,920,670,'petal')).toBeGreaterThan(4);
   await page.keyboard.press('Enter');
   const opacity=()=>page.locator('#app').evaluate(el=>Number(getComputedStyle(el).opacity));
   await expect.poll(opacity,{intervals:[50]}).toBeGreaterThan(0);
   expect(await opacity()).toBeLessThan(1);
   await expect(clock).toBeHidden();
   await expect.poll(opacity,{intervals:[100]}).toBe(1);
   await expect(page.locator('.home-intro')).toBeVisible();
   await expect(clock).toBeVisible({timeout:6000});
   await page.mouse.move(160,210);
   await expect(clock).toBeHidden();
   await page.locator('[data-page=personalize]').click();
   await page.waitForTimeout(2700);
   await expect(clock).toBeHidden();
 } finally {await app.close();await rm(data,{recursive:true,force:true});}
});

test('one regional live scene reacts, pauses, restores and retains static fallback',async()=>{
 const data=await mkdtemp(join(tmpdir(),'zhumeng-live-'));
 await writeFile(join(data,'settings.json'),JSON.stringify({
   openingEnabled:false, checkUpdatesOnStartup:false, wallpaper:'builtin:moon-lake',
   wallpaperFit:'cover', wallpaperPositionX:50, wallpaperPositionY:50,
   backgroundAnimation:'interactive', backgroundMotionIntensity:.8, backgroundMotionSpeed:1.5,
   backgroundEffect:'auto', particles:true, parallax:true, backgroundQuality:'low',
 }));
 const app=await electron.launch({args:['.'],env:{...process.env,ZHUMENG_DATA_DIR:data}});
 try{
  const page=await app.firstWindow();await page.waitForSelector('.home-intro');await page.keyboard.press('Escape');
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  const scene=page.locator('.live-background');await expect(scene).toHaveAttribute('data-state','running');await expect(scene).toHaveCount(1);
  const frames=async()=>Number(await scene.getAttribute('data-frames'));
  const before=await frames();await expect.poll(frames).toBeGreaterThan(before+3);
  expect(await scene.evaluate((c:HTMLCanvasElement)=>c.width*c.height)).toBeLessThanOrEqual(1_005_000);
  await expect(scene).toHaveCSS('pointer-events','none');
  const wallpaper=page.locator('#wallpaper');
  await expect(wallpaper).toHaveCSS('background-image',/moonlake/);
  const box=await wallpaper.boundingBox();
  if(!box) throw Error('Moon Lake wallpaper has no visible bounds');
  const sample=async()=>PNG.sync.read(await page.screenshot({
    scale:'css', style:'body > :not(#wallpaper) { visibility: hidden !important; }',
  }));
  const advance=async()=> {
    const start=await frames();
    await expect.poll(frames,{intervals:[100]}).toBeGreaterThanOrEqual(start+16);
  };
  const pointerX=async()=>Number((await scene.getAttribute('data-pointer'))!.split(',')[0]);
  await page.mouse.move(20,120);
  await expect.poll(pointerX).toBeLessThan(-.9);
  const sky=await sample();
  await advance();
  const twinkling=moonLakeChanges(sky,await sample(),box);
  // Sample several painted stars so a passing petal or meteor alone cannot pass this check.
  const stars=[[339,183],[455,127],[550,125],[609,70],[653,137],[737,197],[511,81],[725,86],[788,67]];
  const pulsing=stars.filter(([x,y])=>twinkling(x-8,y-8,x+8,y+8,8)>1);
  expect(pulsing.length,'Stars twinkle with a stationary pointer').toBeGreaterThanOrEqual(3);
  const petals=page.locator('.home-intro > canvas.home-petals');
  await expect(petals).toHaveCSS('pointer-events','none');
  const bounds=await petals.boundingBox();
  expect(bounds!.y+bounds!.height).toBeLessThanOrEqual((await page.locator('.launch-panel').boundingBox())!.y);
  const pinkPixels=()=>petals.evaluate((c:HTMLCanvasElement)=>{
    const d=c.getContext('2d')!.getImageData(0,0,c.width,c.height).data;
    let n=0;
    for(let i=0;i<d.length;i+=4) if(d[i+3]>40 && d[i]>d[i+1]+5 && d[i+2]>d[i+1]) n++;
    return n;
  });
  await expect.poll(pinkPixels).toBeGreaterThan(4);
  await page.getByRole('button',{name:'个性化',exact:true}).click();
  // Water and clouds must still move without decorative particles.
  const effect=page.locator('[data-setting="backgroundEffect"]');
  await effect.locator('[data-value="none"]').click();
  // The selection is synchronous, the WebGL layer updates on the next capped frame.
  await expect(effect.locator('[data-value="none"]')).toHaveAttribute('aria-checked','true');
  await advance();
  await page.mouse.move(20,120);
  await expect.poll(pointerX).toBeLessThan(-.9);
  const a=await sample();
  await page.mouse.move(a.width-20,a.height-120);
  await advance();
  await expect.poll(pointerX).toBeGreaterThan(.9);
  const changed=moonLakeChanges(a,await sample(),box);
  expect(changed(267,50,820,205,8),'Stars stop when decorative particles are off').toBe(0);
  expect(changed(920,578,1320,730),'Reflections on the lake').toBeGreaterThan(80);
  expect(changed(910,309,1255,355)+changed(390,330,780,388)+changed(305,395,680,441),'Drifting clouds').toBeGreaterThan(50);
  expect(changed(675,493,729,511,8)+changed(941,435,990,458,8),'Mist between the mountain ridges').toBeGreaterThan(40);
  // Falling particles are off. The pink pixels here must come from flowers
  // already on the water, not a new petal passing in front of the camera.
  const flowers=[[633,887],[741,843],[886,842],[535,859],[560,920],[944,732]];
  const floating=flowers.filter(([x,y])=>changed(x-20,y-13,x+20,y+13,'petal')>4);
  expect(floating.length,'Painted petals follow the waves').toBeGreaterThanOrEqual(3);
  expect(changed(964,803,995,845,6),'Fixed post in front of the lake').toBe(0);
  expect(changed(1080,872,1170,914,6),'Dry porch and petals on the boards').toBe(0);
  expect(changed(1370,36,1450,80,6),'Stable roof beams').toBe(0);
  expect(changed(1010,388,1090,405,6),'Stable mountain ridge').toBe(0);
  await page.evaluate(()=>document.documentElement.classList.add('game-running'));
  await expect(scene).toHaveAttribute('data-state','static');
  const frozen=await frames();
  await page.waitForTimeout(200);expect(await frames()).toBe(frozen);
  await page.evaluate(()=>document.documentElement.classList.remove('game-running'));
  await expect(scene).toHaveAttribute('data-state','running');
  await expect.poll(frames).toBeGreaterThan(frozen);
  await page.getByRole('radio',{name:'环境动态',exact:true}).click();
  await page.mouse.move(20,120);await expect.poll(async()=>Math.abs(await pointerX())).toBeLessThan(.03);
  await page.getByRole('radio',{name:'静态',exact:true}).click();await expect(scene).toHaveAttribute('data-state','static');
  const stopped=await frames();await page.waitForTimeout(180);expect(await frames()).toBe(stopped);await expect(scene).toBeHidden();
  await page.getByRole('radio',{name:'交互动态',exact:true}).click();await expect(scene).toHaveAttribute('data-state','running');
  await page.getByRole('checkbox',{name:'减少动态效果',exact:true}).check();await expect(scene).toHaveAttribute('data-state','static');
  await page.getByRole('checkbox',{name:'减少动态效果',exact:true}).uncheck();await expect(scene).toHaveAttribute('data-state','running');
  await page.emulateMedia({reducedMotion:'reduce'});await expect(scene).toHaveAttribute('data-state','static');await page.emulateMedia({reducedMotion:'no-preference'});await expect(scene).toHaveAttribute('data-state','running');
  await page.getByRole('radio',{name:'纯色',exact:true}).click();await expect(scene).toHaveAttribute('data-state','static');
  await page.getByRole('radio',{name:'图片',exact:true}).click();await expect(scene).toHaveAttribute('data-state','running');
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));});await expect(scene).toHaveAttribute('data-state','static');
  const hiddenFrames=await frames();await page.waitForTimeout(150);expect(await frames()).toBe(hiddenFrames);
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new Event('visibilitychange'));});await expect(scene).toHaveAttribute('data-state','running');
  await page.evaluate(()=>{const overlay=document.createElement('dialog');overlay.className='launch-snake';document.body.append(overlay);overlay.showModal();});await expect(scene).toHaveAttribute('data-state','static');
  await page.evaluate(()=>document.querySelector('.launch-snake')!.remove());await expect(scene).toHaveAttribute('data-state','running');
  await scene.evaluate((canvas:HTMLCanvasElement)=>{(window as any).liveContextExtension=canvas.getContext('webgl')!.getExtension('WEBGL_lose_context');(window as any).liveContextExtension.loseContext();});await expect(scene).toHaveAttribute('data-state','context-lost');await expect(scene).toBeHidden();
  await expect(page.locator('#wallpaper')).toHaveCSS('background-image',/moonlake/);
  await page.evaluate(()=>(window as any).liveContextExtension.restoreContext());await expect(scene).toHaveAttribute('data-state','running');
  const selectWallpaper=async(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const expectStatic=async()=>{
    await expect(scene).toHaveCount(1);
    await expect(scene).toHaveAttribute('data-state','static');
    await expect(scene).toBeHidden();
  };
  // Delay the renderer's Moon Lake decode without affecting the CSS fallback.
  await selectWallpaper('樱庭星夜');await expectStatic();
  await page.evaluate(()=>{
    const proto=HTMLImageElement.prototype;
    const descriptor=Object.getOwnPropertyDescriptor(proto,'src')!;
    (window as any).restoreImageSrc=()=>Object.defineProperty(proto,'src',descriptor);
    Object.defineProperty(proto,'src',{...descriptor,set(this:HTMLImageElement,value:string){
      if(!value.includes('moonlake.png')) return descriptor.set!.call(this,value);
      (window as any).finishMoonLake=(fail:boolean)=>new Promise(resolve=>{
        delete (window as any).finishMoonLake;
        this.addEventListener('load',()=>resolve('loaded'),{once:true});
        this.addEventListener('error',()=>resolve('failed'),{once:true});
        descriptor.set!.call(this,fail?'data:image/png;base64,AA==':value);
      });
    }});
  });
  try {
    await selectWallpaper('月映湖');await expectStatic();
    await selectWallpaper('云海晨光');await expectStatic();
    const paused=await frames();
    expect(await page.evaluate(()=>(window as any).finishMoonLake(false))).toBe('loaded');
    await expect(wallpaper).toHaveCSS('background-image',/cloud-dawn/);
    await expectStatic();
    expect(await frames()).toBe(paused);
    // A failed current decode keeps the original wallpaper and allows retry.
    await selectWallpaper('月映湖');
    expect(await page.evaluate(()=>(window as any).finishMoonLake(true))).toBe('failed');
    await expect(wallpaper).toHaveCSS('background-image',/moonlake/);
    await expectStatic();
  } finally {
    await page.evaluate(()=>{(window as any).restoreImageSrc();});
  }
  await selectWallpaper('樱庭星夜');await expectStatic();
  await selectWallpaper('月映湖');await expect(scene).toHaveAttribute('data-state','running');
  for(let i=0;i<4;i++){await page.getByRole('button',{name:'首页',exact:true}).click();await page.getByRole('button',{name:'个性化',exact:true}).click();}
  await expect(scene).toHaveCount(1);const start=await frames();await page.waitForTimeout(500);expect((await frames())-start).toBeLessThanOrEqual(15);
  await page.getByRole('radio',{name:'细腻 · 45 帧',exact:true}).click();await effect.locator('[data-value="petals"]').click();
  await expect.poll(()=>page.evaluate(()=>window.launcher.invoke('settings.read',undefined))).toMatchObject({backgroundQuality:'high',backgroundEffect:'petals'});
  for(const [name,file] of [['月映湖','moonlake'],['樱庭星夜','sakura-night'],['云海晨光','cloud-dawn']]){
   await selectWallpaper(name);
   await expect(wallpaper).toHaveCSS('background-image',new RegExp(file));
   if(file==='moonlake') await expect(scene).toHaveAttribute('data-state','running');
   else await expectStatic();
   const selectedFrames=await frames();
   for(const theme of ['dark','light']){
    await page.getByRole('radio',{name:theme==='dark'?'深色':'浅色',exact:true}).click();await page.getByRole('button',{name:'首页',exact:true}).click();
    for(const [w,h] of [[1280,820],[960,640]]){
     await app.evaluate(({BrowserWindow},size)=>BrowserWindow.getAllWindows()[0].setSize(size[0],size[1]),[w,h]);
     await page.evaluate(async()=>{await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));await Promise.all(document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));});
     await expect(page.locator('.launch-panel')).toBeInViewport({ratio:1});await expect(page.locator('.home-aside')).toBeInViewport({ratio:1});
     await page.screenshot({path:`validation/live-${file}-${theme}-${w}x${h}.png`});
    }
    await page.getByRole('button',{name:'个性化',exact:true}).click();
   }
   if(file!=='moonlake'){
     await expectStatic();
     expect(await frames()).toBe(selectedFrames);
   }
  }
  // A renderer without WebGL still exposes the selected static wallpaper and functional controls.
  await selectWallpaper('月映湖');await expect(scene).toHaveAttribute('data-state','running');
  await expect.poll(()=>page.evaluate(()=>window.launcher.invoke('settings.read',undefined))).toMatchObject({wallpaper:'builtin:moon-lake'});
  await page.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(this:HTMLCanvasElement,kind:string,...args:any[]){if(kind==='webgl')return null;return original.call(this,kind as any,...args);} as typeof original;});
  await page.reload();await page.waitForSelector('.home-intro');await expect(scene).toHaveAttribute('data-state','static');await expect(scene).toBeHidden();
  await expect(wallpaper).toHaveCSS('background-image',/moonlake/);await page.getByRole('button',{name:'个性化',exact:true}).click();await expect(page.getByRole('radio',{name:'交互动态',exact:true})).toHaveAttribute('aria-checked','true');
  expect(errors).toEqual([]);
 }finally{await app.close();await rm(data,{recursive:true,force:true});}
});
