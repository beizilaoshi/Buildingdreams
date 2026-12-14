import { readdir,readFile,mkdir,copyFile,writeFile,lstat } from 'node:fs/promises';
import { resolve,join,relative } from 'node:path';
import { chunkBytes,hashBytes } from '../src/shared/update-chunks.ts';
const pkg=JSON.parse(await readFile('package.json','utf8'));
const input=resolve(process.argv[2]||'release/win-unpacked'),output=resolve(process.argv[3]||`release/update-assets/${pkg.version}`),tag=process.argv[4]||`v${pkg.version}`;
const baselinePath=process.argv[5];
const baseline=baselinePath?JSON.parse(await readFile(resolve(baselinePath),'utf8')):undefined;
if(baseline&&(!Array.isArray(baseline.files)||baseline.platform!=='win32'||baseline.arch!=='x64'))throw Error('Invalid baseline manifest');
const previous=new Map(baseline?.files.map(file=>[file.path,file.sha256])??[]);
if(!/^[A-Za-z0-9.+_-]+$/.test(tag))throw Error('Invalid release tag');
await mkdir(output,{recursive:true});const files=[];
async function walk(folder){for(const name of (await readdir(folder)).sort()){const file=join(folder,name),info=await lstat(file);if(info.isSymbolicLink())throw Error('Symlinks are not distribution files');if(info.isDirectory()){await walk(file);continue;}const bytes=await readFile(file),sha256=hashBytes(bytes),path=relative(input,file).replaceAll('\\','/');if(baseline&&previous.get(path)===sha256)continue;const asset=`Buildingdreams-${sha256}.bin`;await copyFile(file,join(output,asset));files.push({path,size:bytes.length,sha256,url:`https://github.com/beizilaoshi/Buildingdreams/releases/download/${tag}/${asset}`,chunks:chunkBytes(bytes).map(({size,sha256})=>({size,sha256}))});}}
await walk(input);const manifest={schema:1,version:pkg.version,platform:'win32',arch:'x64',files};
if(baseline){const currentPaths=new Set((await (async function collect(folder){const paths=[];for(const name of await readdir(folder)){const file=join(folder,name),info=await lstat(file);if(info.isDirectory())paths.push(...await collect(file));else paths.push(relative(input,file).replaceAll('\\','/'));}return paths;})(input)));if(baseline.files.some(file=>!currentPaths.has(file.path)))throw Error('Baseline files were removed; full update required');if(!files.some(file=>file.path==='resources/app.asar')||!files.some(file=>file.path==='筑梦启动器.exe'))throw Error('Changed-file manifest requires app.asar and executable');}
await writeFile(join(output,`Buildingdreams-${pkg.version}-win-x64-update.json`),JSON.stringify(manifest));
console.log(JSON.stringify({output,files:files.length,totalBytes:files.reduce((n,f)=>n+f.size,0),version:pkg.version}));
