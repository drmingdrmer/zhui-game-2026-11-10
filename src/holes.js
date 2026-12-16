import * as THREE from 'three';

const MAX_HOLES = 300;

// A crater with a black core, a chipped rim, short cracks and a soot halo, on a transparent canvas.
function holeTexture() {
  const size = 128;
  const c = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');

  const soot = g.createRadialGradient(c, c, 0, c, c, c);
  soot.addColorStop(0, 'rgba(20, 16, 12, 0.6)');
  soot.addColorStop(1, 'rgba(20, 16, 12, 0)');
  g.fillStyle = soot;
  g.fillRect(0, 0, size, size);

  g.strokeStyle = 'rgba(15, 12, 10, 0.7)';
  g.lineWidth = 1.5;
  for (let i = 0; i < 6; i++) {
    const angle = Math.random() * Math.PI * 2;
    const length = c * (0.45 + Math.random() * 0.35);
    g.beginPath();
    g.moveTo(c, c);
    g.lineTo(c + Math.cos(angle) * length, c + Math.sin(angle) * length);
    g.stroke();
  }

  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    const r = c * (0.3 + Math.random() * 0.08);
    g.lineTo(c + Math.cos(angle) * r, c + Math.sin(angle) * r);
  }
  g.closePath();
  g.fillStyle = 'rgba(40, 34, 28, 0.95)';
  g.fill();
  g.strokeStyle = 'rgba(210, 200, 180, 0.35)';
  g.lineWidth = 3;
  g.stroke();

  g.beginPath();
  g.arc(c, c, c * 0.16, 0, Math.PI * 2);
  g.fillStyle = '#050505';
  g.fill();

  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Returns addHole(hit, direction, size): marks a raycast hit with a hole facing back against `direction`.
export function createHoles(scene) {
  const geometry = new THREE.PlaneGeometry(1, 1);
  const material = new THREE.MeshStandardMaterial({
    map: holeTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: 1,
  });
  const holes = [];

  return (hit, direction, size) => {
    const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    if (normal.dot(direction) > 0) normal.negate();

    const hole = new THREE.Mesh(geometry, material);
    hole.scale.setScalar(size);
    hole.position.copy(hit.point).addScaledVector(normal, 0.002);
    hole.lookAt(hole.position.clone().add(normal));
    hole.rotateZ(Math.random() * Math.PI * 2);
    scene.add(hole);

    holes.push(hole);
    if (holes.length > MAX_HOLES) scene.remove(holes.shift());
  };
}
