import { UpdateService } from './services/updates';
import { noPayload, type CommandRouter } from './ipc';
import type { DifferentialUpdater,PreparedUpdate } from './services/differential-update';
export function registerUpdateCommands(router: CommandRouter, service: UpdateService, open: (url: string) => Promise<void>, differential?:{updater:DifferentialUpdater;apply:(prepared:PreparedUpdate)=>Promise<void>}) {
    router.register('updates.status', noPayload, () => service.read());
    router.register('updates.check', noPayload, () => service.check());
    router.register('updates.open', value => { if (value !== 'release' && value !== 'download')
        throw Error('无效更新链接'); return value; }, async (kind) => { const status = await service.read(); if (status.state !== 'available')
        throw Error('请先检查当前渠道更新'); await open(service.target(kind)); });
    router.register('updates.differentialStatus',noPayload,async()=>differential?.updater.read()??{supported:false,state:'idle',downloadedBytes:0,reusedBytes:0,totalBytes:0});
    router.register('updates.prepare',noPayload,async()=>{const offer=await service.read();if(!differential||offer.state!=='available'||!offer.latest?.deltaUrl)throw Error('该版本没有提供差量更新，请下载完整包');return differential.updater.prepare(service.target('manifest'),offer.latest.version);});
    router.register('updates.cancel',noPayload,async()=>{differential?.updater.cancel();});
    router.register('updates.apply',noPayload,async()=>{if(!differential)throw Error('当前版本不支持原地更新');const offer=await service.read(),prepared=await differential.updater.takePrepared();if(offer.state!=='available'||offer.latest?.version!==prepared.version)throw Error('更新渠道已变化，请重新检查');await differential.apply(prepared);});
}
