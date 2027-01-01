import { showAnnouncement } from './announcement';
import { api, state, e, button, notify } from '../ui';
import { dialog } from './dialog';
import { updateCard } from './updates';
import './update-reminder.css';
export async function checkUpdateReminder(manual = false) {
  if (!manual && !state.settings.checkUpdatesOnStartup) return;
  try {
    const offer = await api('updates.check', undefined);
    if (offer.state !== 'available') {
      if (offer.announcement) showAnnouncement(offer.announcement, manual);
      else if (manual) notify(offer.state === 'error' ? offer.error || '检查更新失败' : '当前已是此渠道最新版本');
      return;
    }
    if (!offer.latest || document.querySelector('.update-reminder')) return;
    const content = e('div', 'update-reminder-content');
    content.append(e('p', 'update-reminder-versions', `v${offer.currentVersion} → v${offer.latest.version}`));
    const notes = e('div', 'update-reminder-notes', offer.latest.notes || '新版本已发布，查看发布说明了解本次改进。');
    content.append(notes, updateCard());
    const node = dialog('发现新版本 · GitHub 更新公告', content);
    node.classList.add('update-reminder');
    const later = button('稍后提醒', () => node.close(), 'quiet');
    content.append(later);
  } catch (error) { if(manual)notify(error); }
}
