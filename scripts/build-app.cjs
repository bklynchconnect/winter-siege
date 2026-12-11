const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('../.tools/node_modules/esbuild');
const Papa = require('../.tools/node_modules/papaparse');

async function main() {
  const root = path.resolve(__dirname, '..');
  const parsed = Papa.parse(fs.readFileSync(path.join(root, 'data/extracted/squads.csv'), 'utf8'), { header: true, dynamicTyping: true, skipEmptyLines: true });
  if (parsed.errors.length) throw new Error(JSON.stringify(parsed.errors));
  const roster = parsed.data.map((row) => ({ ...row, id: `${row.team}-${row.stronghold}-${row.slot}`, active: true }));
  const browserOnly = { name: 'browser-only', setup(build) {
    build.onResolve({ filter: /^stream$/ }, () => ({ path: 'stream', namespace: 'browser-empty' }));
    build.onLoad({ filter: /.*/, namespace: 'browser-empty' }, () => ({ contents: 'module.exports = {};', loader: 'js' }));
  } };
  const common = { bundle: true, minify: true, write: false, format: 'iife', platform: 'browser', target: 'es2022', legalComments: 'inline', plugins: [browserOnly] };
  const worker = await esbuild.build({ ...common, entryPoints: [path.join(root, 'app/worker.mjs')] });
  const app = await esbuild.build({ ...common, entryPoints: [path.join(root, 'app/ui.mjs')] });
  const css = ['app/styles.css', 'app/outlook.css'].map((file) => fs.readFileSync(path.join(root, file), 'utf8')).join('\n');
  const safeJson = (value) => JSON.stringify(value).replace(/</g, '\\u003c');
  const html = `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>Winter Siege | DOV Operations</title><style>${css}</style></head><body><script>window.ROSTER=${safeJson(roster)};window.WORKER_SOURCE=${safeJson(worker.outputFiles[0].text)};</script><script>${app.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')}</script></body></html>\n`;
  fs.writeFileSync(path.join(root, 'winter-siege.html'), html);
  console.log(`Built winter-siege.html: ${roster.length} squads, ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB; no runtime network dependencies.`);
}
main().catch((error) => { console.error(error); process.exitCode = 1; });