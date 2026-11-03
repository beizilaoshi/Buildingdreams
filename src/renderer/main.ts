import './styles.css';
const status = document.querySelector<HTMLElement>('#status')!;
window.launcher.invoke('settings.read', undefined).then(settings => {
  document.documentElement.dataset.theme = settings.theme;
  status.textContent = '桌面环境已就绪。游戏库与安装功能正在建设中。';
}).catch(error => { status.textContent = `配置读取失败：${String(error)}`; });
document.querySelector('#developer')!.addEventListener('click', () => {
  void window.launcher.invoke('app.openDeveloper', undefined).catch(error => { status.textContent = String(error); });
});
