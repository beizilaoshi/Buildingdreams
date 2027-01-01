import type { UpdateStatus } from '../../shared/types';
import { button, e } from '../ui';
import { dialog } from './dialog';

export function showAnnouncement(news: NonNullable<UpdateStatus['announcement']>, manual: boolean) {
  const key = 'zhumeng.github.announcement.read';
  const signature = JSON.stringify([news.title, news.body]);
  if (document.querySelector('.github-announcement')) return;
  if (!manual && (localStorage.getItem(key) === signature || document.querySelector('dialog[open]'))) return;
  const content = e('div', 'update-reminder-content');
  content.append(e('span', 'muted', 'GitHub Releases · beizilaoshi/Buildingdreams'),
    e('div', 'update-reminder-notes', news.body));
  const node = dialog(news.title, content);
  node.classList.add('update-reminder', 'github-announcement');
  content.append(button('我知道了', () => node.close(), 'primary'));
  node.addEventListener('close', () => localStorage.setItem(key, signature), { once: true });
}
