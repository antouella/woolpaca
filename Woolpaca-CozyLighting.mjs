// Woolpaca: local, opt-in stylized light shafts. No dependencies besides the host THREE.
// Coordinates are local to parent. One controller per active interior scene.
export function createCozyLighting(THREE, parent, preset = {}) {
  const cfg = { maxBeams: 3, opacity: 0.085, color: '#FFD8A0',
    smoothing: 7, nearFade: 0.65, ...preset };
  const group = new THREE.Group();
  group.name = 'Woolpaca_LocalLightShafts';
  parent.add(group);
  const entries = new Map();
  const cameraLocal = new THREE.Vector3();
  const clamp = v => Math.max(0, Math.min(1, v));
  const vec = a => new THREE.Vector3(...a);
  let disposed = false;
  let quality = 'high';
  const vertexShader = `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`;
  const fragmentShader = `
    uniform vec3 tint;
    uniform float strength;
    varying vec2 vUv;
    void main() {
      float x = abs(vUv.x * 2.0 - 1.0);
      float edge = 1.0 - smoothstep(0.10, 1.0, x);
      float along = smoothstep(0.0, 0.14, vUv.y)
                 * (1.0 - smoothstep(0.60, 1.0, vUv.y));
      float alpha = strength * edge * edge * along;
      if (alpha < 0.0005) discard;
      gl_FragColor = vec4(tint, alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
  function addBeam(id, spec) {
    if (disposed || entries.has(id) || entries.size >= cfg.maxBeams) {
      throw new Error('Invalid, duplicate or excess beam: ' + id);
    }
    const { origin, direction, length = 3, startWidth = 0.55, endWidth = 1.15 } = spec;
    if (![origin, direction].every(a => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite))
        || ![length, startWidth, endWidth].every(n => Number.isFinite(n) && n > 0)
        || vec(direction).lengthSq() < 1e-8) throw new Error('Invalid beam geometry: ' + id);
    const axis = vec(direction).normalize(), start = vec(origin);
    const end = start.clone().addScaledVector(axis, length);
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(12);
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0,0,1,0,0,1,1,1], 2));
    geometry.setIndex([0,1,2,2,1,3]);
    const material = new THREE.ShaderMaterial({
      uniforms: { tint: {value: new THREE.Color(spec.color ?? cfg.color)}, strength: {value: 0} },
      vertexShader, fragmentShader, transparent: true, depthTest: true, depthWrite: false,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: true
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'LightShaft_' + id;
    mesh.frustumCulled = false; mesh.visible = false;
    mesh.castShadow = false; mesh.receiveShadow = false;
    mesh.raycast = () => {}; // never intercept movement or interactions
    const e = { mesh, geometry, material, start, end, axis, length, startWidth, endWidth,
      mid: start.clone().lerp(end, 0.5), priority: spec.priority ?? entries.size,
      current: 0, opacity: clamp(spec.opacity ?? cfg.opacity), positions,
      side: new THREE.Vector3(), view: new THREE.Vector3(), tmp: new THREE.Vector3() };
    entries.set(id, e);
    group.add(mesh);
  }
  function setQuality(value) {
    if (!['off', 'low', 'high'].includes(value)) throw new Error('Invalid quality');
    quality = value;
    if (quality === 'off') for (const e of entries.values()) {e.current = 0; e.mesh.visible = false;}
  }
  // daylight = normalized game-time sun contribution, curtainOpen[id] = 0..1
  // Call once per active scene frame; no OS time or phase assumptions.
  function update({ camera, dt, daylight = 0, curtainOpen = {}, active = true }) {
    if (disposed) return;
    if (!active || quality === 'off') {
      group.visible = false;
      for (const e of entries.values()) {e.current = 0; e.mesh.visible = false;}
      return;
    }
    group.visible = true;
    parent.updateWorldMatrix(true, false);
    camera.getWorldPosition(cameraLocal);
    parent.worldToLocal(cameraLocal);
    const t = 1 - Math.exp(-Math.max(0, Math.min(0.2, Number.isFinite(dt) ? dt : 0)) * cfg.smoothing);
    const list = [...entries.entries()].sort((a,b) => a[1].priority - b[1].priority);
    for (let i = 0; i < list.length; i++) {
      const [id, e] = list[i];
      e.view.subVectors(cameraLocal, e.mid);
      const dist = e.view.length();
      if (dist > 1e-6) e.view.multiplyScalar(1 / dist);
      e.side.crossVectors(e.axis, e.view);
      const facing = Math.min(1, e.side.length() * 3);
      if (e.side.lengthSq() > 1e-8) e.side.normalize();
      else e.side.set(1,0,0);
      // Fade when viewed almost end-on or when camera approaches the shaft.
      const projection = Math.max(0, Math.min(e.length, e.tmp.subVectors(cameraLocal, e.start).dot(e.axis)));
      e.tmp.copy(e.start).addScaledVector(e.axis, projection);
      const radialDistance = e.tmp.distanceTo(cameraLocal);
      const widthAtCamera = (e.startWidth + (e.endWidth-e.startWidth)*projection/e.length)*0.5;
      const proximity = clamp((radialDistance - widthAtCamera * 0.5) / Math.max(0.01, cfg.nearFade));
      const allowed = quality === 'high' || i === 0;
      const target = allowed ? e.opacity * clamp(typeof daylight === 'number' ? daylight : daylight?.[id] ?? 0) * clamp(curtainOpen[id] ?? 0) : 0;
      e.current += (target - e.current) * t;
      e.material.uniforms.strength.value = e.current * facing * proximity;
      e.mesh.visible = e.material.uniforms.strength.value > 0.001;
      if (!e.mesh.visible) continue;
      e.tmp.copy(e.start).addScaledVector(e.side, -e.startWidth/2).toArray(e.positions,0);
      e.tmp.copy(e.start).addScaledVector(e.side,  e.startWidth/2).toArray(e.positions,3);
      e.tmp.copy(e.end).addScaledVector(e.side, -e.endWidth/2).toArray(e.positions,6);
      e.tmp.copy(e.end).addScaledVector(e.side,  e.endWidth/2).toArray(e.positions,9);
      e.geometry.attributes.position.needsUpdate = true;
    }
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const e of entries.values()) {e.geometry.dispose(); e.material.dispose();}
    entries.clear(); group.removeFromParent(); group.clear();
  }
  return { group, addBeam, update, setQuality, dispose };
}
