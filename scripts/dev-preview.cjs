// Run current TypeScript sources without building or replacing dist artifacts.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const runtime = path.join(root, '.perf-tools', 'source-preview');
const worker = path.join(runtime, 'metadata-worker.cjs');
const preload = path.join(runtime, 'preload.cjs');

function transpile(source, filename) {
  return ts.transpileModule(source, { fileName: filename, compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
    esModuleInterop: true, sourceMap: false,
  }}).outputText;
}
function installTypeScript() {
  require.extensions['.ts'] = (module, filename) => {
    let source = fs.readFileSync(filename, 'utf8');
    if (filename === path.join(root, 'src', 'main', 'index.ts')) {
      source = source.replace('const applicationFile = join(__dirname, "../renderer/index.html");', 'const applicationFile = "http://127.0.0.1:5173/";')
        .replace('const applicationUrl = pathToFileURL(applicationFile).href;', 'const applicationUrl = applicationFile;')
        .replace('const mainLoad = window.loadFile(applicationFile);', 'const mainLoad = window.loadURL(applicationFile);')
        .replace('join(__dirname, "preload.js")', JSON.stringify(preload))
        .replaceAll('join(__dirname, "../renderer/assets/logos/zhumeng-mengmiao.png")', JSON.stringify(path.join(root, 'public', 'assets', 'logos', 'zhumeng-mengmiao.png')))
        .replaceAll('join(__dirname, "../renderer/assets/logos/zhumeng-taskbar.png")', JSON.stringify(path.join(root, 'public', 'assets', 'logos', 'zhumeng-taskbar.png')));
    }
    if (filename === path.join(root, 'src', 'main', 'services', 'mod-metadata.ts')) {
      source = source.replace("join(__dirname,'mod-metadata-worker.js')", JSON.stringify(worker));
    }
    if (filename === path.join(root, 'src', 'main', 'ui-router.ts')) {
      source = source.replace('join(__dirname, "../renderer/licenses.txt")', JSON.stringify(path.join(root, 'public', 'licenses.txt')));
    }
    module._compile(transpile(source, filename), filename);
  };
}
module.exports = { installTypeScript };

if (process.type === 'browser' && require('node:worker_threads').isMainThread) {
  fs.mkdirSync(runtime, { recursive: true });
  fs.writeFileSync(preload, transpile(fs.readFileSync(path.join(root, 'src', 'main', 'preload.ts'), 'utf8'), 'preload.ts'));
  fs.writeFileSync(worker, `require(${JSON.stringify(__filename)}).installTypeScript();module.exports=require(${JSON.stringify(path.join(root, 'src', 'main', 'services', 'mod-metadata.ts'))}).readMetadata;`);
  installTypeScript();
  const { app } = require('electron');
  app.setName('zhumeng-launcher');
  app.setPath('userData', path.join(app.getPath('appData'), 'zhumeng-launcher'));
  app.setAppPath(root);
  // Electron caches its own package version before the source entry point runs.
  app.getVersion = () => JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
  require(path.join(root, 'src', 'main', 'index.ts'));
}
