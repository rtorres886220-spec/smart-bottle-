// Boot, quality tiers, the dock-charge loader (S0), selective bloom, and the frame loop (SITE_PROMPT §5 S0, §13).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { blobFreeImages } from './gltfImages';
import { Bottle } from './bottle';
import { Rig } from './rig';
import { Oled } from './oled';
import { Hud } from './hud';
import { Machine, parseHash, type Verb, type World, PLAIN_HASH } from './state';
import { Input } from './input';
import { Chrome } from './chrome';
import { Sound } from './audio';
import { A11y } from './a11y';
import { LostSignal, showFallback, webglAvailable } from './fallback';
import { Telemetry } from './telemetry';
import { Sources } from './sources';
import { CHAPTERS, FIXED, INSIDE_LINES, LIQUIDS, LiquidId, PARTS } from './copy';
import { Ui, titleCase, type Callout } from './ui';
import type { Hit } from './bottle';
import { Spring } from './spring';

type Tier = 'high' | 'med' | 'low';
const TIERS: Record<Tier, { dpr: number; bloom: 'full' | 'half' | 'off'; wobble: boolean; tex: 'hi' | 'lo' }> = {
  high: { dpr: 2, bloom: 'full', wobble: true, tex: 'hi' },
  med: { dpr: 1.5, bloom: 'half', wobble: true, tex: 'hi' },
  low: { dpr: 1, bloom: 'off', wobble: false, tex: 'lo' },
};
const params = new URLSearchParams(location.search);
const TEST = params.has('test');
const BLOOM_PARTS = new Set([17, 20]);                   // #18 stays out of bloom so its text stays crisp (STATUS #10, #12)
const OCCLUDERS = new Set([5, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 21]);

async function boot() {
  const html = document.documentElement;
  if (!webglAvailable()) return showFallback('no-webgl');
  const canvas = document.createElement('canvas'); canvas.id = 'gl'; canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);
  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
  catch { return showFallback('no-webgl'); }
  html.classList.add('gl'); html.classList.remove('booting');

  const forced = params.get('tier') as Tier | null;
  const coarse = matchMedia('(pointer: coarse)').matches;
  let tier: Tier = forced && TIERS[forced] ? forced : coarse ? ((navigator.hardwareConcurrency ?? 8) <= 4 ? 'low' : 'med') : 'high';
  const reducedMQ = matchMedia('(prefers-reduced-motion: reduce)');
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.4;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  renderer.info.autoReset = false;

  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  // soft key + rim so the black facets read against the void (lighting only; GLB materials untouched)
  const key = new THREE.DirectionalLight(0xffffff, 0.9); key.position.set(-1.2, 1.6, 1.4); scene.add(key);
  const rimL = new THREE.DirectionalLight(0x9fdfff, 1.4); rimL.position.set(1.4, 0.6, -1.6); scene.add(rimL);
  const insideLight = new THREE.PointLight(0x9fe8ff, 0, 0.2, 2); insideLight.position.set(0, 0.06, 0); scene.add(insideLight);
  const rig = new Rig(innerWidth / innerHeight);
  const bottle = new Bottle(); scene.add(bottle.root);
  const oled = new Oled();
  const hud = new Hud(oled.holoTex);
  const chrome = new Chrome();
  const sound = new Sound();
  const tel = new Telemetry();
  const sources = new Sources(scene);
  let ready = false;
  let frames = 0, ftSum = 0, ftWindow: number[] = [], lastDrop = 0, sceneCalls = 0;
  const holoNeed = { v: false };

  // ----- post: selective bloom (rings only) + void gradient, then tone mapping in OutputPass
  const black = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const bloomComposer = new EffectComposer(renderer); bloomComposer.renderToScreen = false;
  bloomComposer.addPass(new RenderPass(scene, rig.cam));
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.85, 0.5, 0.0);
  bloomComposer.addPass(bloomPass);
  const composer = new EffectComposer(renderer);
  const mainPass = new RenderPass(scene, rig.cam); composer.addPass(mainPass);
  const mix = new ShaderPass(new THREE.ShaderMaterial({
    uniforms: { baseTexture: { value: null }, bloomTexture: { value: bloomComposer.renderTarget2.texture }, uBloom: { value: 1 }, uUnder: { value: 0 }, uUnderColor: { value: new THREE.Color(0x9fe8ff) }, uAspect: { value: 1 }, uCenter: { value: new THREE.Vector2(0.35, 0.5) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D baseTexture; uniform sampler2D bloomTexture; uniform float uBloom; uniform float uAspect; uniform vec2 uCenter; uniform float uUnder; uniform vec3 uUnderColor; varying vec2 vUv;
      void main(){ vec4 b = texture2D(baseTexture, vUv); vec2 d = (vUv - uCenter) * vec2(uAspect, 1.0);
        vec3 bg = vec3(0.0028, 0.0034, 0.0046) * smoothstep(0.75, 0.0, length(d));     // faint #0A0C0F behind the bottle (§10)
        vec3 c = b.rgb + bg * (1.0 - b.a) + uBloom * texture2D(bloomTexture, vUv).rgb;
        // C5 under the surface: liquid tint + vignette
        float vig = smoothstep(1.1, 0.25, length((vUv - 0.5) * vec2(uAspect, 1.0)));
        vec3 under = c * uUnderColor * 0.9 * vig + uUnderColor * 0.012 * vig;
        gl_FragColor = vec4(mix(c, under, uUnder), 1.0); }`,
  }), 'baseTexture');
  composer.addPass(mix); composer.addPass(new OutputPass());
  const bloomSwap = new Map<THREE.Object3D, THREE.Material | boolean>();
  let lastCalls = { scene: 0, total: 0 };

  function applyTier() {
    const T = TIERS[tier];
    const dpr = Math.min(devicePixelRatio || 1, T.dpr);
    renderer.setPixelRatio(dpr); renderer.setSize(innerWidth, innerHeight, false);
    composer.setPixelRatio(dpr); composer.setSize(innerWidth, innerHeight);
    const bs = T.bloom === 'half' ? 0.5 : 1;
    bloomComposer.setPixelRatio(dpr * bs); bloomComposer.setSize(innerWidth, innerHeight);
    if (bottle.liquid) bottle.liquid.wobble = T.wobble;
    hud.resize(innerWidth, innerHeight, dpr);
    html.dataset.tier = tier;
  }
  function resize() {
    rig.resize(innerWidth, innerHeight); applyTier();
    (mix.material as THREE.ShaderMaterial).uniforms.uAspect.value = innerWidth / innerHeight;
    (mix.material as THREE.ShaderMaterial).uniforms.uCenter.value.set(rig.portrait ? 0.5 : 0.35, rig.portrait ? 0.3 : 0.5);
  }
  addEventListener('resize', resize); resize();

  // ----- the world the state machine drives
  const idleLevel = new Spring(0.72);
  const veil = document.getElementById('veil')!;
  const form = document.getElementById('pair-form') as HTMLFormElement;
  const endpoint = (import.meta.env.VITE_FORM_ENDPOINT as string | undefined) ?? '';
  const world: World = {
    setPose: (p, instant) => rig.setPose(p, { instant }),
    partCenter: (n) => bottle.partCenter(n), partCenterAt: (n, t) => bottle.partCenterAt(n, t), partSize: (n) => bottle.partSize(n),
    bottle: bottle as any,
    liquid: {
      get level() { return bottle.liquid?.level ?? idleLevel; }, setKind: (k: LiquidId) => bottle.liquid.setKind(k),
      get visible() { return bottle.liquid.visible; }, set visible(v: number) { liquidVisGoal = v; },
      get eyeLevel() { return bottle.liquid.eyeLevel; }, set eyeLevel(v: number) { bottle.liquid.eyeLevel += (v - bottle.liquid.eyeLevel) * 0.15; },
      get inside() { return bottle.liquid.inside; }, set inside(v: number) { bottle.liquid.inside = v; },
      get kind() { return bottle.liquid.kind; },
    } as any,
    get rings() { return bottle.rings; },
    dive: (on) => rig.dive(on), diveP: () => rig.diveP,
    veil: () => { veil.classList.remove('flash'); void veil.offsetWidth; veil.classList.add('flash'); },
    sound,
    announce: (t) => a11y.announce(t),
    vibrate: (ms) => { try { if (gestured) navigator.vibrate?.(ms); } catch { /* unsupported */ } },
    submit: async (email) => {
      if (!endpoint) { await new Promise((r) => setTimeout(r, 600)); return 'demo'; }   // FAKE: demo form, nothing sent
      try { const r = await fetch(endpoint, { method: 'POST', body: new URLSearchParams({ email }), headers: { Accept: 'application/json' } }); return r.ok ? 'sent' : 'error'; }
      catch { return 'error'; }
    },
    reduced: () => reducedMQ.matches,
    orbit: (dx, dy) => rig.nudge(dx, dy),
    zoom: (k) => rig.nudge(0, 0, k),
    tiltLiquid: (x, y) => { if (bottle.liquid) bottle.liquid.tiltInput.set(x, y); },
    focusForm: () => (form.querySelector('input') as HTMLInputElement | null)?.focus(),
  };
  let liquidVisGoal = 0;
  const machine = new Machine(world, tel);
  let kbdFocus = false;
  const mirrorDispatch = (v: Verb) => {
    if (!ready) return;
    const need = v.v === 'HOLD_START' ? (v.part === 'strips' ? 'C1' : 'C2') : v.v === 'POUR' ? 'C3' : v.v === 'EXPLODE' ? 'C4' : null;
    if (need) machine.ensure(need);
    machine.dispatch(v);
  };
  const a11y = new A11y((v) => mirrorDispatch(v), (n) => { if (machine.id === 'C4') machine.dispatch({ v: 'HOVER_PART', n }); }, (on) => { kbdFocus = on; });
  // the clarity layer is the one set of visible controls in WebGL mode; the mirror stays as the plain page / crawlable copy
  const mirror = document.getElementById('mirror')!; mirror.inert = true;
  const ui = new Ui({
    dispatch: (v) => { if (v.v === 'EXPLODE' && input) input.explodeGoal = v.t < 0 ? 0 : v.t; if (v.v === 'SOUND' || v.v === 'OPEN') machine.input(); mirrorDispatch(v); },
    touch: coarse, form, focusChange: (on) => { kbdFocus = on; },
    hover: (n) => { if (ready && machine.id === 'C4') machine.dispatch({ v: 'HOVER_PART', n }); },
  });
  let insetKey = '';
  let gestured = false;
  function dispatch(v: Verb) {
    if (!ready) { if (v.v === 'SELECT' || v.v === 'TWIST' || v.v === 'BACK' || v.v === 'WAKE') machine.skipIntro = true; return; }
    machine.dispatch(v);
  }

  // ----- input
  const ray = new THREE.Raycaster();
  const ndc = (x: number, y: number) => new THREE.Vector2(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1);
  const neckWorld = () => bottle.root.localToWorld(new THREE.Vector3(0, 0.236, 0));
  const hintFor = (hit: Hit | null, src: LiquidId | null): string | null => {
    if (!ready) return null;
    if (src) return `Drag ${LIQUIDS[src].name.toLowerCase()} into the bottle`;
    if (!hit) return null;
    const capish = hit.region === 'cap' || hit.region === 'button';
    switch (machine.id) {
      case 'S1':
        if (capish) return machine.detent ? `Click to open ${CHAPTERS[machine.detent].title}` : 'Scroll to turn the ring';
        if (hit.region === 'strips') return 'Click to scan your grip';
        if (hit.region === 'pad') return 'Click to read sweat';
        return 'Drag to turn the bottle';
      case 'C1': return hit.region === 'strips' ? 'Press and hold' : 'Drag to turn the bottle';
      case 'C2': return hit.region === 'pad' ? 'Press and hold' : 'Drag to turn the bottle';
      case 'C3': return capish ? 'Drag down to pour it out' : 'Drag to turn the bottle';
      case 'C4': return machine.part === hit.part ? `${hit.part} ${titleCase(PARTS[hit.part][0])}` : `${hit.part} ${titleCase(PARTS[hit.part][0])} · click to inspect`;
      case 'C7': return 'Click to turn on';
      case 'E404': return capish ? 'Click to go home' : null;
    }
    return null;
  };
  const input = new Input({
    el: canvas,
    state: () => machine.id,
    pick: (x, y) => { if (!ready) return null; ray.setFromCamera(ndc(x, y), rig.cam); return bottle.pick(ray); },
    iconAt: (x, y, hit) => {
      if (hud.holoOpacity > 0.5) { const r = hud.rect; const u = (x - r.x) / r.d, v = (y - r.y) / r.d; if (u >= 0 && u <= 1 && v >= 0 && v <= 1 && oled.hitIcon(u, v)) return true; }
      return !!(hit && hit.part === 18 && hit.uv && oled.hitIcon(rotUv(hit.uv).x, rotUv(hit.uv).y));
    },
    sourceAt: (x, y) => sources.at(x, y, rig.cam, innerWidth, innerHeight),
    dragSource: (id, x, y) => sources.drag(id, x, y, rig.cam, innerWidth, innerHeight),
    dropSource: (id, x, y) => { const ok = sources.drop(id, x, y, neckWorld(), rig.cam, innerWidth, innerHeight); if (ok) dispatch({ v: 'POUR', liquid: id }); return ok; },
    pointer: (x, y, speed) => { chrome.pointer(x, y); tel.pointerSpeed = speed; pointerAt.set(x, y); hasPointer = true; },
    dispatch,
    hover: (hit, x, y, src) => { ui.hint(x, y, ui.over ? null : hintFor(hit, src)); html.classList.toggle('ui-hover', ui.over); },
    help: () => ui.toggleHelp(!ui.helpOpen), blocked: () => ui.helpOpen,
    firstGesture: () => {
      gestured = true;
      const DOE = (window as any).DeviceOrientationEvent;
      if (coarse && DOE && typeof DOE.requestPermission === 'function') DOE.requestPermission().catch(() => {});   // iOS: only on a gesture
    },
  });
  const pointerAt = new THREE.Vector2(); let hasPointer = false;
  const rotUv = (uv: THREE.Vector2) => { const t = oled.tex; const v = new THREE.Vector3(uv.x, uv.y, 1).applyMatrix3(t.matrix); return new THREE.Vector2(v.x, v.y); };
  addEventListener('popstate', () => {
    if (!ready) return;
    const r = parseHash(location.hash);
    if (PLAIN_HASH && r.id === 'E404') return;   // artifact host: its own #names (e.g. #sidebar) are not routes
    machine.go(r);
  });
  // keyboard path into the conversion: focusing the email field opens PAIR
  form.querySelector('input')?.addEventListener('focus', () => { if (ready && machine.id !== 'C6') machine.ensure('C6'); });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = form.querySelector('input[type=email]') as HTMLInputElement;
    if (!input.checkValidity()) { input.reportValidity(); return; }
    dispatch({ v: 'PAIR_SUBMIT', email: input.value });
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) machine.hidden(); else machine.shown(); });
  // AWAY: +1 °F per 30 s of real hidden time, 39 → 72 °F; the title keeps updating while hidden (timers are throttled, real time is not)
  const awayCool = new Spring(0, 1.2, 1);
  setInterval(() => {
    if (machine.away && machine.away.backAt === 0) { tel.awayF = Math.min(72 - tel.tempF, Math.floor((Date.now() - machine.away.hiddenAt) / 30000)); awayCool.set(tel.awayF); chrome.update(performance.now(), machine.title(clock.elapsedTime), bottle.liquid?.level.x ?? 0.72, false, true); }
  }, 1000);

  // ----- lost signal
  const loseExt = renderer.getContext().getExtension('WEBGL_lose_context');
  let running = true;
  new LostSignal(canvas, () => { running = false; renderer.setAnimationLoop(null); }, () => {
    oled.tex.needsUpdate = true; oled.holoTex.needsUpdate = true; for (const l of hud.labels.values()) l.tex.needsUpdate = true;
    running = true; renderer.setAnimationLoop(frame); machine.go(parseHash(location.hash), {});
  }, () => { if (loseExt) loseExt.restoreContext(); else location.reload(); });

  // ----- S0: dock charge with real byte progress
  const T = TIERS[tier];
  let byteP = 0;
  machine.pendingRoute = parseHash(location.hash);
  if (PLAIN_HASH && machine.pendingRoute.id === 'E404') machine.pendingRoute = { id: 'S1' };
  rig.setPose(machine.pose(), { instant: true });
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(frame);
  const fontsP = Oled.fonts().catch(() => {});
  let gltf;
  try {
    // the artifact host serves no .glb, so that build ships the same bytes as .glb.wasm (the loader only reads bytes)
    const url = `models/bottle.${T.tex}.glb${import.meta.env.MODE === 'artifact' ? '.wasm' : ''}`;
    let expected = 0;
    try { const m = await (await fetch('models/manifest.json')).json(); expected = m[T.tex] ?? 0; } catch { /* no manifest: use content-length */ }
    const res = await fetch(url);
    if (!res.ok || !res.body) throw new Error(`model ${res.status}`);
    const total = expected || +(res.headers.get('content-length') ?? 0) || 2e6;
    const reader = res.body.getReader(); const chunks: Uint8Array[] = []; let got = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); got += value.length; byteP = Math.min(got / total, 1); }
    const buf = new Uint8Array(got); let o = 0; for (const c of chunks) { buf.set(c, o); o += c.length; }
    byteP = 1;
    const loader = blobFreeImages(new GLTFLoader());
    // meshopt needs WASM; load the decoder only when the file uses it (the artifact tier ships without it)
    const jsonLen = new DataView(buf.buffer).getUint32(12, true);
    if (new TextDecoder().decode(buf.subarray(20, 20 + jsonLen)).includes('EXT_meshopt_compression')) {
      loader.setMeshoptDecoder((await import('three/examples/jsm/libs/meshopt_decoder.module.js')).MeshoptDecoder);
    }
    gltf = await loader.parseAsync(buf.buffer, './models/');
  } catch (err) {
    console.warn('model load failed', err);
    renderer.setAnimationLoop(null); renderer.dispose();
    ui.destroy(); mirror.inert = false;
    return showFallback('model');
  }
  await fontsP;
  bottle.attach(gltf, renderer.capabilities.getMaxAnisotropy());
  bottle.oledMat.emissiveMap = oled.tex; bottle.oledMat.needsUpdate = true;
  oled.tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  bottle.liquid.wobble = TIERS[tier].wobble;
  bottle.warmup(renderer, scene, rig.cam);
  for (const s of sources.items) s.mesh.visible = true;
  renderer.compile(sources.group, rig.cam);
  // wake: the ring sweeps 0 → 100 %, then the deep-linked state (skippable)
  machine.wakeAt = clock.elapsedTime; ready = true;
  form.querySelector('fieldset')?.removeAttribute('disabled');   // WebGL mode: the demo form answers without a network request
  const route = machine.pendingRoute;
  const start = () => { machine.id = 'S1'; machine.go(route, { replace: true, instant: route.id === 'S1' ? false : false }); };
  let started = false;
  const wakeCheck = setInterval(() => { if (!started && (machine.skipIntro || clock.elapsedTime - machine.wakeAt > 0.9)) { started = true; clearInterval(wakeCheck); if (machine.skipIntro) machine.wakeAt = -10; start(); } }, 30);
  if (reducedMQ.matches) { machine.skipIntro = true; }

  // ----- frame
  function frame() {
    if (!running) return;
    const dt = Math.min(clock.getDelta(), 0.1); const t = clock.elapsedTime; const now = performance.now();
    const reduced = reducedMQ.matches; rig.reduced = reduced;
    // auto quality: first 60 frames after load, then a rolling 2 s window (> 22 ms -> drop a tier)
    if (ready) frames++;
    if (ready && !forced) {
      ftSum += dt; ftWindow.push(dt); if (ftWindow.length > 120) ftWindow.shift();
      const avg = ftWindow.reduce((a, b) => a + b, 0) / ftWindow.length;
      if ((frames === 60 && ftSum / 60 > 0.022) || (frames > 120 && avg > 0.022 && now - lastDrop > 3000)) { if (tier !== 'low') { tier = tier === 'high' ? 'med' : 'low'; applyTier(); lastDrop = now; ftWindow = []; } }
    }
    // S0 progress
    if (machine.id === 'S0') {
      machine.loadProgress = byteP;
      bottle.setDockProgress(byteP, 1);
    } else bottle.setDockProgress(machine.id === 'C6' ? 1 : 0, machine.id === 'C6' ? 0.6 : 0);
    if (ready) machine.update(dt, t);
    // AWAY cool-down after return
    if (machine.away && machine.away.backAt !== 0) { awayCool.to(0); tel.awayF = awayCool.step(dt); if (tel.awayF < 0.05 && performance.now() - machine.away.backAt > 3000) { tel.awayF = 0; machine.away = null; } }
    bottle.update(dt, t, reduced);
    if (ready) {
      const lq = bottle.liquid;
      lq.visible += (liquidVisGoal - lq.visible) * (1 - Math.exp(-dt * 8)); if (reduced) lq.visible = liquidVisGoal;
      lq.update(dt, t, bottle.root, reduced);
      bottle.rings.update(dt, t, reduced);
      insideLight.intensity = 0.006 * lq.inside; key.intensity = 0.9 * (1 - lq.inside); rimL.intensity = 1.4 * (1 - lq.inside);
      bottle.insideLook(lq.inside);
      const mu = (mix.material as THREE.ShaderMaterial).uniforms; mu.uUnder.value = lq.inside; mu.uUnderColor.value.setHex(LIQUIDS[lq.kind].color);
      bottle.rings.focus = kbdFocus ? 1 : 0;
      // the lid ring looks toward the pointer (the #12 lens it stands in for is enclosed in the lid)
      if (hasPointer) { ray.setFromCamera(ndc(pointerAt.x, pointerAt.y), rig.cam); const p = new THREE.Vector3(); if (ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.245), p)) { const l = bottle.root.worldToLocal(p); bottle.rings.gaze = Math.atan2(-l.x, l.z); } }
    }
    // the clarity layer: what you can do now, then keep the bottle and the projection clear of it
    ui.update(uiView(t, now));
    const ins = ui.insets(); const ik = `${ins.top}|${ins.bottom}|${innerWidth}|${innerHeight}`;
    if (ik !== insetKey) {
      const first = !insetKey; insetKey = ik;
      rig.insets = ins; hud.insets = ins; rig.holoBand = Hud.diameter(innerWidth, innerHeight, true, ins) + 16;
      rig.frame(first, true);
    }
    rig.update(dt);
    sources.show = machine.id === 'C3'; sources.update(dt);
    // OLED: upright for the viewer whatever the bottle's yaw (the screen is a display, it can rotate its UI)
    const scr = machine.screen(t);
    oled.show(scr, now, scr.id.endsWith('scan') || scr.id === 'home' || scr.id === 'wake');
    const camAz = Math.atan2(rig.cam.position.x, rig.cam.position.z);
    oled.tex.rotation = bottle.root.rotation.y - camAz; oled.tex.updateMatrix();
    // projection rule (§6)
    if (ready) {
      const capC = bottle.root.localToWorld(new THREE.Vector3(0, 0.2542, 0));
      if (machine.id === 'C4') bottle.partCenter(18, capC);
      holoNeed.v = oled.required && machine.id !== 'C5' && !(machine.id === 'C4' && !machine.part);   // the exploded view's labels use both sides
      hud.layout(rig.cam, capC, 0.0233, holoNeed.v, rig.portrait);
    }
    hud.update(dt, reduced);
    labels(dt, t);
    callouts();
    chrome.dim = machine.id === 'C7'; chrome.frame(dt);
    chrome.update(now, machine.title(t), bottle.liquid ? bottle.liquid.level.x : byteP, machine.id === 'C7' || machine.id === 'S0' && byteP < 0.02);
    a11y.current(machine.chapter ?? 'none');
    render(reduced);
  }

  function render(_reduced: boolean) {
    renderer.info.reset();
    const bloomOn = TIERS[tier].bloom !== 'off' && machine.id !== 'C7' && machine.id !== 'C5';
    (mix.material as THREE.ShaderMaterial).uniforms.uBloom.value = bloomOn ? 1 : 0;
    if (bloomOn && ready) {
      bloomSwap.clear();
      scene.traverse((o) => {
        if (!o.visible) return;
        const m = o as THREE.Mesh;
        if (o === bottle.root || o.type === 'Scene') return;
        if (m.isMesh || (o as THREE.Points).isPoints) {
          const part = bottle.meshPart.get(m) ?? -1;
          const glow = BLOOM_PARTS.has(part) || o.name === 'coil-glow' || o.name === 'dock-led-arc' || o.name === 'spectrometer-eye';
          if (glow) return;
          if (OCCLUDERS.has(part) && !o.userData.overlay) { bloomSwap.set(o, m.material as THREE.Material); m.material = black; }
          else { bloomSwap.set(o, true); o.visible = false; }
        }
      });
      const env = scene.environment; scene.environment = null;
      bloomComposer.render();
      scene.environment = env;
      for (const [o, v] of bloomSwap) { if (v === true) o.visible = true; else (o as THREE.Mesh).material = v as THREE.Material; }
    }
    const before = renderer.info.render.calls;
    composer.render();
    renderer.autoClear = false; renderer.render(hud.scene, hud.cam); renderer.autoClear = true;
    lastCalls = { scene: Math.max(0, renderer.info.render.calls - before), total: renderer.info.render.calls };
    sceneCalls = mainCallsProbe();
  }
  // scene-only draw calls (without bloom and full-screen passes), sampled for the §15 budget
  function mainCallsProbe() {
    if (!TEST || frames % 30 !== 1) return sceneCalls;
    const rt = new THREE.WebGLRenderTarget(8, 8); renderer.setRenderTarget(rt); renderer.info.reset(); renderer.render(scene, rig.cam); const c = renderer.info.render.calls; renderer.setRenderTarget(null); rt.dispose(); return c;
  }

  // ----- HUD labels: parts (C4), liquids (C3), floating copy (C5), the persistent CONCEPT · DEMO DATA tag
  function labels(_dt: number, _t: number) {
    const W = innerWidth, H = innerHeight;
    if (!ready) return;   // (the CONCEPT · DEMO DATA tag lives in the top bar now)
    // part label
    const pl = hud.label('part');
    const n = machine.id === 'C4' && machine.part ? machine.hover || machine.part : 0;   // the overview has its callouts
    if (n) {
      pl.set([{ t: PARTS[n][0], color: '#00E5FF', track: 0.06 }]);   // number + function are on the projection
      const p = hud.project(bottle.partCenter(n), rig.cam);
      const top = rig.portrait && hud.holoOpacity > 0.5 ? hud.rect.y + hud.rect.d + 24 : 24;   // never under the projection
      if (p) pl.place(Math.max(12, Math.min(p.x + 40, W - pl.cssW - 12)), Math.max(top, Math.min(p.y, H - 60)), W, H, 'left');
      pl.goal = p ? 1 : 0;
    } else pl.goal = 0;
    // liquid labels
    for (const it of sources.items) {
      const l = hud.label('src-' + it.id); const L = LIQUIDS[it.id as LiquidId];
      l.set([{ t: `${L.key}  ${L.name}`, color: '#F5F7FA', track: 0.05 }], 'center');
      const p = hud.project(it.mesh.position.clone().add(new THREE.Vector3(0, -0.024, 0)), rig.cam);
      if (p) l.place(p.x, p.y, W, H, 'center');
      l.goal = sources.opacity > 0.5 && !it.dragging && it.pouring === 0 ? 1 : 0;
    }
    // inside copy, floating in the liquid
    const pts = [[0.008, 0.16, -0.012], [-0.01, 0.125, -0.008], [0.006, 0.095, -0.014]];
    INSIDE_LINES.forEach((line, i) => {
      const l = hud.label('inside-' + i); l.set([{ t: line, color: i === 2 ? '#A9B0BA' : '#E8F7FA', track: 0.05, size: 18 }], 'center');
      const w = bottle.root.localToWorld(new THREE.Vector3(...(pts[i] as [number, number, number])).add(new THREE.Vector3(0, Math.sin(_t * 0.6 + i) * 0.002, 0)));
      const p = hud.project(w, rig.cam);
      if (p) l.place(Math.max(l.cssW / 2 + 8, Math.min(p.x, W - l.cssW / 2 - 8)), p.y, W, H, 'center');
      l.goal = machine.id === 'C5' && rig.diveP > 0.9 && !!p ? 1 : 0;
    });
    // (ESC TO SURFACE is the guide's Surface button now)
  }

  // ----- the clarity layer's view of the machine
  function uiView(t: number, now: number) {
    const m = machine; const hold = m.hold ? { part: m.hold.part, p: Math.min((now - m.hold.start) / m.hold.dur, 1) } : null;
    const hr = m.holdResult && now - m.holdResult.at < 1800 ? m.holdResult.kind : null;
    return {
      id: m.id, detent: m.detent, part: m.part, hover: m.hover, loading: byteP, hold, holdResult: hr, holdDone: m.holdDone,
      pour: m.pourState.kind, reading: m.pourState.kind !== 'empty' && t - m.pourState.at < 1.2, exploded: bottle.explode.target > 0.5,
      pair: m.pair, thirsty: m.thirsty, sound: sound.on, diving: rig.diveP, ready,
    };
  }

  // ----- exploded view: all 21 parts labelled, leaders to each part (both sides, so the projection steps aside)
  const axisPt = new THREE.Vector3(); const right = new THREE.Vector3();
  function callouts() {
    const on = ready && machine.id === 'C4' && !machine.part && bottle.explode.target > 0.5 && bottle.explode.x > 0.85;
    if (!on) { ui.callouts(null, 0, 0, { top: 0, bottom: 0 }); return; }
    const pts: Callout[] = [];
    for (let n = 1; n <= 21; n++) { const p = hud.project(bottle.partCenter(n), rig.cam); if (p) pts.push({ n, x: p.x, y: p.y }); }
    bottle.root.localToWorld(axisPt.set(0, 0.2, 0));
    const a = hud.project(axisPt, rig.cam); right.setFromMatrixColumn(rig.cam.matrixWorld, 0).multiplyScalar(0.05);
    const e = hud.project(axisPt.clone().add(right), rig.cam);
    if (!a || !e) { ui.callouts(null, 0, 0, { top: 0, bottom: 0 }); return; }
    ui.callouts(pts, a.x, Math.abs(e.x - a.x), { top: rig.insets.top + 8, bottom: innerHeight - rig.insets.bottom - 8 });
  }

  // ----- test hooks (only with ?test)
  if (TEST) {
    (window as any).__sb = {
      get state() { return machine.id; }, get detent() { return machine.detent; }, get ready() { return ready && machine.id !== 'S0'; },
      get tier() { return tier; }, get calls() { return { ...lastCalls, scene: sceneCalls }; },
      parts: () => [...bottle.parts.keys()].sort((a, b) => a - b), meshes: () => bottle.meshes.length,
      oledSum: () => oled.pixelSum(), emissive: () => bottle.oledMat.emissiveIntensity, aniso: () => oled.tex.anisotropy,
      screen: () => machine.screen(clock.elapsedTime), warnings: () => oled.warnings,
      holo: () => ({ opacity: hud.holoOpacity, wanted: hud.holoWanted, d: hud.D, oled: hud.oledDiameter }),
      camTarget: () => new THREE.Vector3(...rig.look.x).toArray(), camTargetGoal: () => rig.look.s.map((s) => s.target),
      partCenter: (n: number) => bottle.partCenter(n).toArray(), opacity: (n: number) => bottle.dimOf(n),
      lastTween: () => rig.lastTween, diveP: () => rig.diveP,
      labels: () => [...hud.labels].map(([k, l]) => [k, +l.opacity.toFixed(2), l.mesh.position.toArray().map((x) => Math.round(x))]), wobble: () => bottle.liquid.wobbleDeg, explode: () => bottle.explodeTime,
      liquid: () => ({ level: bottle.liquid.level.x, kind: bottle.liquid.kind, prof: { derived: bottle.liquid.prof.derived, rBody: bottle.liquid.prof.rBody, rNeck: bottle.liquid.prof.rNeck, floor: bottle.liquid.prof.floor } }),
      dispatch: (v: Verb) => dispatch(v), machine, loseContext: () => loseExt?.loseContext(), restoreContext: () => loseExt?.restoreContext(),
      lost: () => !document.getElementById('lost')!.hidden,
      setIdle: (ms: number) => { machine.lastInput = performance.now() - ms; },
      loadP: () => machine.loadProgress,
      mem: () => ({ heap: (performance as any).memory?.usedJSHeapSize ?? 0, ...renderer.info.memory }),
      /** Every screen variant the machine can draw + every HUD label string: the §2.4 word budget is counted on this. */
      allCopy: () => {
        const m = machine as any; const keep = { id: m.id, dial: m.dial, hold: m.hold, holdResult: m.holdResult, holdDone: { ...m.holdDone }, pourState: m.pourState, pair: m.pair, thirsty: m.thirsty, away: m.away, hover: m.hover, part: m.part, wakeAt: m.wakeAt };
        const t = clock.elapsedTime, now = performance.now(); const out: any[] = [];
        const reset = () => { Object.assign(m, { hold: null, holdResult: null, holdDone: { grip: false, sweat: false }, pourState: { kind: 'empty', at: -10 }, pair: 'idle', thirsty: false, away: null, hover: 0, part: 0, wakeAt: -10 }); };
        const grab = (id: string, set: () => void = () => {}) => { reset(); m.id = id; set(); out.push(machine.screen(t)); };
        for (let d = 0; d < 8; d++) grab('S1', () => { m.dial = d; });
        for (const id of ['C1', 'C2']) { grab(id); grab(id, () => { m.hold = { part: id === 'C1' ? 'strips' : 'pad', start: now - 500, dur: 2000, auto: true }; }); grab(id, () => { m.holdResult = { kind: 'abort', at: now }; }); grab(id, () => { m.holdDone = { grip: true, sweat: true }; }); }
        for (const k of ['empty', 'water', 'electrolyte', 'protein']) { grab('C3', () => { m.pourState = { kind: k, at: -10 }; }); grab('C3', () => { m.pourState = { kind: k, at: t }; }); }
        grab('C4'); for (let n = 1; n <= 21; n++) { grab('C4', () => { m.hover = n; }); grab('C4', () => { m.hover = n; m.part = n; }); }
        for (const p of ['idle', 'sending', 'sent', 'demo', 'error']) grab('C6', () => { m.pair = p; });
        grab('C5'); grab('E404'); grab('S1', () => { m.wakeAt = t; }); grab('S1', () => { m.thirsty = true; }); grab('S1', () => { m.away = { hiddenAt: 0, backAt: now, gone: 120000 }; });
        Object.assign(m, keep);
        const strings = new Set<string>();
        for (const s of out) for (const x of [s.label, s.hero && s.unit ? `${s.hero} ${s.unit}` : s.hero, ...(s.rows ?? []).map((r: string[]) => r.filter(Boolean).join(' ')), ...(s.foot ?? []), s.demo ? FIXED.demo : '']) if (x) strings.add(x);
        for (let n = 1; n <= 21; n++) strings.add(PARTS[n][0]);
        for (const L of Object.values(LIQUIDS)) strings.add(`${L.key}  ${L.name}`);
        INSIDE_LINES.forEach((l) => strings.add(l)); strings.add(FIXED.concept); strings.add(FIXED.surface);
        return { screens: out.length, strings: [...strings] };
      },
      ui: () => ({ say: document.getElementById('ui-say')?.textContent ?? '', callouts: ui.calloutsOn ? ui.calloutRects() : [], insets: ui.insets(), holo: hud.holoOpacity > 0.5 ? hud.rect : null }),
      labelText: () => [...hud.labels.values()].filter((l) => l.opacity > 0.5).map((l) => (l as any).key as string),
    };
  }
}

boot().catch((e) => { console.error(e); showFallback('error'); });
