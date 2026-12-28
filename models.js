// 3D models for Forge Run, all original and built from code. Each function takes the kit made by makeKit().
function makeKit(THREE, mergeGeometries) {
  const steps = new THREE.DataTexture(new Uint8Array([46, 46, 46, 46, 46, 255, 255, 255]), 8, 1, THREE.RedFormat); // two tones: lit or in shadow, with a hard edge
  steps.minFilter = steps.magFilter = THREE.NearestFilter; steps.needsUpdate = true;
  const NOLINE = { outlineParameters: { visible: false } }, cache = new Map();
  const toon = (color, more) => {
    const key = color + JSON.stringify(more || 0);
    if (more && more.map) return new THREE.MeshToonMaterial({ color, gradientMap: steps, ...more });
    if (!cache.has(key)) cache.set(key, new THREE.MeshToonMaterial({ color, gradientMap: steps, ...more }));
    return cache.get(key);
  };
  const lit = (color, k = 0.7) => toon(color, { emissive: color, emissiveIntensity: k });
  const glow = color => { const key = "glow" + color; if (!cache.has(key)) { const m = new THREE.MeshBasicMaterial({ color, fog: false }); m.userData = NOLINE; cache.set(key, m); } return cache.get(key); };
  const plain = m => { m = m.clone(); m.userData = NOLINE; return m; }; // same material without an ink line
  let seed = 7; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  function add(to, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true; to.add(m); return m;
  }
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const tube = (a, b, h, n = 18) => new THREE.CylinderGeometry(a, b, h, n);
  const ball = (r, d = 3) => new THREE.IcosahedronGeometry(r, d);
  const pill = (r, h) => new THREE.CapsuleGeometry(r, h, 6, 14);
  function slab(points, depth, bevel = 0.08) { // a flat outline given thickness
    const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3 });
    g.translate(0, 0, -depth / 2); return g;
  }
  function wire(points, r = 0.05, n = 40) { return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), n, r, 8); }
  // Skin stretched over a row of cross-sections: how the curved bodies are made.
  function loft(rings, closed = true) {
    const m = rings[0].length, pos = [], idx = [], mid = rings.map(r => r.reduce((a, p) => [a[0] + p[0] / m, a[1] + p[1] / m, a[2] + p[2] / m], [0, 0, 0]));
    rings.forEach(r => r.forEach(p => pos.push(...p)));
    const last = closed ? m : m - 1;
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < last; k++) { const a = i * m + k, b = i * m + ((k + 1) % m), c = a + m, d = b + m; idx.push(a, c, b, b, c, d); }
    if (closed) for (const [i, flip] of [[0, false], [rings.length - 1, true]]) { const c = pos.length / 3; pos.push(...mid[i]); for (let k = 0; k < m; k++) { const a = i * m + k, b = i * m + ((k + 1) % m); flip ? idx.push(a, c, b) : idx.push(a, b, c); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx); g.computeVertexNormals();
    let out = 0; const n = g.attributes.normal; // turn it the right way round if the skin faces inwards
    rings.forEach((r, i) => r.forEach((p, k) => { const j = i * m + k; out += n.getX(j) * (p[0] - mid[i][0]) + n.getY(j) * (p[1] - mid[i][1]) + n.getZ(j) * (p[2] - mid[i][2]); }));
    if (out < 0 && closed) { for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; g.setIndex(idx); g.computeVertexNormals(); }
    return g;
  }
  const pw = (v, e) => Math.sign(v) * Math.abs(v) ** e;
  // One cross-section of a body: at z, half-width w, top and bottom heights, centre height.
  const section = ([z, w, top, bot, cy = 0], e = 1, a0 = 0, a1 = Math.PI * 2, n = 28) => Array.from({ length: n }, (_, k) => {
    const full = a1 - a0 > 6.28, a = a0 + ((a1 - a0) * k) / (full ? n : n - 1), s = Math.sin(a); return [w * pw(Math.cos(a), e), cy + (s > 0 ? top : bot) * pw(s, e), z];
  });
  // Join everything that shares a material, so a whole town costs a few dozen draw calls.
  function bake(group, keep = []) {
    group.updateMatrixWorld(true); const inv = group.matrixWorld.clone().invert(), by = new Map(), gone = [];
    group.traverse(o => { if (!o.isMesh) return; for (let p = o; p; p = p.parent) if (keep.includes(p)) return; const k = o.material.uuid + (o.castShadow ? 1 : 0); if (!by.has(k)) by.set(k, { mat: o.material, cast: o.castShadow, geos: [] }); let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); for (const n of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(n)) g.deleteAttribute(n); g.clearGroups(); g.applyMatrix4(inv.clone().multiply(o.matrixWorld)); by.get(k).geos.push(g); gone.push(o); });
    gone.forEach(o => o.removeFromParent());
    for (const { mat, cast, geos } of by.values()) { const m = new THREE.Mesh(mergeGeometries(geos), mat); m.castShadow = cast; m.receiveShadow = true; group.add(m); }
    return group;
  }
  // A lumpy cluster of balls, and the same cluster swollen a little to make its ink line.
  function lumps(n, detail, line) {
    const parts = [[0, 0, 0, 0.72]]; for (let i = 1; i < n; i++) { const a = i * 2.4, y = ((i * 0.618) % 1) * 1.3 - 0.5, r = Math.sqrt(Math.max(0, 1 - y * y)) * 0.62; parts.push([Math.cos(a) * r, y * 0.6, Math.sin(a) * r, 0.34 + ((i * 0.37) % 1) * 0.24]); }
    const make = grow => mergeGeometries(parts.map(([x, y, z, r]) => ball(r + grow, detail).translate(x, y, z)));
    return [make(0), make(line)];
  }
  function paint(w, h, fn, rx = 1, ry = 1) {
    const c = document.createElement("canvas"); c.width = w; c.height = h; fn(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; return t;
  }
  return { THREE, toon, lit, glow, plain, rand, add, box, tube, ball, pill, slab, wire, loft, section, bake, lumps, paint, NOLINE };
}

/* ---------- the ship: the Nightjar. Nose towards -z. ---------- */
function makeShip(K) {
  const { THREE, toon, lit, glow, add, box, tube, slab, wire, loft, section, bake, paint } = K, PI = Math.PI;
  const ship = new THREE.Group(), g = new THREE.Group(); ship.add(g);
  const hull = toon("#2f6a80"), deep = toon("#1b3550"), copper = toon("#d8692b"), bone = toon("#efe2c6"), steel = toon("#8995a3"), dark = toon("#121a2b");
  const body = [[-10.6, 0.05, 0.05, 0.04, -0.34], [-10, 0.3, 0.2, 0.17, -0.31], [-8.6, 0.72, 0.5, 0.36, -0.2], [-6.4, 1.15, 0.92, 0.55, -0.06], [-3.4, 1.62, 1.28, 0.74, 0], [0, 2.1, 1.42, 0.92, 0], [3, 2.2, 1.34, 0.95, 0.02], [5.4, 1.75, 1.08, 0.8, 0.08], [7.2, 1.15, 0.72, 0.55, 0.14], [7.9, 0.75, 0.46, 0.36, 0.16]];
  const part = (from, to, a0, a1, grow = 1, e = 1.12) => loft(body.slice(from, to).map(([z, w, t, b, c]) => section([z, w * grow, t * grow, b * grow, c], e, a0, a1, 22)), false);
  const both = (geo, mat, to = g) => { const m = mat.clone(); m.side = THREE.DoubleSide; return add(to, geo, m); };
  // The living parts: light runs along the veins, shoulder panels lift off a glowing core, wings swing back at speed.
  const veins = new THREE.Group(); g.add(veins);
  const pulse = paint(256, 4, c => { const r = c.createLinearGradient(0, 0, 256, 0); [[0, "#a8481c"], [0.45, "#d8692b"], [0.7, "#ffc85e"], [0.8, "#fff6d8"], [0.86, "#ffb347"], [1, "#a8481c"]].forEach(([a, b]) => r.addColorStop(a, b)); c.fillStyle = r; c.fillRect(0, 0, 256, 4); }, 2, 1);
  const light = new THREE.MeshBasicMaterial({ map: pulse, fog: false }); light.userData = K.NOLINE;
  const vein = (to, points, r = 0.075) => { const m = add(to, wire(points, r, 48), light); m.castShadow = m.receiveShadow = false; };
  const skin = (i, a, grow = 1.015) => { const [z, w, t, b, c] = body[i]; return section([z, w * grow, t * grow, b * grow, c], 1.12, a, a + 0.1, 2)[0]; };
  add(g, loft(body.map(s => section(s, 1.12))), hull);
  both(part(0, 10, PI * 1.03, PI * 1.97, 1.025), copper); // copper belly
  both(part(1, 3, PI * 0.04, PI * 0.96, 1.03), bone); // pale nose cap
  
  const panels = [-1, 1].map(s => { // shoulder panels
    const p = new THREE.Group(), [a, b] = s > 0 ? [0.1, 0.36] : [0.64, 0.9]; g.add(p); both(part(5, 8, PI * a, PI * b, 1.05), deep, p); p.userData.side = s;
    const core = both(part(5, 8, PI * (a + 0.025), PI * (b - 0.025), 1.012), light); core.material.userData = K.NOLINE; core.material = light; core.castShadow = core.receiveShadow = false; veins.add(core); return p;
  });
  for (const s of [-1, 1]) { const a = s > 0 ? PI * 0.23 : PI * 0.77 - 0.1; vein(veins, [2, 3, 4, 5].map(i => skin(i, a))); vein(veins, [7, 8, 9].map(i => skin(i, a))); }
  for (const s of [-1, 1]) add(g, wire(body.map(([z, w, , , c]) => [s * w * 1.02, c, z]), 0.085, 60), dark);
  const canopy = add(g, loft([[-7.1, 0.06, 0.05, 0.05, 0.62], [-6.5, 0.42, 0.42, 0.2, 0.68], [-5.2, 0.66, 0.86, 0.3, 0.82], [-3.6, 0.7, 1, 0.3, 0.96], [-2.2, 0.5, 0.72, 0.3, 1.06], [-1.3, 0.1, 0.2, 0.2, 1.18]].map(s => section(s))), toon("#ffb347", { emissive: "#d2601a", emissiveIntensity: 0.5 }));
  canopy.receiveShadow = false;
  for (const [z, r, y] of [[-5.4, 0.7, 0.78], [-3.6, 0.76, 0.95]]) { const t = add(g, new THREE.TorusGeometry(r, 0.06, 8, 24, PI), deep, 0, y, z); t.scale.y = 1.32; }
  add(g, loft([[-1.6, 0.16, 0.12, 0.3, 1.2], [-0.4, 0.42, 0.42, 0.4, 1.3], [2.4, 0.42, 0.44, 0.5, 1.28], [5.4, 0.16, 0.2, 0.4, 1.05]].map(s => section(s, 0.8))), hull); // spine
  add(g, box(0.6, 0.34, 0.12), dark, 0, 1.52, -0.72, -0.4);
  // wings: cross-sections run from root to tip, swept forwards
  const airfoil = (x, y, le, te, th) => Array.from({ length: 22 }, (_, k) => { const a = (k / 22) * PI * 2, c = (1 - Math.cos(a)) / 2; return [x, y + Math.sin(a) * th * (1.25 - c * 0.85), le + (te - le) * c]; });
  const span = [[1.3, 0.02, -2.4, 4.8, 0.42], [3.3, -0.1, -3, 3.3, 0.32], [5.6, -0.32, -4.6, 0.6, 0.2], [7.9, -0.62, -6.7, -3.6, 0.11], [8.4, -0.7, -7, -4.9, 0.05]];
  const jets = [], wings = [];
  for (const s of [-1, 1]) {
    const hinge = new THREE.Group(), wing = new THREE.Group(); hinge.position.set(s * 1.7, 0, 1.2); wing.position.set(-s * 1.7, 0, -1.2); hinge.userData.side = s; hinge.add(wing); g.add(hinge); wings.push(hinge);
    add(wing, loft(span.map(([x, y, a, b, t]) => airfoil(x * s, y, a, b, t))), hull);
    for (const [k, r] of [[0.3, 0.07], [0.62, 0.055]]) vein(wing, span.slice(0, 4).map(([x, y, a, b, t]) => [x * s, y + t * 1.02 + 0.03, a + (b - a) * k]), r);
    add(wing, loft(span.map(([x, y, a, b, t]) => airfoil(x * s, y, a - 0.1, a + (b - a) * 0.17, t * 1.12))), copper); // leading edge
    add(wing, loft([span[2], [6.7, -0.45, -5.6, -1.5, 0.16]].map(([x, y, a, b, t]) => airfoil(x * s, y, a + 1, b - 0.5, t * 1.16))), bone); // wing band
    add(wing, box(2.4, 0.05, 0.09), dark, s * 3.2, 0.2, 1.7, 0, s * 0.5, s * -0.09);
    add(wing, tube(0.09, 0.09, 1.3, 10), steel, s * 8.35, -0.68, -7.3, PI / 2); add(wing, new THREE.SphereGeometry(0.17, 12, 10), s > 0 ? lit("#8ff0c0", 1) : lit("#ff6a5a", 1), s * 8.4, -0.68, -5.2);
    const pod = new THREE.Group(); pod.position.set(s * 3.75, -0.78, 1.4); g.add(pod); // engine
    add(pod, new THREE.LatheGeometry([[0.74, 3.3], [1.02, 2.8], [1.24, 0.9], [1.26, -0.9], [1.08, -2.5], [0.92, -2.9], [0.8, -2.8], [0.72, -2]].map(p => new THREE.Vector2(...p)).reverse(), 30), deep, 0, 0, 0, PI / 2);
    add(pod, new THREE.TorusGeometry(1.0, 0.15, 12, 32), copper, 0, 0, -2.85); add(pod, new THREE.CircleGeometry(0.86, 24), dark, 0, 0, -2.35, 0, PI);
    add(pod, new THREE.ConeGeometry(0.32, 0.9, 18), bone, 0, 0, -2.6, -PI / 2); for (let k = 0; k < 9; k++) add(pod, box(0.09, 0.7, 0.05), steel, Math.sin(k * 0.698) * 0.52, Math.cos(k * 0.698) * 0.52, -2.42, 0, 0, -k * 0.698);
    add(pod, tube(1.29, 1.29, 0.5, 30), hull, 0, 0, 0.1, PI / 2); add(pod, tube(1.0, 0.86, 0.7, 30, true), steel, 0, 0, 3.05, PI / 2); add(pod, new THREE.CircleGeometry(0.72, 24), glow("#fff1c9"), 0, 0, 3.42);
    add(g, loft([[0.9, 0.1], [1.9, -0.2]].map(([, y], i) => airfoil(s * (2.9 + i * 0.7), y - i * 0.2, -0.6, 3.6, 0.3))), hull);
    jets.push({ x: s * 3.75, y: -0.78, z: 4.75, r: 0.74, cruise: true }, { x: s * 3.75, y: -2.02, z: 0.6, r: 0.55 });
    add(g, tube(0.62, 0.52, 0.4, 20), steel, s * 3.75, -1.95, 0.6);
    const fin = [[0, 0, 3.2, 7.3, 0.2], [1.6, 1.7, 4.9, 7.9, 0.14], [2.7, 3, 6.5, 8.6, 0.07]].map(([x, y, a, b, t]) => airfoil(0, 0, a, b, t).map(([, th, z]) => [s * (1.15 + x * 0.55) + th, 0.75 + y, z]));
    add(g, loft(fin), hull); add(g, loft([fin[1].map(([x, y, z]) => [x + (x - s * 2.03) * 0.3, y + 0.55, z + 0.62]), fin[2].map(([x, y, z]) => [x + (x - s * 2.63) * 0.6, y + 0.04, z])]), copper);
  }
  jets.push({ x: 0, y: -1.05, z: -5.2, r: 0.42 }); add(g, tube(0.5, 0.42, 0.4, 20), steel, 0, -0.78, -5.2);
  add(g, tube(0.62, 0.5, 0.6, 24, true), steel, 0, 0.18, 8, PI / 2); add(g, new THREE.CircleGeometry(0.5, 20), glow("#fff1c9"), 0, 0.18, 8.25); jets.push({ x: 0, y: 0.18, z: 8.3, r: 0.44, cruise: true });
  const mark = paint(256, 128, c => { c.fillStyle = "#efe2c6"; c.font = "800 118px 'Saira Condensed', sans-serif"; c.textAlign = "center"; c.fillText("NJ-7", 128, 104); });
  for (const [i, s] of [[0, -1], [1, 1]]) { const m = add(wings[i].children[0], new THREE.PlaneGeometry(2.1, 1.05), new THREE.MeshBasicMaterial({ map: mark, transparent: true, depthWrite: false }), s * 3.9, 0.32, -0.5, -PI / 2, 0, 0); m.material.userData = K.NOLINE; m.castShadow = false; m.rotation.y = s * 0.09; }
  bake(g, [veins, ...panels, ...wings]); bake(veins); wings.forEach(w => bake(w.children[0]));
  let sweep = 0, lifted = 0, then = 0;
  function live(lift, cruise, now) {
    const dt = Math.min(0.05, Math.max(0, now - then)), k = 1 - Math.exp(-4 * dt); then = now;
    const power = Math.min(1, Math.max(lift, (cruise - 0.1) / 1.2)); lifted += (power - lifted) * k; sweep += (Math.min(1, Math.max(0, (cruise - 0.6) / 0.7)) - sweep) * k;
    pulse.offset.x = (pulse.offset.x - dt * (0.22 + lifted * 1.5)) % 1; const glowing = 0.62 + lifted * 0.38 + Math.sin(now * 1.7) * 0.1 * (1 - lifted); light.color.setScalar(glowing);
    const breath = Math.sin(now * 1.1) * 0.035; // a slow flex, so it never sits quite still
    for (const w of wings) { const s = w.userData.side; w.rotation.set(0, -s * (sweep * 0.72 + breath * 0.4), s * (breath - sweep * 0.1)); }
    for (const p of panels) { const s = p.userData.side, o = lifted * 0.42 + Math.max(0, breath); p.position.set(s * o * 0.75, o, 0); p.rotation.z = -s * lifted * 0.12; }
  }
  const legs = new THREE.Group(); ship.add(legs);
  for (const [x, z, y] of [[0, -6.2, -0.7], [-2, 4, -0.9], [2, 4, -0.9]]) { add(legs, tube(0.13, 0.17, 2.2, 12), steel, x, y - 0.9, z, 0.1); add(legs, tube(0.24, 0.24, 0.9, 12), copper, x, y - 0.35, z, 0.1); add(legs, slab([[-0.5, 0], [-0.32, 0.22], [0.32, 0.22], [0.5, 0]], 1.3, 0.04), deep, x, -2.92, z); }
  // exhaust: three nested cones per jet, stretched while burning, plus a soft glow
  const soft = new THREE.CanvasTexture((() => { const c = document.createElement("canvas"); c.width = c.height = 128; const q = c.getContext("2d"), r = q.createRadialGradient(64, 64, 2, 64, 64, 64); r.addColorStop(0, "rgb(255 236 190 / 1)"); r.addColorStop(0.3, "rgb(255 160 70 / .55)"); r.addColorStop(1, "rgb(255 90 30 / 0)"); q.fillStyle = r; q.fillRect(0, 0, 128, 128); return c; })());
  const burn = c => { const m = glow(c).clone(); m.depthWrite = false; m.userData = K.NOLINE; return m; }; // no depth, so each hotter layer shows over the last
  const flames = jets.map(j => {
    const f = new THREE.Group(); f.position.set(j.x, j.y, j.z); if (j.cruise) f.rotation.x = -PI / 2; ship.add(f); const cones = new THREE.Group(); f.add(cones);
    for (const [k, c, l] of [[1, "#ff6d24", 1], [0.7, "#ffc94d", 0.8], [0.4, "#fffdf0", 0.6]]) { const geo = new THREE.LatheGeometry([[0.72, 0], [1, -0.12], [0.86, -0.4], [0.4, -0.8], [0.01, -1]].map(([a, b]) => new THREE.Vector2(a * j.r * k, b * l)).reverse(), 18); const m = add(cones, geo, burn(c)); m.renderOrder = 4 - Math.round(k * 3); m.castShadow = m.receiveShadow = false; }
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); f.add(halo);
    return { cruise: !!j.cruise, set(k, now) { f.visible = k > 0.02; const flick = 1 + Math.sin(now * 53 + j.x) * 0.09 + Math.sin(now * 31 + j.z) * 0.07; cones.scale.set(1, k * (j.cruise ? 6 : 3.4) * flick, 1); halo.scale.setScalar(j.r * (3 + k * 5) * flick); halo.position.y = -0.3; } };
  });
  return { ship, legs, burn(lift, cruise, now) { live(lift, cruise, now); flames.forEach(f => f.set(f.cruise ? cruise : lift, now)); } };
}

/* ---------- the camper: the Long Way Round, a home-built house truck with borrowed alien parts. Nose towards +z. ---------- */
function makeCamper(K) {
  const { THREE, toon, lit, glow, add, box, tube, ball, slab, wire, loft, section, bake, paint } = K, PI = Math.PI, van = new THREE.Group(), g = new THREE.Group(); van.add(g);
  const sea = toon("#2f8f94"), deep = toon("#1f5f6b"), bone = toon("#f0e2c4"), copper = toon("#d8692b"), dark = toon("#1b2136"), steel = toon("#97a2ae"), wood = toon("#96603f"), seam = toon("#5f3a2c"), tan = toon("#a86f47"), plum = toon("#7a4468"), warm = glow("#ffcf73"), alien = glow("#ffb347"), glass = toon("#31506b", { emissive: "#6a7f8c", emissiveIntensity: 0.25 });
  // the home: plank walls that lean out a little, under a barrel roof
  const BACK = -3.9, FRONT = 1, LONG = FRONT - BACK, MID = (FRONT + BACK) / 2, lean = y => 1.2 + (y - 0.75) * 0.07;
  const arch = (a, b, y, n = 14) => Array.from({ length: n + 1 }, (_, i) => [Math.cos((PI * i) / n) * a, y + Math.sin((PI * i) / n) * b]);
  add(g, slab([[-1.2, 0.75], [1.2, 0.75], ...arch(1.34, 0.62, 2.75)], LONG, 0), wood, 0, 0, MID);
  add(g, slab([...arch(1.5, 0.78, 2.7), ...arch(1.36, 0.64, 2.7).reverse()], LONG + 0.5, 0), bone, 0, 0, MID + 0.02);
  for (const s of [-1, 1]) {
    for (let y = 1.02; y < 2.7; y += 0.27) add(g, box(0.03, 0.03, LONG), seam, s * (lean(y) + 0.008), y, MID);
    for (const z of [BACK, FRONT]) add(g, box(0.12, 2.05, 0.12), copper, s * 1.27, 1.74, z, 0, 0, -s * 0.07);
    add(g, box(0.1, 0.14, LONG + 0.1), copper, s * 1.2, 0.76, MID);
    for (const [z, on] of [[0.15, 1], [-1.35, 1], [-2.85, 0]]) { // windows with painted shutters
      const x = s * lean(2.08), t = -s * 0.07; add(g, box(0.1, 0.8, 0.76), copper, x, 2.08, z, 0, 0, t); add(g, box(0.1, 0.66, 0.62), on ? warm : glass, x + s * 0.02, 2.08, z, 0, 0, t); add(g, box(0.1, 0.66, 0.045), copper, x + s * 0.035, 2.08, z, 0, 0, t); add(g, box(0.1, 0.045, 0.62), copper, x + s * 0.035, 2.08, z, 0, 0, t);
      for (const o of [-1, 1]) add(g, box(0.07, 0.8, 0.24), sea, x + s * 0.02, 2.08, z + o * 0.52, 0, 0, t);
    }
  }
  add(g, tube(0.3, 0.3, 0.08, 24), copper, 0, 2.88, FRONT + 0.03, PI / 2); add(g, tube(0.23, 0.23, 0.1, 24), warm, 0, 2.88, FRONT + 0.04, PI / 2); // round window over the cab
  add(g, box(0.92, 1.72, 0.08), sea, 0, 1.64, BACK - 0.03); add(g, tube(0.2, 0.2, 0.08, 20), warm, 0, 2.08, BACK - 0.06, PI / 2); add(g, ball(0.05, 2), copper, 0.34, 1.55, BACK - 0.1); // back door, porch and steps
  add(g, box(2.1, 0.08, 0.6), tan, 0, 0.72, BACK - 0.3); add(g, box(0.8, 0.07, 0.3), tan, 0, 0.4, BACK - 0.68); for (const s of [-1, 1]) { add(g, tube(0.03, 0.03, 0.8, 8), copper, s * 1, 1.12, BACK - 0.56); add(g, box(0.05, 0.05, 0.56), copper, s * 1, 1.5, BACK - 0.3); add(g, ball(0.1, 2), lit("#ff5a4a", 1), s * 1.02, 0.98, BACK - 0.06); }
  // the cab, its long round bonnet and separate wings over the front wheels
  const cab = [[0.9, 1.04, 1.16, 0.62, 1.32], [1.75, 1.03, 1.12, 0.62, 1.32], [2.0, 1.0, 0.95, 0.6, 1.32], [2.34, 0.93, 0.42, 0.56, 1.32], [2.42, 0.86, 0.3, 0.5, 1.3]];
  add(g, loft(cab.map(s => section(s, 0.55, 0, PI * 2, 40))), sea); add(g, box(2.02, 0.09, 1.2), bone, 0, 2.47, 1.42); add(g, box(2.05, 0.07, 0.4), bone, 0, 2.42, 2.12, 0.22); // roof and sun visor
  for (const s of [-1, 1]) { add(g, box(0.86, 0.56, 0.05), glass, s * 0.45, 2.04, 2.17, -0.55); add(g, box(0.06, 0.5, 0.68), glass, s * 1.02, 2.02, 1.42); add(g, box(0.05, 0.05, 0.2), steel, s * 1.06, 1.55, 1.2); add(g, box(0.03, 1.5, 0.03), dark, s * 1.045, 1.6, 0.98); }
  const bonnet = [[2.2, 0.72, 0.5, 0.45, 1.24], [2.8, 0.66, 0.47, 0.45, 1.2], [3.45, 0.54, 0.4, 0.44, 1.14], [3.68, 0.44, 0.33, 0.4, 1.1], [3.76, 0.3, 0.22, 0.28, 1.08]]; add(g, loft(bonnet.map(s => section(s, 0.85, 0, PI * 2, 32))), sea);
  add(g, wire(bonnet.map(([z, , t, , c]) => [0, c + t * 1.02, z]), 0.035, 30), copper); for (let i = -3; i <= 3; i++) add(g, box(0.045, 0.62 - Math.abs(i) * 0.06, 0.06), copper, i * 0.1, 1.08, 3.77); add(g, ball(0.07, 2), alien, 0, 1.52, 3.62);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) add(g, box(0.04, 0.2, 0.05), deep, s * 0.66, 1.22, 2.6 + i * 0.16, 0.3);
  for (const s of [-1, 1]) {
    const wing = add(g, new THREE.TorusGeometry(0.62, 0.15, 12, 28, PI), deep, s * 0.92, 0.58, 2.95, 0, PI / 2); wing.scale.z = 1.7; add(g, box(0.36, 0.07, 3.2), deep, s * 1.08, 0.6, 0.72); // wing and running board
    add(g, tube(0.22, 0.15, 0.3, 22), copper, s * 0.68, 1.38, 3.36, PI / 2); add(g, new THREE.SphereGeometry(0.2, 20, 12), glow("#fff0c4"), s * 0.68, 1.38, 3.5).scale.z = 0.4; add(g, tube(0.03, 0.03, 0.4, 8), steel, s * 0.68, 1.12, 3.32);
    add(g, wire([[s * 1.02, 1.75, 1.95], [s * 1.28, 1.86, 2.05], [s * 1.32, 1.95, 2.05]], 0.025, 12), steel); add(g, tube(0.13, 0.13, 0.05, 18), steel, s * 1.32, 2.04, 2.05, PI / 2);
    for (const z of [2.95, -2.35]) { add(g, tube(0.52, 0.52, 0.34, 28), dark, s * 1.0, 0.52, z, 0, 0, PI / 2); add(g, tube(0.29, 0.29, 0.38, 24), bone, s * 1.01, 0.52, z, 0, 0, PI / 2); add(g, tube(0.1, 0.1, 0.44, 12), copper, s * 1.01, 0.52, z, 0, 0, PI / 2); }
    add(g, new THREE.TorusGeometry(0.62, 0.08, 8, 24, PI), copper, s * 1.21, 0.58, -2.35, 0, PI / 2);
  }
  add(g, K.pill(0.09, 1.9), steel, 0, 0.66, 3.92, 0, 0, PI / 2); for (const s of [-1, 1]) add(g, box(0.08, 0.1, 0.5), steel, s * 0.45, 0.66, 3.68);
  // on the roof: a stovepipe and strapped-down luggage
  add(g, tube(0.09, 0.09, 0.85, 14), steel, 0.7, 3.5, -2.1); add(g, new THREE.ConeGeometry(0.2, 0.16, 16), copper, 0.7, 4, -2.1);
  add(g, box(1.5, 0.06, 1.7), steel, 0, 3.52, -0.1); add(g, box(0.92, 0.4, 0.62), tan, -0.2, 3.75, 0.25, 0, 0.1); add(g, box(0.96, 0.07, 0.1), dark, -0.2, 3.75, 0.1, 0, 0.1); add(g, box(0.64, 0.32, 0.5), plum, 0.2, 3.71, -0.5, 0, -0.16); add(g, box(0.56, 0.26, 0.44), copper, -0.15, 4.08, 0.25, 0, -0.12); add(g, K.pill(0.16, 1.05), sea, 0, 3.7, 0.72, 0, 0, PI / 2);
  // awning on two poles, with a chair and a lantern under it
  for (let k = 0; k < 7; k++) { const z = -2.1 + k * 0.42, c = k % 2 ? bone : copper; add(g, box(1.45, 0.05, 0.42), c, -1.95, 2.58, z, 0, 0, 0.16); add(g, box(0.05, 0.2, 0.42), c, -2.66, 2.37, z); }
  for (const z of [-2.24, 0.56]) add(g, tube(0.035, 0.035, 2.38, 8), steel, -2.62, 1.19, z);
  add(g, wire([[-2.62, 2.26, -2.24], [-2.62, 2.06, -1.5], [-2.62, 2.18, -0.84], [-2.62, 2.06, -0.1], [-2.62, 2.26, 0.56]], 0.015, 40), dark); for (const [z, y] of [[-1.87, 2.09], [-1.36, 2.04], [-0.84, 2.13], [-0.32, 2.04], [0.18, 2.1]]) add(g, ball(0.07, 2), glow("#fff0c4"), -2.62, y, z);
  add(g, box(0.8, 0.07, 0.75), plum, -2.05, 0.52, -1.35, 0, 0.5); add(g, box(0.75, 0.7, 0.07), plum, -1.88, 0.86, -1.68, -0.25, 0.5); for (const [x, z] of [[-2.4, -1.2], [-1.8, -1], [-2.2, -1.75], [-1.65, -1.5]]) add(g, tube(0.03, 0.03, 0.5, 6), steel, x, 0.26, z);
  add(g, tube(0.32, 0.38, 0.5, 18), tan, -2.05, 0.26, -0.1); add(g, tube(0.13, 0.13, 0.26, 12), warm, -2.05, 0.65, -0.1); add(g, tube(0.16, 0.16, 0.05, 12), dark, -2.05, 0.8, -0.1);
  // the borrowed parts: an open hatch full of light, a humming ring under the floor, a crystal dish on the roof
  for (const s of [-1, 1]) { add(g, box(0.06, 0.44, 0.7), dark, s * 1.235, 1.18, 0.42); add(g, box(0.06, 0.32, 0.58), alien, s * 1.25, 1.18, 0.42); for (const o of [-0.18, 0, 0.18]) add(g, tube(0.05, 0.05, 0.3, 8), steel, s * 1.28, 1.18, 0.42 + o); }
  add(g, new THREE.TorusGeometry(0.72, 0.09, 10, 36), alien, 0, 0.58, -0.5, PI / 2);
  const name = paint(1024, 160, c => { c.fillStyle = "#f0e2c4"; c.font = "800 128px 'Saira Condensed', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("The Long Way Round", 512, 86); });
  const ink = new THREE.MeshBasicMaterial({ map: name, transparent: true, depthWrite: false }); ink.userData = K.NOLINE; for (const s of [-1, 1]) add(g, new THREE.PlaneGeometry(2, 0.31), ink, s * 1.27, 1.32, -1, 0, s * PI / 2).castShadow = false;
  bake(g);
  const dish = new THREE.Group(); dish.position.set(-0.45, 3.35, -3.1); van.add(dish); add(dish, tube(0.045, 0.06, 0.8, 8), steel, 0, 0.4, 0);
  const head = new THREE.Group(); head.position.y = 0.85; dish.add(head); add(head, new THREE.SphereGeometry(0.5, 24, 10, 0, 7, 0, 0.95), toon("#97a2ae", { side: THREE.DoubleSide }), 0, 0, -0.42, PI / 2); add(head, new THREE.OctahedronGeometry(0.16), alien, 0, 0, 0.26).scale.y = 1.7;
  van.userData.tick = (now, lift) => { dish.rotation.y = Math.PI + Math.sin(now * 0.35) * 1.1; head.rotation.x = -0.45 - lift * 0.6; g.position.y = Math.sin(now * 38) * 0.018 * lift; }; // looks around, and rattles when the ship goes
  return van;
}

/* ---------- the town ---------- */
function makeTown(K) {
  const { THREE, toon, lit, plain, rand, add, box, tube, ball, slab, wire, loft, section, bake, paint, NOLINE } = K, town = new THREE.Group();
  const asphalt = paint(512, 1024, (g, w, h) => {
    g.fillStyle = "#6a6a80"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { g.fillStyle = rand() > 0.5 ? "rgb(40 40 60 / .1)" : "rgb(255 255 255 / .05)"; g.beginPath(); g.ellipse(rand() * w, rand() * h, 20 + rand() * 90, 10 + rand() * 40, rand() * 3, 0, 7); g.fill(); }
    g.strokeStyle = "rgb(24 24 42 / .5)"; g.lineWidth = 2; for (let i = 0; i < 9; i++) { let x = rand() * w, y = rand() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) g.lineTo((x += (rand() - 0.5) * 70), (y += 12 + rand() * 26)); g.stroke(); }
    g.fillStyle = "#e7c66b"; g.fillRect(w / 2 - 6, h * 0.12, 12, h * 0.3); g.fillRect(w / 2 - 6, h * 0.62, 12, h * 0.3);
  }, 1, 12);
  const lawn = paint(512, 512, (g, w, h) => { g.fillStyle = "#64855a"; g.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { g.fillStyle = rand() > 0.5 ? "rgb(40 70 40 / .22)" : "rgb(200 205 110 / .18)"; g.beginPath(); g.ellipse(rand() * w, rand() * h, 14 + rand() * 60, 6 + rand() * 16, 0, 0, 7); g.fill(); } }, 257, 257);
  const ground = new THREE.Group(); town.add(ground); const bare = o => { const m = toon("#fff", o); m.userData = NOLINE; return m; };
  add(ground, new THREE.PlaneGeometry(6000, 6000), bare({ map: lawn }), 0, -0.02, -120, -Math.PI / 2); add(ground, new THREE.PlaneGeometry(13, 260), bare({ map: asphalt }), 0, 0, -90, -Math.PI / 2);
  for (const s of [-1, 1]) { add(town, box(0.35, 0.2, 260), toon("#c4bdb8"), s * 6.6, 0.08, -90); add(town, box(2, 0.14, 260), toon("#b2abab"), s * 8.6, 0.05, -90); }

  const trim = toon("#f0e5cf"), glass = K.glow("#ffc766"), dim = toon("#26344f");
  function house(x, z, side, wall, roof, kind) {
    const g = new THREE.Group(), w = 9.5, d = 8.5, h = kind === 2 ? 5.6 : 3.3, wm = toon(wall), rm = toon(roof); g.position.set(x, 0, z); g.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2; town.add(g);
    add(g, box(w, h, d), wm, 0, h / 2, 0); add(g, box(w + 0.3, 0.5, d + 0.3), toon("#87786f"), 0, 0.25, 0); for (let y = 0.9; y < h; y += 0.45) add(g, box(w + 0.05, 0.035, d + 0.05), toon("#a39684"), 0, y, 0);
    const gable = (a, b, len) => slab([[-a / 2, 0], [0, b], [a / 2, 0]], len, 0); add(g, gable(w - 0.1, 2.3, d - 0.2), wm, 0, h, 0);
    for (const s of [-1, 1]) { const len = Math.hypot(w / 2 + 0.7, 2.7), a = Math.atan2(2.45, w / 2), r = new THREE.Group(); r.position.set(s * (w / 4 + 0.16), h + 1.12, 0); r.rotation.z = -s * a; g.add(r); add(r, box(len, 0.24, d + 1.3), rm); for (let k = 1; k < 6; k++) add(r, box(0.06, 0.05, d + 1.32), toon("#2c2730"), -len / 2 + (len * k) / 6, 0.13, 0); add(r, box(len, 0.34, 0.16), trim, 0, -0.04, d / 2 + 0.66); }
    const gx = kind === 1 ? -7 : 7; add(g, box(5.4, 2.8, 6.6), wm, gx, 1.4, 0.4); add(g, gable(5.2, 1.4, 6.4), wm, gx, 2.8, 0.4); for (const s of [-1, 1]) add(g, box(3.4, 0.22, 7.6), rm, gx + s * 1.5, 3.5, 0.4, 0, 0, -s * 0.47);
    add(g, box(4.1, 2.3, 0.14), trim, gx, 1.2, 3.75); for (let k = 0; k < 4; k++) add(g, box(3.8, 0.05, 0.1), toon("#a59a8c"), gx, 0.5 + k * 0.5, 3.8);
    const win = (wx, wy, ww, wh, on) => { add(g, box(ww + 0.34, wh + 0.34, 0.16), trim, wx, wy, d / 2 + 0.05); add(g, box(ww, wh, 0.12), on ? glass : dim, wx, wy, d / 2 + 0.12); add(g, box(0.08, wh, 0.1), trim, wx, wy, d / 2 + 0.2); add(g, box(ww, 0.07, 0.1), trim, wx, wy, d / 2 + 0.2); };
    win(-2.8, 1.85, 2.1, 1.4, rand() > 0.25); win(2.9, 1.85, 1.7, 1.4, rand() > 0.45); if (kind === 2) { win(-2.6, 4.4, 1.6, 1.2, true); win(2.6, 4.4, 1.6, 1.2, false); }
    add(g, box(1.2, 2.3, 0.18), toon("#7d3f36"), 0.3, 1.2, d / 2 + 0.08); add(g, box(3, 0.2, 1.8), rm, 0.3, 2.75, d / 2 + 0.8); for (const s of [-1, 1]) add(g, box(0.16, 2.6, 0.16), trim, 0.3 + s * 1.25, 1.35, d / 2 + 1.5); add(g, box(3, 0.25, 1.9), toon("#b2abab"), 0.3, 0.12, d / 2 + 0.9);
    add(g, box(1, 2.6, 1), toon("#8a5546"), -w / 3, h + 2, -1.2); add(g, box(1.25, 0.25, 1.25), toon("#5f3a33"), -w / 3, h + 3.35, -1.2); add(g, box(4.2, 0.08, 7), toon("#a7a1a6"), gx, 0.04, 7.2);
    for (let k = 0; k < 4; k++) add(g, ball(0.75, 2), toon("#557b42"), -4.3 + k * 1.05, 0.5, d / 2 + 0.8);
  }
  const roofs = ["#8a463b", "#4d5b72", "#74513d", "#41645f"], walls = ["#e4cda2", "#bfc9a8", "#dbae92", "#b0c0ce", "#eadbb6"];
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) if (i || s < 0) house(s * 20, 2 - i * 21 + (s > 0 ? -7 : 0), s, walls[(i * 2 + (s > 0 ? 1 : 0)) % 5], roofs[(i + (s > 0 ? 2 : 0)) % 4], (i + (s > 0 ? 1 : 0)) % 3);
  function tree(x, z, k = 1) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(k); g.rotation.y = rand() * 6; town.add(g); add(g, tube(0.22, 0.42, 3.6, 9), toon("#664a3a"), 0, 1.8, 0); add(g, tube(0.12, 0.2, 1.8, 7), toon("#664a3a"), 0.6, 3.2, 0, 0, 0, -0.8);
    for (const [a, b, c, r, col] of [[0, 4.9, 0, 1.9, "#64904a"], [1.4, 4.1, 0.4, 1.4, "#547f41"], [-1.4, 4.3, -0.3, 1.5, "#547f41"], [0.3, 6.1, -0.2, 1.3, "#7aa354"], [0, 4, 1.3, 1.3, "#64904a"]]) {
      const geo = ball(r, 4), p = geo.attributes.position, v = new THREE.Vector3(), nn = geo.attributes.normal; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = 1 + 0.07 * Math.sin(v.x * 5 + a) * Math.cos(v.y * 4.4) * Math.sin(v.z * 5 + 1); p.setXYZ(i, v.x * n, v.y * n * 0.88, v.z * n); v.normalize(); nn.setXYZ(i, v.x, v.y, v.z); } add(g, geo, toon(col), a, b, c);
    }
  }
  for (let i = 0; i < 8; i++) for (const s of [-1, 1]) tree(s * (11.8 + rand() * 1.2), -12 - i * 18 - rand() * 5, 0.85 + rand() * 0.45);
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) tree(s * (34 + rand() * 9), 0 - i * 17, 1.5 + rand() * 0.6);
  for (let i = 0; i < 15; i++) tree(-70 + i * 10 + rand() * 4, -156 - rand() * 8, 1.8);
  const haze = new THREE.MeshBasicMaterial({ color: "#ffb45e", transparent: true, opacity: 0.55, map: paint(128, 128, g => { [[60, 0.35], [42, 0.4], [24, 0.6]].forEach(([q, a]) => { g.fillStyle = `rgb(255 255 255 / ${a})`; g.beginPath(); g.arc(64, 64, q, 0, 7); g.fill(); }); }), blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); haze.userData = NOLINE;
  let was; for (let i = 0; i < 8; i++) {
    const z = 6 - i * 22, x = -10.4, wood = toon("#5f4d45"); add(town, tube(0.14, 0.2, 9, 8), wood, x, 4.5, z); add(town, box(2.6, 0.16, 0.16), wood, x, 8.4, z); add(town, tube(0.24, 0.24, 0.8, 12), toon("#7c8794"), x + 0.4, 7.4, z);
    if (was !== undefined) for (const o of [-1.1, 1.1]) add(town, wire([[x + o, 8.5, was], [x + o, 7.4, (z + was) / 2], [x + o, 8.5, z]], 0.025, 10), plainInk());
    was = z; add(town, tube(0.08, 0.12, 6, 8), toon("#3c4453"), 7.4, 3, z - 15); add(town, box(1.7, 0.1, 0.14), toon("#3c4453"), 6.7, 6, z - 15); add(town, box(0.7, 0.16, 0.34), K.glow("#ffe9b0"), 6, 5.94, z - 15);
const pool = add(ground, new THREE.PlaneGeometry(9, 9), haze, 5, 0.05, z - 15, -Math.PI / 2); pool.castShadow = pool.receiveShadow = false;
  }
  function plainInk() { return K.glow("#23243a"); }
  // red rock mesas past the edge of town
  const rock = plain(toon("#8c4a55")), seam = plain(toon("#6a3650"));
  for (const [x, z, w, h, d] of [[-150, -300, 62, 46, 40], [-86, -330, 26, 62, 24], [-215, -250, 50, 34, 40], [120, -320, 48, 56, 36], [178, -280, 70, 38, 44], [74, -345, 15, 70, 15], [255, -210, 60, 44, 50], [-280, -170, 60, 40, 50]]) {
    const at = (y, k) => section([y * h, w * k, d * k, d * k], 0.55, 0, 6.2832, 26).map(([a, b, c], n) => { const q = 1 + 0.07 * Math.sin(n * 2.3 + x) + 0.05 * Math.sin(n * 5.1 + z); return [a * q, b * q, c]; });
    add(town, loft([at(0, 1.75), at(0.3, 1.3), at(0.42, 1.06), at(0.62, 1.02), at(0.64, 0.98), at(0.97, 0.94), at(1, 0.9)]), rock, x, -2, z, -Math.PI / 2).castShadow = false;
    add(town, loft([at(0.62, 1.035), at(0.7, 1.025)]), seam, x, -2, z, -Math.PI / 2).castShadow = false; add(town, loft([at(0.84, 0.985), at(0.88, 0.98)]), seam, x, -2, z, -Math.PI / 2).castShadow = false;
  }
  // the town's own landmarks: a water tower, a welcome sign and the smoothie stand
  const label = (text, w, h, size, ink, back) => { const m = new THREE.MeshBasicMaterial({ transparent: !back, map: paint(1024, Math.round((1024 * h) / w), (g, W, H) => { if (back) { g.fillStyle = back; g.fillRect(0, 0, W, H); } g.fillStyle = ink; g.textAlign = "center"; g.textBaseline = "middle"; const rows = text.split("|"); rows.forEach((t, k) => { const small = rows.length > 1 && !k; g.font = `800 ${small ? size * 0.5 : size}px 'Saira Condensed', sans-serif`; g.fillText(t, W / 2, rows.length > 1 ? (small ? H * 0.24 : H * 0.63) : H * 0.54); }); }) }); m.userData = NOLINE; return m; };
  { const g = new THREE.Group(), steel = toon("#8fa3b8"), leg = toon("#4a5570"); g.position.set(25, 0, -66); town.add(g);
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) add(g, tube(0.22, 0.3, 22, 8), leg, x * 3.3, 11, z * 3.3, z * 0.05, 0, -x * 0.05); for (const y of [6, 13]) for (const q of [0, 1]) for (const k of [-1, 1]) add(g, box(q ? 0.14 : 6.6, 0.14, q ? 6.6 : 0.14), leg, q ? k * 3.4 : 0, y, q ? 0 : k * 3.4);
    add(g, tube(5, 5, 6.4, 32), steel, 0, 25, 0); add(g, new THREE.SphereGeometry(5, 32, 10, 0, 7, Math.PI / 2, Math.PI / 2), steel, 0, 21.8, 0).scale.y = 0.42; add(g, new THREE.ConeGeometry(5.5, 2.8, 32), toon("#b4503c"), 0, 29.6, 0); add(g, new THREE.TorusGeometry(5.3, 0.12, 6, 40), leg, 0, 22.4, 0, Math.PI / 2);
    const t = add(ground, new THREE.CylinderGeometry(5.05, 5.05, 3.6, 24, 1, true, -0.95, 1.9), label("Bellwood", 9.6, 3.6, 330, "#14203a"), 25, 25.2, -66, 0, -0.3); t.castShadow = false; }
  { const g = new THREE.Group(), post = toon("#6d4a3a"); g.position.set(-9.1, 0, -3); g.rotation.y = 0.36; town.add(g);
    for (const x of [-1.45, 1.45]) add(g, box(0.2, 3.1, 0.2), post, x, 1.55, 0); add(g, slab([[-1.95, 1.25], [-1.95, 2.7], [-1.2, 2.95], [0, 3.15], [1.2, 2.95], [1.95, 2.7], [1.95, 1.25]], 0.14, 0.05), toon("#2f7a62"), 0, 0, 0.14);
    const h = new THREE.Group(); h.position.copy(g.position); h.rotation.copy(g.rotation); ground.add(h); add(h, new THREE.PlaneGeometry(3.6, 1.5), label("Welcome to|Bellwood", 3.6, 1.5, 270, "#fdf0d2"), 0, 2, 0.29).castShadow = false; }
  { const g = new THREE.Group(), wall = toon("#e9dcc4"), pink = toon("#d9507a"), teal = toon("#2f8f94"), dark = toon("#26344f"); g.position.set(17.5, 0, -11.5); g.rotation.y = -1.25; town.add(g);
    const plan = (w, d, y) => section([y, w, d, d], 0.45, 0, 6.2832, 40); add(g, loft([plan(5.4, 3.6, 0), plan(5.4, 3.6, 3.9)]), wall, 0, 0, 0, -Math.PI / 2); add(g, loft([plan(5.5, 3.7, 0), plan(5.5, 3.7, 0.8)]), teal, 0, 0, 0, -Math.PI / 2); add(g, loft([plan(5.9, 4.1, 3.8), plan(5.9, 4.1, 4.5)]), pink, 0, 0, 0, -Math.PI / 2);
    add(g, box(6.4, 1.6, 0.3), K.glow("#ffd98a"), -0.8, 2.25, 3.55); for (let k = 0; k < 4; k++) add(g, box(0.12, 1.6, 0.12), dark, -3.4 + k * 1.75, 2.25, 3.74); add(g, box(6.8, 0.18, 0.7), teal, -0.8, 1.38, 3.8); add(g, box(1.3, 2.6, 0.2), dark, 3.6, 1.35, 3.5);
    for (let k = 0; k < 8; k++) add(g, box(0.86, 0.1, 1.5), k % 2 ? wall : pink, -3.8 + k * 0.86, 3.3, 4.2, 0.5);
    add(g, tube(1.55, 1.05, 3.6, 28), pink, -0.6, 6.4, 0); add(g, tube(1.7, 1.7, 0.36, 28), wall, -0.6, 8.3, 0); add(g, new THREE.SphereGeometry(1.5, 24, 12, 0, 7, 0, 1.57), wall, -0.6, 8.45, 0); add(g, tube(0.17, 0.17, 3.6, 12), teal, -0.1, 10, 0.1, 0, 0, -0.24); add(g, tube(1.5, 1.32, 0.9, 28), wall, -0.6, 6.5, 0); // the giant cup on the roof
    const h = new THREE.Group(); h.position.copy(g.position); h.rotation.copy(g.rotation); ground.add(h); add(h, new THREE.PlaneGeometry(6.4, 0.95), label("Smoothies", 6.4, 0.95, 150, "#fff3d6"), -0.6, 4.15, 4.32).castShadow = false; }
  const far = ["#5d5f8c", "#6d5f86", "#4f5a86"].map(c => plain(toon(c)));
  for (let i = 0; i < 15; i++) { const h = 11 + rand() * 22, x = -56 + i * 8 + rand() * 3, z = -178 - rand() * 14; add(town, box(6.4, h, 6), far[i % 3], x, h / 2, z); for (let k = 2; k < h - 2; k += 2.6) for (const o of [-1.7, 0, 1.7]) if (rand() > 0.35) add(town, box(0.9, 1.2, 0.1), K.glow("#ffd99a"), x + o, k, z + 3.05).castShadow = false; }
  bake(town, [ground]); return town;
}

/* ---------- things to fly past ---------- */
function makeStops(K) {
  const { THREE, toon, lit, glow, plain, rand, add, box, tube, ball, slab, wire, loft, section, bake, paint } = K, PI = Math.PI;
  const rough = (r, detail, amp, freq) => { const g = ball(r, detail), p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const n = 1 + amp * (Math.sin(v.x * freq + 1) * Math.cos(v.y * freq * 1.3) + 0.5 * Math.sin(v.z * freq * 2.1 + 2)); p.setXYZ(i, v.x * r * n, v.y * r * n, v.z * r * n); } g.deleteAttribute("uv"); g.deleteAttribute("normal"); const m = smooth(g); return m; };
  function smooth(g) { // share corners so the shading rolls over the surface
    const p = g.attributes.position, seen = new Map(), pos = [], idx = []; for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(n => n.toFixed(3)).join(); if (!seen.has(k)) { seen.set(k, pos.length / 3); pos.push(p.getX(i), p.getY(i), p.getZ(i)); } idx.push(seen.get(k)); }
    const o = new THREE.BufferGeometry(); o.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); o.setIndex(idx); o.computeVertexNormals(); return o;
  }
  const crater = (g, R, dir, r, floor, rim) => { const d = new THREE.Vector3(...dir).normalize(), h = new THREE.Group(); h.position.copy(d).multiplyScalar(R); h.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d); g.add(h); add(h, new THREE.TorusGeometry(r, r * 0.17, 10, 30), rim); const f = add(h, new THREE.SphereGeometry(r * 0.97, 24, 12), floor); f.scale.z = 0.1; };

  const moon = new THREE.Group(); { const a = toon("#b9b7c6"), b = toon("#8c8aa2"); add(moon, rough(20, 24, 0.008, 7), a); for (let i = 0; i < 16; i++) crater(moon, 20, [rand() - 0.5, rand() - 0.5, rand() - 0.2], 1.4 + rand() * 3.4, b, a); bake(moon); }

  const warship = new THREE.Group(); { // a warlord's flagship, long and hammer-headed
    const hull = toon("#8a2b44"), dark = toon("#4a1630"), gold = toon("#e79a3c"), win = glow("#ffe08a"), steel = toon("#6d5a78");
    const s = [[-74, 3, 2, 3, 0], [-70, 9, 6, 6, 0], [-52, 11, 8, 8, 0], [-20, 13, 9, 10, 0], [20, 15, 10, 12, 0], [52, 13, 9, 11, 0], [66, 9, 7, 8, 0]]; add(warship, loft(s.map(q => section(q, 0.62, 0, PI * 2, 36))), hull);
    add(warship, slab([[-26, -6], [-30, 0], [-26, 6], [26, 6], [30, 0], [26, -6]], 13, 1.6), dark, 0, 0, -66); for (const k of [-1, 1]) { add(warship, slab([[0, -8], [5, -2], [5, 4], [0, 8], [-3, 0]], 18, 1), gold, k * 27, 0, -67); add(warship, slab([[0, 0], [k * 30, -4], [k * 34, 8], [k * 26, 26], [0, 24]], 3, 0.8), dark, k * 11, -2, 18, PI / 2); add(warship, tube(5, 6, 30, 24), steel, k * 22, -3, 52, PI / 2); add(warship, tube(4.4, 4.4, 1, 24), glow("#ff7a4a"), k * 22, -3, 67.6, PI / 2); add(warship, new THREE.TorusGeometry(5.6, 1, 10, 28), gold, k * 22, -3, 40); }
    for (const [y, w, d, z, h] of [[11, 16, 44, 14, 7], [17, 12, 28, 20, 7], [24, 8, 16, 24, 9], [31, 4, 7, 26, 9]]) add(warship, slab([[-d / 2, -h / 2], [-d / 2 + 5, h / 2], [d / 2 - 1, h / 2], [d / 2, -h / 2]], w, 0.6), y > 20 ? dark : hull, 0, y, z, 0, -PI / 2);
    add(warship, new THREE.ConeGeometry(1.4, 18, 12), gold, 0, 43, 28); for (let z = -48; z < 56; z += 5) for (const k of [-1, 1]) { add(warship, box(0.6, 1.5, 2.6), win, k * (z > -20 ? 13.6 : 11), 1.5, z); if (z > -8 && z < 34) add(warship, box(0.5, 1.2, 1.8), win, k * 8.7, 12, z); }
    for (const z of [-34, -6, 40]) { add(warship, tube(3.6, 4.4, 3, 20), steel, 0, 10.4, z); for (const k of [-1, 1]) add(warship, tube(0.7, 0.8, 14, 12), dark, k * 1.4, 11.4, z - 8, PI / 2); } bake(warship);
  }

  const helix = new THREE.Group(); { // a living world wrapped in a ribbon of DNA
    const R = 34, sea = toon("#2fae93"), land = toon("#1c7f73"), pale = toon("#a6f2bd"); add(helix, rough(R, 26, 0.006, 5), sea);
    for (let i = 0; i < 15; i++) { const d = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.3).normalize(), m = add(helix, rough(6 + rand() * 9, 10, 0.12, 4), i % 4 ? land : pale); m.position.copy(d).multiplyScalar(R - 0.4); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d); m.scale.set(1, 0.6 + rand() * 0.5, 0.13); }
    const at = (t, side) => [Math.cos(t) * (54 + Math.cos(t * 13) * 4 * side), Math.sin(t * 13) * 4.6 * side, Math.sin(t) * (54 + Math.cos(t * 13) * 4 * side)], band = new THREE.Group();
    for (const [side, c] of [[1, "#f4f7ff"], [-1, "#ffb347"]]) add(band, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 156 }, (_, i) => new THREE.Vector3(...at((i / 156) * PI * 2, side))), true), 620, 0.85, 8, true), toon(c));
    for (let i = 0; i < 104; i++) { const t = (i / 104) * PI * 2, a = new THREE.Vector3(...at(t, 1)), b = new THREE.Vector3(...at(t, -1)), l = a.distanceTo(b); if (l < 1.5) continue; const m = add(band, tube(0.34, 0.34, l, 8), pale); m.position.lerpVectors(a, b, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize()); }
    bake(band); band.rotation.set(0.42, 0, 0.3); bake(helix); helix.add(band); helix.userData.spin = band;
  }

  const haunted = new THREE.Group(); { // bare trees and a crooked tower on a violet moon
    const R = 32, a = toon("#8f62cf"), b = toon("#5c3896"), bark = toon("#2a1a44"), wall = toon("#4d3a78"); add(haunted, rough(R, 26, 0.018, 6), a); for (let i = 0; i < 18; i++) crater(haunted, R * 1.005, [rand() - 0.5, rand() - 0.6, rand() - 0.1], 1.6 + rand() * 4.6, b, a);
    const stand = (x, z) => { const d = new THREE.Vector3(x, 1, z).normalize(), h = new THREE.Group(); h.position.copy(d).multiplyScalar(R * 0.985); h.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d); haunted.add(h); return h; };
    const grow = (to, p, dir, len, r) => { if (len < 1.3) return; const q = p.clone().addScaledVector(dir, len), m = add(to, tube(r * 0.62, r, len, 7), bark); m.position.lerpVectors(p, q, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); for (let k = 0; k < 3; k++) grow(to, q, dir.clone().add(new THREE.Vector3(rand() - 0.5, rand() * 0.35, rand() - 0.5).multiplyScalar(1.5)).normalize(), len * (0.55 + rand() * 0.17), r * 0.6); };
    for (let i = 0; i < 13; i++) { const t = (i / 13) * 6.28, k = 0.3 + rand() * 0.75; grow(stand(Math.cos(t) * k, Math.sin(t) * k), new THREE.Vector3(), new THREE.Vector3((rand() - 0.5) * 0.3, 1, (rand() - 0.5) * 0.3).normalize(), 4.6 + rand() * 3, 0.75); }
    const t = stand(0.02, 0.05); for (const [y, r, h, rz] of [[4, 3.6, 9, 0.03], [12, 3, 8, -0.05], [19, 3.5, 6, 0.05]]) add(t, tube(r * 0.9, r, h, 10), wall, 0, y, 0, 0, 0, rz); add(t, new THREE.ConeGeometry(5, 11, 10), toon("#2f1d55"), 0, 27.4, 0, 0, 0, 0.08); for (let i = 0; i < 9; i++) { const q = i * 0.9; add(t, box(1.1, 1.9, 0.5), glow("#d6ff72"), Math.sin(q) * 3.2, 6 + i * 1.7, Math.cos(q) * 3.2, 0, q); }
    bake(haunted);
    const bolts = Array.from({ length: 7 }, (_, i) => { const t = i * 0.9, R2 = R + 1, d = new THREE.Vector3(Math.cos(t) * 0.7, 0.75, Math.sin(t) * 0.7).normalize(), pts = []; for (let k = 0; k < 9; k++) pts.push(d.clone().multiplyScalar(R2 + k * 3.4).add(new THREE.Vector3((rand() - 0.5) * 6, (rand() - 0.5) * 2, (rand() - 0.5) * 6).multiplyScalar(k ? 1 : 0))); const path = new THREE.CurvePath(); for (let k = 1; k < 9; k++) path.add(new THREE.LineCurve3(pts[k - 1], pts[k])); const m = add(haunted, new THREE.TubeGeometry(path, 40, 0.5, 5), glow(i % 2 ? "#e8d2ff" : "#d6ff72")); m.castShadow = false; return m; });
    haunted.userData.storm = now => bolts.forEach((b, i) => { b.visible = Math.sin(now * (1.3 + i * 0.21) + i * 2.1) > 0.8 && Math.sin(now * 43 + i) > -0.3; });
  }

  const forge = new THREE.Group(); { // a new star held inside broken golden rings
    const core = new THREE.Group(); add(core, ball(11, 1), glow("#fffbe2")); for (let i = 0; i < 26; i++) { const d = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(), m = add(core, new THREE.ConeGeometry(1.7, 9 + rand() * 10, 5), glow(i % 2 ? "#ffe28a" : "#fff3bd")); m.position.copy(d).multiplyScalar(14); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d); } bake(core); forge.add(core);
    const rings = [[58, 5, "#c8742a", 3, 0.5], [43, 4, "#f0a63a", 4, 0.62], [30, 2.8, "#ffd980", 3, 0.8]].map(([r, t, c, n, gap], i) => { const g = new THREE.Group(), m = toon(c); for (let k = 0; k < n; k++) { const len = (PI * 2) / n - gap, sh = new THREE.Shape([[-t, -t * 0.7], [-t * 0.7, -t], [t * 0.7, -t], [t, -t * 0.7], [t, t * 0.7], [t * 0.7, t], [-t * 0.7, t], [-t, t * 0.7]].map(p => new THREE.Vector2(...p))); const curve = new THREE.CatmullRomCurve3(Array.from({ length: 22 }, (_, q) => { const a = (k / n) * PI * 2 + (len * q) / 21; return new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0); })); add(g, new THREE.ExtrudeGeometry(sh, { steps: 40, extrudePath: curve }), m); for (let q = 1; q < 5; q++) { const a = (k / n) * PI * 2 + (len * q) / 5; add(g, box(t * 2.25, 1.6, t * 2.25), toon("#7c3f22"), Math.cos(a) * r, Math.sin(a) * r, 0, 0, 0, a); } } bake(g); g.rotation.set(0.3 + i * 0.5, 0.35 - i * 0.55, 0); forge.add(g); return g; });
    forge.userData.turn = now => { core.rotation.set(now * 0.2, now * 0.31, 0); rings.forEach((g, i) => (g.rotation.z = now * (i % 2 ? -0.16 : 0.12) * (1 + i * 0.4))); };
  }
  const rocks = Array.from({ length: 22 }, (_, i) => { const m = new THREE.Mesh(rough(1, 3, 0.16, 2.2 + rand() * 1.6), toon(["#8d7f9e", "#a08579", "#6f7391"][i % 3])); m.userData = { x: (rand() - 0.5) * 150, y: (rand() - 0.5) * 90, z: -rand() * 420, s: 1 + rand() * 4.6, spin: rand() - 0.5 }; return m; });
  const cloudMat = plain(toon("#c9a3a8")), cloudInk = new THREE.MeshBasicMaterial({ color: "#1a1730", side: THREE.BackSide }); cloudInk.userData = K.NOLINE;
  const cloud = () => { const g = new THREE.Group(); for (let i = 0; i < 9; i++) { const r = 2.6 + rand() * 3.4, at = [(rand() + rand() - 1) * 12, rand() * 2.6, (rand() - 0.5) * 7]; add(g, ball(r, 4), cloudMat, ...at).scale.y = 0.72; const o = add(g, ball(r + 0.22, 4), cloudInk, ...at); o.scale.y = 0.72; o.castShadow = false; } return bake(g); };
  const earthMap = paint(2048, 1024, (g, w, h) => { g.fillStyle = "#2f86cf"; g.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) { const x = rand() * w, y = h * (0.15 + rand() * 0.7); g.fillStyle = i % 3 ? "#6aa552" : "#c5aa66"; for (let k = 0; k < 16; k++) { g.beginPath(); g.ellipse(x + (rand() - 0.5) * 260, y + (rand() - 0.5) * 150, 20 + rand() * 70, 14 + rand() * 44, rand() * 3, 0, 7); g.fill(); } } g.fillStyle = "rgb(255 255 255 / .9)"; for (let i = 0; i < 60; i++) { const x = rand() * w, y = rand() * h; for (let k = 0; k < 6; k++) { g.beginPath(); g.ellipse(x + k * 26, y + (rand() - 0.5) * 16, 24 + rand() * 30, 5 + rand() * 9, 0, 0, 7); g.fill(); } } });
  const earthMat = toon("#fff", { map: earthMap }); earthMat.userData = K.NOLINE; const earth = new THREE.Mesh(new THREE.SphereGeometry(300, 96, 64), earthMat);
  return { moon, warship, helix, haunted, forge, rocks, cloud, earth };
}
