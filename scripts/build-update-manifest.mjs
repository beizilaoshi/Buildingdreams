import { readdir,readFile,mkdir,copyFile,writeFile,lstat } from 'node:fs/promises';
import { resolve,join,relative } from 'node:path';
import { chunkBytes,hashBytes } from '../src/shared/update-chunks.ts';
const pkg=JSON.parse(await readFile('package.json','utf8'));
const input=resolve(process.argv[2]||'release/win-unpacked'),output=resolve(process.argv[3]||`release/update-assets/${pkg.version}`),tag=process.argv[4]||`v${pkg.version}`;
if(!/^[A-Za-z0-9.+_-]+$/.test(tag))throw Error('Invalid release tag');
await mkdir(output,{recursive:true});const files=[];
async function walk(folder){for(const name of (await readdir(folder)).sort()){const file=join(folder,name),info=await lstat(file);if(info.isSymbolicLink())throw Error('Symlinks are not distribution files');if(info.isDirectory()){await walk(file);continue;}const bytes=await readFile(file),sha256=hashBytes(bytes),asset=`Buildingdreams-${sha256}.bin`;await copyFile(file,join(output,asset));files.push({path:relative(input,file).replaceAll('\\','/'),size:bytes.length,sha256,url:`https://github.com/beizilaoshi/Buildingdreams/releases/download/${tag}/${asset}`,chunks:chunkBytes(bytes).map(({size,sha256})=>({size,sha256}))});}}
await walk(input);const manifest={schema:1,version:pkg.version,platform:'win32',arch:'x64',files};
await writeFile(join(output,`Buildingdreams-${pkg.version}-win-x64-update.json`),JSON.stringify(manifest));
console.log(JSON.stringify({output,files:files.length,totalBytes:files.reduce((n,f)=>n+f.size,0),version:pkg.version}));
