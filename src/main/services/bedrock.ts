import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { BedrockChannel, BedrockPackage } from '../../shared/types';

// Windows package identities and Store products, cross-checked with LeviLauncher
// internal/app/service_version.go and frontend/src/utils/DiagnosticsContext.tsx.
export const products = {
  release: { name: 'Microsoft.MinecraftUWP', id: '9NBLGGH2JHXJ' },
  preview: { name: 'Microsoft.MinecraftWindowsBeta', id: '9P5X4QVLC2XR' },
} as const;
export function channel(value: unknown): BedrockChannel {
  if (value === 'release' || value === 'preview') return value;
  throw Error('无效的基岩版渠道');
}

export async function openStore(kind: BedrockChannel, open: (url: string) => Promise<void>) {
  const id = products[channel(kind)].id;
  try {
    await open('ms-windows-store://pdp/?ProductId=' + id + '&mode=mini');
    return 'store' as const;
  } catch {
    await open('https://apps.microsoft.com/detail/' + id);
    return 'web' as const;
  }
}

// Resolve the actual registered entry. GDK uses !Game, older UWP uses !App.
// The renderer cannot pass a path, protocol, script or app ID.
export function windowsScript(launch?: BedrockChannel) {
  const target = launch ? products[channel(launch)].name : '';
  return [
    "$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'",
    "$target='" + target + "'",
    "$apps=(New-Object -ComObject Shell.Application).Namespace('shell:AppsFolder')",
    "if ($null -eq $apps) { throw 'AppsFolder unavailable' }",
    "$rows=@()",
    "foreach ($name in @('Microsoft.MinecraftUWP','Microsoft.MinecraftWindowsBeta')) {",
    "  if ($target -and $target -ne $name) {continue}",
    "  $family=$name+'_8wekyb3d8bbwe'",
    "  $pkg=Get-AppxPackage -Name $name | Where-Object {$_.PackageFamilyName -eq $family} | Sort-Object Version -Descending | Select-Object -First 1",
    "  if (!$pkg -or $pkg.IsDevelopmentMode) {continue}",
    "  $entry=$null",
    "  if ($pkg.Status.ToString() -eq 'Ok') {",
    "    $ids=(Get-AppxPackageManifest -Package $pkg.PackageFullName).Package.Applications.Application.Id",
    "    foreach ($id in @('Game','App')) {",
    "      if ($ids -contains $id) {$entry=$apps.ParseName($family+'!'+$id); if ($entry) {break}}",
    "    }",
    "  }",
    "  if ($target -and $entry) {$entry.InvokeVerb()}",
    "  $rows+=[pscustomobject]@{name=$name;version=$pkg.Version.ToString();ready=($null -ne $entry)}",
    "}",
    "ConvertTo-Json -InputObject $rows -Compress",
  ].join('\n');
}

export async function queryWindows(launch?: BedrockChannel): Promise<BedrockPackage[]> {
  if (process.platform !== 'win32') throw Error('基岩版仅支持 Windows 10 / 11');
  const exe = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  try {
    const { stdout } = await promisify(execFile)(exe, ['-NoLogo','-NoProfile','-NonInteractive','-Command',windowsScript(launch)],
      { timeout: 15000, windowsHide: true, encoding: 'utf8' });
    const rows: unknown = JSON.parse(stdout.trim());
    if (!Array.isArray(rows)) throw Error();
    return rows.map(row => {
      const kind = (Object.keys(products) as BedrockChannel[]).find(k => products[k].name === row.name);
      if (!kind || !/^\d+(\.\d+){3}$/.test(row.version)) throw Error();
      return { channel: kind, version: row.version, ready: row.ready === true };
    });
  } catch {
    throw Error(launch ? '无法启动基岩版，请在 Microsoft Store 检查游戏和游戏服务的更新。' : '无法读取 Windows 游戏列表，请检查系统应用服务后重试。');
  }
}

export class BedrockService {
  private pending?: Promise<BedrockPackage[]>;
  private busy = false;
  constructor(private query = queryWindows) {}
  installed() {
    return this.pending ??= this.query().finally(() => { this.pending = undefined; });
  }
  async launch(kind: BedrockChannel) {
    if (this.busy) throw Error('基岩版正在启动，请稍候');
    this.busy = true;
    try {
      const rows = await this.query(channel(kind));
      if (!rows.some(row => row.channel === kind && row.ready))
        throw Error('未找到可启动的基岩版，请先在 Microsoft Store 安装或修复。');
    } finally { this.busy = false; }
  }
}
