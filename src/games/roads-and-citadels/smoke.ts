import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInThisContext } from "node:vm";
import { resolve } from "node:path";
import type { SceneNode } from "../../sdk/types.js";
import { edgeAt, edgesMatch, TILE_EDGES, type Kind } from "./edges.js";

const bundle=readFileSync(resolve("android/app/src/main/assets/games/roads-and-citadels/bundle.js"), "utf8");
assert.ok(Buffer.byteLength(bundle,"utf8")<=10*1024*1024,"expanded game remains downloadable under the Android catalog size limit");
runInThisContext(bundle);
const runtime = (globalThis as typeof globalThis & { __createRuntime: (seed:number)=>any }).__createRuntime(217);
const one = runtime.addPlayer("Аня");
const lobbySnapshot = runtime.snapshot();
assert.ok(findButtons(lobbySnapshot.public).some(button=>button.action==="start"&&button.disabled),"the TV shows a lobby and disables start until two players join");
assert.equal(runtime.getState().current,null,"the tile deck does not start before the host starts the game");
const two = runtime.addPlayer("Борис");
assert.ok(findButtons(runtime.snapshot().public).some(button=>button.action==="start"&&!button.disabled),"the host can start after the second player joins");
assert.ok(privateButtons(one).some(button=>button.action==="start"&&!button.disabled),"the first player can start from the lobby");
assert.ok(!privateButtons(two).some(button=>button.action==="start"),"only the host player receives the phone start button");
runtime.dispatch({playerId:one,type:"start"});
const snapshot = runtime.snapshot();
assert.equal(snapshot.public.kind, "column");
const own = snapshot.players?.[one];
assert.ok(own, "active player gets a private adviser");
function findButtons(node: SceneNode, out: Extract<SceneNode,{kind:"button"}>[]=[]): typeof out {
  if(node.kind==="button")out.push(node);
  else if(node.kind==="zoom-view")findButtons(node.child,out);
  else if("children" in node)node.children?.forEach(n=>findButtons(n,out));
  return out;
}
function findInteractive(node: SceneNode, out: { action: string; payload?: unknown }[]=[]): typeof out {
  if((node.kind==="button"||node.kind==="stack"||node.kind==="image")&&node.action&&!("disabled" in node && node.disabled))out.push({action:node.action,payload:node.payload});
  if(node.kind==="zoom-view")findInteractive(node.child,out);
  else if("children" in node)node.children?.forEach(n=>findInteractive(n,out));
  return out;
}
function privateInteractive(rt:any,playerId:string):{action:string;payload?:unknown}[]{
  const scene=rt.snapshot().players?.[playerId];assert.ok(scene,`${playerId} has a private phone screen`);return findInteractive(scene);
}
function firstLegalRotation(state:any,x:number,y:number):number{
  for(let rot=0;rot<4;rot++){
    let ok=true;
    for(let direction=0;direction<4;direction++){
      const [dx,dy]=directions[direction],neighbor=state.board[`${x+dx},${y+dy}`];
      if(neighbor&&!edgesMatch(state.current,rot,neighbor.kind,neighbor.rot,direction)){ok=false;break;}
    }
    if(ok)return rot;
  }
  throw new Error(`No legal rotation at ${x},${y}`);
}
function privateButtons(playerId:string):Extract<SceneNode,{kind:"button"}>[]{
  const scene=runtime.snapshot().players?.[playerId];assert.ok(scene,`${playerId} has a private phone screen`);return findButtons(scene);
}
const directions:[number,number][]=[[0,-1],[1,0],[0,1],[-1,0]];
const kinds=Object.keys(TILE_EDGES) as Kind[];
for(const kind of kinds)for(let rotation=0;rotation<4;rotation++)for(let side=0;side<4;side++){
  assert.equal(edgeAt(kind,rotation,side),TILE_EDGES[kind][(side-rotation+4)%4],`${kind} rotation ${rotation} maps world side ${side} back to the correct local side`);
}
for(const a of kinds)for(const aRotation of [0,1,2,3])for(const b of kinds)for(const bRotation of [0,1,2,3])for(let side=0;side<4;side++){
  const expected=TILE_EDGES[a][(side-aRotation+4)%4]===TILE_EDGES[b][((side+2)-bRotation+4)%4];
  assert.equal(edgesMatch(a,aRotation,b,bRotation,side),expected,`${a}/${aRotation} vs ${b}/${bRotation} on side ${side}`);
}
assert.throws(()=>edgeAt("field",4,0),RangeError,"out-of-range tile rotations are rejected instead of silently indexing a missing side");
function assertSuggestionsMatchEdges(rt:any,playerId:string):void{
  const state=rt.getState(),actions=privateInteractive(rt,playerId).filter(b=>b.action==="select-cell");
  for(const action of actions){
    const [x,y]=String(action.payload).split(",").map(Number);
    const hasLegal=[0,1,2,3].some(rotation=>directions.every(([dx,dy],direction)=>{
      const neighbor=state.board[`${x+dx},${y+dy}`];
      return !neighbor||edgesMatch(state.current,rotation,neighbor.kind,neighbor.rot,direction);
    }));
    assert.ok(hasLegal,`highlighted cell ${x},${y} must have at least one legal rotation`);
  }
}
function publicGrid(node:SceneNode):any{
  function findGrid(child:any):any {
    if(child.kind==="column"&&child.children?.length>=7&&child.children.every((row:any)=>row.kind==="row"&&row.children?.length>=7))return child;
    for(const nested of child.children??[]){const found=findGrid(nested);if(found)return found;}
  }
  const board=findGrid(node);
  assert.ok(board,"TV scene contains the bounded growing board");
  assert.ok(board.children.length>=7,"board height is at least 7");
  const width=board.children[0].children.length;
  assert.ok(width>=7,"board width is at least 7");
  for(const gridRow of board.children)assert.equal(gridRow.children.length,width,"every board row has equal width");
  return board.children;
}
const initialGrid=publicGrid(snapshot.public);
assert.equal(initialGrid.length,7,"initial board height is 7");
assert.equal(initialGrid[0].children.length,7,"initial board width is 7");
assert.equal(initialGrid[3].children[3].asset,"tiles","start tile stays in the center of the 7x7 view and uses the reviewed atlas");
assert.deepEqual(initialGrid[3].children[3].crop,{x:0,y:0,width:.25,height:.25},"the start tile uses its new reviewed atlas cell");
assert.equal(initialGrid.flatMap((gridRow:any)=>gridRow.children).length,49,"initial 7x7 view has 49 tile slots");
assert.ok(initialGrid.flatMap((gridRow:any)=>gridRow.children).every((cell:any)=>cell.kind==="image"&&cell.width===68&&cell.height===68),"every initial slot is a 68x68 tile without gutter markers");
assert.ok(initialGrid.flatMap((gridRow:any)=>gridRow.children).every((cell:any)=>cell.borderColor==="#000000"&&cell.borderWidth===1),"all tile slots use the requested one-pixel black border");
assert.ok(!findTexts(snapshot.public).some(value=>value==="●"),"the board has no circular placement markers");
assert.ok(findTexts(snapshot.public).some(value=>value.includes("очков")&&value.includes("миплов")),"the TV scoreboard shows points and each player's meeple supply");
assertSuggestionsMatchEdges(runtime,one);
const initialState=runtime.getState(),firstKind=initialState.current,initialTileCount=Object.keys(initialState.board).length;
assert.ok(["cityCorner","cityStraight","cityThree","cityFour"].every(kind=>initialState.deck.includes(kind)),"the draw pile includes every reviewed city shape");
assert.ok(["field","roadT","roadCross","abbeyPlain"].every(kind=>initialState.deck.includes(kind)),"the draw pile includes the reviewed field, road and monastery tiles");
assert.ok(["cityRoadCurve","cityRoadBypass","cityRoadGate"].every(kind=>initialState.deck.includes(kind)),"the draw pile includes the approved city-and-road combinations");
let rejected=false;
for(let direction=0;direction<4&&!rejected;direction++)for(let rotation=0;rotation<4&&!rejected;rotation++){
  const [dx,dy]=directions[direction],x=7+dx,y=7+dy,neighborEdge=edgeAt("start",0,direction),candidateEdge=edgeAt(firstKind,rotation,(direction+2)%4);
  if(candidateEdge===neighborEdge)continue;
  runtime.dispatch({playerId:one,type:"place",payload:`${x},${y},${rotation}`});
  assert.equal(Object.keys(runtime.getState().board).length,initialTileCount,"mismatched road/city/field edge is rejected");
  rejected=true;
}
assert.ok(rejected,"fixture offers a mismatched neighboring edge to reject");
const suggestions=privateInteractive(runtime,one).filter(b=>b.action==="select-cell");
assert.ok(suggestions.length>0,"adviser highlights legal placements on the map");
const [x,y]=String(suggestions[0].payload).split(",").map(Number);
const rot=firstLegalRotation(runtime.getState(),x,y);
const payload=`${x},${y},${rot}`;
const beforeImages:Extract<SceneNode,{kind:"image"}>[]=[];
function countImages(node:SceneNode,out:Extract<SceneNode,{kind:"image"}>[]){if(node.kind==="image")out.push(node);else if("children"in node)node.children?.forEach(n=>countImages(n,out));}
countImages(snapshot.public,beforeImages);
const beforeTiles=beforeImages.filter(image=>image.asset!=="empty");
assert.equal(beforeTiles.length,1,"the initial board has one starting tile");
assert.equal(beforeTiles[0].asset,"tiles","the initial tile uses the reviewed tile atlas");
assert.ok(beforeImages.every(image=>image.width===68&&image.height===68),"every grid slot keeps the same tile dimensions");
runtime.dispatch({playerId:one,type:"place",payload});
const after=runtime.snapshot();const afterImages:Extract<SceneNode,{kind:"image"}>[]=[];countImages(after.public,afterImages);
assert.equal(afterImages.filter(image=>image.asset!=="empty").length,beforeTiles.length+1,"suggested placement adds one illustrated tile");
const claims=privateButtons(one).filter(b=>b.action==="claim");
assert.ok(claims.length>0,"after placing a tile, the player may claim an unoccupied feature");
assert.ok(privateButtons(one).some(b=>b.action==="skip"),"placing a meeple is optional");
runtime.dispatch({playerId:one,type:"skip"});
const twoCells=privateInteractive(runtime,two).filter(b=>b.action==="select-cell");
assert.ok(twoCells.length>0,"skipping a meeple ends the turn and passes play");
const [tx,ty]=String(twoCells[0].payload).split(",").map(Number);
const trot=firstLegalRotation(runtime.getState(),tx,ty);
runtime.dispatch({playerId:two,type:"place",payload:`${tx},${ty},${trot}`});
const secondClaims=privateButtons(two).filter(b=>b.action==="claim");assert.ok(secondClaims.length>0,"the next player can claim an available feature");
runtime.dispatch({playerId:two,type:"claim",payload:String(secondClaims[0].payload)});
const meepleGrid=publicGrid(runtime.snapshot().public),meepleCell=meepleGrid.flatMap((gridRow:any)=>gridRow.children).find((cell:any)=>cell.kind==="stack");
assert.ok(meepleCell?.children.some((child:any)=>child.kind==="meeple"&&child.color==="#60A5FA"),"claimed meeples are drawn on their tile in the player's color");
const renderedMeeple=meepleCell?.children.find((child:any)=>child.kind==="meeple");
const claimedFeature=String(secondClaims[0].payload).split(":")[0];
assert.equal(renderedMeeple?.role,claimedFeature==="road"?"robber":claimedFeature==="field"?"farmer":"builder","followers have a distinct role for roads, fields, cities and churches");
assert.ok(typeof renderedMeeple?.offsetX==="number"&&typeof renderedMeeple?.offsetY==="number","followers are placed on the relevant feature area within a tile");
assert.ok(privateInteractive(runtime,one).some(b=>b.action==="select-cell"),"claiming a feature ends the turn");
assert.ok(beforeImages.length>0,"TV board uses generated tile art");
const bundledAssets=(globalThis as typeof globalThis & {__gameAssets:Record<string,string>}).__gameAssets;
assert.deepEqual(Object.keys(bundledAssets).filter(key=>!key.startsWith("pd")).sort(),["cityRoad","empty","rotateLeft","rotateRight","tiles"],"base artwork uses only reviewed atlases and rotate icons; expansion assets have separate names");
assert.ok(Object.entries(bundledAssets).filter(([key])=>key.startsWith("pd")).every(([,data])=>data.startsWith("data:image/png;base64,")),"expansion illustrations are bundled PNG assets");
assert.ok(bundledAssets.tiles.startsWith("data:image/png;base64,"),"the reviewed full tile atlas is bundled");
assert.ok(bundledAssets.cityRoad.startsWith("data:image/png;base64,"),"the approved city-and-road artwork is bundled");
assert.ok((globalThis as typeof globalThis & {__gameAssets:Record<string,string>}).__gameAssets.empty.startsWith("data:image/png;base64,"),"empty board cells use a transparent fixed-size asset");

const fullGame=(globalThis as typeof globalThis & {__createRuntime:(seed:number)=>any}).__createRuntime(9001);
const red=fullGame.addPlayer("Красный"),blue=fullGame.addPlayer("Синий"),green=fullGame.addPlayer("Зелёный"),yellow=fullGame.addPlayer("Жёлтый");
const participants=[red,blue,green,yellow];
fullGame.dispatch({playerId:red,type:"start"});
const seenKinds=new Set<string>();
for(let turn=0;turn<90&&!fullGame.getState().done;turn++){
  const state=fullGame.getState(),active=state.order[state.turn%state.order.length],actions=privateButtonsFor(fullGame,active),cells=privateInteractive(fullGame,active).filter(b=>b.action==="select-cell");
  if(state.current)seenKinds.add(state.current);
  assertSuggestionsMatchEdges(fullGame,active);
  if(cells.length){const[cx,cy]=String(cells[0].payload).split(",").map(Number);const crot=firstLegalRotation(state,cx,cy);fullGame.dispatch({playerId:active,type:"place",payload:`${cx},${cy},${crot}`});const claim=privateButtonsFor(fullGame,active).find(b=>b.action==="claim");if(claim)fullGame.dispatch({playerId:active,type:"claim",payload:String(claim.payload)});else fullGame.dispatch({playerId:active,type:"skip"});}
  else if(actions.some(b=>b.action==="discard"))fullGame.dispatch({playerId:active,type:"discard"});
  else throw new Error("active player has neither a legal placement nor a discard action");
}
assert.equal(fullGame.getState().done,true,"the draw pile ends the game and triggers final scoring");
assert.ok(["cityCorner","cityStraight","cityThree","cityFour"].every(kind=>seenKinds.has(kind)),"full playthrough covers each reviewed city shape");
assert.ok(["field","roadT","roadCross","abbeyPlain"].every(kind=>seenKinds.has(kind)),"full playthrough covers the reviewed field, road and monastery tiles");
assert.ok(["cityRoadCurve","cityRoadBypass","cityRoadGate"].every(kind=>seenKinds.has(kind)),"full playthrough covers each approved city-and-road combination");
const finalGrid=publicGrid(fullGame.snapshot().public),cityRoadTiles=finalGrid.flatMap((gridRow:any)=>gridRow.children).filter((cell:any)=>cell.asset==="cityRoad");
assert.ok(cityRoadTiles.length>=3,"the approved city-and-road artwork appears on the actual game board");
const finalState=fullGame.getState(),finalSnapshot=fullGame.snapshot(),finalText=findTexts(finalSnapshot.public);
assert.ok(participants.every(pid=>finalState.scores[pid]>=0),"final scores are recorded for all four players");
for(const pid of participants){
  const scoreLine=`${finalState.names[pid]} — ${finalState.scores[pid]} очков`;
  assert.ok(finalText.some(line=>line.endsWith(scoreLine)),"TV results show each player's final score");
  assert.deepEqual(finalSnapshot.players[pid],finalSnapshot.players[red],"every phone receives the complete final standings");
  assert.ok(!findTexts(finalSnapshot.players[pid]).some(line=>line.startsWith("Ход ")),"finished phones no longer ask players to wait for a turn");
}
const finalScores={...finalState.scores};
for(const pid of participants)fullGame.removePlayer(pid);
assert.deepEqual(findTexts(fullGame.snapshot().public),finalText,"all results remain visible after every bot disconnects");
assert.deepEqual(fullGame.getState().scores,finalScores,"disconnecting does not change final scores");
publicGrid(fullGame.snapshot().public);
Object.assign(fullGame.getState().scores,{[red]:10,[blue]:20,[green]:20,[yellow]:5});
const tiedResults=findTexts(fullGame.snapshot().public);
assert.ok(tiedResults.includes("Победители: Синий, Зелёный"),"equal highest scores share the win");
for(const line of ["1. Синий — 20 очков","1. Зелёный — 20 очков","3. Красный — 10 очков","4. Жёлтый — 5 очков"])assert.ok(tiedResults.includes(line),"tied standings retain correct ranks and scores");
// Verify staged phone turn UX: zoom-view map, rotate-left/right, select-cell, to-claim, select-claim, reset-turn, confirm-turn
{
  const uxGame=(globalThis as typeof globalThis & { __createRuntime: (seed:number)=>any }).__createRuntime(77);
  const p1=uxGame.addPlayer("Игрок 1"),p2=uxGame.addPlayer("Игрок 2");
  uxGame.dispatch({playerId:p1,type:"start"});
  const activeId=uxGame.getState().order[uxGame.getState().turn%2];
  const phoneJson=JSON.stringify(uxGame.snapshot().players?.[activeId]);
  assert.ok(phoneJson.includes('"kind":"zoom-view"'),"active phone renders zoom-view map");
  assert.ok(phoneJson.includes('"action":"rotate-left"')&&phoneJson.includes('"action":"rotate-right"'),"active phone renders left and right rotate buttons");
  const firstPlace=uxGame.getState().board;
  assert.ok(firstPlace["7,7"],"start tile exists");
  const selectMatch=phoneJson.match(/"action":"select-cell","payload":"(-?\d+,-?\d+)"/);
  assert.ok(selectMatch,"map highlights at least one legal frontier cell");
  const cell=selectMatch[1];
  uxGame.dispatch({playerId:activeId,type:"select-cell",payload:cell});
  assert.ok(uxGame.getState().draft,"select-cell creates draft");
  uxGame.dispatch({playerId:activeId,type:"rotate-left"});
  uxGame.dispatch({playerId:activeId,type:"rotate-right"});
  uxGame.dispatch({playerId:activeId,type:"to-claim"});
  assert.equal(uxGame.getState().draft?.step,"claim","to-claim advances draft to meeple selection");
  uxGame.dispatch({playerId:activeId,type:"reset-turn"});
  assert.equal(uxGame.getState().draft,null,"reset-turn returns to start of turn");

  uxGame.dispatch({playerId:activeId,type:"select-cell",payload:cell});
  uxGame.dispatch({playerId:activeId,type:"to-claim"});
  uxGame.dispatch({playerId:activeId,type:"select-claim",payload:"skip"});
  const turnBefore=uxGame.getState().turn;
  uxGame.dispatch({playerId:activeId,type:"confirm-turn"});
  assert.equal(uxGame.getState().draft,null,"confirm-turn clears draft");
  assert.equal(uxGame.getState().turn,turnBefore+1,"confirm-turn commits tile and advances turn");
}

// Verify board grows unboundedly past old 0..14 limits (negative and >=15 coordinates)
{
  const growRt=(globalThis as typeof globalThis & { __createRuntime: (seed:number)=>any }).__createRuntime(7);
  const g1=growRt.addPlayer("Игрок 1");
  growRt.addPlayer("Игрок 2");
  growRt.dispatch({playerId:g1,type:"start"});
  const gst=growRt.getState();
  for(let x=6;x>=-1;x--)gst.board[`${x},7`]={kind:"field",rot:0,meeples:[]};
  for(let x=8;x<=15;x++)gst.board[`${x},7`]={kind:"field",rot:0,meeples:[]};
  gst.phase="place";
  gst.current="field";
  const activeG=gst.order[gst.turn%2];
  const phoneJson=JSON.stringify(growRt.snapshot().players?.[activeG]);
  assert.ok(phoneJson.includes('"payload":"-2,7"'),"phone offers negative x = -2 beyond old 0..14 grid");
  assert.ok(phoneJson.includes('"payload":"16,7"'),"phone offers x = 16 beyond old 0..14 grid");
  growRt.dispatch({playerId:activeG,type:"select-cell",payload:"-2,7"});
  assert.equal(growRt.getState().draft?.x,-2,"select-cell accepts negative coordinates");
  growRt.dispatch({playerId:activeG,type:"place",payload:"-2,7,0"});
  assert.ok(growRt.getState().board["-2,7"],"place commits tile at negative x = -2");

  const tvScene=growRt.snapshot().public;
  function findExpandedCols(n:any):number{
    if(!n||typeof n!=="object")return 0;
    if(n.kind==="column"&&Array.isArray(n.children)&&n.children.length>=7&&n.children.every((c:any)=>c.kind==="row"&&c.children?.length>=18))return n.children[0].children.length;
    if(Array.isArray(n.children))for(const c of n.children){const r=findExpandedCols(c);if(r>0)return r;}
    return 0;
  }
  assert.equal(findExpandedCols(tvScene),20,"TV board expands to 20 columns (-3..16 including 1-cell empty ring)");
}
console.log("roads-and-citadels smoke: ok");

function privateButtonsFor(rt:any,playerId:string):Extract<SceneNode,{kind:"button"}>[]{
  const scene=rt.snapshot().players?.[playerId];assert.ok(scene,`${playerId} has a private phone screen`);return findButtons(scene);
}
function findTexts(node:SceneNode,out:string[]=[]):string[]{if(node.kind==="text")out.push(node.text);else if("children"in node)node.children?.forEach(child=>findTexts(child,out));return out;}
