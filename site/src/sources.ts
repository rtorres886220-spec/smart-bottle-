// C3 POUR: three floating liquid sources. Drag one into the neck (or press 1/2/3).
import * as THREE from 'three';
import { LIQUIDS, LiquidId } from './copy';
import { Spring3 } from './spring';

const vert = 'varying vec3 vW; varying vec3 vN; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*w; }';
const frag = `uniform vec3 uColor; uniform float uAlpha; uniform float uOpacity; varying vec3 vW; varying vec3 vN;
void main(){ vec3 V = normalize(cameraPosition - vW); float f = pow(1.0 - abs(dot(V, normalize(vN))), 2.0);
gl_FragColor = vec4(uColor * (0.3 + 1.1 * f) + vec3(0.15) * pow(f, 6.0), min(1.0, uAlpha + 0.5 * f) * uOpacity);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

interface Item { id: LiquidId; mesh: THREE.Mesh; home: THREE.Vector3; pos: Spring3; scale: number; dragging: boolean; pouring: number; }

export class Sources {
  readonly group = new THREE.Group();
  readonly items: Item[] = [];
  opacity = 0; show = false;
  private ray = new THREE.Raycaster();

  constructor(scene: THREE.Scene) {
    this.group.name = 'liquid-sources'; scene.add(this.group);
    (Object.keys(LIQUIDS) as LiquidId[]).forEach((id, i) => {
      const L = LIQUIDS[id];
      const mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, uniforms: { uColor: { value: new THREE.Color(L.color) }, uAlpha: { value: L.alpha }, uOpacity: { value: 0 } } });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.014, 32, 24), mat); mesh.name = 'source-' + id;
      const home = new THREE.Vector3(-0.115, 0.235 - i * 0.065, 0.03);
      mesh.position.copy(home); this.group.add(mesh);
      this.items.push({ id, mesh, home, pos: new Spring3(home.toArray(), 9, 0.7), scale: 1, dragging: false, pouring: 0 });
    });
  }

  at(x: number, y: number, cam: THREE.Camera, w: number, h: number): LiquidId | null {
    if (this.opacity < 0.5) return null;
    this.ray.setFromCamera(new THREE.Vector2(x / w * 2 - 1, -(y / h) * 2 + 1), cam);
    const hit = this.ray.intersectObjects(this.items.map((i) => i.mesh), false)[0];
    return hit ? this.items.find((i) => i.mesh === hit.object)!.id : null;
  }

  drag(id: LiquidId, x: number, y: number, cam: THREE.Camera, w: number, h: number) {
    const it = this.items.find((i) => i.id === id)!; it.dragging = true;
    this.ray.setFromCamera(new THREE.Vector2(x / w * 2 - 1, -(y / h) * 2 + 1), cam);
    const n = new THREE.Vector3(); cam.getWorldDirection(n);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, it.home);
    const p = new THREE.Vector3(); if (this.ray.ray.intersectPlane(plane, p)) it.pos.set(p.toArray());
  }

  /** true when released over the neck (within 70 px of its projection). */
  drop(id: LiquidId, x: number, y: number, neck: THREE.Vector3, cam: THREE.Camera, w: number, h: number) {
    const it = this.items.find((i) => i.id === id)!; it.dragging = false;
    const s = neck.clone().project(cam); const nx = (s.x + 1) / 2 * w, ny = (1 - s.y) / 2 * h;
    const ok = Math.hypot(nx - x, ny - y) < 70;
    if (ok) this.pourInto(id, neck); else it.pos.to(it.home.toArray());
    return ok;
  }

  pourInto(id: LiquidId, neck: THREE.Vector3) { const it = this.items.find((i) => i.id === id)!; it.pos.to(neck.toArray()); it.pouring = 1; }

  update(dt: number) {
    this.opacity += ((this.show ? 1 : 0) - this.opacity) * (1 - Math.exp(-dt * 8));
    this.group.visible = this.opacity > 0.01;
    for (const it of this.items) {
      if (!it.dragging) it.pos.step(dt);
      if (it.pouring > 0) { it.pouring = Math.max(0, it.pouring - dt * 2.2); it.scale = it.pouring; if (it.pouring === 0) { it.pos.set(it.home.toArray()); it.scale = 0.01; } }
      else it.scale += (1 - it.scale) * (1 - Math.exp(-dt * 6));
      it.mesh.position.set(...(it.pos.x as [number, number, number]));
      it.mesh.scale.setScalar(Math.max(it.scale, 0.001));
      (it.mesh.material as THREE.ShaderMaterial).uniforms.uOpacity.value = this.opacity;
    }
  }
}
