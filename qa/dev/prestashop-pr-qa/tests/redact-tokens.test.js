// node --test qa/dev/prestashop-pr-qa/tests/*.test.js
//
// Runs one browser phase against a local fixture shop whose back office signs its URLs with
// synthetic tokens, then scans the whole phase.json for them: it is meant to be attached to a
// public pull request. Needs Playwright on NODE_PATH (scripts/playwright-lab.sh); skipped otherwise.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { execFile } = require('child_process');

const LEGACY = 'QA_LEGACY_SYNTHETIC';
const SYMFONY = 'QA_SYMFONY_SYNTHETIC';
const RUNNER = path.join(__dirname, '..', 'scripts', 'run.js');

let playwright = true;
try { require.resolve('playwright'); } catch (_) { playwright = false; }

const page = (title, body = '') => `<!DOCTYPE html><html><head><title>${title}</title></head><body>
<h1>${title}</h1><p>A fixture page with enough text to count as rendered.</p>${body}</body></html>`;

const loginForm = page('Back office login', `<form id="login_form" method="post" action="/admin/login">
<input name="email"><input name="passwd" type="password"><button id="submit_login" type="submit">Log in</button></form>`);

const shop = () => http.createServer((req, res) => {
  const u = new URL(req.url, 'http://fixture');
  const html = (status, body) => { res.writeHead(status, { 'Content-Type': 'text/html' }); res.end(body); };
  if (u.pathname === '/admin/login' && req.method === 'POST') {
    res.writeHead(302, { Location: `/admin/?controller=AdminDashboard&token=${LEGACY}&_token=${SYMFONY}` });
    return res.end();
  }
  if (u.pathname === '/admin' || u.pathname === '/admin/') {
    return html(200, u.searchParams.get('token') ? page('Dashboard') : loginForm);
  }
  if (u.pathname.startsWith('/missing')) return html(404, page('Not found'));
  return html(200, page(u.pathname.startsWith('/admin') ? 'Back office page' : 'Fixture shop'));
});

const scenario = `module.exports = {
  name: 'tokens never reach phase.json', kind: 'bugfix', where: 'bo', bug: 'none',
  surfaces: ['bo:/x?token=${LEGACY}&_token=${SYMFONY}'],
  async run({ page, step, settle, loginBO }) {
    await step('log in to the back office', async () => { await loginBO(); });
    await step('request a missing page with tokens', async () => {
      await page.evaluate(() => fetch('/missing?token=${LEGACY}&_token=${SYMFONY}'));
      await settle();
    });
  },
};
`;

test('phase.json carries no back-office token', { skip: !playwright && 'playwright is not on NODE_PATH', timeout: 180000 }, async () => {
  const server = shop();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-redact-'));
  try {
    fs.writeFileSync(path.join(dir, 'scenario.js'), scenario);
    await new Promise((resolve) => execFile(process.execPath, [RUNNER, '--scenario=./scenario.js', '--phase=after', '--out=.',
      `--url=${base}`, `--bo-url=${base}/admin`], {
      cwd: dir,
      env: { ...process.env, QA_BO_EMAIL: 'qa@example.com', QA_BO_PASSWORD: 'synthetic' },
    }, resolve));
    const json = fs.readFileSync(path.join(dir, 'after', 'phase.json'), 'utf8');
    const phase = JSON.parse(json);
    // Guards the scan: a login or a surface that silently failed would leave no token to mask.
    assert.ok(phase.preconditions.some((p) => p.name === 'back office is logged in' && p.passed), 'the fixture login worked');
    assert.ok(phase.surfaces.some((s) => s.side === 'bo' && s.ok), 'the back-office surface was measured');
    assert.ok(phase.netErrors.some((e) => e.text.includes('/missing')), 'the failed request was recorded');
    for (const secret of [LEGACY, SYMFONY]) assert.ok(!json.includes(secret), `${secret} leaked into phase.json`);
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
