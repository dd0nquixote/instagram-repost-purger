// Fake Instagram for testing extension/content.js without touching a real account.
// Run `node test-extension.mjs`, then open one of these; the tab title turns to PASS or FAIL:
//   http://localhost:8124/start?mode=normal    5 of 230 reposts survive bulk delete and get removed one by one
//   http://localhost:8124/start?mode=blocked   Instagram accepts everything but removes nothing: must give up
//   http://localhost:8124/start?mode=redesign  the repost icon looks different: must not press it
import http from 'node:http';
import { readFileSync } from 'node:fs';

const ICON = { reposted: 567, not: 544 };
let mode, items, presses;
const reset = (m) => { mode = m; items = Array.from({ length: 230 }, (_, i) => `post_${i}`); presses = 0; };
reset('normal');
const stuck = (code) => +code.split('_')[1] < 5;

const page = (body, script = '') => `<!DOCTYPE html><title>running</title>
<a href="/me.test/"><img alt="me.test's profile picture"></a><main>${body}</main>
<script>
window.confirm = () => true;
${script}
new MutationObserver(async () => {
  const text = document.querySelector('[role="status"]')?.textContent ?? '';
  if (!/^(Done|Stopped|Removed)/.test(text) || /\\.\\.\\./.test(text)) return;
  document.title = (await (await fetch('/verdict?text=' + encodeURIComponent(text))).text());
}).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
</script><script src="/content.js"></script>`;

const activity = () => page('<div id="app"></div>', `
let items = ${JSON.stringify(items)}, shown = 18;
const app = document.getElementById('app');
function render(selecting) {
  if (!items.length) return void (app.innerHTML = '<span>No reposts</span>');
  app.innerHTML = '<div id="select"><span>' + (selecting ? 'Cancel' : 'Select') + '</span></div>' +
    items.slice(0, shown).map((c) => '<div role="button" aria-label="Photo, 1 of 9, shared May 1, 2026">' + c +
      (selecting ? '<div role="button" aria-label="Toggle checkbox" data-c="' + c + '">o</div>' : '') + '</div>').join('') +
    (selecting ? '<span id="count">0 selected</span><div role="button" aria-label="Delete"><div role="button" aria-label="Delete" id="delete">Delete</div></div>' : '');
  document.getElementById('select').onclick = () => render(!selecting);
  if (!selecting) return;
  const picked = new Set();
  app.querySelectorAll('[data-c]').forEach((box) => box.onclick = () => {
    picked.delete(box.dataset.c) || picked.add(box.dataset.c);
    document.getElementById('count').textContent = picked.size + ' selected';
  });
  document.getElementById('delete').onclick = () => {
    const popup = document.createElement('div');
    popup.innerHTML = '<button>Delete</button><button>Cancel</button>';
    popup.firstChild.onclick = async () => {
      popup.remove(); app.innerHTML = 'Loading';
      items = await (await fetch('/delete', { method: 'POST', body: JSON.stringify([...picked]) })).json();
      shown = 18; setTimeout(render, 1500);
    };
    document.body.append(popup);
  };
}
render();
setInterval(() => { if (shown < items.length && !document.querySelector('[data-c]') && app.children.length > 1) { shown += 60; render(); } }, 300);
setTimeout(() => [...document.querySelectorAll('button')].find((b) => b.textContent === 'Remove all reposts').click(), 500);`);

const profile = () => page((items.length ? items : ['own'])
  .map((c) => `<a href="/${c === 'own' ? 'me.test' : 'someone'}/p/${c}/">${c}</a>`).join(' '));

const svg = (size) => `<path d="${'M'.repeat(size - '<path d=""></path>'.length)}"></path>`;
const post = (code) => {
  const on = mode === 'redesign' ? 600 : ICON.reposted;
  return page(`<div role="button" id="b"><svg aria-label="Repost" height="24" width="24">${svg(items.includes(code) ? on : ICON.not)}</svg></div>`, `
document.getElementById('b').onclick = async () => {
  const reposted = await (await fetch('/press/${code}', { method: 'POST' })).json();
  document.querySelector('svg').innerHTML = reposted ? ${JSON.stringify(svg(on))} : ${JSON.stringify(svg(ICON.not))};
};`);
};

const verdict = (text) => {
  const pass = {
    normal: !items.length && presses === 5 && text.startsWith('Done. Removed 230'),
    blocked: items.length === 230 && presses === 5 && text.startsWith('Stopped: Five posts'),
    redesign: items.length === 5 && presses === 0 && text.startsWith('Stopped: Five posts'),
  }[mode];
  return `${pass ? 'PASS' : 'FAIL'} ${mode}: ${items.length} left, ${presses} presses. ${text}`;
};

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const path = url.pathname.replace(/\/$/, '');
  const send = (body, type = 'text/html') => res.writeHead(200, { 'content-type': `${type}; charset=utf-8` }).end(body);
  if (path === '/start') {
    reset(url.searchParams.get('mode'));
    return res.writeHead(302, { location: '/your_activity/interactions/reposts' }).end();
  }
  if (path === '/content.js') return send(readFileSync(new URL('extension/content.js', import.meta.url)), 'text/javascript');
  if (path === '/verdict') return send(verdict(url.searchParams.get('text')), 'text/plain');
  if (path === '/your_activity/interactions/reposts') return send(activity());
  if (path === '/me.test/reposts') return send(profile());
  if (path.startsWith('/p/')) return send(post(path.slice(3)));
  if (path.startsWith('/press/')) {
    const code = path.slice(7);
    presses++;
    if (mode !== 'blocked') items = items.includes(code) ? items.filter((c) => c !== code) : [...items, code];
    return send(JSON.stringify(items.includes(code)), 'application/json');
  }
  if (path === '/delete') {
    let body = '';
    req.on('data', (chunk) => (body += chunk)).on('end', () => {
      const picked = JSON.parse(body);
      if (mode !== 'blocked') items = items.filter((c) => stuck(c) || !picked.includes(c));
      send(JSON.stringify(items), 'application/json');
    });
    return;
  }
  res.writeHead(404).end();
}).listen(8124, '127.0.0.1', () => console.log('http://localhost:8124/start?mode=normal'));
