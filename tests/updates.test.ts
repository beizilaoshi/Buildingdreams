import { describe, it, expect } from 'vitest';
import { UpdateService, compareVersions, RELEASES_API, safeReleaseUrl } from '../src/main/services/updates';
const release = (version: string, extra: Record<string, unknown> = {}) => ({ tag_name: `v${version}`, draft: false, prerelease: version.includes('-'), html_url: `https://github.com/beizilaoshi/Buildingdreams/releases/tag/v${version}`, assets: [{ browser_download_url: `https://github.com/beizilaoshi/Buildingdreams/releases/download/v${version}/Buildingdreams-${version}-x64-portable.exe` }], ...extra });
describe('public updates', () => {
    it('uses current release notes or the dedicated GitHub announcement without changing update selection', async () => {
        const feed: Record<string, unknown>[] = [release('1.0.0', {body:'本版说明'}), release('0.9.0',{body:'旧公告'})];
        const service = new UpdateService('1.0.0', async () => 'stable', async () => Response.json(feed));
        expect((await service.check()).announcement?.body).toBe('本版说明');
        const notice = { ...release('1'), tag_name:'announcement', html_url:'https://github.com/beizilaoshi/Buildingdreams/releases/tag/announcement', name:'公告', body:'新消息' };
        feed.push(notice,release('1.1.0'),{...notice,draft:true,body:'草稿'}, {...notice,html_url:'https://evil.test',body:'伪造'});
        const status = await service.check();
        expect(status.announcement).toEqual({title:'公告',body:'新消息'});
        expect(status.latest?.version).toBe('1.1.0');
    });
    it('offers only same-release differential manifests from the configured repository',async()=>{
      const manifest='https://github.com/beizilaoshi/Buildingdreams/releases/download/v1.0.0/Buildingdreams-1.0.0-win-x64-update.json';
      const service=new UpdateService('0.0.1',async()=>'preview',async()=>new Response(JSON.stringify([release('1.0.0',{assets:[{browser_download_url:manifest}]})])));
      expect((await service.check()).latest?.deltaUrl).toBe(manifest);expect(service.target('manifest')).toBe(manifest);
      expect(safeReleaseUrl(manifest.replace('github.com','evil.test'),'manifest')).toBeUndefined();
    });
    it('orders semantic preview and stable versions', () => { expect(compareVersions('0.0.1-preview.10', '0.0.1-preview.2')).toBe(1); expect(compareVersions('0.0.1', '0.0.1-preview.10')).toBe(1); expect(compareVersions('garbage', '0.0.1')).toBeNull(); });
    it('uses fixed public API and singleflight, selecting newest allowed release', async () => { let calls = 0; const service = new UpdateService('0.0.1-preview.1', async () => 'preview', async (url, options) => { calls++; expect(url).toBe(RELEASES_API); expect(options?.redirect).toBe('error'); expect(options?.credentials).toBe('omit'); return new Response(JSON.stringify([release('0.0.1-preview.2'), release('9.0.0', { draft: true }), release('bad'), release('0.0.1')])); }); const [a, b] = await Promise.all([service.check(), service.check()]); expect(calls).toBe(1); expect(a).toEqual(b); expect(a.latest?.version).toBe('0.0.1'); });
    it('stable excludes previews and never reports older versions', async () => { const service = new UpdateService('1.0.0', async () => 'stable', async () => new Response(JSON.stringify([release('2.0.0-preview.1'), release('0.9.0')]))); expect((await service.check()).state).toBe('current'); });
    it('rejects foreign, credentialed and encoded malicious URLs', () => { for (const url of ['https://evil.test/beizilaoshi/Buildingdreams/releases/tag/v1', 'https://github.com@evil.test/beizilaoshi/Buildingdreams/releases/tag/v1', 'https://github.com/beizilaoshi/Buildingdreams/releases/tag/%2f..', 'https://github.com/beizilaoshi/Buildingdreams/releases/tag/v1?x=1'])
        expect(safeReleaseUrl(url, 'release')).toBeUndefined(); });
    it('ignores malicious releases and unavailable browser targets', async () => { const service = new UpdateService('0.0.1', async () => 'preview', async () => new Response(JSON.stringify([release('1.0.0', { html_url: 'https://evil.test' })]))); expect((await service.check()).state).toBe('current'); expect(() => service.target('release')).toThrow(); });
    it('bounds body and deadline even if transport ignores abort', async () => { const oversized = new UpdateService('0.0.1', async () => 'preview', async () => new Response('x'.repeat(1048577))); expect((await oversized.check()).state).toBe('error'); const hung = new UpdateService('0.0.1', async () => 'preview', () => new Promise(() => { }), 20); expect((await hung.check()).state).toBe('error'); });
});
