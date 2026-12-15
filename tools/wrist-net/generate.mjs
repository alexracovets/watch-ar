// node tools/wrist-net/generate.mjs [batches] [views per batch] — see README.md
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { chromium } from 'playwright-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..', '..');
const [batches, views] = [Number(process.argv[2] ?? 60), Number(process.argv[3] ?? 700)];
fs.mkdirSync(path.join(here, 'data'), { recursive: true });

const { outputFiles } = await esbuild.build({ entryPoints: [path.join(here, 'views.ts')], bundle: true, format: 'esm', write: false, outdir: here });
const backgrounds = path.join(here, 'backgrounds');
const pictures = fs.existsSync(backgrounds) ? fs.readdirSync(backgrounds).map((f) => `/backgrounds/${f}`) : [];
const pages = {
  '/': ['text/html', '<!doctype html><script src="/views.js" type="module"></script>'],
  '/views.js': ['text/javascript', outputFiles[0].text],
  '/backgrounds.json': ['application/json', JSON.stringify(pictures)],
};
const types = { '.js': 'text/javascript', '.wasm': 'application/wasm' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (pages[url]) return res.writeHead(200, { 'content-type': pages[url][0] }).end(pages[url][1]);
  const file = [path.join(here, url), path.join(root, 'public', url)].find((f) => fs.existsSync(f));
  if (!file) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((ready) => server.listen(0, '127.0.0.1', ready));

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
for (let batch = 1; batch <= batches; batch++) {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/?seed=${batch}&n=${views}`);
  await page.waitForFunction('window.ready');
  const { log, rows, shots } = await page.evaluate('run()');
  fs.writeFileSync(path.join(here, 'data', `d${batch}.json`), JSON.stringify(rows));
  if (batch === 1) for (const [name, url] of Object.entries(shots)) fs.writeFileSync(path.join(here, 'data', `${name}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
  console.log(`batch ${batch}/${batches}: ${log}`);
  await page.close();
}
await browser.close();
server.close();
