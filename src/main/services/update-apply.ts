import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { PreparedUpdate } from './differential-update';
import { safeDestination } from './network';
export const updateApplyScript=String.raw`
param([string]$Plan)
$ErrorActionPreference='Stop'
$p=Get-Content -LiteralPath $Plan -Raw -Encoding UTF8 | ConvertFrom-Json
$root=[IO.Path]::GetFullPath($p.root)
$stage=[IO.Path]::GetFullPath($p.stage)
function Hash([string]$file) {
  $stream=[IO.File]::OpenRead($file);$algorithm=[Security.Cryptography.SHA256]::Create()
  try{return [BitConverter]::ToString($algorithm.ComputeHash($stream)).Replace('-','').ToLowerInvariant()}finally{$stream.Dispose();$algorithm.Dispose()}
}
function Checked([string]$base,[string]$item) {
  $target=[IO.Path]::GetFullPath([IO.Path]::Combine($base,$item))
  if(-not $target.StartsWith($base+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw 'Invalid update path'}
  $cursor=$target
  while($cursor.Length -ge $base.Length){
    if(Test-Path -LiteralPath $cursor){if((Get-Item -LiteralPath $cursor -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Update path is a link'}}
    if($cursor -eq $base){break};$cursor=[IO.Path]::GetDirectoryName($cursor)
  }
  return $target
}
$journal=New-Object System.Collections.Generic.List[object]
try {
  $parent=Get-Process -Id $p.pid -ErrorAction SilentlyContinue
  if($parent -and -not $parent.WaitForExit(60000)){throw 'Launcher is still running'}
  foreach($file in $p.files){
    $source=Checked (Join-Path $stage 'payload') $file.path
    $target=Checked $root $file.path
    if((Hash $source) -ne $file.sha256){throw 'Staged checksum changed'}
    $backup=Checked $stage ('backup/'+$file.path)
    $hadOld=Test-Path -LiteralPath $target
    New-Item -ItemType Directory -Path ([IO.Path]::GetDirectoryName($target)) -Force | Out-Null
    if($hadOld){New-Item -ItemType Directory -Path ([IO.Path]::GetDirectoryName($backup)) -Force | Out-Null;Move-Item -LiteralPath $target -Destination $backup}
    $journal.Add([PSCustomObject]@{target=$target;backup=$backup;hadOld=$hadOld})
    Copy-Item -LiteralPath $source -Destination $target
    if((Hash $target) -ne $file.sha256){throw 'Installed checksum mismatch'}
  }
  'Updated to '+$p.version | Set-Content -LiteralPath (Join-Path $stage 'result.txt') -Encoding UTF8
} catch {
  $failure=$_.Exception.Message
  for($i=$journal.Count-1;$i -ge 0;$i--){$entry=$journal[$i];if(Test-Path -LiteralPath $entry.target){Remove-Item -LiteralPath $entry.target -Force};if($entry.hadOld){Move-Item -LiteralPath $entry.backup -Destination $entry.target}}
  ('Update failed; rolled back: '+$failure) | Set-Content -LiteralPath (Join-Path $stage 'result.txt') -Encoding UTF8
}
Remove-Item Env:ZHUMENG_BOOTSTRAP_READY_FILE -ErrorAction SilentlyContinue
Remove-Item Env:ZHUMENG_BOOTSTRAP_LOGO_SHOWN_AT -ErrorAction SilentlyContinue
Start-Process -FilePath $p.executable -WorkingDirectory $root -WindowStyle Hidden
`;
export async function scheduleUpdateApply(root:string,executable:string,prepared:PreparedUpdate):Promise<void>{
 for(const file of prepared.files)await safeDestination(root,file.path);
 const plan=join(prepared.stage,'apply-plan.json'),helper=join(prepared.stage,'apply.ps1');
 await writeFile(plan,JSON.stringify({root,executable,pid:process.pid,...prepared}));await writeFile(helper,'\ufeff'+updateApplyScript,'utf8');
 await new Promise<void>((resolve,reject)=>{
  const child=spawn(join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',helper,'-Plan',plan],{detached:true,windowsHide:true,stdio:'ignore'});
  child.once('error',reject);child.once('spawn',()=>{child.unref();resolve();});
 });
}
