const { app, nativeImage } = require('electron');
const { mkdirSync, writeFileSync } = require('node:fs');
app.whenReady().then(() => {
  const png = nativeImage.createFromPath('public/assets/opening-lunar.png').resize({ width: 256, height: 256 }).toPNG();
  const header = Buffer.alloc(22);
  header.writeUInt16LE(1, 2); header.writeUInt16LE(1, 4);
  header.writeUInt16LE(1, 10); header.writeUInt16LE(32, 12);
  header.writeUInt32LE(png.length, 14); header.writeUInt32LE(22, 18);
  mkdirSync('build', { recursive: true });
  writeFileSync('build/icon.ico', Buffer.concat([header, png]));
  app.quit();
});
