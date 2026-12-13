import { readFile,writeFile,mkdir,stat,appendFile,readdir } from 'node:fs/promises';
import { createReadStream,createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { resolve,join } from 'node:path';
const pkg=JSON.parse(await readFile('package.json','utf8')),folder=resolve(process.argv[2]||'release/fast-preview-20261213');
const zip=join(folder,`Buildingdreams-${pkg.version}-x64-fast-portable.zip`),hash=createHash('sha256').update(await readFile(zip)).digest('hex');
const temp=resolve('.perf-tools/portable-bootstrap');await mkdir(temp,{recursive:true});
async function directoryBytes(folder){let size=0;for(const entry of await readdir(folder,{withFileTypes:true})){const p=join(folder,entry.name);size+=entry.isDirectory()?await directoryBytes(p):(await stat(p)).size;}return size;}
const unpackedBytes=await directoryBytes(join(folder,'win-unpacked'));
await writeFile(join(temp,'BuildInfo.cs'),`internal static class BuildInfo { internal const string Version="${pkg.version}";internal const string Hash="${hash}";internal const long UnpackedBytes=${unpackedBytes}L; }`);
const output=join(folder,`Buildingdreams-${pkg.version}-x64-portable${process.argv.includes('--logo-fix')?'-logo-fix':''}.exe`);
await new Promise((resolve,reject)=>{const child=spawn('C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe',['/nologo','/codepage:65001','/target:winexe','/platform:x64','/optimize+','/r:System.Windows.Forms.dll','/r:System.Drawing.dll','/r:System.IO.Compression.dll','/r:System.IO.Compression.FileSystem.dll',`/win32icon:${resolvePath('build/icon.ico')}`,`/resource:${resolvePath('public/assets/logos/zhumeng-mengmiao.png')},logo.png`,`/out:${output}`,resolvePath('tools/portable-bootstrap/Program.cs'),join(temp,'BuildInfo.cs')],{windowsHide:true,stdio:'inherit'});child.once('error',reject);child.once('exit',code=>code===0?resolve():reject(Error('Bootstrap compiler failed: '+code)));});
function resolvePath(p){return resolve(p);}
const offset=(await stat(output)).size,length=(await stat(zip)).size;await pipeline(createReadStream(zip),createWriteStream(output,{flags:'a'}));const footer=Buffer.alloc(32);footer.writeBigInt64LE(BigInt(offset));footer.writeBigInt64LE(BigInt(length),8);footer.write('ZHUMENG_PAYLOAD1',16,'ascii');await appendFile(output,footer);console.log(output);
