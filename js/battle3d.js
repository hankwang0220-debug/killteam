// Live tabletop view. Picking is translated into the existing board's inch coordinates;
// all actions and legality checks remain in the game engine and main.js.
import { boardOf, deployZones, team, tpl, radius, opName, deployOk, canPlace, equipmentPlacement, equipmentItemName, isInjured } from './game.js';
import { accessPointsOf } from './tombworld-access.js';
import { createModelKit } from './models3d.js';
import { createTerrainKit } from './terrain3d.js';
import { handleRotation, rectCorners } from './geometry.js';
import { L, getLang } from './i18n.js';
import { TEAM_MAP } from './data/teams.js';
import { climbHeight } from './path.js';
import { sightReport, onBoard } from './fpv.js';

/** Height of a model's base (inches): the model kit builds it below y = 0, so models stand this high to show it — cover is judged from the base. */
const BASE_H = .12;
/** 2D board parts left off the 3D floor (the 3D terrain shows them): footprints, 重／輕／網 badges, the 1" cover ranges, door labels, pads. */
/** Live hints, drawn on their own glowing layer above the bases: move range, route, ghost base, start point, sprint cone, attack line, placement warnings, measuring. */
const HINTS = '.ring,.path,.ghost,.pathlen,.move-anchor,.los,.losfan,.placement-block,.placement-edge,.placement-base,.placement-cross,.placement-label,#measure,[class^="sprint"]';
const FLOOR_DROP = 'rect.heavy,rect.light,rect.wire,.tlabel,.cover-ranges,.tw-access,.tw-pad';

/** First-person verdicts: mark (readable without colour), colour and wording. */
const SIGHT={shoot:['◎','#4fd16a','可以射擊','Can shoot'],valid:['○','#ffd24a','有效目標（目前不能射擊）','Valid target (cannot shoot now)'],seen:['◉','#ff9a4a','看得見，但不能射擊','Visible, cannot be shot'],hidden:['✕','#93a0b4','看不見','Not visible']};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

let live=null, load=null, generation=0;
let remembered=null;
export function worldToBoard(g,p) {
  const b=boardOf(g),q={x:p.x+b.w/2,y:p.z+b.h/2};
  return Number.isFinite(q.x)&&Number.isFinite(q.y)&&q.x>=0&&q.y>=0&&q.x<=b.w&&q.y<=b.h?q:null;
}
export function battleModelSpec(g,o) {
  if(o.dead || o.reserve || o.placed===false || !Number.isFinite(o.x) || !Number.isFinite(o.y) || o.x<0 || o.y<0)return null;
  const b=boardOf(g);
  return {uid:o.uid,key:`${o.team}|${o.tplId}|${o.loadout||''}`,team:TEAM_MAP[o.team] || team(g,o.side),template:tpl(o),loadout:o.loadout,
    x:o.x-b.w/2,z:o.y-b.h/2,rotation:Math.PI/2-(o.facing ?? (o.side===0?0:Math.PI))}; // (models are built facing +Z)
}
export function battleBoardData(g) {
  return {board:boardOf(g),terrain:g.terrain,objectives:g.objectives,deploy:deployZones(g),pads:g.pads||[],access:accessPointsOf(g),
    markers:(g.markers||[]).filter(m=>!m.carriedBy && ['ammo','mine','comms','ladder'].includes(m.kind)),tombWorld:!!g.map?.startsWith('tombworld-'),phase:g.phase};
}
export function battle3dMarkup(svg) {
  return `<div class="battle3d-stage"><div class="battle3d-source" aria-hidden="true">${svg}</div>
    <div class="battle3d-host"></div><p class="battle3d-status" role="status">${L('載入 3D 對戰…','Loading the 3D battlefield…')}</p>
    <div class="battle3d-tools" aria-label="${L('地圖顯示','Map display')}"><button data-act="3dreset">${L('全圖','Whole map')}</button><button data-act="3dtop">${L('俯視','Top view')}</button><button data-act="3doblique">${L('斜視','Oblique')}</button><button data-act="3dfocus">${L('聚焦棋子','Focus unit')}</button><button data-act="3dfp" aria-pressed="false">${L('棋子視角','Model view')}</button><button data-act="3dcover" aria-pressed="false">${L('淡化地形','Fade terrain')}</button><button data-act="3dlabels" aria-pressed="false">${L('完整資訊','Full details')}</button><button data-act="3dterrain" aria-pressed="false">${L('地形標示','Terrain labels')}</button></div>
    <div class="battle3d-context" role="status" hidden></div>
    <div class="battle3d-fp" hidden><div class="fp-tags"></div><div class="fp-cross" aria-hidden="true"></div><div class="fp-list" role="group" aria-label="${L('敵方特工','Enemy operatives')}"></div><div class="fp-foot"><div class="fp-verdict" role="status"></div><p class="fp-hint">${L('拖曳或 WASD／方向鍵轉頭 · 滾輪／雙指縮放 · 點敵人對準（選好武器時直接指定目標）· Esc 離開　牆後看不見的敵人不顯示；半透明地形不阻擋視線','Drag or WASD / arrow keys to look · wheel / pinch to zoom · click an enemy to aim (declares the attack once a weapon is chosen) · Esc to leave. Enemies behind walls are not drawn; see-through terrain does not block sight')}</p></div></div>
    <p class="battle3d-hint">${L('點模型選取／點地面操作 · WASD／方向鍵平移 · 拖空白或右鍵旋轉 · 中鍵平移 · 滾輪縮放 · 雙指縮放／平移','Click models / ground to play · WASD / arrow keys to pan · drag empty space or right-drag to orbit · middle-drag to pan · wheel to zoom · two fingers to zoom/pan')}</p></div>`;
}
export async function mountBattle3d(root,g,ui,callbacks) {
  if(!root)return;
  const seq=++generation;
  let THREE;
  try {THREE=await (load ||= import('./vendor/three.module.min.js'));}
  catch {root.querySelector('.battle3d-status').textContent=L('3D 引擎載入失敗，可切回 2D 繼續。','3D could not load. Switch to 2D to continue.');return;}
  if(seq!==generation || !root.isConnected)return;
  try {
    if(!live)live=createView(THREE,g);
    live.attach(root,g,ui,callbacks);
  }catch(e){console.error('3D battlefield',e);unmountBattle3d();root.querySelector('.battle3d-status').textContent=L('無法啟用 3D，請切回 2D 繼續。','3D is unavailable. Switch to 2D to continue.');}
}
export function unmountBattle3d() {generation++;if(live){remembered={...live.pose,target:live.pose.target.clone()};live.stop();live=null;}}

function createView(T,initial) {
  const canvas=document.createElement('canvas');canvas.className='battle3d-canvas';
  canvas.setAttribute('aria-label',L('可操作的 3D 對戰棋盤','Interactive 3D battlefield'));canvas.tabIndex=0;
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false});
  renderer.setPixelRatio(Math.min(1.75,window.devicePixelRatio||1));renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false; // (redrawn only when something moves: see shadowsDirty)
  const scene=new T.Scene();scene.background=new T.Color('#10151d');
  scene.add(new T.HemisphereLight('#dce8ff','#55503c',2));
  const sun=new T.DirectionalLight('#fff1d7',3);sun.position.set(-8,24,16);scene.add(sun);
  sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0003;sun.shadow.normalBias=.035;
  let shadowsDirty=true;
  /** Fit the shadow camera to the board (its bounding circle, plus room for tall terrain). */
  function fitShadows(b){const extent=Math.hypot(b.w,b.h)/2+3;Object.assign(sun.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent,near:.5,far:100});sun.shadow.camera.updateProjectionMatrix();shadowsDirty=true;}
  fitShadows(boardOf(initial));
  const rim=new T.DirectionalLight('#86acff',1.3);rim.position.set(12,9,-12);scene.add(rim);
  const camera=new T.PerspectiveCamera(42,1,.1,250),ray=new T.Raycaster(),floor=new T.Plane(new T.Vector3(0,1,0),0);
  const kit=createModelKit(T),tkit=createTerrainKit(T),templates=new Map(),models=new Map(),materials=new Set();
  const units=new T.Group();scene.add(units);
  const rings=new T.Group();scene.add(rings);
  const preview=new T.Group();scene.add(preview);
  const terrainLabels=new T.Group(),silhouettes=new T.Group();scene.add(terrainLabels,silhouettes);
  const ringGeos=new Map(),ringMats=new Map(),outlines=new Map();
  let labelsDirty=true,labelView='',terrainLabelsKey=null;
  const outlineMaterial=new T.MeshBasicMaterial({color:'#ffe08a',side:T.BackSide,depthTest:true,depthWrite:false,transparent:true,opacity:.8});
  const overlay=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));
  overlay.rotation.x=-Math.PI/2;overlay.position.y=.025;overlay.renderOrder=1;scene.add(overlay);
  // Live hints (move range, route, attack line, measuring…) above the bases, always visible; the floor under them is dimmed.
  overlay.material.color.setScalar(.82);
  const hintLayer=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({transparent:true,depthWrite:false,depthTest:false}));
  hintLayer.rotation.x=-Math.PI/2;hintLayer.position.y=BASE_H+.03;hintLayer.renderOrder=6;hintLayer.visible=false;scene.add(hintLayer);
  let hoverUid=null,terrain=null,terrainKey='',root=null,g=initial,ui={},callbacks={},raf=0,stopped=false,textureSeq=0,refreshTimer=null;
  const pose=remembered?{...remembered,target:remembered.target.clone()}:{theta:0,phi:.7,distance:45,target:new T.Vector3()};
  let faded=false,details=false,showTerrain=false,drag=null,pieceMats=[],hidden=new Set(),lastFade=0;
  const fadeRay=new T.Raycaster();
  // First-person view: {uid, sel, yaw, pitch, fov, goal, focus, report}. The eye stands over the base's centre, where the rules draw sight lines from.
  let fp=null;const FOV=camera.fov;
  const pointers=new Map();
  const keys=new Set(),keyDirections={KeyW:[0,-1],ArrowUp:[0,-1],KeyS:[0,1],ArrowDown:[0,1],KeyA:[-1,0],ArrowLeft:[-1,0],KeyD:[1,0],ArrowRight:[1,0]};
  const keyAliases={w:'KeyW',a:'KeyA',s:'KeyS',d:'KeyD',arrowup:'ArrowUp',arrowdown:'ArrowDown',arrowleft:'ArrowLeft',arrowright:'ArrowRight'};
  const cameraKey=e=>keyDirections[e.code]?e.code:keyAliases[e.key?.toLowerCase()];
  const clearKeys=()=>keys.clear();
  function editing(target){return !!target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"])');}
  function keyDown(e){
    if(fp&&e.key==='Escape'&&!e.defaultPrevented&&root?.isConnected&&!editing(e.target)&&!document.querySelector('#modal-root .modal, [role="dialog"], dialog[open]')){leaveFp();return;}
    const code=cameraKey(e);if(!code)return;
    if(!root?.isConnected || e.defaultPrevented || e.isComposing || e.ctrlKey || e.altKey || e.metaKey || editing(e.target) || document.querySelector('#modal-root .modal, [role="dialog"], dialog[open]')){clearKeys();return;}
    e.preventDefault();const first=!keys.has(code);keys.add(code);if(first)keyboardPan(1/60);
  }
  function keyUp(e){keys.delete(cameraKey(e));}
  function focusChanged(e){if(editing(e.target))clearKeys();}
  document.addEventListener('keydown',keyDown);
  document.addEventListener('keyup',keyUp);
  document.addEventListener('focusin',focusChanged);
  document.addEventListener('visibilitychange',clearKeys);
  window.addEventListener('blur',clearKeys);
  let previousFrame=0;
  function keyboardPan(dt){
    if(!keys.size || !root?.isConnected)return;
    if(editing(document.activeElement) || document.querySelector('#modal-root .modal, [role="dialog"], dialog[open]')){clearKeys();return;}
    // Follow the camera's horizontal orientation; diagonal movement keeps the same speed.
    const x=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
    const z=Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp'));
    const length=Math.hypot(x,z);if(!length)return;
    if(fp){look(-x*dt*fp.fov*.025,-z*dt*fp.fov*.015);return;}
    const step=pose.distance*.35*dt/length;
    pose.target.x+=(x*Math.cos(pose.theta)+z*Math.sin(pose.theta))*step;
    pose.target.z+=(-x*Math.sin(pose.theta)+z*Math.cos(pose.theta))*step;
  }
  const collect=o=>o.traverse(n=>{for(const m of (Array.isArray(n.material)?n.material:[n.material]))if(m)materials.add(m);});
  function disposeGeometry(o){o?.traverse(n=>n.geometry?.dispose());}
  function disposeLabel(o){for(const n of [...o.children])if(n.userData.battleLabel){n.material.map?.dispose();n.material.dispose();o.remove(n);}}
  // A label over the model: compact (number and marks) unless it's selected, active or under the pointer; a team-coloured edge.
  // hp = {w, max, inj}: a health pill after the text, like the 2D board's health tag.
  function label(o,text,color='#8aa',full=true,hp=null) {
    const key=`${text}|${color}|${full}|${hp?`${hp.w}/${hp.max}${hp.inj}`:''}`;if(o.userData.labelText===key)return;disposeLabel(o);o.userData.labelText=key;
    const c=document.createElement('canvas'),ctx=c.getContext('2d');ctx.font='600 25px system-ui';
    const tw=Math.ceil(ctx.measureText(text).width),pillW=hp?118:0;
    c.width=tw+30+(hp?pillW+10:0);c.height=44;ctx.font='600 25px system-ui';
    ctx.fillStyle='rgba(10,14,20,.9)';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle=color;ctx.fillRect(0,0,8,c.height);
    ctx.fillStyle='#f0f5ff';ctx.textBaseline='middle';ctx.fillText(text,18,22);
    if(hp){const x=tw+28,y=7,h=30,pct=Math.max(0,Math.min(1,hp.w/hp.max)),pill=()=>{ctx.beginPath();ctx.roundRect(x,y,pillW,h,h/2);};
      pill();ctx.fillStyle='#1a1226';ctx.fill();
      ctx.save();pill();ctx.clip();ctx.fillStyle=hp.inj?'#ff4d4d':'#4fd16a';ctx.fillRect(x,y,pillW*pct,h);ctx.restore();
      pill();ctx.lineWidth=3;ctx.strokeStyle='#0e0a1a';ctx.stroke();
      const t=`${hp.w}/${hp.max}`;ctx.font='900 22px system-ui';ctx.textAlign='center';ctx.lineWidth=5;ctx.lineJoin='round';
      ctx.strokeText(t,x+pillW/2,y+h/2+1);ctx.fillStyle='#fff';ctx.fillText(t,x+pillW/2,y+h/2+1);ctx.textAlign='start';}
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
    const s=new T.Sprite(new T.SpriteMaterial({map:tex,depthTest:false,transparent:true}));
    const box=new T.Box3().setFromObject(o);s.position.y=Math.max(1.8,box.max.y-o.position.y+.35);
    const h=full?.55:.4;s.scale.set(c.width/c.height*h,h,1);s.renderOrder=20;s.userData={battleLabel:true,ratio:c.width/c.height,pixels:full?22:16};o.add(s);labelsDirty=true;
  }
  // Rings share one geometry per radius and one material per colour (they're rebuilt whenever the selection or hover changes).
  function ring(x,y,r,color,opacity=.9){
    const gk=r.toFixed(3),mk=`${color}|${opacity}`;
    if(!ringGeos.has(gk))ringGeos.set(gk,new T.RingGeometry(r,r+.10,40));
    if(!ringMats.has(mk))ringMats.set(mk,new T.MeshBasicMaterial({color,transparent:true,opacity,side:T.DoubleSide,depthTest:false}));
    const m=new T.Mesh(ringGeos.get(gk),ringMats.get(mk));
    m.rotation.x=-Math.PI/2;m.position.set(x-boardOf(g).w/2,BASE_H+.02,y-boardOf(g).h/2);m.renderOrder=5;rings.add(m);
  }
  function clearDynamic(group){group.traverse(o=>{o.geometry?.dispose();if(o.material){const ms=Array.isArray(o.material)?o.material:[o.material];ms.forEach(m=>m.dispose());}});group.clear();}
  function syncModels() {
    const keep=new Set();
    for(const op of g.ops){const spec=battleModelSpec(g,op);if(!spec)continue;keep.add(op.uid);
      let o=models.get(op.uid);
      if(!o || o.userData.modelKey!==spec.key){
        if(o){disposeLabel(o);units.remove(o);}
        if(!templates.has(spec.key)) {const model=kit.buildOperative(spec.team,spec.template,spec.loadout);templates.set(spec.key,model);collect(model);}
        o=templates.get(spec.key).clone(true);o.userData={uid:op.uid,modelKey:spec.key,eye:templates.get(spec.key).userData.eye};o.traverse(n=>{if(n.isMesh){n.castShadow=true;n.receiveShadow=true;}});units.add(o);models.set(op.uid,o);
      }
      o.position.set(spec.x,BASE_H,spec.z);o.rotation.y=spec.rotation; // (raised so its base shows: cover is judged from the base)
      const full=details||ui.sel===op.uid||ui.peek===op.uid||hoverUid===op.uid||g.active===op.uid,marks=`${op.order==='conceal'?'◈':'◆'}${op.ready?'●':'○'}`;
      label(o,full?`${op.num} ${tpl(op).name[getLang()]||opName(op,getLang())}  ${marks}`:`${op.num} ${marks}`,spec.team.color,full,{w:op.wounds,max:op.maxW,inj:isInjured(op)});
    }
    for(const [uid,o]of models)if(!keep.has(uid)){disposeLabel(o);units.remove(o);models.delete(uid);}
    rings.clear(); // (shared geometry and materials: disposed in stop)
    shadowsDirty=labelsDirty=true; // (models may have moved)
    for(const op of g.ops){if(!keep.has(op.uid))continue;const selected=(ui.sel===op.uid||ui.peek===op.uid),highlight=ui.highlight?.get(op.uid);
      const seen=fp&&fp.report.find(r=>r.uid===op.uid);
      if(fp){if(seen&&seen.status!=='hidden')ring(op.x,op.y,radius(op)+.025,SIGHT[seen.status][1]);continue;}
      ring(op.x,op.y,radius(op)+.025,team(g,op.side).color,.4);
      if(selected||highlight)ring(op.x,op.y,radius(op)+.10,selected?'#ffe08a':highlight.includes('target')?'#ff6c6c':'#f0ad55');
    }
    // Outlines: one shell per model, built once and moved with it.
    silhouettes.clear();
    for(const [uid,c]of outlines)if(!models.has(uid)||models.get(uid).userData.modelKey!==c.key)outlines.delete(uid);
    for(const uid of new Set([ui.sel,ui.peek,hoverUid,g.active])){const model=models.get(uid);if(!model)continue;
      let c=outlines.get(uid);
      if(!c){const shell=new T.Group(),inverse=new T.Matrix4();model.updateMatrixWorld(true);inverse.copy(model.matrixWorld).invert();
        model.traverse(n=>{if(!n.isMesh)return;const mesh=new T.Mesh(n.geometry,outlineMaterial);mesh.applyMatrix4(inverse.clone().multiply(n.matrixWorld));mesh.scale.multiplyScalar(1.035);mesh.renderOrder=3;shell.add(mesh);});
        c={key:model.userData.modelKey,shell};outlines.set(uid,c);}
      c.shell.position.copy(model.position);c.shell.rotation.copy(model.rotation);silhouettes.add(c.shell);}
    showFpModels();syncContext();
  }
  function syncTerrain() {
    const key=JSON.stringify(battleBoardData(g));if(key===terrainKey)return;terrainKey=key;
    if(terrain){scene.remove(terrain);disposeGeometry(terrain);}
    terrain=tkit.buildBoard(battleBoardData(g));collect(terrain);scene.add(terrain);
    // Tall parts get their own materials, so a single piece can be faded when it hides a model (see autoFade).
    for(const m of pieceMats)m.dispose();pieceMats=[];hidden=new Set();
    terrain.traverse(o=>{if(o.isMesh && o.position.y>.12){o.material=Array.isArray(o.material)?o.material.map(m=>m.clone()):o.material.clone();pieceMats.push(...[o.material].flat());o.userData.fadeable=true;}});
    fadeTerrain();
    const b=boardOf(g);overlay.scale.set(b.w,b.h,1);hintLayer.scale.set(b.w,b.h,1);
    fitShadows(b);
    if(showTerrain)buildTerrainLabels();
  }
  /** Terrain labels: built when they're switched on (and again when the terrain changes while they're on). */
  function buildTerrainLabels(){
    if(terrainLabelsKey===terrainKey)return;terrainLabelsKey=terrainKey;
    const b=boardOf(g);
    for(const o of terrainLabels.children)disposeLabel(o);terrainLabels.clear();
    for(const t of g.terrain){const anchor=new T.Group();anchor.position.set(t.x+t.w/2-b.w/2,t.kind==='wire'?.6:climbHeight(t),t.y+t.h/2-b.h/2);terrainLabels.add(anchor); // (the same height the engine climbs)
      const kind=t.kind==='heavy'?L('重型地形','Heavy terrain'):t.kind==='wire'?L('鐵絲網','Razor wire'):L('輕型掩體','Light cover');
      label(anchor,`${kind}${t.kind!=='wire'?` · ${climbHeight(t)}″${!t.twWall?L(' 可攀越',' climbable'):''}`:''}`,t.kind==='heavy'?'#d9aa76':'#87c9c1',false);anchor.children[0].position.y=.35;}
    for(const m of g.markers||[]){if(m.kind!=='ladder'||m.carriedBy)continue;const anchor=new T.Group();anchor.position.set(m.x-b.w/2,.1,m.y-b.h/2);terrainLabels.add(anchor);label(anchor,L('梯子 · 攀爬輔助','Ladder · climbing aid'),'#a4c9ff',false);}
    terrainLabels.visible=showTerrain;labelsDirty=true;
  }
  const setFade=(o,on)=>{for(const m of [o.material].flat()){if(m.transparent!==on){m.transparent=on;m.needsUpdate=true;}m.opacity=on?.22:1;m.depthWrite=!on;}if(o.castShadow===on){o.castShadow=!on;shadowsDirty=true;}};
  function fadeTerrain(){terrain?.traverse(o=>{if(o.userData.fadeable){const piece=pieceOf(o);setFade(o,fp?seeThrough(piece.userData.terrain):faded||hidden.has(piece));}});}
  /** Terrain the rules look past (Light terrain, wire, Heavy terrain with openings) is see-through in first person, so the picture matches the verdict. */
  const seeThrough=t=>!!t&&(t.kind!=='heavy'||t.blocksSight===false);
  /** The terrain piece (a direct child of the board) a mesh belongs to. */
  function pieceOf(o){while(o.parent && o.parent!==terrain)o=o.parent;return o;}
  // Terrain between the camera and a model fades on its own (the "Fade terrain" button still fades all of it).
  function autoFade(now){
    if(!terrain || fp || now-lastFade<120)return;lastFade=now;
    const next=new Set(),eye=camera.position,to=new T.Vector3();
    for(const o of models.values()){
      if(![ui.sel,ui.peek,hoverUid,g.active].includes(o.userData.uid))continue;
      for(const height of [.15,.9,1.5]){to.set(o.position.x,o.position.y+height,o.position.z);const d=eye.distanceTo(to);
        fadeRay.set(eye,to.sub(eye).normalize());fadeRay.far=d-.2;
        for(const hit of fadeRay.intersectObject(terrain,true))if(hit.object.userData.fadeable)next.add(pieceOf(hit.object));}
    }
    if(next.size===hidden.size && [...next].every(p=>hidden.has(p)))return;
    hidden=next;fadeTerrain();
  }
  // Rasterise the existing SVG overlays so ranges, paths, objectives and markers stay identical in both views.
  function refreshOverlay() {
    if(stopped||!root?.isConnected)return;
    const source=root.querySelector('#board');if(!source)return;const seq=++textureSeq;
    const clone=source.cloneNode(true),src=[source,...source.querySelectorAll('*')],dst=[clone,...clone.querySelectorAll('*')];
    const props=['fill','fill-opacity','stroke','stroke-width','stroke-opacity','stroke-dasharray','opacity','font-family','font-size','font-weight','text-anchor','paint-order','stroke-linecap','stroke-linejoin'];
    src.forEach((node,i)=>{const style=getComputedStyle(node);for(const k of props){const v=style.getPropertyValue(k);if(v)dst[i].style.setProperty(k,v);}});
    clone.querySelectorAll('.op,.hptag,.equipment-preview,.equipment-rotation-handles').forEach(n=>n.remove());
    // The 3D scene shows the terrain, hatchways and teleport pads itself: the floor keeps only zones, grid, objectives, markers and the live overlays.
    clone.querySelectorAll(FLOOR_DROP).forEach(n=>n.remove());
    clone.querySelectorAll('.mat,rect[fill="url(#grid)"]').forEach(n=>n.remove());
    const b=boardOf(g);clone.setAttribute('viewBox',`0 0 ${b.w} ${b.h}`);clone.setAttribute('width',String(b.w*48));clone.setAttribute('height',String(b.h*48));
    clone.removeAttribute('id');clone.style.width=`${b.w*48}px`;clone.style.height=`${b.h*48}px`;clone.style.maxHeight='none';clone.style.display='block';
    // Two layers: the floor (decorations dimmed, old move trails faint) and the live hints, drawn glowing above the bases.
    const floor=clone.cloneNode(true),hints=clone;
    floor.querySelectorAll(HINTS).forEach(n=>n.remove());
    floor.querySelectorAll('.trailg,.trailghost,.trail').forEach(n=>n.style.setProperty('opacity','.35'));
    floor.querySelectorAll('.grid').forEach(n=>n.style.setProperty('opacity','.2'));
    hints.querySelectorAll('.ring').forEach(n=>{n.style.setProperty('fill','rgba(120,190,220,.045)');n.style.setProperty('stroke','rgba(170,215,240,.65)');});
    const keep=new Set();
    hints.querySelectorAll(HINTS).forEach(n=>{for(let p=n;p&&p!==hints;p=p.parentNode)keep.add(p);n.querySelectorAll('*').forEach(c=>keep.add(c));});
    [...hints.querySelectorAll('*')].forEach(n=>{if(!keep.has(n)&&!n.closest('defs'))n.remove();});
    const any=keep.size>0;
    if(any){
      const ns='http://www.w3.org/2000/svg',defs=hints.querySelector('defs')||hints.insertBefore(document.createElementNS(ns,'defs'),hints.firstChild),glow=document.createElementNS(ns,'g');
      defs.insertAdjacentHTML('beforeend','<filter id="hintGlow" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation=".07" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>');
      glow.setAttribute('filter','url(#hintGlow)');for(const n of [...hints.childNodes])if(n!==defs)glow.appendChild(n);hints.appendChild(glow);
    }
    const paint=(svg,mesh)=>{
      const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml;charset=utf-8'})),img=new Image();
      img.onload=()=>{URL.revokeObjectURL(url);if(stopped||seq!==textureSeq)return;const tex=new T.Texture(img);tex.needsUpdate=true;tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());mesh.material.map?.dispose();mesh.material.map=tex;mesh.material.needsUpdate=true;mesh.visible=true;};
      img.onerror=()=>URL.revokeObjectURL(url);img.src=url;
    };
    paint(floor,overlay);
    if(any)paint(hints,hintLayer);else hintLayer.visible=false;
  }
  function scheduleOverlay(){if(refreshTimer==null)refreshTimer=setTimeout(()=>{refreshTimer=null;refreshOverlay();},80);}
  // Measurements can change without a full application render (touch taps and Esc included).
  const measureObserver=new MutationObserver(scheduleOverlay);
  function syncPreview(angleOverride=null) {
    shadowsDirty=true; // (the preview piece casts shadows)
    clearDynamic(preview);const e=ui.equipmentPreview;if(!e)return;
    const angle=angleOverride ?? e.angle,b=boardOf(g),entry=equipmentPlacement(g,e.p,angle),color=entry?'#37d995':'#ff6262';
    if(e.source.type==='terrain'){
      const t=entry?.item || {...e.source.item,x:e.p.x-e.source.item.w/2,y:e.p.y-e.source.item.h/2,angle};
      const piece=tkit.buildPiece(t);
      // Clone materials: preview transparency must not alter the actual terrain's shared materials.
      piece.traverse(n=>{if(n.material){n.material=n.material.clone();n.material.color.set(color);n.material.transparent=true;n.material.opacity=.55;}});
      piece.position.x-=b.w/2;piece.position.z-=b.h/2;preview.add(piece);
      rectCorners(t).forEach((p,i)=>{const h=new T.Mesh(new T.SphereGeometry(.22,12,8),new T.MeshBasicMaterial({color,depthTest:false}));h.position.set(p.x-b.w/2,.65,p.y-b.h/2);h.renderOrder=30;h.userData.handle=i;preview.add(h);});
    }else{
      const m=new T.Mesh(new T.CylinderGeometry(.4,.4,.15,24),new T.MeshBasicMaterial({color,transparent:true,opacity:.7}));m.position.set(e.p.x-b.w/2,.2,e.p.y-b.h/2);preview.add(m);
    }
    syncContext(angle);
  }
  function syncContext(angle=ui.equipmentPreview?.angle){
    const el=root?.querySelector('.battle3d-context');if(!el)return;let text='';if(fp){el.hidden=true;return;}
    const pending=g.phase==='deploy'&&!g.eqDeploy?.done?g.eqDeploy?.queues[g.eqDeploy.turn]?.[0]:null;
    if(pending){const n=equipmentItemName(pending.item),name=L(n.zh,n.en);
      text=`${L('正在部署：','Deploying: ')}${name} · ${ui.equipmentPreview?`${angle}° · ${equipmentPlacement(g,ui.equipmentPreview.p,angle)?L('位置合法，請按右側「確認部署」','Legal; press Confirm deployment on the right'):L('位置不合法，請調整','Illegal position; adjust preview')}`:L('點地面預覽位置','Click ground to preview')}`;
    }else if(ui.path){text=`${L('移動預覽','Move preview')} · ${Math.ceil(ui.path.len-1e-6)}″ · ${ui.path.ok?L('可移動','Legal move'):L('無法移動至此','Invalid destination')}${ui.path.climb?` · ${L('含攀爬','Includes climbing')} ${ui.path.climb}″`:''}`;
    }else if(ui.ring){text=L('淡色圈為移動距離參考；指向地面檢查實際路徑與落點。','The faint ring is a distance guide; point at the ground to check the actual route and destination.');
    }else{const op=g.ops.find(o=>o.uid===(hoverUid||ui.peek||ui.sel));if(op){const spec=tpl(op),weapons=spec.loadouts?.[op.loadout]||spec.weapons||[];const gear=[...new Set(weapons.map(w=>w.name?.[getLang()]||w.name?.en).filter(Boolean))].join(' / ');text=`${opName(op,getLang())} · ${op.wounds}/${op.maxW} ${L('生命','wounds')}${gear?` · ${gear}`:''}`;}}
    el.textContent=text;el.hidden=!text;
  }
  function syncTools(){for(const [action,on]of [['3dfp',!!fp],['3dcover',faded],['3dlabels',details],['3dterrain',showTerrain]]){const button=root?.querySelector(`[data-act="${action}"]`);button?.classList.toggle('on',on);button?.setAttribute('aria-pressed',String(on));}const focus=root?.querySelector('[data-act="3dfocus"]');if(focus)focus.disabled=!models.has(ui.peek||ui.sel||g.active);
    const view=root?.querySelector('[data-act="3dfp"]');if(view){view.disabled=!fp&&!models.has(ui.peek||ui.sel||g.active);view.textContent=fp?L('離開棋子視角','Leave model view'):L('棋子視角','Model view');}}
  function status(text=''){const el=root?.querySelector('.battle3d-status');if(el){el.textContent=text;el.hidden=!text;}}
  function updateCamera(){
    if(fp){const o=models.get(fp.uid);if(o){camera.position.set(o.position.x,BASE_H+o.userData.eye.y,o.position.z);const c=Math.cos(fp.pitch);camera.lookAt(camera.position.x+Math.sin(fp.yaw)*c,camera.position.y+Math.sin(fp.pitch),camera.position.z+Math.cos(fp.yaw)*c);camera.updateMatrixWorld();}return;}
    camera.position.set(pose.target.x+pose.distance*Math.sin(pose.phi)*Math.sin(pose.theta),pose.distance*Math.cos(pose.phi),pose.target.z+pose.distance*Math.sin(pose.phi)*Math.cos(pose.theta));camera.lookAt(pose.target);camera.updateMatrixWorld();}
  // ----- first-person view -----
  const opOf=uid=>g.ops.find(o=>o.uid===uid);
  function enterFp(uid){
    if(!models.has(uid))return;
    fp={uid,sel:ui.sel,yaw:models.get(uid).rotation.y,pitch:0,fov:60,goal:null,focus:null,report:[]};camera.near=.04;hoverUid=null;
    fp.report=sightReport(g,opOf(uid));if(fp.report[0])aim(fp.report[0].uid,true);
    hintLayer.material.depthTest=true;hintLayer.material.needsUpdate=true; // (the hints lie on the ground here instead of glowing through walls)
    fadeTerrain();syncModels();syncFp();syncTools();updateCamera();
  }
  function leaveFp(){
    if(!fp)return;fp=null;camera.near=.1;camera.fov=FOV;camera.updateProjectionMatrix();
    for(const o of models.values())o.visible=true;silhouettes.visible=true;hintLayer.material.depthTest=false;hintLayer.material.needsUpdate=true;
    fadeTerrain();syncModels();syncFp();syncTools();updateCamera();
  }
  /** Turn towards an operative and zoom so that it fills a readable part of the view. */
  function aim(uid,snap=false){
    const from=models.get(fp.uid),to=models.get(uid);if(!from||!to)return;
    const dx=to.position.x-from.position.x,dz=to.position.z-from.position.z,d=Math.hypot(dx,dz)||.01;
    fp.focus=uid;fp.goal={yaw:Math.atan2(dx,dz),pitch:Math.atan2(Math.min(1,to.userData.eye.y*.75)-from.userData.eye.y,d),fov:Math.max(16,Math.min(60,2*Math.atan(2.4/d)*180/Math.PI))};
    if(snap)Object.assign(fp,fp.goal,{goal:null});
    syncFp();
  }
  function look(dYaw,dPitch){fp.goal=null;fp.yaw+=dYaw;fp.pitch=Math.max(-1.3,Math.min(1.3,fp.pitch+dPitch));}
  function zoomFp(k){if(fp.goal)Object.assign(fp,{goal:null});fp.fov=Math.max(10,Math.min(80,fp.fov*k));}
  function stepFp(dt){
    if(fp.goal){const k=1-Math.exp(-dt*9),turn=Math.atan2(Math.sin(fp.goal.yaw-fp.yaw),Math.cos(fp.goal.yaw-fp.yaw));fp.yaw+=turn*k;fp.pitch+=(fp.goal.pitch-fp.pitch)*k;fp.fov+=(fp.goal.fov-fp.fov)*k;if(Math.abs(turn)<.001&&Math.abs(fp.goal.fov-fp.fov)<.05)fp.goal=null;}
    if(camera.fov!==fp.fov){camera.fov=fp.fov;camera.updateProjectionMatrix();}
  }
  /** Its own body, and enemies the rules say it can't see (a helmet over a broken wall would mislead), aren't drawn. */
  function showFpModels(){if(!fp)return;silhouettes.visible=false;for(const [uid,o]of models)o.visible=uid!==fp.uid&&fp.report.find(r=>r.uid===uid)?.status!=='hidden';}
  /** After every game change: judge the board again, and follow the player's selection to another operative of the same side. */
  function refreshFp(){
    if(!fp)return;
    const chosen=opOf(ui.sel),old=opOf(fp.uid);
    if(ui.sel!==fp.sel&&ui.sel!==fp.uid&&onBoard(chosen)&&chosen.side===old?.side){const uid=ui.sel;leaveFp();enterFp(uid);return;}
    fp.sel=ui.sel;
    if(!models.has(fp.uid)){leaveFp();return;}
    fp.report=sightReport(g,opOf(fp.uid));if(!fp.report.some(r=>r.uid===fp.focus))fp.focus=fp.report[0]?.uid||null;
    syncModels();syncFp();
  }
  function syncFp(){
    const el=root?.querySelector('.battle3d-fp');root?.classList.toggle('fp-on',!!fp);if(!el)return;el.hidden=!fp;if(!fp)return;
    const op=opOf(fp.uid),name=o=>`${o.num} ${esc(opName(o,getLang()))}`;
    el.querySelector('.fp-list').innerHTML=`<b>👁 ${name(op)}</b>${fp.report.map(r=>`<button data-fp="${r.uid}" class="${r.uid===fp.focus?'on':''}" style="--sc:${SIGHT[r.status][1]}"><i>${SIGHT[r.status][0]}</i> ${name(opOf(r.uid))} <small>${r.dist.toFixed(1)}″</small></button>`).join('')||`<small>${L('場上沒有敵人','No enemies on the board')}</small>`}`;
    el.querySelector('.fp-tags').innerHTML=fp.report.filter(r=>r.status!=='hidden').map(r=>`<button tabindex="-1" data-fp="${r.uid}" class="${r.uid===fp.focus?'on':''}" style="--sc:${SIGHT[r.status][1]}">${SIGHT[r.status][0]} ${opOf(r.uid).num}</button>`).join('');
    const r=fp.report.find(x=>x.uid===fp.focus),box=el.querySelector('.fp-verdict');box.hidden=!r;if(!r)return;
    const [mark,color,zh,en]=SIGHT[r.status],w=r.weapons.map(n=>esc(n[getLang()]||n.en));box.style.setProperty('--sc',color);
    box.innerHTML=`<b>${mark} ${L(zh,en)}</b> · ${name(opOf(r.uid))} · ${r.dist.toFixed(1)}″${r.cover&&r.status!=='hidden'?` · 🛡 ${L('有掩護','In cover')}`:''}${r.obscured&&r.status!=='hidden'?` · 🌫 ${L('被遮蔽','Obscured')}`:''}`
      +(r.status==='hidden'?`<small>${L('視線被牆或重型地形擋住','Blocked by a wall or Heavy terrain')}</small>`:'')+(r.why?`<small>${esc(L(r.why.zh,r.why.en))}</small>`:'')+(w.length?`<small>${L('可用武器：','Weapons: ')}${w.join(L('、',', '))}</small>`:'');
  }
  const tagPos=new T.Vector3();
  function layoutTags(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    for(const tag of root.querySelectorAll('.fp-tags button')){const o=models.get(tag.dataset.fp);if(!o){tag.hidden=true;continue;}
      tagPos.set(o.position.x,BASE_H+o.userData.eye.y+.28,o.position.z);const front=tagPos.clone().applyMatrix4(camera.matrixWorldInverse).z<0;tagPos.project(camera);
      tag.hidden=!front||Math.abs(tagPos.x)>1.05;tag.style.transform=`translate(${((tagPos.x+1)*w/2).toFixed(1)}px,${Math.max(66,(1-tagPos.y)*h/2).toFixed(1)}px) translate(-50%,-100%)`;}
  }
  /** Clicking an enemy aims at it; if it's a highlighted target of the chosen weapon or action, that declares it too (as on the board). */
  function pickFp(uid,e){
    const op=opOf(uid);if(!op||uid===fp.uid)return;
    if(fp.report.some(r=>r.uid===uid))aim(uid);
    if(ui.highlight?.has(uid)&&g.active===fp.uid)callbacks.click({x:op.x,y:op.y},uid,e);
  }
  function control(action){
    if(action==='3dfp'){if(fp)leaveFp();else enterFp(ui.peek&&models.has(ui.peek)?ui.peek:models.has(ui.sel)?ui.sel:g.active);return;}
    if(fp&&['3dreset','3dtop','3doblique','3dfocus'].includes(action))leaveFp();
    if(action==='3dcover'){faded=!faded;fadeTerrain();}
    else if(action==='3dlabels'){details=!details;syncModels();}
    else if(action==='3dterrain'){showTerrain=!showTerrain;if(showTerrain)buildTerrainLabels();terrainLabels.visible=showTerrain;labelsDirty=true;}
    else if(action==='3dfocus'){const model=models.get(ui.peek||ui.sel||g.active);if(!model)return;pose.target.set(model.position.x,0,model.position.z);pose.distance=12;}
    else if(action==='3doblique'){pose.phi=.8;}
    else if(action==='3dtop'){pose.phi=.06;}
    else if(action==='3dreset'){pose.target.set(0,0,0);pose.theta=0;pose.phi=.7;const b=boardOf(g),aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight);pose.distance=Math.max(b.h,b.w/Math.min(aspect,1.5))*1.7;}
    syncTools();updateCamera();
  }
  const toolClick=e=>{const button=e.target.closest('.battle3d-tools button');if(button){e.stopPropagation();control(button.dataset.act);return;}
    const tag=fp&&e.target.closest('.battle3d-fp [data-fp]');if(tag){e.stopPropagation();pickFp(tag.dataset.fp,e);}};
  // Labels retain legible screen size while zooming; optional terrain labels yield to unit labels.
  // Only when the view or the labels changed (not every frame).
  const labelPos=new T.Vector3(),labelView3=new T.Vector3();
  function layoutLabels(){
    const height=Math.max(1,canvas.clientHeight),width=canvas.clientWidth;
    const view=`${pose.theta.toFixed(4)}|${pose.phi.toFixed(4)}|${pose.distance.toFixed(3)}|${pose.target.x.toFixed(3)}|${pose.target.z.toFixed(3)}|${width}|${height}|${fp?`${fp.uid}${fp.yaw}${fp.pitch}${fp.fov}`:''}`;
    if(!labelsDirty&&view===labelView)return;labelsDirty=false;labelView=view;
    const occupied=[],position=labelPos;
    scene.updateMatrixWorld();
    for(const parent of [...models.values(),...(showTerrain?terrainLabels.children:[])])for(const sprite of parent.children){if(!sprite.userData.battleLabel)continue;
      sprite.getWorldPosition(position);const depth=-labelView3.copy(position).applyMatrix4(camera.matrixWorldInverse).z;
      const pixels=sprite.userData.pixels,worldHeight=2*Math.tan(camera.fov*Math.PI/360)*depth*pixels/height;
      sprite.scale.set(worldHeight*sprite.userData.ratio,worldHeight,1);position.project(camera);
      const x=(position.x+1)*width/2,y=(1-position.y)*height/2,w=pixels*sprite.userData.ratio;
      const rect={l:x-w/2,r:x+w/2,t:y-pixels/2,b:y+pixels/2};
      const isTerrain=parent.parent===terrainLabels;
      sprite.visible=!fp&&depth>0&&position.z<=1&&(!isTerrain||!occupied.some(r=>rect.l<r.r+4&&rect.r>r.l-4&&rect.t<r.b+4&&rect.b>r.t-4));
      if(sprite.visible)occupied.push(rect);
    }
  }
  function cast(e) {const r=canvas.getBoundingClientRect();ray.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1),camera);}
  function point(e){cast(e);const p=ray.ray.intersectPlane(floor,new T.Vector3());return p?worldToBoard(g,p):null;}
  function pick(e){cast(e);scene.updateMatrixWorld(true);
    for(const hit of ray.intersectObjects([...preview.children,...[...models.values()].filter(o=>o.visible)],true)){let n=hit.object;while(n){if(n.userData.handle!=null)return {handle:n.userData.handle};if(n.userData.uid)return {uid:n.userData.uid};n=n.parent;}}
    return {};
  }
  function pan(dx,dy){const k=pose.distance/Math.max(canvas.clientHeight,1)*.7;pose.target.x+=(-dx*Math.cos(pose.theta)+dy*Math.sin(pose.theta))*k;pose.target.z+=(dx*Math.sin(pose.theta)+dy*Math.cos(pose.theta))*k;}
  function down(e){if(e.button>2)return;e.preventDefault();canvas.focus({preventScroll:true});pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});canvas.setPointerCapture(e.pointerId);
    if(pointers.size===2){drag={mode:'gesture',moved:true,span:gesture().span,mid:gesture().mid};return;}
    if(fp){drag={id:e.pointerId,mode:'look',start:{x:e.clientX,y:e.clientY},last:{x:e.clientX,y:e.clientY},hit:pick(e),moved:false};return;}
    const hit=pick(e),p=point(e),op=hit.uid&&g.ops.find(o=>o.uid===hit.uid);
    const canDrag=e.button===0 && !callbacks.measuring() && op && g.phase==='deploy' && (!g.eqDeploy || g.eqDeploy.done) && canPlace(g,op) && op.placed!==false && op.side!==g.ai;
    drag={id:e.pointerId,start:{x:e.clientX,y:e.clientY},last:{x:e.clientX,y:e.clientY},hit,p,mode:e.button===0&&!callbacks.measuring()&&hit.handle!=null?'rotate':canDrag?'unit':e.button===1||e.shiftKey?'pan':'orbit',reverseOrbit:e.button===0&&e.pointerType!=='touch',moved:false,angle:ui.equipmentPreview?.angle||0};
  }
  function gesture(){const ps=[...pointers.values()];return {span:Math.hypot(ps[1].x-ps[0].x,ps[1].y-ps[0].y),mid:{x:(ps[0].x+ps[1].x)/2,y:(ps[0].y+ps[1].y)/2}};}
  function move(e){if(!pointers.has(e.pointerId)){if(fp)return;const p=point(e);if(p){const uid=pick(e).uid;if((uid||null)!==hoverUid){hoverUid=uid||null;syncModels();}callbacks.hover?.(p,uid,e);if(callbacks.measuring())scheduleOverlay();}return;}
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(!drag)return;e.preventDefault();
    if(pointers.size===2&&fp){const v=gesture();if(drag.span)zoomFp(drag.span/Math.max(5,v.span));drag={mode:'gesture',moved:true,span:v.span,mid:v.mid};return;}
    if(pointers.size===2){const v=gesture();if(drag.span)pose.distance=Math.max(8,Math.min(95,pose.distance*drag.span/Math.max(5,v.span)));if(drag.mid)pan(v.mid.x-drag.mid.x,v.mid.y-drag.mid.y);drag={mode:'gesture',moved:true,span:v.span,mid:v.mid};updateCamera();return;}
    if(drag.id!==e.pointerId)return;
    if(!drag.moved && Math.hypot(e.clientX-drag.start.x,e.clientY-drag.start.y)<4)return;drag.moved=true;
    const dx=e.clientX-drag.last.x,dy=e.clientY-drag.last.y;drag.last={x:e.clientX,y:e.clientY};
    if(fp){const k=fp.fov*Math.PI/180/Math.max(1,canvas.clientHeight);look(dx*k,dy*k);return;} // (the scene follows the pointer)
    if(drag.mode==='rotate'){const p=point(e);if(p&&drag.p){drag.angleNow=handleRotation(ui.equipmentPreview.p,drag.p,p,drag.angle,e.shiftKey);syncPreview(drag.angleNow);}}
    else if(drag.mode==='unit'){const p=point(e),o=g.ops.find(o=>o.uid===drag.hit.uid);if(p&&o){drag.dest=p;models.get(o.uid)?.position.set(p.x-boardOf(g).w/2,BASE_H,p.y-boardOf(g).h/2);rings.clear();shadowsDirty=labelsDirty=true;ring(p.x,p.y,radius(o)+.1,deployOk(g,o,p)?'#37d995':'#ff6262');}}
    else if(drag.mode==='pan')pan(dx,dy);
    else {const direction=drag.reverseOrbit?-1:1;pose.theta-=dx*.008*direction;pose.phi=Math.max(.06,Math.min(1.35,pose.phi+dy*.006*direction));}
    updateCamera();
  }
  function up(e,cancel=false){const d=drag;pointers.delete(e.pointerId);drag=null;if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);
    if(pointers.size){const [id,p]=[...pointers][0];drag={id,mode:'orbit',moved:true,start:p,last:p};return;}
    if(!d)return;
    if(fp){if(!cancel&&!d.moved&&e.button===0&&d.hit?.uid)pickFp(d.hit.uid,e);return;}
    if(cancel){syncModels();syncPreview();status();return;}
    if(d.mode==='rotate'){if(d.moved&&d.angleNow!=null)callbacks.angle(d.angleNow);status();return;}
    if(d.mode==='unit'&&d.moved){if(d.dest)callbacks.deploy(d.hit.uid,d.dest);syncModels();return;}
    if(!d.moved && e.button===0){const p=point(e);if(p)callbacks.click(p,d.hit.uid,e);}
  }
  canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move);canvas.addEventListener('pointerup',e=>up(e));canvas.addEventListener('pointercancel',e=>up(e,true));
  canvas.addEventListener('pointerleave',()=>{if(!drag&&hoverUid){hoverUid=null;syncModels();}});
  canvas.addEventListener('lostpointercapture',e=>{if(drag?.id===e.pointerId)up(e,true);});
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('wheel',e=>{e.preventDefault();if(fp){zoomFp(Math.exp(e.deltaY*.001));return;}pose.distance=Math.max(8,Math.min(95,pose.distance*Math.exp(e.deltaY*.001)));updateCamera();},{passive:false});
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();status(L('3D 顯示暫停，請切回 2D 繼續。','3D display paused; switch to 2D to continue.'));});
  function frame(now){if(stopped)return;const dt=previousFrame?Math.min(.05,(now-previousFrame)/1000):0;previousFrame=now;const w=canvas.clientWidth,h=canvas.clientHeight;if(w&&h){keyboardPan(dt);const ratio=renderer.getPixelRatio();if(canvas.width!==Math.floor(w*ratio)||canvas.height!==Math.floor(h*ratio)){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}if(fp)stepFp(dt);updateCamera();autoFade(now);layoutLabels();if(fp)layoutTags();if(shadowsDirty){renderer.shadowMap.needsUpdate=true;shadowsDirty=false;}renderer.render(scene,camera);}raf=requestAnimationFrame(frame);}
  raf=requestAnimationFrame(frame);
  return {pose,
    attach(el,state,bui,cb){measureObserver.disconnect();root?.removeEventListener('click',toolClick);root=el;root.addEventListener('click',toolClick);g=state;ui=bui;callbacks=cb;root.querySelector('.battle3d-host').append(canvas);const measurement=root.querySelector('#measure');if(measurement)measureObserver.observe(measurement,{childList:true,subtree:true});status();syncTerrain();syncModels();refreshFp();syncFp();syncPreview();syncTools();refreshOverlay();updateCamera();},
    control,
    stop(){stopped=true;textureSeq++;clearKeys();root?.removeEventListener('click',toolClick);for(const o of terrainLabels.children)disposeLabel(o);terrainLabels.clear();silhouettes.clear();outlineMaterial.dispose();ringGeos.forEach(x=>x.dispose());ringMats.forEach(x=>x.dispose());outlines.clear();rings.clear();sun.shadow.map?.dispose();document.removeEventListener('keydown',keyDown);document.removeEventListener('keyup',keyUp);document.removeEventListener('focusin',focusChanged);document.removeEventListener('visibilitychange',clearKeys);window.removeEventListener('blur',clearKeys);measureObserver.disconnect();clearTimeout(refreshTimer);cancelAnimationFrame(raf);for(const o of models.values())disposeLabel(o);for(const o of templates.values())disposeGeometry(o);disposeGeometry(terrain);clearDynamic(rings);clearDynamic(preview);overlay.material.map?.dispose();overlay.geometry.dispose();overlay.material.dispose();hintLayer.material.map?.dispose();hintLayer.geometry.dispose();hintLayer.material.dispose();materials.forEach(m=>m.dispose());pieceMats.forEach(m=>m.dispose());renderer.dispose();renderer.forceContextLoss();canvas.remove();},
  };
}
