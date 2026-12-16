import * as THREE from 'three';

// Fires drawn by a shader: noise scrolling upward licks a flame shape into tongues, colored by heat from dark
// red at the edges through orange to a white-yellow core. Each fire is an upright quad that turns to face the
// camera about the vertical. A fire grows in, burns, then shrinks away over FADE_TIME. Zombies inside a fire, or
// carrying one, burn at DPS; one light flickers at the middle of the burning fires.

const FADE_TIME = 1;
const GROW_TIME = 0.15;
const RADIUS = 0.6;
const DPS = 1.5;
const LIGHT = { intensity: 6, perFire: 1.5, flicker: 0.4 };

const vertexShader = `
  uniform float size;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 center = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 right = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]));
    vec3 world = center + right * position.x * size * 0.7 + vec3(0.0, position.y * size, 0.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`;

const fragmentShader = `
  uniform float time;
  uniform float seed;
  uniform float strength;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }

  float fbm(vec2 p) {
    float value = 0.0;
    float amplitude = 0.5;
    for (int i = 0; i < 5; i++) {
      value += amplitude * noise(p);
      p *= 2.0;
      amplitude *= 0.5;
    }
    return value;
  }

  void main() {
    vec2 p = vec2((vUv.x - 0.5) * 2.0, vUv.y);
    float sway = fbm(vec2(p.y * 2.0 + seed, time * 1.5)) - 0.5;
    float tongues = fbm(vec2(p.x * 3.0 + seed, p.y * 4.0 - time * 4.0));

    float width = (1.0 - p.y * 0.85) * (0.55 + 0.45 * smoothstep(0.0, 0.18, p.y)) * strength;
    float body = 1.0 - abs(p.x - sway * p.y * 0.8) / max(width, 0.001);
    float heat = body * 1.3 - p.y * 1.1 / max(strength, 0.001) + (tongues - 0.5) * (0.9 + p.y * 1.4);
    heat = clamp(heat * smoothstep(0.0, 0.12, p.y), 0.0, 1.0);

    vec3 color = mix(vec3(0.4, 0.03, 0.0), vec3(1.0, 0.3, 0.02), smoothstep(0.05, 0.4, heat));
    color = mix(color, vec3(1.0, 0.62, 0.15), smoothstep(0.4, 0.7, heat));
    color = mix(color, vec3(1.0, 0.9, 0.6), smoothstep(0.8, 1.0, heat));
    float alpha = smoothstep(0.02, 0.35, heat);
    gl_FragColor = vec4(color * alpha, alpha);
  }
`;

const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
const material = new THREE.ShaderMaterial({
  vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { time: { value: 0 }, seed: { value: 0 }, size: { value: 1 }, strength: { value: 0 } },
});

// `horde` is the zombies; `hurt(zombie, damage)` damages one.
export function createFires(scene, horde, hurt) {
  const fires = [];
  const light = new THREE.PointLight(0xff8a30, 0, 10);
  scene.add(light);

  // A fire `size` meters tall at the world `point` for `life` seconds. It sticks to `zombie`,
  // or to `parent`, or stays in the world.
  function ignite(point, { size = 0.8, life = 4, zombie = null, parent = zombie?.group ?? scene } = {}) {
    const mesh = new THREE.Mesh(quad, material.clone());
    mesh.frustumCulled = false;
    mesh.raycast = () => {};
    mesh.position.copy(parent.worldToLocal(point.clone()));
    mesh.material.uniforms.seed.value = Math.random() * 100;
    mesh.material.uniforms.size.value = size;
    parent.add(mesh);
    fires.push({ mesh, zombie, world: parent === scene, age: 0, life });
  }

  function remove(fire) {
    fire.mesh.removeFromParent();
    fire.mesh.material.dispose();
    fires.splice(fires.indexOf(fire), 1);
  }

  function update(dt) {
    const burning = new Set();
    const middle = new THREE.Vector3();
    const at = new THREE.Vector3();

    for (const fire of [...fires]) {
      fire.age += dt;
      if (fire.age >= fire.life || (fire.zombie && !horde.zombies.includes(fire.zombie))) {
        remove(fire);
        continue;
      }
      const { uniforms } = fire.mesh.material;
      uniforms.time.value = fire.age;
      uniforms.strength.value = Math.min(1, fire.age / GROW_TIME, (fire.life - fire.age) / FADE_TIME);

      fire.mesh.getWorldPosition(at);
      middle.add(at);
      if (fire.zombie) burning.add(fire.zombie);
      if (fire.world) for (const z of horde.zombies) if (z.group.position.distanceTo(at.setY(0)) < RADIUS) burning.add(z);
    }
    for (const zombie of burning) hurt(zombie, DPS * dt);

    light.intensity = fires.length === 0 ? 0
      : Math.min(LIGHT.intensity, fires.length * LIGHT.perFire) * (1 - LIGHT.flicker * Math.random());
    if (fires.length > 0) light.position.copy(middle.divideScalar(fires.length)).setY(middle.y + 0.5);
  }

  return { ignite, update };
}
