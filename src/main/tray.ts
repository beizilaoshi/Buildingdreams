import { app, Menu, nativeImage, Tray, type BrowserWindow } from 'electron';

export function registerTray(win: BrowserWindow, iconPath: string) {
  let tray: Tray | undefined;
  function restore() {
    if (win.isDestroyed()) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }
  win.once('closed', () => tray?.destroy());
  return function hide() {
    if (!tray || tray.isDestroyed()) {
      const icon = nativeImage.createFromPath(iconPath);
      if (icon.isEmpty()) throw Error('托盘图标不可用，窗口已保留');
      const next = new Tray(icon.resize({ width: 20, height: 20 }));
      try {
        next.setToolTip('筑梦启动器');
        next.on('click', restore);
        next.setContextMenu(Menu.buildFromTemplate([
          { label: '显示启动器', click: restore },
          { label: '隐藏到托盘', click: () => win.hide() },
          { type: 'separator' },
          { label: '退出启动器', click: () => { restore(); app.quit(); } },
        ]));
        tray = next;
      } catch (error) {
        next.destroy();
        throw error;
      }
    }
    win.hide();
  };
}
