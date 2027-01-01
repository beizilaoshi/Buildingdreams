import type { AccountSummary } from '../../shared/types';
import type { SkinSelection, SkinProfile } from '../../shared/skin';
import { api, e, button, field, refresh } from '../ui';
import { dialog } from './dialog';
import { drawSkinHead, drawDefaultSteveHead } from './avatar';
export function skinWorkbench(account: AccountSummary) {
    const body = e('div', 'skin-workbench'), status = e('p', 'muted', '正在获取皮肤…');
    status.setAttribute('role', 'status');
    const preview = document.createElement('img');
    preview.alt = '皮肤 PNG 纹理预览';
    preview.className = 'skin-texture-preview';
    const viewerCanvas = document.createElement('canvas');
    viewerCanvas.className = 'skin-model-preview';
    viewerCanvas.width = 240;
    viewerCanvas.height = 320;
    viewerCanvas.setAttribute('role', 'img');
    viewerCanvas.setAttribute('aria-label', `${account.name} 的 3D Minecraft 皮肤预览，可拖动旋转`);
    let viewer: import('skinview3d').SkinViewer | undefined;
    let viewerObserver: MutationObserver | undefined;
    const disposeViewer = () => {
        viewerObserver?.disconnect();
        viewerObserver = undefined;
        viewer?.dispose();
        viewer = undefined;
    };
    const head = document.createElement('canvas');
    head.width = head.height = 8;
    head.style.cssText = 'width:80px;height:80px;image-rendering:pixelated';
    head.setAttribute('aria-label', '皮肤头像预览');
    drawDefaultSteveHead(head);
    const model = document.createElement('select');
    for (const [value, label] of [['classic', 'Classic · 宽手臂'], ['slim', 'Slim · 纤细手臂']]) {
        const o = new Option(label);
        o.value = value;
        model.append(o);
    }
    const modal = dialog('皮肤管理 · ' + account.name, body);
    let epoch = 0, busy = false, chosen: SkinSelection | undefined;
    const current = (generation: number) => modal.open && generation === epoch;
    const stop = () => { epoch++; disposeViewer(); window.removeEventListener('navigate', leave); };
    const leave = () => modal.close();
    window.addEventListener('navigate', leave);
    modal.addEventListener('close', stop, { once: true });
    const controls: HTMLButtonElement[] = [];
    const run = async (work: (generation: number) => Promise<void>) => { if (busy)
        return; busy = true; const generation = ++epoch; controls.forEach(b => b.disabled = true); try {
        await work(generation);
    }
    catch (err) {
        if (current(generation))
            status.textContent = String(err).replace(/^Error:\s*/, '');
    }
    finally {
        busy = false;
        if (current(generation)) {
            controls.forEach(b => b.disabled = false);
            apply.disabled = !chosen;
        }
    } };
    const show = async (png: string, generation: number) => {
        const image = new Image(); image.src = png; await image.decode(); if (!current(generation)) return;
        preview.src = png; drawSkinHead(head, image);
        disposeViewer();
        try {
            const { SkinViewer, IdleAnimation } = await import('skinview3d');
            if (!current(generation)) return;
            viewer = new SkinViewer({
                canvas: viewerCanvas, width: 240, height: 320,
                pixelRatio: Math.min(window.devicePixelRatio || 1, 1.5), skin: image,
                model: model.value === 'slim' ? 'slim' : 'default',
                fov: 34, zoom: 0.78, enableControls: true, animation: new IdleAnimation(),
            });
            viewer.playerObject.rotation.y = 0.42;
            viewer.controls.enableZoom = false;
            tryOn();
            viewerObserver = new MutationObserver(() => { if (!modal.open) disposeViewer(); });
            viewerObserver.observe(document.body, { childList: true, subtree: true });
        } catch {
            status.textContent = '3D 预览暂不可用，仍可查看皮肤贴图';
        }
    };
    const capes = e('section','cape-wardrobe');
    type Cape = SkinProfile['capes'][number];
    let wardrobe: Cape[] = [], selected: Cape | undefined;
    let previewId = 0;
    function tryOn() {
        const v = viewer, ticket = ++previewId;
        if (!v || account.kind !== 'microsoft') return;
        v.loadCape(null);
        v.resetCameraPose();
        v.playerObject.rotation.y = selected ? Math.PI - .32 : .42;
        if (!selected?.png) return;
        const texture = new Image();
        texture.src = selected.png;
        void texture.decode().then(() => {
            if (ticket === previewId && viewer === v && modal.open) v.loadCape(texture);
        }).catch(() => {
            if (ticket === previewId && modal.open) status.textContent = '披风预览失败，请刷新重试';
        });
    }
    const showProfile = (profile: SkinProfile) => {
        const previous = new Map(wardrobe.map(c => [c.id,c.png]));
        wardrobe = profile.capes.map(c => ({...c,png:c.png ?? previous.get(c.id)}));
        const active = wardrobe.find(c => c.active);
        selected = active;
        const heading = e('div','row between');
        const label = e('strong','','披风衣柜 · '+wardrobe.length);
        const tiles = e('div','cape-grid');
        const hint = e('p','muted');
        const confirm = button('应用披风', () => run(async g => {
            const capeId = selected?.id ?? null;
            confirm.disabled = true;
            try {
                const result = await api('accounts.skinCape',{id:account.id,capeId});
                window.dispatchEvent(new CustomEvent('account-appearance-changed',{detail:account.id}));
                if (!current(g)) return;
                showProfile(result);
                status.textContent = (result.capes.find(c=>c.active)?.id ?? null) === capeId
                    ? '披风已更新' : '已提交更改，等待正版服务同步，请稍后刷新';
            } finally { confirm.disabled = selected === active; }
        }), 'primary');
        const select = (cape?:Cape) => {
            selected = cape;
            for (const item of Array.from(tiles.children)) item.setAttribute('aria-pressed',String((item as HTMLElement).dataset.id === (cape?.id ?? '')));
            confirm.disabled = cape === active;
            hint.textContent = (cape === active ? '当前穿戴 · ' : '正在试穿 · ') + (cape?.name ?? '不穿披风');
            tryOn();
        };
        for (const cape of [undefined,...wardrobe]) {
            const name = cape?.name ?? '不穿披风';
            const tile = button('',()=>{if(!busy)select(cape);},'cape-tile');
            tile.dataset.id = cape?.id ?? '';
            tile.title = name;
            const swatch = document.createElement('canvas');
            swatch.width=10; swatch.height=16;
            if (cape?.png) {
                const img = new Image();
                img.onload=()=>swatch.getContext('2d')!.drawImage(img,1,1,10,16,0,0,10,16);
                img.src=cape.png;
            } else if (cape) { tile.disabled=true; tile.title='纹理加载失败，请刷新'; }
            else swatch.className='cape-empty';
            tile.append(swatch,e('span','',name));
            if (cape===active) tile.append(e('small','','已穿戴'));
            tiles.append(tile);
        }
        heading.append(label,confirm);
        capes.replaceChildren(heading,tiles,hint);
        select(active);
        if (!wardrobe.length) hint.textContent='暂未拥有披风';
        else if (wardrobe.some(c=>!c.png)) hint.textContent='部分披风纹理未加载，请刷新重试';
    };
    const load = async (g:number) => {
        let profile: SkinProfile | undefined, failed=false;
        if (account.kind==='microsoft') {
            try { profile=await api('accounts.skinProfile',account.id); }
            catch { failed=true; }
            if(!current(g))return;
            if(profile) window.dispatchEvent(new CustomEvent('account-appearance-changed',{detail:account.id}));
        }
        const result = await api('accounts.appearance',account.id);
        if(!current(g))return;
        if(result.source!=='default'){
            model.value=profile?.model ?? result.model ?? 'classic';
            await show(result.png,g);
            if(!current(g))return;
            status.textContent = result.source==='custom' ? '启动器自定义头像' : '正版皮肤';
        } else {
            disposeViewer(); preview.removeAttribute('src'); drawDefaultSteveHead(head);
            status.textContent = '当前显示 Steve 头像';
        }
        if(profile)showProfile(profile);
        if(failed)capes.replaceChildren(e('p','muted','无法获取披风列表，请刷新或重新登录 Microsoft 账号。'));
    };
    const pick = button('选择 PNG', () => run(async (g) => { const result = await api('accounts.skinPick', undefined); if (!current(g) || !result)
        return; chosen = result; await show(result.png, g); status.textContent = '本地预览 · 尚未应用'; }), 'quiet');
    const apply = button(account.kind === 'local' ? '应用启动器头像' : '上传正版皮肤', () => run(async (g) => { if (!chosen)
        return; const value = { id: account.id, png: chosen.png, model: model.value as 'classic' | 'slim' }; if (account.kind === 'local')
        await api('accounts.skinLocal', value);
    else
        await api('accounts.skinUpload', value); if (!current(g))
        return; chosen = undefined; await refresh(); window.dispatchEvent(new CustomEvent('account-appearance-changed',{detail:account.id})); if (current(g)) {
        await load(g);
        status.textContent = account.kind === 'local' ? '启动器头像已保存' : '正版皮肤已上传';
    } }), 'primary');
    apply.disabled = true;
    const reload = button('刷新皮肤', () => run(async (g) => { chosen = undefined; await load(g); }), 'quiet');
    const save = button('保存已应用皮肤 PNG', () => run(async (g) => { const saved = await api('accounts.skinSave', account.id); if (current(g))
        status.textContent = saved ? 'PNG 已保存' : '已取消保存'; }), 'quiet');
    controls.push(pick, apply, reload, save);
    model.addEventListener('change', () => { if (viewer) viewer.playerObject.skin.modelType = model.value === 'slim' ? 'slim' : 'default'; });
    const previewStage = e('div', 'skin-preview-stage');
    const portrait = e('div', 'skin-preview-portrait');
    portrait.append(e('span', 'muted', '头像'), head, e('span', 'muted', '纹理'), preview);
    const modelStage = e('div', 'skin-preview-model');
    modelStage.append(e('span', 'muted', '3D 预览 · 拖动旋转'), viewerCanvas);
    previewStage.append(portrait, modelStage);
    body.append(e('p', 'muted', account.kind === 'local' ? '导入后可旋转预览；本地身份的皮肤只用于启动器头像和预览，不会改变原版 Minecraft 的游戏内皮肤。' : '导入后可先旋转预览，再上传到 Microsoft 账号；上传会更改此账号的 Java 版皮肤。'), previewStage, field('角色模型', model), status, pick, apply, reload, save, capes);
    if (account.kind === 'microsoft') {
        modal.classList.add('wardrobe-dialog');
        const tools=e('div','wardrobe-tools');
        tools.append(pick,apply,reload,save);
        capes.append(e('span','muted','正在同步正版衣柜…'));
        body.replaceChildren(previewStage,capes,field('角色模型',model),tools,status);
    }
    if (account.kind === 'local') {
        const reset = button('恢复默认头像', () => run(async (g) => { await api('accounts.skinReset', account.id); chosen = undefined; await refresh(); window.dispatchEvent(new CustomEvent('account-appearance-changed',{detail:account.id})); if (current(g))
            await load(g); }), 'quiet');
        controls.push(reset);
        body.append(reset);
    }
    void run(g => load(g));
    return modal;
}
