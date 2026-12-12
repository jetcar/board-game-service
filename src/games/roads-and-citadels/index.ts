import { tr, languageScene, languageSelector } from "./language.js";
import tileAtlas from "./assets/reviewed-tile-atlas.png";
import cityRoadAtlas from "./assets/city-road-atlas-revised.png";
import rotateLeftIcon from "./assets/rotate-left.png";
import rotateRightIcon from "./assets/rotate-right.png";
import { edgeAt, edgesMatch, TILE_EDGES, type Edge, type Kind } from "./edges.js";
import type { Ctx, Game, PlayerInfo, RenderResult, SceneNode } from "../../sdk/types.js";
import { button, column, image, meeple, row, stack, text, zoomView } from "../../sdk/scene.js";
import type { Feature, Meeple, Tile, State, Spec } from "./model.js";
import { EXPANSION_TILES, EXPANSION_DECK } from "./expansion-tiles.js";
import { expansionAssets, expansionImage } from "./expansion-art.js";
import { markerAssets, expansionMarker } from "./expansion-markers.js";
import { special, SYMBOLS, symbolName, coordinate, fairyMeeple, detachFairy, startTurnBonus,
  dragonPlayer, afterMeeple, moveDragon, princessTargets, moveFairy, portalTargets,
  expansionLobby, fairyButtons, portalButtons, dragonPhone } from "./expansion.js";
type Pos = { x: number; y: number; rot: number; now: number; future: number };

const CENTER = 7, DIRS: [number, number][] = [[0,-1],[1,0],[0,1],[-1,0]];
const EMPTY_TILE = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABpfZFQAAAAABJRU5ErkJggg==";
const TILE_ATLAS: Partial<Record<Kind, {x:number;y:number;rotation?:number}>> = {
  start:{x:0,y:0}, city:{x:1,y:0}, cityCorner:{x:2,y:0}, cityStraight:{x:3,y:0,rotation:90},
  cityThree:{x:0,y:1}, cityFour:{x:1,y:1}, field:{x:2,y:1}, straight:{x:3,y:1},
  bend:{x:1,y:2}, roadT:{x:3,y:2}, roadCross:{x:0,y:3}, abbeyPlain:{x:1,y:3}, abbey:{x:2,y:3},
};
const CITY_ROAD_ROWS: Partial<Record<Kind, number>> = { cityRoadCurve:0, cityRoadBypass:1, cityRoadGate:2 };
// Farm groups are tile corners NW/NE/SE/SW.
const SPECS: Record<Kind, Spec> = {
  ...EXPANSION_TILES,
  start: { segments:[{feature:"city",edges:[0]},{feature:"road",edges:[1,3]}], abbey:false, farms:[[0],[1],[2,3]] },
  // A cap city touches the north edge only; its other sides are open fields.
  city: { segments:[{feature:"city",edges:[0]}], abbey:false, farms:[[0,1,2,3]] },
  cityCorner: { segments:[{feature:"city",edges:[0,1]}], abbey:false, farms:[[3]] },
  cityStraight: { segments:[{feature:"city",edges:[0,2]}], abbey:false, farms:[[0,3],[1,2]] },
  cityThree: { segments:[{feature:"city",edges:[0,1,2]}], abbey:false, farms:[[0,3]] },
  cityFour: { segments:[{feature:"city",edges:[]}], abbey:false, farms:[[0,1,2,3]] },
  field: { segments:[], abbey:false, farms:[[0,1,2,3]] },
  // These three combinations use the approved city-and-road art. Each atlas row contains its four legal orientations.
  cityRoadCurve: { segments:[{feature:"city",edges:[0]},{feature:"road",edges:[2,3]}], abbey:false, farms:[[0,1,2],[3]] },
  cityRoadBypass: { segments:[{feature:"city",edges:[0]},{feature:"road",edges:[1,3]}], abbey:false, farms:[[2,3]] },
  cityRoadGate: { segments:[{feature:"city",edges:[0]},{feature:"road",edges:[2]}], abbey:false, farms:[[0,3],[1,2]] },
  // The illustrated bend joins the north and east sides.
  bend: { segments:[{feature:"road",edges:[0,1]}], abbey:false, farms:[[1],[0,2,3]] },
  straight: { segments:[{feature:"road",edges:[0,2]}], abbey:false, farms:[[0,3],[1,2]] },
  roadT: { segments:[{feature:"road",edges:[0,1,3]}], abbey:false, farms:[[0],[1],[2,3]] },
  roadCross: { segments:[{feature:"road",edges:[0,1,2,3]}], abbey:false, farms:[[0],[1],[2],[3]] },
  // The abbey artwork includes a road leaving from its south side.
  abbey: { segments:[{feature:"road",edges:[2]}], abbey:true, farms:[[0,3],[1,2]] },
  abbeyPlain: { segments:[], abbey:true, farms:[[0,1,2,3]] },
};
for(const kind of Object.keys(TILE_EDGES) as Kind[]){
  const spec=SPECS[kind];
  for(let side=0;side<4;side++){
    const edge=TILE_EDGES[kind][side],owners=spec.segments.filter(segment=>segment.edges.includes(side));
    if(edge==="field"&&owners.length!==0)throw new Error(`${kind} side ${side} is field but belongs to a feature segment`);
    if(edge!=="field"&&(owners.length!==1||owners[0].feature!==edge))throw new Error(`${kind} side ${side} does not match its ${edge} segment`);
  }
}
function tileImage(kind:Kind,width:number,height:number,rotation=0):SceneNode{
  const extra=(EXPANSION_TILES as Partial<Record<Kind,{baseArt?:Kind;baseRotation?:number;symbol:keyof typeof SYMBOLS}>>)[kind];
  if(extra){
    const art=expansionImage(kind,width,height,rotation)??(extra.baseArt?tileImage(extra.baseArt,width,height,rotation+(extra.baseRotation??0)):undefined);
    if(!art)throw new Error(`Missing expansion illustration: ${kind}`);
    const marker=expansionMarker(kind,width,height,rotation);
    // Shield-bearing illustrations already contain their shield inside the city.
    return stack([art,marker??text(SYMBOLS[extra.symbol],{size:"s",weight:"bold",color:"#FFFFFF"})]);
  }
  const roadRow=CITY_ROAD_ROWS[kind];
  if(roadRow!==undefined){const orientation=((Math.round(rotation/90)%4)+4)%4;return image("cityRoad",{crop:{x:orientation*.25,y:roadRow/3,width:.25,height:1/3},width,height,borderColor:"#000000",borderWidth:1});}
  const art=TILE_ATLAS[kind]!;return image("tiles",{crop:{x:art.x/4,y:art.y/4,width:.25,height:.25},width,height,rotation:rotation+(art.rotation??0),borderColor:"#000000",borderWidth:1});
}
function meepleRole(feature:Feature):"builder"|"robber"|"farmer"{return feature==="road"?"robber":feature==="field"?"farmer":"builder";}
function meepleOffset(tile:Tile,m:Meeple):{offsetX:number;offsetY:number}{
  if(m.feature==="field"){
    const corner=SPECS[tile.kind].farms[m.segment]?.[0];if(corner===undefined)return{offsetX:0,offsetY:8};const world=(corner+tile.rot)%4;return[{offsetX:-9,offsetY:-9},{offsetX:9,offsetY:-9},{offsetX:9,offsetY:9},{offsetX:-9,offsetY:9}][world];
  }
  const segment=m.feature==="abbey"?undefined:SPECS[tile.kind].segments[m.segment],edges=segment?.edges??[];if(!edges.length)return{offsetX:0,offsetY:0};
  let x=0,y=0;for(const edge of edges){const d=(edge+tile.rot)%4;const vectors=[[0,-1],[1,0],[0,1],[-1,0]][d];x+=vectors[0];y+=vectors[1];}
  const length=Math.hypot(x,y);return length?{offsetX:Math.round(x/length*12),offsetY:Math.round(y/length*12)}:{offsetX:0,offsetY:0};
}
const ROT = (edge:number,rot:number) => (edge-rot+4)%4;
const key = (x:number,y:number) => `${x},${y}`;
const parse = (k:string):[number,number] => k.split(",").map(Number) as [number,number];
const tileAt = (s:State,x:number,y:number) => s.board[key(x,y)];
function tileEdge(tile:Tile, worldSide:number):Edge { return edgeAt(tile.kind,tile.rot,worldSide); }
function segmentAt(tile:Tile, feature:"road"|"city", dir:number):number {
  return SPECS[tile.kind].segments.findIndex(s=>s.feature===feature&&s.edges.includes(ROT(dir,tile.rot)));
}
function legal(s:State,x:number,y:number,kind:Kind,rot:number):boolean {
  if(!Number.isInteger(x)||!Number.isInteger(y)||!Number.isInteger(rot)||rot<0||rot>3||tileAt(s,x,y))return false;
  let touches=false;const candidate:Tile={kind,rot,meeples:[]};
  for(let d=0;d<4;d++){const[dx,dy]=DIRS[d],n=tileAt(s,x+dx,y+dy);if(!n)continue;touches=true;if(!edgesMatch(candidate.kind,candidate.rot,n.kind,n.rot,d))return false;}
  return touches;
}
type Component = { nodes:Set<string>; tiles:Set<string>; open:number; meeples:Meeple[]; shields:number; feature:Feature };
function component(s:State,start:string,feature:"road"|"city",segment:number):Component {
  const nodes=new Set<string>(),tiles=new Set<string>(),stack=[`${start}#${segment}`];let open=0,shields=0;const meeples:Meeple[]=[];
  while(stack.length){const node=stack.pop()!;if(nodes.has(node))continue;nodes.add(node);const hash=node.lastIndexOf("#"),k=node.slice(0,hash),seg=Number(node.slice(hash+1)),tile=s.board[k];if(!tile)continue;tiles.add(k);
    const spec=SPECS[tile.kind],definition=spec.segments[seg];if(!definition||definition.feature!==feature)continue;
    shields+=definition.shields??0;meeples.push(...tile.meeples.filter(m=>m.feature===feature&&m.segment===seg));const[x,y]=parse(k);
    for(const localDir of definition.edges){const dir=(localDir+tile.rot)%4,[dx,dy]=DIRS[dir],nk=key(x+dx,y+dy),neighbor=tileAt(s,x+dx,y+dy);
      if(!neighbor||tileEdge(neighbor,(dir+2)%4)!==feature){open++;continue;}
      const other=segmentAt(neighbor,feature,(dir+2)%4);if(other>=0)stack.push(`${nk}#${other}`);else open++;
    }
  }
  return{nodes,tiles,open,meeples,shields,feature};
}
function farmGroup(tile:Tile,corner:number):number {
  const baseCorner=ROT(corner,tile.rot);return SPECS[tile.kind].farms.findIndex(group=>group.includes(baseCorner));
}
function farmComponent(s:State,start:string,group:number):Component {
  const nodes=new Set<string>(),tiles=new Set<string>(),stack=[`${start}#${group}`],meeples:Meeple[]=[];
  const cornerLinks:[number,number][][]=[[[0,3],[3,1]],[[0,2],[1,0]],[[1,3],[2,1]],[[2,0],[3,2]]];
  // Each local farm region is connected across matching field borders at its corners.
  while(stack.length){const node=stack.pop()!;if(nodes.has(node))continue;nodes.add(node);const hash=node.lastIndexOf("#"),k=node.slice(0,hash),g=Number(node.slice(hash+1)),tile=s.board[k];if(!tile)continue;tiles.add(k);
    meeples.push(...tile.meeples.filter(m=>m.feature==="field"&&m.segment===g));const[x,y]=parse(k);const baseCorners=SPECS[tile.kind].farms[g]??[];
    for(const baseCorner of baseCorners){const worldCorner=(baseCorner+tile.rot)%4;for(const [dir,neighborCorner] of cornerLinks[worldCorner]){
        const[dx,dy]=DIRS[dir],neighbor=tileAt(s,x+dx,y+dy);if(!neighbor||tileEdge(tile,dir)==="city"||tileEdge(neighbor,(dir+2)%4)==="city")continue;
        const ng=farmGroup(neighbor,neighborCorner);if(ng>=0)stack.push(`${key(x+dx,y+dy)}#${ng}`);
      }}
  }
  return{nodes,tiles,open:0,meeples,shields:0,feature:"field"};
}
function featureClaims(s:State,x:number,y:number,remote=false):{feature:Feature;segment:number;label:string}[] {
  const tile=tileAt(s,x,y);if(!tile||s.expansion&&s.dragon===key(x,y))return[];const out:{feature:Feature;segment:number;label:string}[]=[];const seen=new Set<string>();
  if(!remote&&s.pending?.x===x&&s.pending.y===y&&special(tile.kind)?.symbol==="volcano")return[];
  for(const seg of SPECS[tile.kind].segments){const index=SPECS[tile.kind].segments.indexOf(seg),id=`${seg.feature}:${index}`;if(seen.has(id))continue;seen.add(id);const c=component(s,key(x,y),seg.feature,index);if(!c.meeples.length&&(!remote||c.open>0))out.push({feature:seg.feature,segment:index,label:seg.feature==="city"?tr(s, "городу", "city"):tr(s, "дороге", "road")});}
  if(SPECS[tile.kind].abbey){const adjacent=Object.keys(s.board).filter(k=>{const[a,b]=parse(k);return Math.abs(a-x)<=1&&Math.abs(b-y)<=1;});if(!tile.meeples.some(m=>m.feature==="abbey")&&(!remote||adjacent.length<9))out.push({feature:"abbey",segment:0,label:tr(s, `монастырю (${adjacent.length}/9)`, `monastery (${adjacent.length}/9)`)});}
  for(let g=0;g<SPECS[tile.kind].farms.length;g++){const c=farmComponent(s,key(x,y),g);if(!c.meeples.length)out.push({feature:"field",segment:g,label:tr(s, `полю ${g+1}`, `field ${g+1}`)});}
  return out;
}
function award(s:State,c:Component,points:number):void {
  const counts:Record<string,number>={};for(const m of c.meeples)counts[m.player]=(counts[m.player]??0)+1;
  const max=Math.max(0,...Object.values(counts));if(!max)return;
  for(const[player,n]of Object.entries(counts))if(n===max)s.scores[player]=(s.scores[player]??0)+points;
  const f=s.fairy,fm=fairyMeeple(s);
  if(s.expansion&&f&&fm&&fm.feature===c.feature&&c.nodes.has(`${f.tile}#${fm.segment}`))s.scores[fm.player]=(s.scores[fm.player]??0)+3;
  if(c.feature!=="field")for(const k of c.tiles){const tile=s.board[k];tile.meeples=tile.meeples.filter(m=>{const remove=m.feature===c.feature&&c.nodes.has(`${k}#${m.segment}`);if(remove)detachFairy(s,k,m);return !remove;});}
}
function scoreCompleted(s:State):number {
  let points=0;const seen=new Set<string>();
  for(const feature of ["road","city"] as const)for(const k of Object.keys(s.board)){const tile=s.board[k];for(let i=0;i<SPECS[tile.kind].segments.length;i++){if(SPECS[tile.kind].segments[i].feature!==feature)continue;const c=component(s,k,feature,i),id=`${feature}:${[...c.nodes].sort().join("|")}`;if(seen.has(id)||c.open!==0||!c.meeples.length)continue;seen.add(id);const value=feature==="road"?c.tiles.size:2*c.tiles.size+2*c.shields;award(s,c,value);points+=value;}}
  for(const[k,tile]of Object.entries(s.board)){if(!SPECS[tile.kind].abbey||!tile.meeples.some(m=>m.feature==="abbey"))continue;const[x,y]=parse(k),adj=Object.keys(s.board).filter(q=>{const[a,b]=parse(q);return Math.abs(a-x)<=1&&Math.abs(b-y)<=1;}).length;if(adj===9){const c:Component={nodes:new Set([`${k}#0`]),tiles:new Set([k]),open:0,meeples:tile.meeples.filter(m=>m.feature==="abbey"),shields:0,feature:"abbey"};award(s,c,9);points+=9;}}
  return points;
}
function countMeeples(s:State,pid:string):number{return Object.values(s.board).reduce((n,t)=>n+t.meeples.filter(m=>m.player===pid).length,0);}
function featureClaimsForDraft(s:State,x:number,y:number,kind:Kind,rot:number){
  const next:State={...s,board:{...s.board,[key(x,y)]:{kind,rot,meeples:[]}},pending:{x,y,kind,rot}};
  return featureClaims(next,x,y);
}
function boardBounds(s:State):{minX:number;maxX:number;minY:number;maxY:number;cellSize:number}{
  let minX=CENTER,maxX=CENTER,minY=CENTER,maxY=CENTER;
  for(const k of Object.keys(s.board)){const[x,y]=parse(k);if(x<minX)minX=x;if(x>maxX)maxX=x;if(y<minY)minY=y;if(y>maxY)maxY=y;}
  minX-=1;maxX+=1;minY-=1;maxY+=1;
  while(maxX-minX+1<7){minX--;if(maxX-minX+1<7)maxX++;}
  while(maxY-minY+1<7){minY--;if(maxY-minY+1<7)maxY++;}
  const span=Math.max(maxX-minX+1,maxY-minY+1);
  const cellSize=span<=7?68:span<=9?58:span<=11?50:span<=13?44:span<=15?38:span<=17?34:Math.max(16,Math.floor(570/span));
  return{minX,maxX,minY,maxY,cellSize};
}
function renderPhoneBoard(s:State,activePid:string,opts:Pos[]):SceneNode{
  const{minX,maxX,minY,maxY}=boardBounds(s),cellSize=48,activeRot=s.draft?s.draft.rot:(s.previewRot??0);
  const byCell=new Map<string,Pos[]>();
  for(const o of opts){const k=key(o.x,o.y),list=byCell.get(k);if(list)list.push(o);else byCell.set(k,[o]);}
  const rows:SceneNode[]=[];
  for(let y=minY;y<=maxY;y++){
    const cells:SceneNode[]=[];
    for(let x=minX;x<=maxX;x++){
      const k=key(x,y);
      if(s.draft&&s.draft.x===x&&s.draft.y===y&&s.current){
        const draftTile:Tile={kind:s.current,rot:s.draft.rot,meeples:[]};
        const layers:SceneNode[]=[tileImage(s.current,cellSize,cellSize,s.draft.rot*90),image("empty",{width:cellSize,height:cellSize,borderColor:"#FACC15",borderWidth:3})];
        if(s.draft.claim&&s.draft.claim!=="skip"){
          const color=COLORS[s.order.indexOf(activePid)%COLORS.length]??"#A3A3A3";
          layers.push(meeple(color,{role:meepleRole(s.draft.claim.feature),...meepleOffset(draftTile,{player:activePid,feature:s.draft.claim.feature,segment:s.draft.claim.segment})}));
        }
        cells.push(stack(layers,s.draft.step==="place"?{action:"rotate-right"}:{}));
        continue;
      }
      const tile=tileAt(s,x,y);
      if(tile){
        const layers:SceneNode[]=[tileImage(tile.kind,cellSize,cellSize,tile.rot*90)];
        for(const m of tile.meeples){const color=COLORS[s.order.indexOf(m.player)%COLORS.length]??"#A3A3A3";layers.push(meeple(color,{role:meepleRole(m.feature),...meepleOffset(tile,m)}));}
        if(s.dragon===k)layers.push(expansionMarker("dragonPiece",cellSize,cellSize)!);
        if(s.fairy?.tile===k)layers.push(text("🧚",{size:"m"}));
        cells.push(layers.length===1?layers[0]:stack(layers));
        continue;
      }
      const cellOpts=s.phase==="place"&&s.draft?.step!=="claim"?byCell.get(k):undefined;
      if(cellOpts&&cellOpts.length>0){
        const legalAtRot=cellOpts.some(o=>o.rot===activeRot),borderColor=legalAtRot?"#22C55E":"#F59E0B";
        cells.push(stack([image("empty",{width:cellSize,height:cellSize,borderColor,borderWidth:legalAtRot?3:2}),text(legalAtRot?"+":"↻",{size:"m",weight:"bold",color:borderColor})],{action:"select-cell",payload:`${x},${y}`}));
        continue;
      }
      cells.push(image("empty",{width:cellSize,height:cellSize,borderColor:"#1E293B",borderWidth:1}));
    }
    rows.push(row(cells,{gap:0,align:"center"}));
  }
  return zoomView(column(rows,{gap:0,align:"center"}),{height:320,minScale:0.4,maxScale:3.0,key:`rc-board-${s.turn}`});
}
function draw(s:State,rng:()=>number){
  s.current=s.deck.shift()??null;
  while(s.expansion&&!s.dragon&&s.current&&special(s.current)?.symbol==="dragon"){
    s.deferredDragons.push(s.current);s.current=s.deck.shift()??null;
  }
  s.phase="place";s.pending=null;s.page=0;s.portalPage=null;s.previewRot=0;s.draft=null;if(!s.current)s.done=true;
}
function finalize(s:State):void {
  const seen=new Set<string>();
  for(const feature of ["road","city"] as const)for(const k of Object.keys(s.board)){const tile=s.board[k];for(let i=0;i<SPECS[tile.kind].segments.length;i++){if(SPECS[tile.kind].segments[i].feature!==feature)continue;const c=component(s,k,feature,i),id=`${feature}:${[...c.nodes].sort().join("|")}`;if(seen.has(id)||!c.meeples.length)continue;seen.add(id);award(s,c,feature==="road"?c.tiles.size:c.tiles.size+c.shields);}}
  for(const[k,tile]of Object.entries(s.board))if(SPECS[tile.kind].abbey&&tile.meeples.some(m=>m.feature==="abbey")){const[x,y]=parse(k),adj=Object.keys(s.board).filter(q=>{const[a,b]=parse(q);return Math.abs(a-x)<=1&&Math.abs(b-y)<=1;}).length;award(s,{nodes:new Set([`${k}#0`]),tiles:new Set([k]),open:0,meeples:tile.meeples.filter(m=>m.feature==="abbey"),shields:0,feature:"abbey"},adj);}
  const farms=new Set<string>();for(const k of Object.keys(s.board)){const tile=s.board[k];for(let g=0;g<SPECS[tile.kind].farms.length;g++){const c=farmComponent(s,k,g),id=[...c.nodes].sort().join("|");if(farms.has(id)||!c.meeples.length)continue;farms.add(id);
      const cities=new Set<string>();for(const farmNode of c.nodes){const sep=farmNode.lastIndexOf("#"),tk=farmNode.slice(0,sep),g=Number(farmNode.slice(sep+1)),tt=s.board[tk],corners=SPECS[tt.kind].farms[g]??[];for(let i=0;i<SPECS[tt.kind].segments.length;i++){const citySegment=SPECS[tt.kind].segments[i];if(citySegment.feature!=="city")continue;const explicit=SPECS[tt.kind].farmCities?.[g];const touches=explicit?explicit.includes(i):citySegment.edges.some(d=>{const edgeCorners=d===0?[0,1]:d===1?[1,2]:d===2?[2,3]:[3,0];return edgeCorners.some(corner=>corners.includes(corner));});if(!touches)continue;const city=component(s,tk,"city",i);if(city.open===0)cities.add([...city.nodes].sort().join("|"));}}
      award(s,c,3*cities.size);
    }}
}
function options(s:State):Pos[]{
  if(!s.current)return[];const out:Pos[]=[],around=new Set<string>();for(const k of Object.keys(s.board)){const[x,y]=parse(k);for(const[dx,dy]of DIRS)around.add(key(x+dx,y+dy));}
  for(const k of around){const[x,y]=parse(k);for(let rot=0;rot<4;rot++){if(!legal(s,x,y,s.current,rot))continue;const next={...s,board:{...s.board,[key(x,y)]:{kind:s.current,rot,meeples:[]}}};let now=0,future=0;
      for(const seg of SPECS[s.current].segments){const c=component(next,key(x,y),seg.feature,SPECS[s.current].segments.indexOf(seg));const v=seg.feature==="city"?2*c.tiles.size+2*c.shields:c.tiles.size;if(c.open===0)now+=v;else future+=Math.min(v,seg.feature==="city"?8:5)+Math.max(0,4-c.open);}
      if(SPECS[s.current].abbey){const n=Object.keys(s.board).filter(q=>{const[a,b]=parse(q);return Math.abs(a-x)<=1&&Math.abs(b-y)<=1;}).length;now+=n+1;future+=(8-n)*.35;}
      out.push({x,y,rot,now,future:Math.round(future)});
  }}return out.sort((a,b)=>(b.now+b.future)-(a.now+a.future)||a.y-b.y||a.x-b.x||a.rot-b.rot);
}
function shuffle(a:Kind[],rng:()=>number):Kind[]{for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function playerName(s:State,id:string){return s.names[id]??id;}
const COLORS=["#F87171","#60A5FA","#4ADE80","#FACC15","#A3A3A3"];

function finalResults(s:State):SceneNode {
  const ranked=[...s.order].sort((a,b)=>(s.scores[b]??0)-(s.scores[a]??0));
  const best=ranked.length?s.scores[ranked[0]]??0:0;
  const winners=ranked.filter(id=>(s.scores[id]??0)===best);
  return column([
    text(tr(s, "Игра завершена", "Game over"),{size:"xl",weight:"bold"}),
    text(winners.length===1?tr(s, `Победитель: ${playerName(s,winners[0])}`, `Winner: ${playerName(s,winners[0])}`):tr(s, `Победители: ${winners.map(id=>playerName(s,id)).join(", ")}`, `Winners: ${winners.map(id=>playerName(s,id)).join(", ")}`),{size:"l",weight:"bold",color:"#FACC15"}),
    text(tr(s, "Итоговые очки", "Final scores"),{size:"l",weight:"bold"}),
    ...ranked.map(id=>{
      const score=s.scores[id]??0,place=ranked.filter(other=>(s.scores[other]??0)>score).length+1;
      return text(tr(s, `${place}. ${playerName(s,id)} — ${score} очков`, `${place}. ${playerName(s,id)} — ${score} points`),{size:"l",weight:place===1?"bold":"normal",color:COLORS[s.order.indexOf(id)%COLORS.length]});
    }),
    text(tr(s, "Финальный подсчёт учтён", "Final scoring included"),{size:"s",color:"#AAB6C8"}),
  ],{gap:16});
}

export const game: Game<State> = {
  id:"roads-and-citadels",title:"Дороги и города",description:"Дороги и цитадели: дороги, города, монастыри и поля. Дополнение «Принцесса и дракон» включается в лобби.",icon:"🏰",minPlayers:2,maxPlayers:5,assets:{tiles:tileAtlas,cityRoad:cityRoadAtlas,empty:EMPTY_TILE,rotateLeft:rotateLeftIcon,rotateRight:rotateRightIcon,...expansionAssets,...markerAssets},
  setup(){const board:State["board"]={};board[key(CENTER,CENTER)]={kind:"start",rot:0,meeples:[]};return{language:"ru",board,deck:[],order:[],scores:{},names:{},turn:0,current:null,phase:"lobby",pending:null,page:0,done:false,previewRot:0,draft:null,expansion:false,deferredDragons:[],dragon:null,dragonRun:null,fairy:null,portalPage:null,event:""};},
  onJoin(ctx,p:PlayerInfo){const s=ctx.state;if(s.phase!=="lobby"||s.order.length>=5||s.order.includes(p.id))return;s.order.push(p.id);s.names[p.id]=p.name;s.scores[p.id]=0;},
  onLeave(ctx,pid){
    const s=ctx.state;if(s.done)return;
    const index=s.order.indexOf(pid);if(index<0)return;
    const active=s.order[s.turn%s.order.length],mover=dragonPlayer(s);
    s.order.splice(index,1);
    if(!s.order.length)return;
    s.turn=active===pid?index%s.order.length:Math.max(0,s.order.indexOf(active));
    if(s.dragonRun)s.dragonRun.playerIndex=mover===pid?index%s.order.length:Math.max(0,s.order.indexOf(mover));
  },
  onAction(ctx,a){
    const s=ctx.state;
    if(a.type==="language"&&s.phase==="lobby"&&s.order[0]===a.playerId&&(a.payload==="ru"||a.payload==="en")){s.language=a.payload;return;}
    if(a.type==="expansion"&&s.phase==="lobby"&&s.order[0]===a.playerId&&(typeof a.payload==="boolean"||a.payload==="on"||a.payload==="off")){
      s.expansion=a.payload===true||a.payload==="on";return;
    }
    if(a.type==="start"&&s.phase==="lobby"&&s.order.length>=2&&s.order[0]===a.playerId){
      s.deck=shuffle([...Array<Kind>(10).fill("city"),...Array<Kind>(6).fill("start"),...Array<Kind>(8).fill("cityCorner"),...Array<Kind>(4).fill("cityStraight"),...Array<Kind>(2).fill("cityThree"),...Array<Kind>(2).fill("cityFour"),...Array<Kind>(4).fill("field"),...Array<Kind>(12).fill("bend"),...Array<Kind>(12).fill("straight"),...Array<Kind>(2).fill("roadT"),...Array<Kind>(2).fill("roadCross"),...Array<Kind>(4).fill("abbey"),...Array<Kind>(3).fill("abbeyPlain"),...Array<Kind>(4).fill("cityRoadCurve"),...Array<Kind>(4).fill("cityRoadBypass"),...Array<Kind>(4).fill("cityRoadGate"),...(s.expansion?EXPANSION_DECK:[])],ctx.rng);
      draw(s,ctx.rng);return;
    }
    if(s.phase==="lobby"||s.done||!s.order.length)return;
    if(s.phase==="dragon"){
      if(a.playerId===dragonPlayer(s)&&a.type==="dragon-move")moveDragon(ctx,a.payload,finishTurn);
      return;
    }
    if(s.order[s.turn%s.order.length]!==a.playerId)return;
    const commitTile=(x:number,y:number,rot:number):boolean=>{
      if(!s.current||!legal(s,x,y,s.current,rot))return false;
      s.board[key(x,y)]={kind:s.current,rot,meeples:[]};s.pending={x,y,kind:s.current,rot};s.phase="claim";s.portalPage=null;
      if(s.expansion){
        const symbol=special(s.current)?.symbol;
        if(symbol==="volcano"){
          const first=s.dragon===null;s.dragon=key(x,y);
          if(first&&s.deferredDragons.length){s.deck=shuffle([...s.deck,...s.deferredDragons],ctx.rng);s.deferredDragons=[];}
          s.event=tr(s, `Вулкан: дракон появился на ${coordinate(key(x,y))}`, `Volcano: the dragon appeared at ${coordinate(key(x,y))}`);
        }
        if(symbol==="princess"&&princessTargets(s,component).length)s.phase="princess";
      }
      return true;
    };
    if(s.phase==="place"&&s.current){
      if(a.type==="select-cell"){
        const m=String(a.payload??"").match(/^(-?\d+),(-?\d+)$/);if(!m)return;
        const x=+m[1],y=+m[2],legalRots=[0,1,2,3].filter(r=>legal(s,x,y,s.current!,r));
        if(!legalRots.length)return;
        const curRot=s.previewRot??0,rot=legalRots.includes(curRot)?curRot:legalRots[0];
        s.previewRot=rot;s.draft={x,y,rot,step:"place",claim:null};return;
      }
      if(a.type==="rotate"||a.type==="rotate-right"||a.type==="rotate-left"){
        const delta=a.type==="rotate-left"?-1:1;
        if(s.draft&&s.draft.step==="place"){
          const legalRots=[0,1,2,3].filter(r=>legal(s,s.draft!.x,s.draft!.y,s.current!,r));
          if(!legalRots.length)return;
          const idx=legalRots.indexOf(s.draft.rot),nextRot=legalRots[(idx+delta+legalRots.length)%legalRots.length];
          s.draft.rot=nextRot;s.previewRot=nextRot;
        }else if(!s.draft){
          s.previewRot=((s.previewRot??0)+delta+4)%4;
        }
        return;
      }
      if(a.type==="to-claim"&&s.draft){
        if(!legal(s,s.draft.x,s.draft.y,s.current,s.draft.rot))return;
        s.draft.step="claim";return;
      }
      if(a.type==="select-claim"&&s.draft&&s.draft.step==="claim"){
        if(a.payload==="skip"){s.draft.claim="skip";return;}
        const[feature,index]=String(a.payload??"").split(":");
        const choice=featureClaimsForDraft(s,s.draft.x,s.draft.y,s.current,s.draft.rot).find(c=>c.feature===feature&&c.segment===Number(index));
        if(!choice||countMeeples(s,a.playerId)>=7)return;
        s.draft.claim={feature:choice.feature,segment:choice.segment};return;
      }
      if(a.type==="reset-turn"){s.draft=null;return;}
      if(a.type==="confirm-turn"&&s.draft){
        const{x,y,rot,claim}=s.draft;s.draft=null;
        if(!commitTile(x,y,rot))return;
        if((s.phase as State["phase"])==="claim"&&s.pending){
          if(claim&&claim!=="skip"&&countMeeples(s,a.playerId)<7){
            const valid=featureClaims(s,x,y).find(c=>c.feature===claim.feature&&c.segment===claim.segment);
            if(valid)tileAt(s,x,y)!.meeples.push({player:a.playerId,feature:valid.feature,segment:valid.segment});
          }
          afterMeeple(ctx,finishTurn);
        }
        return;
      }
    }
    if(a.type==="page"&&s.phase==="place"){
      const page=Number(a.payload);if(Number.isInteger(page)&&page>=0&&page<Math.ceil(options(s).length/5))s.page=page;return;
    }
    if(a.type==="place"&&s.phase==="place"&&s.current){
      const m=String(a.payload??"").match(/^(-?\d+),(-?\d+),(\d+)$/);if(!m)return;
      s.draft=null;commitTile(+m[1],+m[2],+m[3]);return;
    }
    if(s.phase==="princess"){
      if(a.type==="princess-keep"){s.phase="claim";return;}
      if(a.type==="princess-remove"){
        const target=princessTargets(s,component).find(t=>t.payload===a.payload);if(!target)return;
        detachFairy(s,target.tile,target.meeple);
        s.board[target.tile].meeples=s.board[target.tile].meeples.filter(m=>m!==target.meeple);
        s.event=tr(s, `Принцесса: рыцарь ${s.names[target.meeple.player]} вернулся с ${coordinate(target.tile)}`, `Princess: ${s.names[target.meeple.player]}’s knight returned from ${coordinate(target.tile)}`);
        finishTurn(ctx,s);
      }
      return;
    }
    if(s.phase==="claim"&&s.pending){
      if(a.type==="portal-page"&&special(s.pending.kind)?.symbol==="portal"){
        if(a.payload===null||a.payload==="close")s.portalPage=null;
        else {const page=Number(a.payload),targets=portalTargets(s,featureClaims);if(Number.isInteger(page)&&page>=0&&page<Math.ceil(targets.length/6))s.portalPage=page;}
        return;
      }
      if(a.type==="fairy"){
        if(moveFairy(s,a.playerId,a.payload))afterMeeple(ctx,finishTurn);return;
      }
      if(a.type==="portal"&&countMeeples(s,a.playerId)<7){
        const target=portalTargets(s,featureClaims).find(t=>t.payload===a.payload);if(!target)return;
        s.board[target.tile].meeples.push({player:a.playerId,feature:target.feature,segment:target.segment});
        s.event=tr(s, `Портал: ${s.names[a.playerId]} → ${coordinate(target.tile)}`, `Portal: ${s.names[a.playerId]} → ${coordinate(target.tile)}`);
        afterMeeple(ctx,finishTurn);return;
      }
      if(a.type==="claim"){
        const[feature,index]=String(a.payload??"").split(":"),x=s.pending.x,y=s.pending.y;
        const choice=featureClaims(s,x,y).find(c=>c.feature===feature&&c.segment===Number(index));
        if(!choice||countMeeples(s,a.playerId)>=7)return;
        tileAt(s,x,y)!.meeples.push({player:a.playerId,feature:choice.feature,segment:choice.segment});
        afterMeeple(ctx,finishTurn);return;
      }
      if(a.type==="skip"){afterMeeple(ctx,finishTurn);return;}
    }
    if(a.type==="discard"&&s.phase==="place"&&s.current&&options(s).length===0){draw(s,ctx.rng);if(s.done)finalize(s);}
  },
  render(ctx):RenderResult{
    const s=ctx.state,active=s.order.length?s.order[s.turn%s.order.length]:"";
    const opts=s.phase==="place"&&!s.done?options(s):[],shown=opts.slice(s.page*5,s.page*5+5);
    if(s.phase==="lobby"){
      const joined=s.order.map((id,index)=>text(`${index+1}. ${playerName(s,id)}`,{size:"l",color:COLORS[index%COLORS.length]}));
      const lobby=column([text(tr(s, "Дороги и цитадели", "Roads & Citadels"),{size:"xl",weight:"bold"}),text(tr(s, "Лобби · дороги и города", "Lobby · Roads and Cities"),{size:"l",color:"#AAB6C8"}),text(tr(s, `Игроки: ${s.order.length}/5 · минимум ${game.minPlayers}`, `Players: ${s.order.length}/5 · minimum ${game.minPlayers}`),{size:"m"}),...joined,
        ...languageSelector(s,s.order.length>0),...expansionLobby(s,s.order.length>0),
        ...(s.order.length<game.minPlayers?[text(tr(s, "Подключитесь по QR-коду, чтобы присоединиться", "Scan the QR code to join"),{size:"m",color:"#AAB6C8"})]:[]),button(tr(s, "Начать игру", "Start game"),"start",{disabled:s.order.length<game.minPlayers})],{gap:14,align:"center"});
      const players:Record<string,SceneNode>={};
      for(const p of ctx.players)players[p.id]=column([text(tr(s, "Дороги и цитадели", "Roads & Citadels"),{size:"xl",weight:"bold"}),text(tr(s, `Лобби · игроков ${s.order.length}/${game.maxPlayers}`, `Lobby · players ${s.order.length}/${game.maxPlayers}`),{size:"l"}),...joined,...languageSelector(s,p.id===s.order[0]),...expansionLobby(s,p.id===s.order[0]),p.id===s.order[0]?button(tr(s, "Начать игру", "Start game"),"start",{disabled:s.order.length<game.minPlayers}):text(tr(s, "Ожидайте начала игры на большом экране", "Waiting for the host to start"),{size:"m",color:"#AAB6C8"})],{gap:14});
      for(const id of Object.keys(players))players[id]=languageScene(s,players[id]);
      return{lobby:true,public:languageScene(s,lobby),players};
    }
    const targets=s.phase==="claim"&&countMeeples(s,active)<7?portalTargets(s,featureClaims):[];
    const draft=s.draft,activeRot=draft?draft.rot:(s.previewRot??0);
    const placeControls=(():SceneNode[]=>{
      if(!s.current||s.phase!=="place")return[];
      if(opts.length===0)return[tileImage(s.current,72,72,0),text(tr(s, `Тайл: ${tileLabel(s,s.current)}`, `Tile: ${tileLabel(s,s.current)}`),{weight:"bold"}),button(tr(s, "Сбросить тайл", "Discard tile"),"discard")];
      if(!draft||draft.step==="place"){
        const nodes:SceneNode[]=[
          row([image("rotateLeft",{width:52,height:52,action:"rotate-left"}),tileImage(s.current,68,68,activeRot*90),image("rotateRight",{width:52,height:52,action:"rotate-right"})],{gap:16,align:"center"}),
          text(`${tileLabel(s,s.current)} · ${activeRot*90}°`,{size:"s",weight:"bold",color:"#CBD5E1"}),
        ];
        if(draft){
          const optInfo=opts.find(o=>o.x===draft.x&&o.y===draft.y&&o.rot===draft.rot);
          const hint=optInfo?tr(s, ` · сейчас ${optInfo.now} · потенциал ${optInfo.future}`, ` · now ${optInfo.now} · potential ${optInfo.future}`):"";
          const draftCoord=coordinate(key(draft.x,draft.y));
          nodes.push(text(tr(s, `Выбрано: ${draftCoord} · ${draft.rot*90}°${hint}`, `Selected: ${draftCoord} · ${draft.rot*90}°${hint}`),{size:"m",weight:"bold",color:"#FACC15"}));
          const isPrincessTile=s.expansion&&special(s.current)?.symbol==="princess"&&princessTargets(s,component).length>0;
          const claims=!isPrincessTile&&countMeeples(s,active)<7?featureClaimsForDraft(s,draft.x,draft.y,s.current,draft.rot):[];
          if(claims.length>0){
            nodes.push(button(tr(s, "Далее: поставить мипла →", "Next: place meeple →"),"to-claim"));
            nodes.push(row([button(tr(s, "↩ Сбросить", "↩ Reset"),"reset-turn",{variant:"ghost"}),button(tr(s, "✅ Подтвердить (без мипла)", "✅ Confirm (no meeple)"),"confirm-turn",{variant:"ghost"})],{gap:8,align:"stretch"}));
          }else{
            nodes.push(row([button(tr(s, "↩ Сбросить", "↩ Reset"),"reset-turn",{variant:"ghost"}),button(tr(s, "✅ Подтвердить ход", "✅ Confirm turn"),"confirm-turn")],{gap:8,align:"stretch"}));
          }
        }else{
          nodes.push(text(tr(s, "Нажмите на зелёную клетку на карте (жёлтая — повернёт тайл)", "Tap a green cell on the map (amber auto-rotates)"),{size:"s",color:"#7DD3FC"}));
        }
        return nodes;
      }
      const claims=countMeeples(s,active)<7?featureClaimsForDraft(s,draft.x,draft.y,s.current,draft.rot):[];
      return[
        text(tr(s, `Куда поставить мипла на ${coordinate(key(draft.x,draft.y))}?`, `Where to place meeple at ${coordinate(key(draft.x,draft.y))}?`),{size:"m",weight:"bold",color:"#FACC15"}),
        ...claims.map(c=>{
          const selected=draft.claim&&draft.claim!=="skip"&&draft.claim.feature===c.feature&&draft.claim.segment===c.segment;
          return button(tr(s, `Занять ${c.label}`, `Claim ${c.label}`),"select-claim",{payload:`${c.feature}:${c.segment}`,variant:selected?"primary":"ghost"});
        }),
        button(tr(s, "Не ставить мипла", "No meeple"),"select-claim",{payload:"skip",variant:draft.claim==="skip"||draft.claim===null?"primary":"ghost"}),
        row([button(tr(s, "↩ В начало хода", "↩ Start of turn"),"reset-turn",{variant:"ghost"}),button(tr(s, "✅ Подтвердить", "✅ Confirm"),"confirm-turn")],{gap:8,align:"stretch"}),
      ];
    })();
    const phone=s.phase==="princess"?column([
      renderPhoneBoard(s,active,opts),
      text(tr(s, "Принцесса", "Princess"),{size:"l",weight:"bold"}),text(tr(s, "Можно вернуть одного рыцаря из этого города. Тогда мипла и фею в этот ход ставить нельзя.", "You may return one knight from this city. If you do, you cannot place a meeple or move the fairy this turn."),{size:"s"}),
      ...princessTargets(s,component).map(t=>button(tr(s, `Вернуть: ${playerName(s,t.meeple.player)} · ${coordinate(t.tile)}`, `Return: ${playerName(s,t.meeple.player)} · ${coordinate(t.tile)}`),"princess-remove",{payload:t.payload})),
      button(tr(s, "Оставить рыцарей · поставить мипла или фею", "Keep knights · place a meeple or move the fairy"),"princess-keep"),
    ],{gap:10}):column([
      text(s.done?tr(s, "Игра завершена", "Game over"):s.phase==="claim"?tr(s, "Можно поставить мипла или пропустить", "Place a meeple or skip"):active===ctx.players.find(p=>p.id===active)?.id?tr(s, "Твой ход", "Your turn"):tr(s, "Ход соперника", "Opponent’s turn"),{size:"l",weight:"bold"}),
      text(tr(s, `Осталось тайлов: ${s.deck.length+s.deferredDragons.length+(s.phase==="place"&&s.current?1:0)} · очки: ${s.scores[active]??0} · миплов: ${Math.max(0,7-countMeeples(s,active))}/7`, `Tiles left: ${s.deck.length+s.deferredDragons.length+(s.phase==="place"&&s.current?1:0)} · points: ${s.scores[active]??0} · meeples: ${Math.max(0,7-countMeeples(s,active))}/7`),{color:"#AAB6C8"}),
      ...(!s.done?[renderPhoneBoard(s,active,opts)]:[]),
      ...(s.expansion&&s.event?[text(s.event,{size:"s",color:"#D8B4FE"})]:[]),
      ...(s.pending&&s.phase==="claim"&&special(s.pending.kind)?[text(`${symbolName(s,special(s.pending.kind)!.symbol)} · ${coordinate(key(s.pending.x,s.pending.y))}`,{weight:"bold"})]:[]),
      ...placeControls,
      ...(s.current&&s.phase==="place"&&special(s.current)?.symbol==="dragon"?[text(tr(s, "Подсказка оценивает объекты до движения дракона.", "Estimates show features before the dragon moves."),{size:"s",color:"#AAB6C8"})]:[]),
      ...(s.phase==="claim"&&s.pending&&s.portalPage===null&&countMeeples(s,active)<7?featureClaims(s,s.pending.x,s.pending.y).map(c=>button(tr(s, `Занять ${c.label}`, `Claim ${c.label}`),"claim",{payload:`${c.feature}:${c.segment}`})):[]),
      ...portalButtons(s,targets),...fairyButtons(s,active),
      ...(s.phase==="claim"?[button(tr(s, "Не ставить мипла", "Skip meeple placement"),"skip")]:[]),
      ...s.order.map(id=>text(tr(s, `${playerName(s,id)} — ${s.scores[id]??0} очков · ${Math.max(0,7-countMeeples(s,id))} миплов`, `${playerName(s,id)} — ${s.scores[id]??0} points · ${Math.max(0,7-countMeeples(s,id))} meeples`),{weight:id===active?"bold":"normal"})),
      text(tr(s, "Дорога: 1/тайл · город: 2/тайл + гербы · монастырь: до 9 · поле: 3 за завершённый город в конце игры", "Road: 1/tile · city: 2/tile + shields · monastery: up to 9 · field: 3 per completed city at game end"),{size:"s",color:"#AAB6C8"})
    ],{gap:10});
    const{minX,maxX,minY,maxY,cellSize}=boardBounds(s);
    const boardNodes:SceneNode[]=[];
    for(let y=minY;y<=maxY;y++){
      const cells:SceneNode[]=[];
      for(let x=minX;x<=maxX;x++){
        const tile=tileAt(s,x,y),k=key(x,y),art=tile?tileImage(tile.kind,cellSize,cellSize,tile.rot*90):image("empty",{width:cellSize,height:cellSize,borderColor:"#000000",borderWidth:1});
        const layers:SceneNode[]=[art];
        if(tile)for(const m of tile.meeples){const color=COLORS[s.order.indexOf(m.player)%COLORS.length]??"#A3A3A3";layers.push(meeple(color,{role:meepleRole(m.feature),...meepleOffset(tile,m)}));}
        if(s.dragon===k)layers.push(expansionMarker("dragonPiece",cellSize,cellSize)!);
        if(s.fairy?.tile===k)layers.push(text("🧚",{size:"m"}));
        cells.push(layers.length===1?art:stack(layers));
      }
      boardNodes.push(row(cells,{gap:0,align:"center"}));
    }
    if(s.done){
      const results=finalResults(s),players:Record<string,SceneNode>={};
      for(const p of ctx.players)players[p.id]=languageScene(s,results);
      return{lobby:false,public:column([text(tr(s, "Дороги и цитадели · итоги партии", "Roads & Citadels · final results"),{size:"l",weight:"bold"}),row([column(boardNodes,{gap:0,align:"center"}),results],{gap:24,align:"center"})],{gap:8,align:"center"}),players};
    }
    const mover=s.phase==="dragon"?dragonPlayer(s):active;
    const scoreboard=row(s.order.map((id,index)=>column([text(playerName(s,id),{size:"m",weight:id===mover?"bold":"normal",color:COLORS[index%COLORS.length]}),text(tr(s, `${s.scores[id]??0} очков · ${Math.max(0,7-countMeeples(s,id))}/7 миплов`, `${s.scores[id]??0} points · ${Math.max(0,7-countMeeples(s,id))}/7 meeples`),{size:"s"})],{gap:1,align:"center"})),{gap:20,align:"center"});
    const status=s.phase==="dragon"?tr(s, `Дракон: ${playerName(s,mover)} · шагов ${s.dragonRun?.remaining}`, `Dragon: ${playerName(s,mover)} · steps ${s.dragonRun?.remaining}`):tr(s, `Ход ${playerName(s,active)} · осталось ${s.deck.length+s.deferredDragons.length}`, `${playerName(s,active)}’s turn · ${s.deck.length+s.deferredDragons.length} tiles left`);
    const tv=column([row([text(tr(s, "Дороги и цитадели", "Roads & Citadels"),{size:"l",weight:"bold"}),text(status,{size:"m"})],{gap:16,align:"center"}),scoreboard,
      ...(s.expansion?[row([text(tr(s, "🌋 вулкан ·", "🌋 volcano ·"),{size:"s",color:"#D8B4FE"}),expansionMarker("dragonPiece",18,18)!,text(tr(s, "дракон · ♛ принцесса · ✦ портал · 🧚 фея", "dragon · ♛ princess · ✦ portal · 🧚 fairy"),{size:"s",color:"#D8B4FE"})],{gap:2,align:"center"})]:[]),
      column(boardNodes,{gap:0,align:"center"})],{gap:2,align:"center"});
    const players:Record<string,SceneNode>={};
    for(const p of ctx.players)players[p.id]=p.id===mover?(s.phase==="dragon"?dragonPhone(s):phone):column([text(s.phase==="dragon"?tr(s, `Дракона ведёт ${playerName(s,mover)}`, `${playerName(s,mover)} is moving the dragon`):tr(s, `Ход ${playerName(s,active)}`, `${playerName(s,active)}’s turn`),{size:"l"}),text(tr(s, `Твой счёт: ${s.scores[p.id]??0}`, `Your score: ${s.scores[p.id]??0}`)),...(s.event?[text(s.event,{size:"s"})]:[])]);
    for(const id of Object.keys(players))players[id]=languageScene(s,players[id]);
    return{lobby:false,public:languageScene(s,tv),players};
  }
};
function finishTurn(ctx:Ctx<State>,s:State):void {scoreCompleted(s);s.turn++;s.phase="place";s.pending=null;draw(s,ctx.rng);if(s.done)finalize(s);else startTurnBonus(s);}
function tileLabel(s:State,k:Kind){const symbol=special(k)?.symbol;if(symbol)return symbolName(s,symbol);return({start:tr(s, "стартовая плитка", "starting tile"),abbey:tr(s, "монастырь с дорогой", "monastery with road"),abbeyPlain:tr(s, "монастырь без дороги", "monastery without road"),city:tr(s, "городская оконечность", "city cap"),cityCorner:tr(s, "угловой город", "city corner"),cityStraight:tr(s, "прямой город", "straight city"),cityThree:tr(s, "город с тремя сторонами", "three-sided city"),cityFour:tr(s, "закрытый город", "enclosed city"),field:tr(s, "поле", "field"),bend:tr(s, "поворот дороги", "road bend"),straight:tr(s, "прямая дорога", "straight road"),roadT:tr(s, "Т-образный перекрёсток", "T-junction"),roadCross:tr(s, "перекрёсток", "crossroads"),cityRoadCurve:tr(s, "город и поворот дороги", "city and road bend"),cityRoadBypass:tr(s, "город и дорога мимо него", "city and bypass road"),cityRoadGate:tr(s, "город и дорога к воротам", "city and road to the gate")} as Partial<Record<Kind,string>>)[k]??k;}
