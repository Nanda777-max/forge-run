// The filmed 3D world behind the game: the street, the launch, and the flight to the Forge.
// `at` is the distance flown in light-years. Three.js loads from a CDN; without it the game still plays over a plain sky.
const Scene = (function () {
  const canvas = document.getElementById("scene"), flash = document.getElementById("flash");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const LAUNCH = 8.4, CUT = [1.45, 3.7, 5.25]; // seconds: ignition, lift-off, climb, then space
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => { t = clamp(t); return t * t * (3 - 2 * t); }, span = (v, a, b) => clamp((v - a) / (b - a));
  let at = 0, from = 0, to = 0, began = 0, length = 0, launching = false, kick = 0, turn = 1;
  let base = 0, wantGates = 0; // where this flight began, and whether its rarity gates are out
  let ready = 0, wantReady = 0, inset = 0, wantInset = 0, onMove = () => {}, onArrive = null, world = null;

  function arrive() { length = 0; launching = false; at = to; onMove(at); const f = onArrive; onArrive = null; if (f) f(); }

  function build(THREE, OutlineEffect, mergeGeometries) {
    const small = Math.min(innerWidth, innerHeight) < 600, NOLINE = { outlineParameters: { visible: false } };
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
    let ratio = Math.min(small ? 1.75 : 2, devicePixelRatio || 1); renderer.setPixelRatio(ratio);
    const ink = new OutlineEffect(renderer, { defaultThickness: 0.0038, defaultColor: [0.012, 0.014, 0.04] });
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1, 0.3, 3200); scene.fog = new THREE.Fog("#6b4f7c", 50, 300);
    const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), K = makeKit(THREE, mergeGeometries), { add, toon, rand } = K;

    /* ---------- light ---------- */
    const sun = new THREE.DirectionalLight("#fff", 3); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 38, bottom: -38, near: 1, far: 170 }); sun.shadow.bias = -0.0007; sun.shadow.normalBias = 0.06;
    const fill = new THREE.HemisphereLight("#fff", "#555", 1.5), blast = new THREE.PointLight("#ff9a45", 0, 46, 1.5); scene.add(sun, sun.target, fill, blast);

    /* ---------- on the ground ---------- */
    const ground = new THREE.Group(); scene.add(ground); ground.add(makeTown(K));
    const camper = makeCamper(K); camper.position.set(6.8, 0.06, -4.6); camper.rotation.y = -0.04; ground.add(camper);
    const HOME = { x: -0.6, y: 3.02, z: -13.5, ry: Math.PI - 0.66 };
    { // the rest of the suburb, only seen from the air
      const n = 340, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), hide = m => { m.userData = NOLINE; return m; }, fresh = c => hide(new THREE.MeshToonMaterial({ color: c, gradientMap: toon("#ffffff").gradientMap }));
      const prism = K.slab([[-0.56, 0], [0, 0.42], [0.56, 0]], 1.1, 0), kinds = [[new THREE.BoxGeometry(1, 1, 1), ["#e4cda2", "#bfc9a8", "#dbae92", "#b0c0ce"], 0.5], [prism, ["#8a463b", "#4d5b72", "#74513d", "#41645f"], 1], [K.ball(0.5, 2), ["#64904a", "#547f41", "#7aa354"], 0.6]];
      const spots = Array.from({ length: n }, (_, i) => { const lane = (i % 10) - 5, x = (lane < 0 ? lane - 0.5 : lane + 1.5) * 34; return [x + (i % 20 < 10 ? 9.5 : -9.5), 20 - Math.floor(i / 20) * 19 + rand() * 3]; });
      kinds.forEach(([geo, cols, y], k) => { const m = new THREE.InstancedMesh(geo, fresh("#ffffff"), n), c = new THREE.Color(); spots.forEach(([x, z], i) => { const s = k === 2 ? V(5 + rand() * 3, 6, 5 + rand() * 3) : V(9, k ? 5.6 : 4, 9); m4.compose(V(x + (k === 2 ? 6 : 0), k === 1 ? 4 : s.y * y, z + (k === 2 ? 9 : 0)), q, s); m.setMatrixAt(i, m4); m.setColorAt(i, c.set(cols[(i * 7 + k) % cols.length])); }); m.receiveShadow = true; m.frustumCulled = false; ground.add(m); });
      const road = hide(new THREE.MeshToonMaterial({ color: "#7d7886", gradientMap: toon("#ffffff").gradientMap }));
      for (let i = -6; i <= 6; i++) if (i) add(ground, K.box(8, 0.05, 420), road, i * 34, 0.01, -150).castShadow = false;
      for (let i = 0; i < 5; i++) add(ground, K.box(480, 0.04, 8), road, 0, 0, 44 - i * 95 - (i ? 60 : 0)).castShadow = false;
    }
    const stopsArt = makeStops(K), puffy = new THREE.Group(); ground.add(puffy);
    for (let i = 0; i < 20; i++) { const c = stopsArt.cloud(), a = i * 2.4, r = 27 + (i % 5) * 11; c.position.set(Math.cos(a) * r, 95 + i * 15, HOME.z + Math.sin(a) * r); c.rotation.y = i; c.scale.setScalar(1 + (i % 3) * 0.5); puffy.add(c); }

    const evening = new THREE.Mesh(new THREE.SphereGeometry(1500, 48, 32), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false, map: eveningSky() })); evening.material.userData = NOLINE; evening.renderOrder = -1; evening.rotation.y = 0.55; scene.add(evening);
    function eveningSky() { // late dusk: heavy dark clouds, lit from below by a sun that is nearly gone
      let s = 57; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
      return K.paint(4096, 2048, (g, w, h) => {
        const mid = h / 2, bands = [[0, "#0a1230"], [0.34, "#131f4a"], [0.52, "#243061"], [0.66, "#4a3a6c"], [0.77, "#84436a"], [0.85, "#c4513f"], [0.915, "#ee8238"], [0.96, "#ffb84f"]];
        const wave = (y, k) => { g.beginPath(); g.moveTo(0, mid); for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin((x / w) * 6.2832 * 3 + k * 2) * 12 + Math.sin((x / w) * 6.2832 * 7 + k * 5) * 7); g.lineTo(w, mid); g.fill(); };
        g.fillStyle = bands[0][1]; g.fillRect(0, 0, w, h); bands.slice(1).forEach(([p, c], k) => { g.fillStyle = c; wave(mid * p, k); }); g.fillRect(0, mid - 2, w, h);
        for (let i = 0; i < 420; i++) { const y = r() * mid * 0.6; g.fillStyle = `rgb(255 244 220 / ${0.25 + r() * 0.6})`; g.fillRect(r() * w, y, 2 + r() * 2.5, 2 + r() * 2.5); }
        const sx = w * 0.655, sy = mid * 0.945; for (const [q, c] of [[190, "rgb(255 170 80 / .35)"], [132, "rgb(255 205 120 / .6)"], [88, "#fff3cf"]]) { g.fillStyle = c; g.beginPath(); g.arc(sx, sy, q, 0, 7); g.fill(); }
        for (let i = 0; i < 46; i++) { // cloud banks: a hot underside, a bruised body, a near-black crown
          const deep = r(), y = mid * (0.4 + deep * 0.5), x = r() * w, k = (0.6 + deep * 0.3) * (0.6 + r() * 0.9), wide = 260 + r() * 330, tall = 1 - deep * 0.55;
          const cols = [deep > 0.35 ? "#ff8a3d" : "#b5506a", deep > 0.35 ? "#93405f" : "#59407a", deep > 0.35 ? "#3b2c5a" : "#26285a"], parts = Array.from({ length: 24 }, () => { const a = r() + r() - 1; return [a * wide, -(1 - Math.abs(a)) * r() * 80 * tall, (14 + (1 - Math.abs(a)) * 34 * (0.5 + r())) * tall]; });
          for (const wrap of [0, -w, w]) cols.forEach((c, n) => { g.fillStyle = c; g.beginPath(); for (const [a, b, q] of parts) { const px = x + wrap + a * k, py = y + (b - n * 9) * k, rr = q * k * (1.1 - n * 0.09); g.moveTo(px + rr * 2.1, py); g.ellipse(px, py, rr * 2.1, rr, 0, 0, 7); } g.fill(); });
        }
      });
    }

    /* ---------- the ship and its smoke ---------- */
    const nj = makeShip(K), ship = nj.ship; ship.rotation.order = "YXZ"; scene.add(ship);
    const MAXP = 150, [puffGeo, puffLine] = K.lumps(7, 2, 0.045), smokeMat = new THREE.MeshToonMaterial({ color: "#ffffff", gradientMap: toon("#ffffff").gradientMap }); smokeMat.userData = NOLINE;
    const smoke = new THREE.InstancedMesh(puffGeo, smokeMat, MAXP); smoke.frustumCulled = false; smoke.receiveShadow = true; scene.add(smoke);
    const inkMat = new THREE.MeshBasicMaterial({ color: "#14122a", side: THREE.BackSide }); inkMat.userData = NOLINE; const smokeInk = new THREE.InstancedMesh(puffLine, inkMat, MAXP); smokeInk.frustumCulled = false; scene.add(smokeInk);
    const parts = Array.from({ length: MAXP }, () => ({ life: 0, age: 1, p: V(), v: V(), size: 1, hot: 0 })); let nextPart = 0, owed = 0;
    const HOT = new THREE.Color("#ff7a2a"), DUST = new THREE.Color("#d8b3a0"), OLD = new THREE.Color("#7d6a92"), tint = new THREE.Color(), mat4 = new THREE.Matrix4(), quat = new THREE.Quaternion(), size3 = V();
    function puff(x, y, z, vx, vy, vz, size, life, hot) { const p = parts[nextPart++ % MAXP]; p.p.set(x, y, z); p.v.set(vx, vy, vz); p.size = size; p.life = life; p.age = 0; p.hot = hot; }
    function blow(dt) {
      parts.forEach((p, i) => {
        let s = 0; if (p.age < p.life) { p.age += dt; const a = clamp(p.age / p.life); p.p.addScaledVector(p.v, dt); p.v.multiplyScalar(Math.exp(-1.9 * dt)); if (p.p.y < 0.3 && ship.position.y < 60) p.p.y = 0.3; s = p.size * Math.pow(a, 0.38) * (a > 0.62 ? 1 - Math.pow((a - 0.62) / 0.38, 2) : 1) * 1.25; tint.copy(DUST).lerp(OLD, a).lerp(HOT, p.hot * clamp(1 - a * 4.5)); smoke.setColorAt(i, tint); }
        quat.setFromAxisAngle(V(0.3, 1, 0.2).normalize(), i + p.age); mat4.compose(p.p, quat, size3.setScalar(Math.max(0.0001, s))); smoke.setMatrixAt(i, mat4); smokeInk.setMatrixAt(i, mat4);
      }); smoke.instanceMatrix.needsUpdate = smokeInk.instanceMatrix.needsUpdate = true; if (smoke.instanceColor) smoke.instanceColor.needsUpdate = true;
    }
    const clearSmoke = () => parts.forEach(p => (p.age = p.life = 0));

    /* ---------- space ---------- */
    const space = new THREE.Group(); space.visible = false; scene.add(space);
    // deep, mist and bright colours of the painted sky, then sunlight, sky light and ground light
    const ZONES = [[0, "#0b1240", "#2b3f96", "#6f8fe0", "#ffe2b0", "#7f9cf0", "#2f4a8f"], [1900, "#1c0a2c", "#6d1f4a", "#d8604f", "#ffc08a", "#a55a90", "#4a1840"], [3400, "#04252f", "#0f6a6c", "#6fd9a8", "#f0ffd6", "#4fb0ae", "#123f55"], [4900, "#150b33", "#4a2a86", "#a47be0", "#e3ccff", "#7c5cc8", "#28124f"], [6300, "#2c1230", "#a34a35", "#ffc35e", "#fff0c0", "#d98a5c", "#6a2c3c"]].map(([a, ...c]) => [a, ...c.map(x => new THREE.Color(x))]);
    const now6 = ZONES[0].slice(1).map(c => c.clone());
    const night = new THREE.Mesh(new THREE.SphereGeometry(2600, 48, 32), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: { c0: { value: now6[0] }, c1: { value: now6[1] }, c2: { value: now6[2] }, t: { value: 0 }, go: { value: 0 } },
      vertexShader: "varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: `varying vec3 d; uniform vec3 c0, c1, c2; uniform float t, go;
        float h(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float n(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
          return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
        float fbm(vec3 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * n(p); p = p * 2.03 + 3.1; a *= .5; } return s; }
        float band(float v, float e){ float w = fwidth(v) * 1.2; return smoothstep(e - w, e + w, v); }
        float stars(vec3 q, float k, float rare, float r){ vec3 g = q * k, c = floor(g); float s = h(c + 9.), f = length(fract(g) - .5 - (vec3(h(c + 1.), h(c + 2.), h(c + 3.)) - .5) * .5); return step(rare, s) * smoothstep(r, r * .55, f) * (.65 + .35 * sin(t * 2. + s * 900.)); }
        void main(){ vec3 q = normalize(d); vec3 w = q * vec3(1.7, 3.4, 1.7) + vec3(0., 0., go); float v = fbm(w + fbm(w * 1.7) * 1.5);
          vec3 c = mix(c0 * .72, c0, band(v, .4)); c = mix(c, mix(c0, c1, .55), band(v, .5)); c = mix(c, c1, band(v, .575)); c = mix(c, mix(c1, c2, .5), band(v, .655)); c = mix(c, c2, band(v, .72));
          c += (stars(q, 90., .955, .2) + stars(q, 46., .975, .13) * 1.3) * vec3(1., .96, .86) * (1. - band(v, .655) * .8);
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }` })); night.material.userData = NOLINE; night.renderOrder = -2; scene.add(night);

    const { moon, earth, forge, helix, haunted, warship, rocks } = stopsArt; space.add(moon, earth, ...rocks);
    { const air = new THREE.Mesh(new THREE.SphereGeometry(309, 64, 48), new THREE.MeshBasicMaterial({ color: "#8fd0ff", transparent: true, opacity: 0.42, side: THREE.BackSide, fog: false, depthWrite: false })); air.material.userData = NOLINE; earth.add(air); }
    const soft = K.paint(256, 256, g => { const r = g.createRadialGradient(128, 128, 4, 128, 128, 128); r.addColorStop(0, "rgb(255 246 205 / 1)"); r.addColorStop(0.35, "rgb(255 205 110 / .45)"); r.addColorStop(1, "rgb(255 160 60 / 0)"); g.fillStyle = r; g.fillRect(0, 0, 256, 256); });
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); halo.scale.setScalar(120); forge.add(halo);
    // Where each stop sits as you approach and pass it: `yaw` is also the camera's angle around the ship there.
    // Every stop comes up on the right, clear of the lettering on the left.
    const LEGS = [
      { mid: 200, yaw: -0.52, high: 5 },
      { art: warship, from: 1200, to: 2600, mid: 1900, yaw: -0.66, high: 2, up: 0.075, size: 1, face: 1.35, tilt: 0.05 },
      { art: helix, from: 2600, to: 4200, mid: 3400, yaw: -0.4, high: 6, up: 0.03, size: 0.92, face: 0, tilt: 0 },
      { art: haunted, from: 4200, to: 5600, mid: 4900, yaw: -0.72, high: 3, up: -0.015, size: 1.05, face: 0, tilt: 0.42 },
      { art: forge, from: 5600, to: 7000, mid: 6300, yaw: -0.44, high: 4, up: 0.06, size: 0.95, face: 0, tilt: 0, last: true }];
    LEGS.forEach(l => l.art && space.add(l.art));

    /* ---------- rarity gates: one ring per level, in line ahead of the ship ---------- */
    const css = getComputedStyle(document.documentElement), RING = 19;
    const gates = FR.LEVELS.slice(1).map(({ from: need, name, tier }) => {
      const color = css.getPropertyValue("--" + tier).trim(), g = new THREE.Group(), wheel = new THREE.Group(), bright = K.glow(color), frame = toon("#33456b"); g.add(wheel);
      for (const m of [add(g, new THREE.TorusGeometry(RING, 0.42, 10, 96), bright), add(wheel, new THREE.TorusGeometry(RING + 1.7, 0.75, 8, 96), frame)]) m.castShadow = m.receiveShadow = false;
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, r = RING + 1.7; for (const [size, mat, z] of [[3.1, frame, 0], [1.9, bright, 0.75]]) add(wheel, K.box(size, size, 1.6), mat, Math.cos(a) * r, Math.sin(a) * r, z, 0, 0, a + Math.PI / 4).castShadow = false; }
      const film = add(g, new THREE.CircleGeometry(RING, 64), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, fog: false })); film.material.userData = NOLINE; film.castShadow = film.receiveShadow = false;
      const sign = new THREE.Sprite(new THREE.SpriteMaterial({ fog: false, depthTest: false, depthWrite: false, map: K.paint(768, 128, c => {
        c.font = "800 92px 'Saira Condensed', 'Arial Narrow', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round"; c.lineWidth = 22; c.strokeStyle = "#0d1424"; c.fillStyle = color;
        const text = `${name} +${need}`; c.strokeText(text, 384, 68); c.fillText(text, 384, 68); }) })); sign.renderOrder = 5; sign.userData = NOLINE; g.add(sign);
      space.add(g); return { need, g, wheel, sign, passed: false };
    });
    let open = 0, pulse = 0;
    function setGates(now, dt) {
      open += (wantGates - open) * (still.matches ? 1 : 1 - Math.exp(-7 * dt)); pulse *= Math.exp(-5 * dt);
      const gone = at - base; let next = true; // only the next gate carries its name
      for (const o of gates) {
        const left = o.need - gone, was = o.passed; o.passed = left <= 0; if (o.passed && !was && length) pulse = 1;
        const z = left > 0 ? -12 - left * 0.5 : 9 - left * 0.5; o.g.visible = open > 0.02 && z < 60; o.g.position.set(0, 0, z); o.g.scale.setScalar(Math.max(0.001, open)); o.wheel.rotation.z = now * 0.25;
        o.sign.visible = next && !o.passed; if (!o.passed) next = false; const k = clamp((23 - z) / 60, 0.8, 4.2); o.sign.scale.set(24 * k, 4 * k, 1); o.sign.position.set(0, -RING - 1.5 - 2.6 * k, 0);
      }
    }
    const LINES = 150, lines = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), K.glow("#fff3dc"), LINES); lines.frustumCulled = false; lines.castShadow = false; space.add(lines);
    const dust = Array.from({ length: LINES }, () => { const a = rand() * 6.28, r = 9 + rand() * 62; return { x: Math.cos(a) * r, y: Math.sin(a) * r * 0.7, z: rand() * 300, s: 0.05 + rand() * 0.11 }; });
    rocks.forEach(r => { const d = r.userData; if (Math.abs(d.x) < 20) d.x += d.x < 0 ? -20 : 20; r.scale.setScalar(d.s); r.castShadow = false; });

    const along = (key, d) => { let i = 0; while (i < LEGS.length - 2 && d > LEGS[i + 1].mid) i++; return lerp(LEGS[i][key], LEGS[i + 1][key], ease(span(d, LEGS[i].mid, LEGS[i + 1].mid))); };
    let travelled = 0;
    function setSpace(now, dt, rush) {
      travelled += dt * (9 + rush * 260); const u = night.material.uniforms; u.t.value = now; u.go.value = at * 0.00045;
      let z = 0; while (z < ZONES.length - 2 && at > ZONES[z + 1][0]) z++; const mix = ease(span(at, ZONES[z][0], ZONES[z + 1][0])); now6.forEach((c, i) => c.copy(ZONES[z][i + 1]).lerp(ZONES[z + 1][i + 1], mix));
      const yaw = along("yaw", at); sun.color.copy(now6[3]); fill.color.copy(now6[4]); fill.groundColor.copy(now6[5]); sun.intensity = 4; fill.intensity = 1.15;
      const side = yaw > 0 ? -1 : 1; sun.position.set(-Math.sin(yaw) * 34 + side * 26 * Math.cos(yaw), 40, Math.cos(yaw) * 30 + 6); sun.target.position.set(0, 0, 0);
      for (const l of LEGS) if (l.art) {
        const p = (at - l.from) / (l.to - l.from); l.art.visible = p > -0.95 && p < 1.12; if (!l.art.visible) continue;
        const near = clamp(p), dist = p < 0 ? 235 - p * 1250 : l.last ? lerp(235, 165, near) : lerp(235, 105, near), lean = -Math.sign(l.yaw) * 0.2 * (l.last ? 1 : 1 + 4.2 * near * near), a = l.yaw + lean;
        l.art.position.set(Math.sin(a) * dist, dist * l.up, -Math.cos(a) * dist); l.art.scale.setScalar(l.size); l.art.rotation.set(l.tilt, l.face - l.yaw + (l.art === warship ? Math.sin(now * 0.12) * 0.06 : now * 0.03), 0);
      }
      helix.userData.spin.rotation.y = now * 0.16; haunted.userData.storm(now); forge.userData.turn(now); halo.scale.setScalar(120 + Math.sin(now * 3) * 6);
      const e = 575 + at * 1.5; earth.visible = at < 1900; earth.position.set(Math.sin(-0.1) * e * 0.86, -e * 0.5 - at * 0.05, -Math.cos(-0.1) * e * 0.86); earth.rotation.set(0.5, now * 0.01, 0.2);
      const m = 330 - at * 0.19; moon.visible = at < 1500; moon.position.set(Math.sin(-0.12) * m, m * 0.15, -Math.cos(-0.12) * m); moon.rotation.y = now * 0.02;
      for (const r of rocks) { const d = r.userData; r.position.set(d.x * 1.3, d.y, ((((d.z + travelled * 0.8) % 460) + 460) % 460) - 420); r.rotation.set(now * d.spin * 0.5, now * d.spin, 0); }
      dust.forEach((s, i) => { const long = 0.3 + rush * 46; size3.set(s.s, s.s, long); mat4.compose(V(s.x, s.y, ((s.z + travelled * 1.6) % 300) - 265), quat.identity(), size3); lines.setMatrixAt(i, mat4); }); lines.instanceMatrix.needsUpdate = true;
    }

    /* ---------- camera ---------- */
    const cam = { p: V(), l: V(), up: V(0, 1, 0), f: 40 }, mouse = { x: 0, y: 0, sx: 0, sy: 0 };
    addEventListener("pointermove", e => { if (e.pointerType === "mouse") { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; } });
    const wobble = (now, f, k) => Math.sin(now * f + k) * 0.6 + Math.sin(now * f * 2.3 + k * 3) * 0.4;
    function look(now, shake) {
      camera.position.copy(cam.p); camera.up.copy(cam.up); camera.lookAt(cam.l);
      if (!still.matches) { camera.translateX(mouse.sx * 1.1 + wobble(now, 41, 1) * shake); camera.translateY(-mouse.sy * 0.7 + wobble(now, 47, 5) * shake); camera.rotateZ(wobble(now, 37, 9) * shake * 0.035); }
      const w = innerWidth, h = innerHeight, free = Math.max(160, h - inset), wide = w / free, tan = Math.tan((cam.f * Math.PI) / 360) * Math.max(1, 1.42 / wide) * (h / free);
      camera.aspect = w / h; camera.fov = (Math.atan(tan) * 360) / Math.PI; camera.setViewOffset(w, h, 0, inset / 2, w, h); camera.updateProjectionMatrix();
      evening.position.copy(camera.position); night.position.copy(camera.position);
    }

    /* ---------- frames ---------- */
    let place = "", warmed = false;
    function go(where) {
      if (place === where) return; place = where; const out = where === "space"; ground.visible = !out; space.visible = out; night.visible = out; evening.visible = !out; clearSmoke();
      scene.fog.near = out ? 5000 : 50; scene.fog.far = out ? 9000 : 330; smoke.visible = smokeInk.visible = !out; nj.legs.visible = !out; blast.intensity = 0;
      if (!out) { sun.color.set("#ff9d57"); sun.intensity = 4.4; fill.color.set("#7f8ff0"); fill.groundColor.set("#5a3f63"); fill.intensity = 1.55; }
    }
    function sunOnStreet() { sun.position.set(-38, 17, -20); sun.target.position.set(0, 0, -8); } // low and behind, for long shadows towards the camera

    function street(now, dt, t) { // t: seconds since ignition, or -1 while parked
      go("street"); sunOnStreet(); const T = Math.max(0, t);
      const lift = ease((T - 1) / 1.9), pitch = ease((T - 2.15) / 1.15), s = Math.max(0, T - 2.55), run = 20 * Math.pow(s, 2.3), rumble = t < 0 ? 0 : clamp(T * 3) * (1 - lift * 0.6);
      const nx = -Math.sin(HOME.ry), nz = -Math.cos(HOME.ry), a = pitch * 1.18;
      ship.position.set(HOME.x + nx * run * Math.cos(a) + wobble(now, 60, 2) * 0.035 * rumble, HOME.y + lift * 6.5 + run * Math.sin(a) + wobble(now, 55, 4) * 0.05 * rumble, HOME.z + nz * run * Math.cos(a));
      ship.rotation.set(a - lift * (1 - pitch) * 0.06, HOME.ry, wobble(now, 2.1, 1) * 0.045 * lift * (1 - pitch));
      nj.legs.scale.y = 1 - ease((T - 1.7) / 0.7); nj.legs.visible = T < 2.4; const down = t < 0 ? 0 : clamp(T * 2.2) * (1 - pitch * 0.85), cruise = t < 0 ? 0.03 : ease((T - 2.1) / 0.5) * 1.25;
      nj.burn(down, cruise, now); camper.userData.tick(now, t < 0 ? 0 : clamp(T) * (1 - pitch)); blast.position.set(ship.position.x, Math.max(0.8, ship.position.y - 2.4 - lift * 4), ship.position.z); blast.intensity = (down * 150 + cruise * 70) * (0.9 + wobble(now, 50, 3) * 0.12) * (t < 0 ? 0 : 1);
      if (t >= 0 && !still.matches) for (owed += dt * (T < 0.35 ? 60 : 78) * (T < 3.3 ? 1 : 0.4); owed > 1; owed--) {
        if (Math.random() < 0.82 && T < 3.1) { let h = Math.random() * 6.28; if (T < CUT[0] && Math.cos(h - 2.6) > 0.62) h += 3.1; const near = Math.random() * 3, v = 7 + Math.random() * 17; puff(ship.position.x + Math.cos(h) * near, 0.4 + Math.random() * 0.8, ship.position.z + Math.sin(h) * near, Math.cos(h) * v, 0.6 + Math.random() * 3.4, Math.sin(h) * v, 0.9 + Math.random() * 2.1, 1.3 + Math.random() * 1.5, 1); }
        else if (cruise > 0.3) { const side = Math.random() < 0.5 ? -1 : 1, e = V(side * 3.75, -0.8, 6).applyEuler(ship.rotation).add(ship.position), b = V(0, 0, 9).applyEuler(ship.rotation); puff(e.x, e.y, e.z, b.x + (Math.random() - 0.5) * 3, b.y, b.z + (Math.random() - 0.5) * 3, 0.8 + Math.random() * 1.2, 1 + Math.random(), 1); }
      }
      cam.up.set(0, 1, 0); let shake = 0;
      if (t < 0) { // parked: a slow drift, closer once the questions start
        const r = ease(ready), w = Math.sin(now * 0.16) * 0.8; cam.p.set(lerp(-1.2, -6.3, r) + w, lerp(2.2, 1.35, r), lerp(13.6, 8.6, r)); cam.l.set(lerp(1.4, 0.9, r), lerp(4, 3.7, r), -12); cam.f = lerp(41, 42, r);
      } else if (T < CUT[0]) { // down by the nozzles as they catch
        const k = T / CUT[0]; cam.p.set(-9.6 - k * 1.2, 0.9 + k * 0.25, -8.2 + k * 1.6); cam.l.set(1, 2.1 + k * 0.5, -14.4); cam.f = 47 + k * 5; shake = 0.05 + 0.16 * clamp(T * 1.6);
      } else { // from the road, tilting up as it goes over
        const k = span(T, CUT[0], CUT[1]); cam.p.set(-3 - k * 1.5, 1.25, 12.5 + k * 2); const follow = V(0, 0.5, 0).add(ship.position); cam.l.copy(follow); cam.l.y = lerp(5.6, follow.y, ease((T - 1.7) / 0.7)); cam.f = lerp(46, 54, k); shake = 0.2 * (1 - k * 0.45);
      }
      blow(dt); look(now, shake);
    }

    function climb(now, dt, t) { // looking back down at the town as the ship comes up past the camera
      go("street"); const k = span(t, CUT[1], CUT[2]), y = 62 + 300 * Math.pow(k, 1.35); nj.legs.visible = false;
      sun.position.set(-30, y + 26, 17); sun.target.position.set(0, y, HOME.z);
      ship.position.set(0, y, HOME.z); ship.rotation.set(1.42, HOME.ry, 0, "YXZ"); ship.rotateZ(-0.9 + k * 1.5); nj.burn(0, 1.5, now); blast.position.set(0, y - 15, HOME.z); blast.intensity = 90;
      for (owed += dt * 95; owed > 1; owed--) { const side = Math.random() < 0.5 ? -1 : 1, e = V(side * 3.75, -0.8, 7 + Math.random() * 14).applyQuaternion(ship.quaternion).add(ship.position); puff(e.x, e.y, e.z, (Math.random() - 0.5) * 9, -14, (Math.random() - 0.5) * 9, 1.1 + Math.random() * 1.8, 0.9 + Math.random() * 0.7, 1); }
      const gap = lerp(31, 9, Math.pow(k, 1.7)); cam.p.set(11 - k * 4, y + gap, HOME.z + 13 - k * 5); cam.l.set(0, y - 2 + k * 3, HOME.z - 1); cam.up.set(-0.35 + k * 0.5, 0.25, -1).normalize(); cam.f = lerp(50, 72, k);
      blow(dt); look(now, 0.13 + k * 0.2);
    }

    function cruise(now, dt, boost, entry) { // entry: 0 to 1 during the shot that follows the launch
      go("space"); const rush = Math.max(boost, entry < 1 ? 1 - ease(entry) : 0); setSpace(now, dt, rush); setGates(now, dt);
      const yaw = along("yaw", at), high = along("high", at), e = 1 - Math.pow(1 - clamp(entry), 3);
      const roll = kick >= 600 ? ease(boost > 0 ? boostAt : 0) * Math.PI * 2 * turn : Math.sin(Math.PI * (boost > 0 ? boostAt : 0)) * 0.6 * turn;
      ship.position.set(Math.sin(now * 0.5) * 0.5, Math.sin(now * 0.9) * 0.45 - boost * 0.6, lerp(52, 0, e) - boost * 8); ship.rotation.set(Math.sin(now * 0.7) * 0.03 + boost * 0.05, Math.sin(now * 0.43) * 0.05, Math.sin(now * 0.6) * 0.07 + roll + (1 - e) * 1.1, "YXZ");
      nj.burn(0, 0.42 + rush * 1.1 + Math.sin(now * 8) * 0.03, now); blast.position.set(0, 0, 11); blast.intensity = 14 + rush * 90;
      const R = 23 + boost * 7, y = lerp(yaw + 0.5, yaw, e) + Math.sin(now * 0.11) * 0.05; cam.p.set(-Math.sin(y) * R, lerp(-3, high, e) - boost * 0.8, Math.cos(y) * R); cam.l.set(Math.cos(y) * 3.2 + Math.sin(y) * 2.5, 0.9 + lerp(1.5, 0, e), -4 - boost * 5); cam.up.set(Math.sin(now * 0.2) * 0.03 + (1 - e) * 0.25, 1, 0).normalize(); cam.f = 41 + rush * 24 + pulse * 5; blast.intensity += pulse * 160;
      look(now, rush * 0.24 + pulse * 0.25);
    }

    let last = 0, boostAt = 0, slow = 0, frames = 0, pending = 0;
    function frame(ms) {
      pending = 0; const now = ms / 1000, dt = clamp(now - last, 0, 0.05), real = now - last; last = now;
      ready += (wantReady - ready) * (still.matches ? 1 : 1 - Math.exp(-2.6 * dt)); inset += (wantInset - inset) * (still.matches ? 1 : 1 - Math.exp(-6 * dt)); mouse.sx += (mouse.x - mouse.sx) * 0.05; mouse.sy += (mouse.y - mouse.sy) * 0.05;
      let white = 0;
      if (length && launching) {
        const t = (ms - began) / 1000; const low = Math.min(to, FR.LEVELS[1].from * 0.6); at = t < CUT[2] ? low * ease((t - 1.2) / (CUT[2] - 1.2)) : lerp(low, to, ease(span(t, CUT[2] + 0.3, LAUNCH - 0.2))); onMove(at); // the gates are all out in space kick = 0;
        if (t < CUT[1]) street(now, dt, t); else if (t < CUT[2]) climb(now, dt, t); else cruise(now, dt, 0, (t - CUT[2]) / (LAUNCH - CUT[2]));
        white = Math.max(span(t, CUT[2] - 0.32, CUT[2]) * (t < CUT[2] ? 1 : 0), t >= CUT[2] ? 1 - span(t, CUT[2], CUT[2] + 0.4) : 0); if (t >= LAUNCH) arrive();
      } else if (length) {
        boostAt = clamp((ms - began) / length); at = lerp(from, to, boostAt < 0.5 ? 4 * boostAt ** 3 : 1 - (-2 * boostAt + 2) ** 3 / 2); onMove(at); cruise(now, dt, Math.pow(Math.sin(Math.PI * boostAt), 0.8), 1); if (boostAt === 1) arrive();
      } else if (at > 0) cruise(now, dt, 0, 1); else street(now, dt, -1);
      flash.style.opacity = white; renderer.clear(); ink.render(scene, camera);
      if (!warmed) { warmed = true; canvas.classList.add("on"); }
      if (real < 0.25) { slow += real; if (++frames === 50) { if (slow / 50 > 0.026 && ratio > 0.8) { ratio = Math.max(0.75, ratio * 0.8); renderer.setPixelRatio(ratio); size(); } slow = frames = 0; } } // slower machines get fewer pixels, not fewer frames
      if (!still.matches || length) queue();
    }
    const queue = () => { if (!pending) pending = requestAnimationFrame(frame); };
    function size() { renderer.setSize(innerWidth, innerHeight, false); queue(); }
    addEventListener("resize", size); still.addEventListener("change", queue); size();
    // Draw everything once, unseen, so the first cut to space doesn't stutter.
    go("space"); for (const l of LEGS) if (l.art) l.art.visible = true; ground.visible = evening.visible = true; ink.render(scene, camera); place = "";
    return { queue, clearSmoke };
  }

  return {
    begin(fn) {
      onMove = fn; onMove(0);
      const font = document.fonts ? Promise.race([document.fonts.load("800 100px 'Saira Condensed'", "NJ-7"), new Promise(r => setTimeout(r, 1500))]).catch(() => {}) : null;
      Promise.all([import("three"), import("three/addons/effects/OutlineEffect.js"), import("three/addons/utils/BufferGeometryUtils.js"), font])
        .then(([T, o, b]) => { world = build(T, o.OutlineEffect, b.mergeGeometries); }).catch(e => { console.warn("Playing without the 3D scene:", e); document.body.classList.add("no3d"); });
    },
    ready(on) { wantReady = on ? 1 : 0; if (world) world.queue(); }, // move in from the wide shot
    gates(on) { wantGates = on ? 1 : 0; if (world) world.queue(); },
    inset(px) { wantInset = px; if (world) world.queue(); }, // how much of the bottom of the page the controls cover
    // Fly to a distance; `done` runs on arrival. `cut` goes there without the flight.
    flyTo(d, done, cut) {
      from = base = at; to = d; wantGates = d > from ? 1 : 0; onArrive = done || null; began = performance.now(); kick = d - from; turn = -turn;
      if (!world || cut || still.matches || document.hidden || d <= from) { arrive(); if (world) { world.clearSmoke(); world.queue(); } return; }
      launching = from === 0; length = launching ? LAUNCH * 1000 : 2500 + Math.min(1500, kick * 1.5); world.queue();
    }
  };
})();
