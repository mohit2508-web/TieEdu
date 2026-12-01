import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

/**
 * Agent City (W4, owner's choice: light low-poly 3D, Roblox / Monument Valley
 * style, no heavy assets). A floating island with one district per place in
 * the Agent Lab; the learner's own bot walks to the district they tap. Load
 * with next/dynamic (ssr: false). It pauses when hidden or off screen, keeps
 * still for reduced motion, and calls onFail when WebGL is not available so
 * the page can show the simple 2D map instead.
 */

export interface CityDistrict {
  id: 'home' | 'city' | 'school' | 'canteen' | 'arena' | 'arcade' | 'team' | 'gallery';
  name: string;
  /** 0 to 100, drawn as a ring under the district. */
  progress: number;
  /** The district to go to next glows. */
  next?: boolean;
}

export interface AgentCity3DProps {
  districts: CityDistrict[];
  selected: string | null;
  onSelect: (id: CityDistrict['id']) => void;
  /** Body, shade and trim colours of the learner's bot. */
  bot: { body: string; shade: string; trim: string };
  onFail?: () => void;
  onGlitch?: (caught: number) => void;
  className?: string;
  label: string;
}

const G = 0.6;
const POS: Record<CityDistrict['id'], [number, number]> = {
  home: [-7, -7],
  city: [0, -10.6],
  school: [7, -7],
  canteen: [7, 7],
  arena: [-7, 7],
  arcade: [0, 10.6],
  team: [-11, 0.2],
  gallery: [11, 0.2],
};

export default function AgentCity3D({ districts, selected, onSelect, bot, onFail, onGlitch, className, label }: AgentCity3DProps) {
  const host = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const api = useRef<{ select: (id: string | null, walk: boolean) => void } | null>(null);
  const cb = useRef({ onSelect, onGlitch });
  cb.current = { onSelect, onGlitch };

  useEffect(() => {
    const el = host.current;
    const lblHost = labels.current;
    if (!el || !lblHost) return;
    let disposed = false;
    let raf = 0;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const lite = window.matchMedia('(max-width: 640px)').matches || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: !lite, alpha: true, powerPreference: 'high-performance' });
    } catch {
      onFail?.();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lite ? 1.5 : 2));
    renderer.shadowMap.enabled = !lite;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(renderer.domElement);
    const canvas = renderer.domElement;
    canvas.style.touchAction = 'none';
    canvas.setAttribute('aria-hidden', 'true');

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xfff3df, 60, 120);
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 400);
    scene.add(new THREE.HemisphereLight(0xfff6e6, 0x9bc3a0, 1.15));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(14, 24, 10);
    sun.castShadow = !lite;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 70 });
    scene.add(sun);

    // helpers (flat-shaded low poly)
    const mat = (c: number, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, flatShading: true, ...o });
    const mesh = (g: THREE.BufferGeometry, c: number, o?: THREE.MeshStandardMaterialParameters) => {
      const m = new THREE.Mesh(g, mat(c, o));
      m.castShadow = !lite;
      m.receiveShadow = !lite;
      return m;
    };
    const box = (w: number, h: number, d: number, c: number, o?: THREE.MeshStandardMaterialParameters) => mesh(new THREE.BoxGeometry(w, h, d), c, o);
    const cyl = (a: number, b: number, h: number, c: number, s = 12, o?: THREE.MeshStandardMaterialParameters) => mesh(new THREE.CylinderGeometry(a, b, h, s), c, o);
    const cone = (r: number, h: number, c: number, s = 8) => mesh(new THREE.ConeGeometry(r, h, s), c);
    const sph = (r: number, c: number, o?: THREE.MeshStandardMaterialParameters) => mesh(new THREE.SphereGeometry(r, lite ? 10 : 16, lite ? 8 : 12), c, o);
    const at = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number) => {
      o.position.set(x, y, z);
      return o;
    };
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

    // island, water, roads, trees
    const island = new THREE.Group();
    scene.add(island);
    island.add(at(cyl(15, 15.4, 1.2, 0x8fd16f, 48), 0, 0, 0));
    island.add(at(cyl(15.4, 10, 4, 0xb4875a, 48), 0, -2.6, 0));
    island.add(at(cyl(10, 4, 3, 0x9a6f46, 48), 0, -6, 0));
    const water = mesh(new THREE.CircleGeometry(70, 48), 0x86cdf0, { roughness: 0.3, metalness: 0.1 });
    water.rotation.x = -Math.PI / 2;
    water.position.y = -3.4;
    water.castShadow = false;
    scene.add(water);
    island.add(at(box(27, 0.08, 2.4, 0xeedfc0), 0, G + 0.02, 0));
    island.add(at(box(2.4, 0.08, 27, 0xeedfc0), 0, G + 0.02, 0));
    for (let i = 0; i < 6; i++) island.add(at(box(0.35, 0.1, 2.2, 0xffffff), -1.4 + i * 0.55, G + 0.05, -4.2));
    const tree = (x: number, z: number, s: number) => {
      const g = new THREE.Group();
      g.add(at(cyl(0.15 * s, 0.2 * s, 0.8 * s, 0x8a5a33, 6), 0, 0.4 * s, 0));
      g.add(at(cone(0.8 * s, 1.6 * s, rnd() > 0.5 ? 0x3f9f5a : 0x2f8a4e, 7), 0, 1.4 * s, 0));
      g.position.set(x, G, z);
      island.add(g);
    };
    for (let i = 0; i < (lite ? 24 : 46); i++) {
      const a = rnd() * Math.PI * 2;
      const r = 12.4 + rnd() * 2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (Math.abs(x) > 1.8 && Math.abs(z) > 1.8) tree(x, z, 0.7 + rnd() * 0.6);
    }

    // districts
    const house = (g: THREE.Group, w: number, h: number, d: number, wall: number, roof: number, ox = 0, oz = 0) => {
      g.add(at(box(w, h, d, wall), ox, h / 2, oz));
      const r = cone(Math.max(w, d) * 0.78, h * 0.7, roof, 4);
      r.rotation.y = Math.PI / 4;
      g.add(at(r, ox, h + h * 0.35, oz));
    };
    const spinners: THREE.Object3D[] = [];
    const BUILD: Record<CityDistrict['id'], (g: THREE.Group) => void> = {
      home: (g) => {
        house(g, 3.2, 2.2, 2.6, 0xffe3a3, 0xe0603a);
        g.add(at(box(0.7, 1.3, 0.1, 0x7a4b2a), 0, 0.65, 1.31));
        g.add(at(box(0.6, 0.6, 0.1, 0xbfe6ff), -0.95, 1.3, 1.31));
        g.add(at(box(0.6, 0.6, 0.1, 0xbfe6ff), 0.95, 1.3, 1.31));
        const dog = new THREE.Group();
        dog.add(at(box(0.6, 0.35, 0.3, 0xc0843d), 0, 0.3, 0));
        dog.add(at(box(0.3, 0.3, 0.3, 0xc0843d), 0.38, 0.5, 0));
        g.add(at(dog, 1.9, 0, 1.6));
      },
      city: (g) => {
        g.add(at(cyl(0.09, 0.09, 2.6, 0x3a3a3a, 8), 2.4, 1.3, 1.2));
        g.add(at(box(0.5, 1.2, 0.4, 0x2a2a2a), 2.4, 2.6, 1.2));
        [0xff4d3d, 0xffc83d, 0x3ddc6e].forEach((c, i) => g.add(at(sph(0.13, c, { emissive: c, emissiveIntensity: 0.6 }), 2.4, 3 - i * 0.38, 1.42)));
        const bus = new THREE.Group();
        bus.add(at(box(3, 1.2, 1.2, 0xffb020), 0, 0.85, 0));
        bus.add(at(box(2.6, 0.4, 1.22, 0xbfe6ff), 0, 1.1, 0));
        [-1, 1].forEach((s) => bus.add(at(cyl(0.28, 0.28, 1.3, 0x2a1e14, 12), s * 0.95, 0.28, 0).rotateX(Math.PI / 2)));
        g.add(at(bus, 0.2, 0, -1.4));
      },
      school: (g) => {
        g.add(at(box(4, 2.4, 2.8, 0xcfe6ff), 0, 1.2, 0));
        g.add(at(box(4.4, 0.4, 3.2, 0x2c3a85), 0, 2.6, 0));
        for (let i = 0; i < 4; i++) g.add(at(cyl(0.16, 0.16, 2.2, 0xffffff, 8), -1.5 + i, 1.1, 1.55));
        g.add(at(cyl(0.05, 0.05, 1.6, 0x444444, 6), 1.8, 3.6, -1));
        g.add(at(box(0.8, 0.5, 0.04, 0xffa41b), 2.2, 4.1, -1));
      },
      canteen: (g) => {
        g.add(at(box(3.4, 1.4, 2.2, 0xd4f0c8), 0, 0.7, 0));
        for (let i = 0; i < 6; i++) g.add(at(box(0.57, 0.12, 1.4, i % 2 ? 0xffffff : 0xe0603a), -1.43 + i * 0.57, 2.1, 0.6).rotateX(-0.25));
        g.add(at(box(3.4, 0.6, 0.12, 0xffffff), 0, 1.75, 1.12));
        [-1, 0, 1].forEach((i) => g.add(at(sph(0.22, 0xe8a33d), i * 0.9, 1.6, 1.5)));
      },
      arena: (g) => {
        g.add(at(cyl(2.6, 2.9, 1.4, 0x1f2a5c, 20), 0, 0.7, 0));
        g.add(at(cyl(2.1, 2.1, 1.45, 0x6aa84f, 20), 0, 0.75, 0));
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
          g.add(at(cyl(0.08, 0.08, 3.2, 0xdddddd, 6), Math.cos(a) * 2.7, 1.6, Math.sin(a) * 2.7));
          g.add(at(sph(0.22, 0xfff2a8, { emissive: 0xffe066, emissiveIntensity: 1 }), Math.cos(a) * 2.7, 3.25, Math.sin(a) * 2.7));
        }
        const cup = new THREE.Group();
        cup.add(at(cyl(0.35, 0.2, 0.6, 0xffc83d, 10), 0, 1.9, 0));
        cup.add(at(cyl(0.12, 0.12, 0.3, 0xffc83d, 8), 0, 1.5, 0));
        g.add(cup);
        spinners.push(cup);
      },
      arcade: (g) => {
        g.add(at(box(3.4, 2.4, 2.4, 0x7a2e12), 0, 1.2, 0));
        g.add(at(box(3.6, 0.5, 0.2, 0xff5c8a, { emissive: 0xff5c8a, emissiveIntensity: 0.8 }), 0, 2.2, 1.25));
        [-1, 0, 1].forEach((i) => g.add(at(box(0.6, 1, 0.5, [0x3b6ff0, 0x16a064, 0xffa41b][i + 1]), i * 0.9, 0.5, 1.5)));
      },
      team: (g) => {
        g.add(at(cyl(1.8, 1.9, 1.8, 0xeaf4f1, 14), 0, 0.9, 0));
        g.add(at(cone(2.1, 1.4, 0x0b4f4a, 14), 0, 2.5, 0));
        [0xe0603a, 0x5b3f9e, 0x16a064, 0xffa41b].forEach((c, i) => {
          const a = (i / 4) * Math.PI * 2;
          g.add(at(cyl(0.04, 0.04, 1.4, 0x7a4b2a, 6), Math.cos(a) * 2.2, 0.7, Math.sin(a) * 2.2));
          g.add(at(box(0.5, 0.32, 0.03, c), Math.cos(a) * 2.2 + 0.26, 1.2, Math.sin(a) * 2.2));
        });
      },
      gallery: (g) => {
        g.add(at(box(3.4, 0.3, 2.4, 0xf3ece0), 0, 0.15, 0));
        for (let i = 0; i < 4; i++) g.add(at(cyl(0.18, 0.18, 2, 0xffffff, 8), -1.2 + i * 0.8, 1.3, 1));
        g.add(at(box(3, 1.9, 1.6, 0xfaf6ef), 0, 1.25, -0.3));
        const roof = cone(2.4, 1, 0xc9a96e, 4);
        roof.rotation.y = Math.PI / 4;
        roof.scale.set(1, 1, 0.6);
        g.add(at(roof, 0, 2.7, 0));
      },
    };

    type D = { id: CityDistrict['id']; g: THREE.Group; ring: THREE.Mesh; glow: THREE.Mesh; x: number; z: number; el: HTMLButtonElement; next: boolean };
    const D: D[] = [];
    lblHost.innerHTML = '';
    for (const d of districts) {
      const [x, z] = POS[d.id];
      const g = new THREE.Group();
      g.position.set(x, G, z);
      BUILD[d.id](g);
      // a progress ring on the ground
      const ring = new THREE.Mesh(new THREE.RingGeometry(3.3, 3.6, 48, 1, 0, Math.max(0.001, (d.progress / 100) * Math.PI * 2)), new THREE.MeshBasicMaterial({ color: 0x5b3f9e, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
      g.add(ring);
      const glow = new THREE.Mesh(new THREE.RingGeometry(3.7, 4.1, 48), new THREE.MeshBasicMaterial({ color: 0xffa41b, transparent: true, opacity: d.next ? 0.85 : 0, side: THREE.DoubleSide }));
      glow.rotation.x = -Math.PI / 2;
      glow.position.y = 0.07;
      g.add(glow);
      g.traverse((o) => (o.userData.did = d.id));
      island.add(g);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ac-lbl${d.next ? ' ac-next' : ''}`;
      btn.textContent = d.next ? `★ ${d.name}` : d.name;
      btn.tabIndex = -1;
      btn.setAttribute('aria-hidden', 'true');
      btn.addEventListener('click', () => cb.current.onSelect(d.id));
      lblHost.appendChild(btn);
      D.push({ id: d.id, g, ring, glow, x, z, el: btn, next: !!d.next });
    }

    // the learner's bot
    const col = (h: string) => new THREE.Color(h).getHex();
    const me = new THREE.Group();
    me.add(at(box(1.1, 0.8, 0.85, col(bot.body), { roughness: 0.5, metalness: 0.2 }), 0, 1.45, 0));
    me.add(at(box(0.85, 0.32, 0.05, 0x2a1e14), 0, 1.5, 0.44));
    const eye = { emissive: 0x7fd3ff, emissiveIntensity: 1.2 };
    me.add(at(sph(0.08, 0x7fd3ff, eye), -0.2, 1.5, 0.48));
    me.add(at(sph(0.08, 0x7fd3ff, eye), 0.2, 1.5, 0.48));
    me.add(at(cyl(0.03, 0.03, 0.4, 0x2a1e14, 6), 0, 2.05, 0));
    me.add(at(sph(0.1, col(bot.trim), { emissive: col(bot.trim), emissiveIntensity: 0.4 }), 0, 2.28, 0));
    me.add(at(box(0.8, 0.65, 0.6, col(bot.shade), { roughness: 0.5, metalness: 0.2 }), 0, 0.75, 0));
    me.add(at(sph(0.1, col(bot.trim)), 0, 0.8, 0.31));
    const legs = [at(box(0.2, 0.42, 0.22, 0x8f9aa5), -0.2, 0.22, 0), at(box(0.2, 0.42, 0.22, 0x8f9aa5), 0.2, 0.22, 0)];
    legs.forEach((l) => me.add(l));
    me.position.set(0, G, 2);
    scene.add(me);
    const shadowDisc = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.15 }));
    shadowDisc.rotation.x = -Math.PI / 2;
    scene.add(shadowDisc);

    // Glitches to catch, just for fun
    const glitchCols = [0x8bd17c, 0xf7a6c8, 0xffd36e, 0xa6c8ff, 0xc9a6ff];
    const glitches = glitchCols.map((c, i) => {
      const g = new THREE.Group();
      g.add(sph(0.42, c, { roughness: 0.4 }));
      g.add(at(sph(0.08, 0x2a1e14), -0.15, 0.08, 0.36));
      g.add(at(sph(0.08, 0x2a1e14), 0.15, 0.08, 0.36));
      g.add(at(cone(0.08, 0.28, 0x2a1e14, 5), -0.2, 0.42, 0));
      g.add(at(cone(0.08, 0.28, 0x2a1e14, 5), 0.2, 0.42, 0));
      const a = (i / 5) * Math.PI * 2 + 0.6;
      const r = 4.2 + (i % 2) * 2.2;
      g.position.set(Math.cos(a) * r, G + 0.6, Math.sin(a) * r);
      g.traverse((o) => (o.userData.glitch = i));
      scene.add(g);
      return { g, alive: true, phase: i * 1.3, s: 1 };
    });
    let caught = 0;

    // camera orbit
    let theta = 0.75;
    let phi = 0.95;
    let radius = 34;
    let tTheta = theta;
    let tPhi = phi;
    let tRadius = radius;
    const look = new THREE.Vector3();
    const tLook = new THREE.Vector3();
    const size = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      tRadius = Math.max(tRadius, w < 640 ? 52 : 30);
      if (w < 640) tPhi = Math.min(tPhi, 0.8);
    };
    const ro = new ResizeObserver(size);
    ro.observe(el);
    size();

    const pointers = new Map<number, { x: number; y: number }>();
    let downAt: { x: number; y: number; t: number } | null = null;
    let lastPinch = 0;
    let idle = 0;
    const onDown = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      downAt = { x: e.clientX, y: e.clientY, t: performance.now() };
      idle = 0;
    };
    const onMove = (e: PointerEvent) => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const dNow = Math.hypot(a.x - b.x, a.y - b.y);
        if (lastPinch) tRadius = Math.min(60, Math.max(16, (tRadius * lastPinch) / dNow));
        lastPinch = dNow;
      } else {
        tTheta -= (e.clientX - p.x) * 0.006;
        tPhi = Math.min(1.3, Math.max(0.45, tPhi - (e.clientY - p.y) * 0.004));
      }
      p.x = e.clientX;
      p.y = e.clientY;
    };
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const pick = (cx: number, cy: number) => {
      const r = canvas.getBoundingClientRect();
      ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hits = ray.intersectObjects([...glitches.filter((q) => q.alive).map((q) => q.g), island], true);
      for (const h of hits) {
        if (h.object.userData.glitch !== undefined) {
          const q = glitches[h.object.userData.glitch];
          q.alive = false;
          caught++;
          cb.current.onGlitch?.(caught);
          return;
        }
        if (h.object.userData.did) {
          cb.current.onSelect(h.object.userData.did);
          return;
        }
      }
    };
    const onUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) lastPinch = 0;
      if (downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 6 && performance.now() - downAt.t < 500) pick(e.clientX, e.clientY);
      downAt = null;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      tRadius = Math.min(60, Math.max(16, tRadius * (1 + Math.sign(e.deltaY) * 0.08)));
      idle = 0;
    };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    // walking
    let path: THREE.Vector3[] = [];
    const front = (d: D) => new THREE.Vector3(d.x * 0.62, G, d.z * 0.62);
    const routeTo = (d: D) => {
      const from = me.position.clone();
      const to = front(d);
      const pts = [Math.abs(from.x) < Math.abs(from.z) ? new THREE.Vector3(0, G, from.z) : new THREE.Vector3(from.x, G, 0), new THREE.Vector3(0, G, 0), Math.abs(to.x) > Math.abs(to.z) ? new THREE.Vector3(to.x, G, 0) : new THREE.Vector3(0, G, to.z), to];
      path = pts.filter((p, i) => i === 0 || p.distanceTo(pts[i - 1]) > 0.2);
    };
    api.current = {
      select: (id, walk) => {
        const d = D.find((x) => x.id === id);
        D.forEach((x) => x.el.classList.toggle('ac-on', x.id === id));
        if (!d) return;
        tLook.set(d.x * 0.35, 0, d.z * 0.35);
        if (walk) {
          if (reduce) me.position.copy(front(d));
          else routeTo(d);
        }
      },
    };

    // pause off screen and in hidden tabs
    let visible = true;
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf) raf = requestAnimationFrame(frame);
    });
    io.observe(el);
    const onVis = () => {
      if (!document.hidden && visible && !raf) raf = requestAnimationFrame(frame);
    };
    document.addEventListener('visibilitychange', onVis);

    const clock = new THREE.Clock();
    const v = new THREE.Vector3();
    function frame() {
      raf = 0;
      if (disposed || !visible || document.hidden) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;
      idle += dt;
      if (!reduce && idle > 5 && !path.length) tTheta += dt * 0.06;
      theta += (tTheta - theta) * 0.08;
      phi += (tPhi - phi) * 0.08;
      radius += (tRadius - radius) * 0.08;
      look.lerp(tLook, 0.05);
      camera.position.set(look.x + radius * Math.sin(phi) * Math.sin(theta), radius * Math.cos(phi), look.z + radius * Math.sin(phi) * Math.cos(theta));
      camera.lookAt(look);
      if (path.length) {
        const target = path[0];
        v.subVectors(target, me.position);
        v.y = 0;
        const dist = v.length();
        if (dist < 0.08) path.shift();
        else {
          v.normalize();
          me.position.addScaledVector(v, Math.min(dist, dt * 4.2));
          me.rotation.y += (Math.atan2(v.x, v.z) - me.rotation.y) * 0.25;
        }
        const sw = Math.sin(t * 14) * 0.18;
        legs[0].position.y = 0.22 + Math.max(0, sw);
        legs[1].position.y = 0.22 + Math.max(0, -sw);
      } else legs.forEach((l) => (l.position.y = 0.22));
      me.position.y = G + (reduce ? 0 : Math.abs(Math.sin(t * 2.2)) * 0.06);
      shadowDisc.position.set(me.position.x, G + 0.03, me.position.z);
      if (!reduce) {
        water.position.y = -3.4 + Math.sin(t) * 0.05;
        spinners.forEach((s) => (s.rotation.y = t * 0.8));
        D.forEach((d) => {
          if (d.next) (d.glow.material as THREE.MeshBasicMaterial).opacity = 0.45 + Math.abs(Math.sin(t * 2.4)) * 0.5;
        });
      }
      glitches.forEach((q) => {
        if (!q.alive) {
          q.s = Math.max(0, q.s - dt * 4);
          q.g.scale.setScalar(q.s);
          q.g.position.y += dt * 3;
          return;
        }
        q.g.position.y = G + 0.5 + (reduce ? 0 : Math.abs(Math.sin(t * 3 + q.phase)) * 0.7);
        q.g.rotation.y = t * 1.5 + q.phase;
      });
      const w = el!.clientWidth;
      const h = el!.clientHeight;
      D.forEach((d) => {
        v.set(d.x, G + 3.6, d.z).project(camera);
        d.el.style.opacity = v.z < 1 ? '1' : '0';
        d.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px) translate(-50%, -100%)`;
      });
      renderer.render(scene, camera);
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('wheel', onWheel);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const mm = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mm)) mm.forEach((x) => x.dispose());
        else mm?.dispose?.();
      });
      renderer.dispose();
      canvas.remove();
      api.current = null;
    };
    // The city is rebuilt when its districts or the bot's colours change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(districts), bot.body, bot.shade, bot.trim]);

  // Selection from outside (the list or the card): the bot walks there.
  const first = useRef(true);
  useEffect(() => {
    api.current?.select(selected, !first.current);
    first.current = false;
  }, [selected]);

  return (
    <div className={`relative overflow-hidden ${className || ''}`} role="img" aria-label={label}>
      <div ref={host} className="absolute inset-0" data-testid="city-canvas" />
      <div ref={labels} className="pointer-events-none absolute inset-0 [&>*]:pointer-events-auto" />
    </div>
  );
}
