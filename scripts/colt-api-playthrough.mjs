import WebSocket from 'ws';
import { mkdir, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

const room = process.argv[2];
if (!/^[A-Z0-9]{4}$/.test(room ?? '')) throw new Error('Provide room code');
const out = resolve('artifacts/colt-playthrough');
await mkdir(out, { recursive: true });
const peers = [];
const log = [];
let active = false, done = false;
const walk = n => [n, ...(n.children ?? []).flatMap(walk)];
const delay = ms => new Promise(r => setTimeout(r, ms));
async function shot(name) {
  const png = execFileSync('adb', ['-s', 'emulator-5554', 'exec-out', 'screencap', '-p'], {maxBuffer: 20e6});
  await writeFile(resolve(out, name + '.png'), png);
}
function decide(p) {
  if (!active || done || p.busy || !p.scene) return;
  const ns = walk(p.scene), text = ns.filter(n => n.kind === 'text').map(n => n.text).join(' ');
  const bs = ns.filter(n => n.kind === 'button' && !n.disabled);
  if (/Партия завершена|Победа!/.test(text)) { p.finished = true; return; }
  let action = p.index === 0 ? bs.find(b => b.action === 'start-bot') : null;
  action ??= bs.find(b => b.action === 'place');
  if (!action) {
    const cards = ns.filter(n => n.kind === 'column' && n.children?.some(c => c.kind === 'row' && c.children?.some(t => t.kind === 'text' && /Переход|Лестница|Удар и кража|Выстрел|Маршал|Добыча/.test(t.text))));
    const round = Number(text.match(/Раунд (\d)/)?.[1] ?? 1);
    const orders = round % 2 ? ['Добыча', 'Переход', 'Выстрел', 'Лестница', 'Маршал', 'Удар и кража'] : ['Выстрел', 'Удар и кража', 'Добыча', 'Маршал', 'Переход', 'Лестница'];
    for (const label of orders) {
      const card = cards.find(c => walk(c).some(n => n.kind === 'text' && n.text.startsWith(label)));
      if (!card) continue;
      const choices = walk(card).filter(n => n.kind === 'button' && n.action === 'program' && !n.disabled);
      action = choices.find(b => b.payload?.direction === (p.index % 2 ? 1 : -1)) ?? choices[0];
      if (action) break;
    }
  }
  action ??= bs.find(b => b.action === 'confirm');
  if (!action) return;
  p.busy = true;
  log.push({name:p.name, action:action.action, payload:action.payload});
  console.log(p.name, action.action, JSON.stringify(action.payload ?? ''));
  p.socket.send(JSON.stringify({type:'action',action:{type:action.action,payload:action.payload}}));
}
async function connect(index) {
  const p = {index, name:['Проверка', 'Авто 2', 'Авто 3'][index], socket:new WebSocket('ws://127.0.0.1:18081')};
  peers.push(p);
  await new Promise((ok, fail) => {
    const timer = setTimeout(() => fail(new Error('Connection timeout')), 15000);
    p.socket.on('open', () => p.socket.send(JSON.stringify({type:'hello',role:'phone',room,name:p.name})));
    p.socket.on('error', fail);
    p.socket.on('message', data => {
      const m = JSON.parse(data);
      if (m.type !== 'snapshot') return;
      clearTimeout(timer); ok();
      p.scene = m.scene;
      const signature = JSON.stringify(m.scene);
      if (signature === p.signature) return;
      p.signature = signature; p.busy = false;
      setTimeout(() => decide(p), 200);
    });
  });
}
try {
  for (let i=0;i<3;i++) await connect(i);
  await shot('00-lobby');
  active = true; peers.forEach(decide);
  const started = Date.now(); let lastRound = 0;
  while (Date.now() - started < 180000) {
    await delay(700);
    peers.forEach(decide);
    const scene = peers[0].scene;
    const text = walk(scene).filter(n => n.kind === 'text').map(n => n.text).join(' ');
    const round = Number(text.match(/Раунд (\d)/)?.[1] ?? 0);
    if (round > lastRound) {
      lastRound = round; await shot('round-' + round);
      await writeFile(resolve(out, 'round-' + round + '.json'), JSON.stringify(peers.map(p => p.scene), null, 2));
    }
    if (peers.every(p => p.finished)) { done = true; break; }
  }
  if (!done) throw new Error('Game did not finish in 3 minutes');
  await delay(500); await shot('final');
  await writeFile(resolve(out,'result.json'), JSON.stringify({finished:done,rounds:lastRound,actions:log,final:peers.map(p=>p.scene)},null,2));
  console.log('COMPLETE', lastRound, 'rounds', log.length, 'actions');
} finally { peers.forEach(p => p.socket.close()); }
