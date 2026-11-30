// Launch page: one three.js scene driven by scroll (Lenis smooth scroll -> GSAP ScrollTrigger progress -> choreo.ts),
// plus an ambient turntable when idle and a direct drag on the bottle that eases back to the scroll pose.
import '@fontsource/instrument-sans/latin-400.css';
import '@fontsource/instrument-sans/latin-500.css';
import '@fontsource/instrument-sans/latin-600.css';
import './styles.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { blobFreeImages } from './gltfImages';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { Bottle } from './bottle';
import { ACTS, pose, copyAlpha, oled, bezel, projAlpha, calloutAlpha, clamp, type Pose } from './choreo';
import { initForm } from './form';

gsap.registerPlugin(ScrollTrigger);
const html = document.documentElement;
const q = <T extends Element = HTMLElement>(s: string) => document.querySelector(s) as T;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const params = new URLSearchParams(location.search);
initForm();

function webglOK() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}
function fallback() { html.classList.remove('gl'); html.classList.add('no-gl'); (window as any).__sb = { ready: true, mode: 'fallback' }; }

if (!webglOK() || params.has('nogl')) fallback(); else boot().catch((e) => { console.warn('3D view unavailable:', e); fallback(); });

async function boot() {
  html.classList.add('gl');
  const canvas = q<HTMLCanvasElement>('#gl');
  const curtainBar = q('.curtain-bar i');
  const setLoad = (f: number) => { curtainBar.style.transform = `scaleX(${clamp(f).toFixed(3)})`; };

  // ------------------------------------------------------------------ frame state (declared before the first applyFrame)
  let dragging = false, lastX = 0, lastY = 0, userYaw = 0, userPitch = 0, releasedAt = -1e9, scrollSinceRelease = false;
  let lastActive = performance.now(), lastScrollY = scrollY, hoverAt = 0;
  const rotM = new THREE.Matrix4(); const tgt = new THREE.Vector3(); const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  let ambient = 0, shown = false;
  // ------------------------------------------------------------------ renderer
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;   // clarity pass (was 1.25): with the 0.9 OLED emissive the screen sits at ~1.0x, no edge blow-out
  const DPR_CAP = Math.min(window.devicePixelRatio || 1, 2);
  let dpr = DPR_CAP;
  renderer.setPixelRatio(dpr);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050608);
  const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.01, 20);
  const resize = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; };
  resize(); addEventListener('resize', resize);

  // ------------------------------------------------------------------ lights: Cycles-matched HDR + two vertical rim strips + soft key
  RectAreaLightUniformsLib.init();
  const strip = (color: number, intensity: number, pos: [number, number, number]) => {
    const l = new THREE.RectAreaLight(color, intensity, 0.14, 1.1);
    l.position.set(...pos); l.lookAt(0, 0.13, 0); scene.add(l); return l;
  };
  strip(0xdce8ff, 2.2, [-1.2, 0.4, -0.8]);
  strip(0xffffff, 1.8, [1.3, 0.3, -0.7]);
  const key = new THREE.DirectionalLight(0xffffff, 0.8); key.position.set(0.2, 1.4, 1.0); scene.add(key);

  // ------------------------------------------------------------------ load: GLB (real byte progress), HDR, OLED faces
  const lowMem = ((navigator as any).deviceMemory ?? 8) <= 4;
  const tier = params.get('tier') === 'lo' || params.get('tier') === 'hi' ? params.get('tier')! : (Math.max(screen.width, screen.height) < 900 || lowMem ? 'lo' : 'hi');
  const manifest = await fetch('models/manifest.json').then((r) => r.json()).catch(() => ({} as Record<string, number>));
  // artifact build (vite --mode artifact): that host serves no .glb/.hdr and allows no blob: fetches or WASM, so the same
  // bytes ship as .wasm files, textures decode without blob: URLs, and the models carry no meshopt compression
  const ART = import.meta.env.MODE === 'artifact', bin = ART ? '.wasm' : '';
  const loader = new GLTFLoader();
  if (ART) blobFreeImages(loader);
  else loader.setMeshoptDecoder((await import('three/examples/jsm/libs/meshopt_decoder.module.js')).MeshoptDecoder);
  const gltfP = loader.loadAsync(`models/bottle.${tier}.glb${bin}`, (e) => setLoad(0.92 * e.loaded / (e.total || manifest[tier] || 2e6)));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envP = new RGBELoader().loadAsync(`env/studio_small_08_1k.hdr${bin}`).then((hdr) => { const t = pmrem.fromEquirectangular(hdr).texture; hdr.dispose(); return t; });
  const texL = new THREE.TextureLoader();
  const oledP = Promise.all(['oled_01_telemetry', 'oled_02_fueling', 'oled_03_recovery'].map((n) => texL.loadAsync(`oled/${n}.png`).then((t) => {
    t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t;
  })));
  const [gltf, env, oledTex] = await Promise.all([gltfP, envP, oledP]);
  scene.environment = env;
  const bottle = new Bottle(gltf, env, oledTex, renderer.capabilities.getMaxAnisotropy());
  scene.add(bottle.root);                                  // in the scene before compileAsync, so every program compiles now
  setLoad(0.96);
  applyFrame(0, 0);
  await renderer.compileAsync(scene, camera);
  setLoad(1);
  renderer.render(scene, camera);

  // ------------------------------------------------------------------ scroll: Lenis -> ScrollTrigger progress
  const lenis = reduced ? null : new Lenis({ lerp: 0.085, smoothWheel: true, wheelMultiplier: 0.9 });
  let progress = 0;
  const track = q('#track');
  const st = ScrollTrigger.create({ trigger: track, start: 'top top', end: 'bottom bottom', onUpdate: (s) => { progress = s.progress; } });
  if (lenis) { lenis.on('scroll', ScrollTrigger.update); }
  gsap.ticker.lagSmoothing(0);
  const scrollMax = () => Math.max(1, document.documentElement.scrollHeight - innerHeight);
  const goTo = (p: number, immediate = false) => {
    const y = p * scrollMax();
    if (lenis) lenis.scrollTo(y, { immediate, duration: 1.8, easing: (t: number) => 1 - Math.pow(1 - t, 3) });
    else window.scrollTo({ top: y, behavior: immediate || reduced ? 'auto' : 'smooth' });
  };
  const targets: Record<string, number> = { specs: ACTS[5][0] + 0.06, reserve: 1, hero: 0 };
  document.querySelectorAll<HTMLAnchorElement>('a[href^="#act-"]').forEach((a) => a.addEventListener('click', (e) => {
    const k = a.dataset.goto || (a.getAttribute('href') === '#act-hero' ? 'hero' : '');
    if (!(k in targets)) return;
    e.preventDefault(); goTo(targets[k]); history.replaceState(null, '', a.getAttribute('href'));
    if (k === 'reserve') { const panel = q('#act-specs .copy'); panel.scrollTo({ top: panel.scrollHeight, behavior: reduced ? 'auto' : 'smooth' }); }
  }));
  const hashKey = { '#act-specs': 'specs', '#act-reserve': 'reserve' }[location.hash];
  if (hashKey) goTo(targets[hashKey], true);

  // ------------------------------------------------------------------ direct inspection: drag on the bottle
  const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2();
  const hit = (x: number, y: number) => { ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); return ray.intersectObjects(bottle.meshes, false).length > 0; };
  canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || !hit(e.clientX, e.clientY)) return;
    dragging = true; lastX = e.clientX; lastY = e.clientY; canvas.setPointerCapture(e.pointerId); canvas.classList.add('grabbing');
    lastActive = performance.now();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (dragging) {
      userYaw += (e.clientX - lastX) * 0.009; userPitch = clamp(userPitch + (e.clientY - lastY) * 0.005, -0.35, 0.35);
      lastX = e.clientX; lastY = e.clientY; lastActive = performance.now(); return;
    }
    if (e.pointerType === 'mouse' && performance.now() - hoverAt > 90) { hoverAt = performance.now(); canvas.classList.toggle('grab', hit(e.clientX, e.clientY)); }
  });
  const release = () => { if (!dragging) return; dragging = false; releasedAt = performance.now(); scrollSinceRelease = false; canvas.classList.remove('grabbing'); };
  canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);

  // ------------------------------------------------------------------ overlays
  const acts = [...document.querySelectorAll<HTMLElement>('.act')];
  const copies = acts.map((a) => a.querySelector<HTMLElement>('.copy')!);
  const proj = q('#proj'); const projImgs = [...proj.querySelectorAll<HTMLImageElement>('img')];
  const beam = q<SVGPolygonElement>('#beam polygon'); const beamGrad = q<SVGLinearGradientElement>('#beam-g');
  const leaders = q<SVGSVGElement>('#leaders');
  const callouts = [...document.querySelectorAll<HTMLElement>('.callouts li')];
  const SVGNS = 'http://www.w3.org/2000/svg';
  const lines = callouts.map(() => {
    const g = document.createElementNS(SVGNS, 'g'); const path = document.createElementNS(SVGNS, 'path'); const dot = document.createElementNS(SVGNS, 'circle');
    path.setAttribute('pathLength', '100'); dot.setAttribute('r', '1.5'); g.append(path, dot); leaders.append(g); return { g, path, dot };
  });
  const cue = q('.scroll-cue');
  const last = new Map<HTMLElement | Element, string>();
  const css = (el: HTMLElement | SVGElement, key: string, val: string) => { const k = key + val; if (last.get(el as HTMLElement) === k) return; last.set(el as HTMLElement, k); (el.style as any)[key] = val; };
  const v3 = new THREE.Vector3(), v3b = new THREE.Vector3(), rim = new THREE.Vector3(), ax = new THREE.Vector3(), az = new THREE.Vector3();
  const toScreen = (w: THREE.Vector3) => { v3b.copy(w).project(camera); return { x: (v3b.x + 1) / 2 * innerWidth, y: (1 - v3b.y) / 2 * innerHeight, front: v3b.z < 1 }; };

  // ------------------------------------------------------------------ frame
  function applyFrame(p: number, t: number, dt = 0) {
    const phone = innerWidth < 900;
    const P: Pose = pose(p);
    // ambient turntable after 2.5 s without scroll or drag; micro-drift always (none with reduced motion)
    const idle = !dragging && performance.now() - lastActive > 2500 && !reduced;
    ambient += ((idle ? 1 : 0) - ambient) * Math.min(1, dt * (idle ? 0.8 : 4));
    const amb = reduced ? 0 : ambient * 0.16 * Math.sin(t * 2 * Math.PI / 18) + 0.025 * Math.sin(t * 0.35);
    if (!dragging && (scrollSinceRelease || performance.now() - releasedAt > 1600)) { const k = Math.exp(-dt * 3.2); userYaw *= k; userPitch *= k; }
    euler.set(P.rx + userPitch, P.ry + amb + userYaw, 0); bottle.root.rotation.copy(euler);
    bottle.root.position.y = bottle.pivotY + (reduced ? 0 : 0.0012 * Math.sin(t * 0.6));
    bottle.setExplode(P.explode, P.base);
    bottle.setBezel(bezel(p));
    bottle.setOled(oled(p));
    // camera: target follows the scripted pose only (drag turns the bottle in view)
    euler.set(P.rx, P.ry, 0); rotM.makeRotationFromEuler(euler);
    tgt.set(P.tx, P.ty - bottle.pivotY, P.tz).applyMatrix4(rotM); tgt.y += bottle.pivotY;
    // phone: the bottle lives between the header (64 px) and the top of the copy panel (56% of the height)
    const regTop = 64, regBot = innerHeight * 0.56;
    const h = phone ? P.mh * innerHeight / (regBot - regTop) : P.h;
    const dist = (h / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const el = THREE.MathUtils.degToRad(P.el);
    camera.position.set(tgt.x, tgt.y + dist * Math.sin(el), tgt.z + dist * Math.cos(el));
    camera.lookAt(tgt); camera.updateProjectionMatrix();
    const sx = phone ? P.msx : P.sx, sy = phone ? 1 - (regTop + regBot) / innerHeight : 0;
    camera.projectionMatrix.elements[8] = -sx; camera.projectionMatrix.elements[9] = -sy;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();
    bottle.root.updateMatrixWorld(true);
    if (!shown) return;
    overlays(p, phone);
  }

  function overlays(p: number, phone: boolean) {
    const W = innerWidth, H = innerHeight;
    // copy blocks
    acts.forEach((a, i) => {
      const al = copyAlpha(i, p); const c = copies[i];
      css(c, 'opacity', al.toFixed(3)); css(c, 'visibility', al > 0.001 ? 'visible' : 'hidden');
      c.style.setProperty('--dy', `${((1 - al) * 18).toFixed(1)}px`);
      a.classList.toggle('on', al > 0.5);
    });
    // projection circle + beam
    const pa = projAlpha(p);
    css(proj, 'opacity', pa.toFixed(3)); css(beam as unknown as SVGElement, 'opacity', pa.toFixed(3));
    if (pa > 0.001) {
      const w = oled(p); projImgs.forEach((im, i) => css(im, 'opacity', (i === 0 ? 1 : w[i]).toFixed(3)));
      const D = phone ? Math.min(0.40 * W, 0.24 * H) : clamp(0.22 * W, 220, 340);
      const cx = phone ? W * 0.75 : W * 0.815, cy = phone ? H * 0.56 * 0.30 + 20 : H * 0.34;
      css(proj, 'width', D + 'px'); css(proj, 'height', D + 'px');
      css(proj, 'transform', `translate3d(${(cx - D / 2).toFixed(1)}px, ${(cy - D / 2).toFixed(1)}px, 0)`);
      // beam tangents start on the sapphire glass rim itself (r 23.5 mm): its two extreme points across the beam
      bottle.partCenter('P19_DisplayGlass', v3); const s = toScreen(v3);
      const ux = cx - s.x, uy = cy - s.y, ul = Math.hypot(ux, uy) || 1, nx = -uy / ul, ny = ux / ul;
      ax.setFromMatrixColumn(bottle.root.matrixWorld, 0).normalize(); az.setFromMatrixColumn(bottle.root.matrixWorld, 2).normalize();
      let hi = { x: s.x, y: s.y }, lo = hi, dHi = -Infinity, dLo = Infinity;
      for (let k = 0; k < 48; k++) {
        const th = k / 48 * Math.PI * 2;
        rim.copy(v3).addScaledVector(ax, 0.0235 * Math.cos(th)).addScaledVector(az, 0.0235 * Math.sin(th));
        const r2 = toScreen(rim); const d = (r2.x - s.x) * nx + (r2.y - s.y) * ny;
        if (d > dHi) { dHi = d; hi = r2; } if (d < dLo) { dLo = d; lo = r2; }
      }
      const pts = [[hi.x, hi.y], [cx + nx * D / 2, cy + ny * D / 2], [cx - nx * D / 2, cy - ny * D / 2], [lo.x, lo.y]];
      beam.setAttribute('points', pts.map((q2) => q2.map((n) => n.toFixed(1)).join(',')).join(' '));
      beamGrad.setAttribute('x1', s.x.toFixed(1)); beamGrad.setAttribute('y1', s.y.toFixed(1)); beamGrad.setAttribute('x2', cx.toFixed(1)); beamGrad.setAttribute('y2', cy.toFixed(1));
    }
    // act 4 callouts: alternating right / left, horizontal hairline leaders (pathLength 100), never closer than 40 px to an edge
    const ca = calloutAlpha(p);
    const M = 40, copyR = copies[3].offsetLeft + copies[3].offsetWidth;
    callouts.forEach((li, i) => {
      const L = lines[i];
      if (ca <= 0.001) { css(li, 'opacity', '0'); css(L.g as unknown as SVGElement, 'opacity', '0'); return; }
      bottle.partCenter(li.dataset.part!, v3); const a = toScreen(v3);
      const right = i % 2 === 0; const lw = li.offsetWidth;
      // desktop: 150 px leaders, shortened where needed to keep left labels clear of the copy and all labels 40 px in
      // phone: one line each, 24 px from the stack
      let g = phone ? 24 : 150;
      if (!phone) g = right ? Math.min(g, W - M - lw - a.x) : Math.min(g, a.x - lw - Math.max(M, copyR + 32));
      g = Math.max(g, 16);
      const x = clamp(right ? a.x + g : a.x - g - lw, M, W - M - lw);
      const end = right ? x - 8 : x + li.offsetWidth + 8;
      css(li, 'transform', `translate3d(${x.toFixed(1)}px, ${(a.y - li.offsetHeight / 2).toFixed(1)}px, 0)`); css(li, 'opacity', ca.toFixed(3));
      L.path.setAttribute('d', `M${a.x.toFixed(1)},${a.y.toFixed(1)}H${end.toFixed(1)}`);
      L.path.style.strokeDashoffset = (100 * (1 - ca)).toFixed(1);
      L.dot.setAttribute('cx', a.x.toFixed(1)); L.dot.setAttribute('cy', a.y.toFixed(1));
      css(L.g as unknown as SVGElement, 'opacity', ca.toFixed(3));
    });
  }

  // ------------------------------------------------------------------ adaptive DPR (both directions)
  // Drops need two slow 1 s windows in a row (one scroll hitch no longer costs resolution); recovery needs two
  // steady windows at >= 54 fps (was three in a row above 57, which a 55-57 fps machine never reached), and a
  // middling window only pauses the count instead of resetting it. 0.25 steps, 2 s between changes.
  let frames = 0, winStart = performance.now(), good = 0, bad = 0, lastChange = 0;
  function adapt(now: number) {
    frames++; const el = now - winStart; if (el < 1000) return;
    const fps = frames * 1000 / el; frames = 0; winStart = now;
    if (document.hidden || now - t0 < 2500 || params.has('fixdpr')) { good = bad = 0; return; }
    if (fps < 45) { bad++; good = 0; } else if (fps >= 54) { good++; bad = 0; } else bad = 0;
    if (now - lastChange < 2000) return;
    let next = dpr;
    if (bad >= 2 && dpr > 1) next = Math.max(1, dpr - 0.25);
    else if (good >= 2 && dpr < DPR_CAP) next = Math.min(DPR_CAP, dpr + 0.25);
    if (next !== dpr) { dpr = next; good = bad = 0; lastChange = now; renderer.setPixelRatio(dpr); resize(); }
  }

  const t0 = performance.now(); let prevT = t0;
  shown = true;
  const curtain = q('#curtain'); curtain.classList.add('out'); setTimeout(() => { curtain.hidden = true; }, 450);
  gsap.ticker.add((time) => {
    const now = performance.now(); const dt = Math.min(0.25, (now - prevT) / 1000); prevT = now;
    lenis?.raf(time * 1000);
    if (scrollY !== lastScrollY) { lastScrollY = scrollY; lastActive = now; scrollSinceRelease = true; if (scrollY > 8) cue.classList.add('gone'); }
    applyFrame(progress, (now - t0) / 1000, dt);
    renderer.render(scene, camera);
    adapt(now);
  });

  (window as any).__sb = {
    ready: true, mode: 'webgl', tier,
    progress: () => progress,
    dpr: () => dpr,
    goTo: (p: number) => { goTo(p, true); st.refresh(); ScrollTrigger.update(); },
    rects: () => ({
      copy: copies.map((c) => { const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, o: +getComputedStyle(c).opacity }; }),
      callouts: callouts.map((c) => { const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, o: +getComputedStyle(c).opacity }; }),
      proj: (() => { const r = proj.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, o: +getComputedStyle(proj).opacity }; })(),
      bottle: (() => { const b = new THREE.Box3().setFromObject(bottle.model); const pts = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => toScreen(new THREE.Vector3(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z)));
        const xs = pts.map((q2) => q2.x), ys = pts.map((q2) => q2.y); return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }; })(),
    }),
    drag: (dx: number) => { userYaw += dx * 0.009; releasedAt = performance.now(); scrollSinceRelease = false; },
    yaw: () => userYaw,
  };
}
