import { it } from 'vitest';
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
it('measures real search-result icon loading and browser cache',async()=>{
 const report=JSON.parse(await readFile('docs/performance/comparison-results.json','utf8'));
 const response=await fetch('https://api.modrinth.com/v2/search?limit=16&facets=%5B%5B%22project_type%3Amod%22%5D%5D',{signal:AbortSignal.timeout(15000)});const data:any=await response.json();
 const icons=data.hits.map((x:any)=>x.icon_url).filter(Boolean);report.remoteIcons=[];
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{const context=await browser.newContext({viewport:{width:1280,height:900}}),page=await context.newPage();
 for(const mode of ['parallel','browser-cache']){
 await page.setContent('<body style="margin:0;background:#111"></body>');
 report.remoteIcons.push(await page.evaluate(async({icons,mode})=>{const at=performance.now();let loaded=0,failed=0;await Promise.all(icons.map((url:string)=>new Promise<void>(resolve=>{const image=new Image(36,36);let done=false;const finish=(ok:boolean)=>{if(done)return;done=true;clearTimeout(timer);ok?loaded++:failed++;resolve();};const timer=setTimeout(()=>finish(false),12000);image.onload=()=>finish(true);image.onerror=()=>finish(false);image.src=url;document.body.append(image);})));return {mode,count:icons.length,loaded,failed,ms:Math.round(performance.now()-at)};},{icons,mode}));
 }
 await context.close();}finally{await browser.close();}
 await writeFile('docs/performance/comparison-results.json',JSON.stringify(report,null,2));
},60000);
