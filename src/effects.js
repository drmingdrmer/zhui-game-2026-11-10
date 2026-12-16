import * as THREE from 'three';

// Particles are soft round sprites that grow, drift and fade. Each kind sets its life in seconds, its size
// from birth to death, its color from birth to death, how fast it rises, and whether it glows (adds light).

const KINDS = {
  fire: { life: 0.5, size: [0.15, 0.9], color: [0xfff0a0, 0xc02000], opacity: 0.9, rise: 1.5, glow: true },
  ember: { life: 0.9, size: [0.4, 1.2], color: [0xffa040, 0x601000], opacity: 0.8, rise: 1.2, glow: true },
  gas: { life: 2.5, size: [0.8, 2.6], color: [0x9adf40, 0x3f6a20], opacity: 0.35, rise: 0.25, glow: false },
  smoke: { life: 2, size: [0.6, 2.5], color: [0x555555, 0x222222], opacity: 0.5, rise: 1, glow: false },
  blast: { life: 0.35, size: [1, 5], color: [0xffffe0, 0xff6010], opacity: 1, rise: 0, glow: true },
  blood: { life: 0.6, size: [0.06, 0.03], color: [0x9a0000, 0x300000], opacity: 0.95, rise: -9.8, glow: false },
  rot: { life: 1.2, size: [0.03, 0.12], color: [0xb0ff50, 0x1d3a08], opacity: 0.8, rise: 0.5, glow: true },
};

function softDot() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d');
  const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, '#fff');
  gradient.addColorStop(0.4, '#fffa');
  gradient.addColorStop(1, '#fff0');
  g.fillStyle = gradient;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

export function createEffects(scene) {
  const map = softDot();
  const particles = [];
  const from = new THREE.Color();
  const to = new THREE.Color();

  function emit(kindName, position, velocity) {
    const kind = KINDS[kindName];
    const material = new THREE.SpriteMaterial({
      map, transparent: true, depthWrite: false, blending: kind.glow ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const sprite = new THREE.Sprite(material);
    sprite.position.copy(position);
    scene.add(sprite);
    particles.push({ kind, sprite, velocity: velocity.clone(), age: 0, life: kind.life * (0.7 + Math.random() * 0.6) });
  }

  function update(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) {
        scene.remove(p.sprite);
        p.sprite.material.dispose();
        particles.splice(i, 1);
        continue;
      }

      const { size, color, opacity, rise } = p.kind;
      p.velocity.multiplyScalar(1 - dt * 2);
      p.velocity.y += rise * dt;
      p.sprite.position.addScaledVector(p.velocity, dt);
      p.sprite.scale.setScalar(size[0] + (size[1] - size[0]) * t);
      p.sprite.material.color.copy(from.set(color[0]).lerp(to.set(color[1]), t));
      p.sprite.material.opacity = opacity * (1 - t) * Math.min(1, t * 8);
    }
  }

  return { emit, update };
}
