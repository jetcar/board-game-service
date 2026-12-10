import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Preview uses the shipped game runtime and scene trees, not a mock board.
const bundle = readFileSync(resolve('android/app/src/main/assets/games/farms-race/bundle.js'), 'utf8');
const html = `<!doctype html>
<html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Farms Race — игровой стол</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#221a13;color:#f4e4c7;font:14px Georgia,serif}header{padding:22px 32px;border-bottom:1px solid #644a30;display:flex;align-items:center;justify-content:space-between;gap:16px}h1{font-size:24px;margin:0}header p{margin:6px 0 0;color:#c9af8d;font:13px system-ui}main{display:grid;grid-template-columns:minmax(0,1fr) 348px;gap:20px;padding:24px;max-width:1500px;margin:auto}.label{font:11px system-ui;letter-spacing:2px;color:#c9af8d;margin:0 0 14px}.screen{overflow:hidden;border:1px solid #5b402b;border-radius:14px;background:#18130f;padding:16px}.screen-inner{width:780px;transform-origin:top left}.phone{background:#352719;border:1px solid #705139;border-radius:26px;padding:16px 12px;max-height:85vh;overflow:auto}.toolbar{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.toolbar button,select{background:#e3c58f;color:#352416;border:1px solid #a17a47;padding:10px 14px;border-radius:8px;font:600 13px system-ui;cursor:pointer}select{width:100%;margin-bottom:14px}.scene-column{display:flex;flex-direction:column}.scene-row{display:flex;flex-direction:row;flex-shrink:0}.scene-stack{display:grid;place-items:center;width:max-content;height:max-content;flex-shrink:0}.scene-stack>*{grid-area:1/1}.scene-text{white-space:pre-line;line-height:1.25;flex-shrink:0;font-family:Georgia,serif}.scene-image{position:relative;overflow:hidden;flex-shrink:0}.scene-image img{position:absolute;max-width:none}.scene-button{font:600 14px system-ui;border:1px solid #a7834f;border-radius:8px;background:#e6c88f;color:#352416;padding:11px 16px;cursor:pointer;max-width:306px;white-space:normal;line-height:1.35}.scene-button:disabled{opacity:.4;cursor:default}.scene-button.ghost{background:transparent;color:#f4e4c7}.scene-button.danger{background:#a9422d;color:#fff1d7}.scene-button:hover:not(:disabled){filter:brightness(1.12)}.fine{color:#baa17e;font:12px/1.6 system-ui;margin-top:18px}#error{color:#ffc1a9;font:14px system-ui}@media(max-width:1000px){main{grid-template-columns:1fr}.phone{max-width:348px;max-height:none;margin:auto}header{flex-wrap:wrap}.screen{padding:8px}}@media(max-width:500px){main{padding:12px}header{padding:18px}}
.scene-stack>*{position:relative}
</style>
<header><div><h1>FARMS RACE</h1><p>Рабочая цифровая игра · 3–4 игрока · локальный просмотр</p></div><div class="toolbar"><button id="new3">Новая партия · 3</button><button id="new4">Новая партия · 4</button><button id="setup">Быстрая расстановка</button></div></header>
<main><section><p class="label">ОБЩИЙ ЭКРАН · ТВ</p><div class="screen"><div class="screen-inner" id="tv"></div></div><p class="fine">Здесь показаны настоящие сцены из игрового файла. Справа переключайте личные экраны игроков. В приложении каждый игрок управляет со своего телефона. Кнопка быстрой расстановки выбирает стартовые варианты автоматически.</p><p id="error"></p></section><aside><p class="label">ЛИЧНЫЙ ЭКРАН · ТЕЛЕФОН</p><div class="phone"><select id="player" aria-label="Игрок"></select><div id="phone"></div></div></aside></main>
<script>${bundle.replaceAll('</script', '<\\/script')}</script>
<script>
let runtime, selected, ids=[];
const sizes={s:12,m:16,l:20,xl:28};
function renderNode(n,pid){
 const e=document.createElement(n.kind==='button'?'button':'div');e.className='scene-'+n.kind;
 if(n.kind==='row'||n.kind==='column'){
   e.style.gap=(n.gap||0)+'px';
   if(n.kind==='column')e.style.alignItems={start:'flex-start',center:'center',end:'flex-end',stretch:'stretch'}[n.align]||'flex-start';
   else {e.style.alignItems=n.align==='center'?'center':'flex-start';if(n.align==='center')e.style.justifyContent='center'}
   (n.children||[]).forEach(c=>e.append(renderNode(c,pid)));
 }else if(n.kind==='stack'){(n.children||[]).forEach(c=>e.append(renderNode(c,pid)))}
 else if(n.kind==='text'){e.textContent=n.text;e.style.color=n.color||'#f4e4c7';e.style.fontSize=(sizes[n.size]||16)+'px';e.style.fontWeight=n.weight==='bold'?'700':'400'}
 else if(n.kind==='image'){
   e.style.width=n.width+'px';e.style.height=n.height+'px';
   const im=document.createElement('img'),c=n.crop||{x:0,y:0,width:1,height:1};im.src=__gameAssets[n.asset]||n.asset;
   im.style.width=(n.width/c.width)+'px';im.style.height=(n.height/c.height)+'px';im.style.left=(-c.x*n.width/c.width)+'px';im.style.top=(-c.y*n.height/c.height)+'px';
   im.alt='';e.append(im);if(n.borderColor)e.style.outline=(n.borderWidth||1)+'px solid '+n.borderColor;if(n.rotation)e.style.transform='rotate('+n.rotation+'deg)';
 }else if(n.kind==='button'){e.textContent=n.label;e.disabled=n.disabled;e.classList.add(n.variant||'primary');e.onclick=()=>{try{runtime.dispatch({playerId:pid,type:n.action,payload:n.payload});draw()}catch(err){document.getElementById('error').textContent=err.stack}}}
 else if(n.kind==='spacer'){e.style.height=(n.size||16)+'px';e.style.flexShrink='0'}
 else if(n.kind==='divider'){e.style.borderBottom='1px solid #785b3c'}
 return e;
}
function fit(){const root=document.getElementById('tv'),frame=root.parentElement;const k=Math.min(1,(frame.clientWidth-32)/780);root.style.transform='scale('+k+')';frame.style.height=(root.scrollHeight*k+32)+'px'}
function draw(){const snap=runtime.snapshot();document.getElementById('tv').replaceChildren(renderNode(snap.public,null));document.getElementById('phone').replaceChildren(renderNode(snap.players[selected],selected));requestAnimationFrame(fit)}
function fresh(count){runtime=__createRuntime(741);ids=['Аня','Борис','Вера','Глеб'].slice(0,count).map(name=>runtime.addPlayer(name));selected=ids[0];const select=document.getElementById('player');select.replaceChildren(...ids.map((id,i)=>{const op=document.createElement('option');op.value=id;op.textContent=['Аня','Борис','Вера','Глеб'][i];return op}));draw()}
function allButtons(n){return [ ...(n.kind==='button'?[n]:[]), ...(n.children||[]).flatMap(allButtons)]}
document.getElementById('player').onchange=e=>{selected=e.target.value;draw()};
document.getElementById('new3').onclick=()=>fresh(3);document.getElementById('new4').onclick=()=>fresh(4);
document.getElementById('setup').onclick=()=>{for(let step=0;step<40;step++){const snap=runtime.snapshot();let done=false;for(const id of ids){const a=allButtons(snap.players[id]).find(b=>!b.disabled&&['start','mutation','settle','bonus','setupNext','prepared'].includes(b.action));if(a){runtime.dispatch({playerId:id,type:a.action,payload:a.payload});done=true;break}}if(!done)break}const state=runtime.getState();selected=state.order[state.turn]||ids[0];document.getElementById('player').value=selected;draw()};
window.addEventListener('resize',fit);fresh(4);
</script></html>`;
mkdirSync(resolve('artifacts/farms-race'), { recursive: true });
writeFileSync(resolve('artifacts/farms-race/play.html'), html);
console.log('Created artifacts/farms-race/play.html');
