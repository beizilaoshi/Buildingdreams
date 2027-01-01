import { spawnSync } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const dir = new URL('../dist/main/services/', import.meta.url);
const output = new URL('microsoft-client.bin', dir);
const guid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function localClientId() {
  if (process.platform !== 'win32' || !process.env.LOCALAPPDATA) return;
  const path = join(process.env.LOCALAPPDATA, 'ZhumengLauncher', 'build', 'microsoft-client.dpapi');
  let encrypted;
  try {
    encrypted = await readFile(path);
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw new Error('无法读取 Microsoft 客户端 ID 的本机配置');
  }
  // Only ciphertext enters PowerShell. Keep the public ID off the command line and build logs.
  const script = `
    $ErrorActionPreference = 'Stop'
    Add-Type -AssemblyName System.Security
    $buffer = New-Object System.IO.MemoryStream
    [Console]::OpenStandardInput().CopyTo($buffer)
    $bytes = [System.Security.Cryptography.ProtectedData]::Unprotect($buffer.ToArray(), $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser)
    [Console]::OpenStandardOutput().Write($bytes, 0, $bytes.Length)
  `;
  const shell = join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const result = spawnSync(shell, ['-NoProfile', '-NonInteractive', '-Command', script], {
    input: encrypted, windowsHide: true, timeout: 15000, stdio: ['pipe', 'pipe', 'ignore'],
  });
  if (result.status !== 0) throw new Error('无法解密 Microsoft 客户端 ID，请检查当前 Windows 用户和本机配置');
  return result.stdout.toString('utf8');
}

// Never carry another build's ID into an unconfigured or failed build.
await rm(output, { force: true });
const id = process.env.ZHUMENG_MICROSOFT_CLIENT_ID || await localClientId();
if (id === undefined) {
  console.warn('未捆绑 Microsoft 客户端 ID。使用微软正版登录前，请在启动器设置中自行配置。');
} else {
  if (id.length !== 36 || !guid.test(id)) throw new Error('Microsoft 客户端 ID 必须为标准 GUID');
  // Use the GUID's printed byte order, not System.Guid.ToByteArray() field order.
  const bytes = Buffer.from(id.replaceAll('-', ''), 'hex');
  if (bytes.every(byte => byte === 0)) throw new Error('Microsoft 客户端 ID 不能为空 GUID');
  await mkdir(dir, { recursive: true });
  await writeFile(output, bytes, { flag: 'wx' });
  console.log('已捆绑 Microsoft 公共客户端 ID。');
}
