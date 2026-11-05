import { api, e, button, notify } from '../ui';
import type { LaunchState } from '../../shared/types';
import { dialog } from './dialog';
const labels: Record<LaunchState['phase'], string> = { idle: '未由当前启动器启动', preparing: '正在准备启动', running: '游戏运行中', stopping: '正在停止', exited: '游戏已退出', failed: '启动失败', cancelled: '启动已取消' };
export function launchControls(instanceId: string): HTMLElement {
    const node = e('div', 'launch-controls');
    node.dataset.instance = instanceId;
    const status = e('p', 'muted');
    status.setAttribute('role', 'status');
    const stop = button('停止游戏', () => api('launch.stop', instanceId), 'quiet');
    const update = (value: LaunchState) => { status.textContent = labels[value.phase] + (value.pid ? ` · PID ${value.pid}` : '') + (value.error ? ' · ' + value.error : ''); stop.hidden = !['preparing', 'running', 'stopping'].includes(value.phase); stop.disabled = value.phase === 'stopping'; stop.textContent = value.phase === 'preparing' ? '取消启动' : '停止游戏'; };
    node.addEventListener('launch-state', event => update((event as CustomEvent<LaunchState>).detail));
    void api('launch.status', instanceId).then(update).catch(notify);
    node.append(status, stop, button('导出启动脚本', () => {
        const body = e('div');
        body.append(e('p', '', '导出 Java 参数，不启动游戏、不下载 Java、不执行启动前命令。需要已安装的游戏、原生库和 Java。默认移除身份与令牌。'));
        const env = document.createElement('input');
        env.type = 'checkbox';
        env.setAttribute('aria-label', '运行时从环境变量读取身份');
        const label = e('label');
        label.append(env, document.createTextNode('运行时从 ZHUMENG_PLAYER_NAME / ZHUMENG_UUID / ZHUMENG_ACCESS_TOKEN 环境变量读取身份（脚本不会保存凭据）'));
        body.append(label);
        const modal = dialog('导出启动脚本', body);
        body.append(button('选择保存位置', async () => { const path = await api('launch.export', { instanceId, environment: env.checked }); if (path) {
            modal.close();
            notify('启动脚本已保存');
        } }, 'primary'));
    }, 'quiet'));
    return node;
}
