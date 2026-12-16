import * as THREE from 'three';

// The serum injector in meters: body along Y, yellow button on top, needles at the bottom.
export const NEEDLE_TIP = -0.11;

const black = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.4 });
const white = new THREE.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.5 });
const yellow = new THREE.MeshStandardMaterial({ color: 0xf2b600, roughness: 0.4 });
const needle = new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.8, roughness: 0.3 });
const dna = new THREE.MeshStandardMaterial({ color: 0x1f7a4a, emissive: 0x0a2a18, roughness: 0.5 });
const liquid = new THREE.MeshPhysicalMaterial({
  color: 0x7ccf1f, emissive: 0x2a5200, roughness: 0.1, transparent: true, opacity: 0.7,
});

function cylinder(parent, material, radius, y0, y1) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, y1 - y0, 24), material);
  mesh.position.y = (y0 + y1) / 2;
  parent.add(mesh);
  return mesh;
}

function addHelix(parent) {
  const turns = 2.5;
  const radius = 0.007;
  const [y0, y1] = [-0.05, 0.05];
  const angleAt = (t) => t * turns * Math.PI * 2;

  for (const phase of [0, Math.PI]) {
    const points = [];
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      const a = angleAt(t) + phase;
      points.push(new THREE.Vector3(radius * Math.cos(a), y0 + t * (y1 - y0), radius * Math.sin(a)));
    }
    parent.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 80, 0.0012, 6), dna));
  }

  for (let i = 0; i < 16; i++) {
    const t = (i + 0.5) / 16;
    const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.0007, 0.0007, radius * 2, 4), dna);
    rung.position.y = y0 + t * (y1 - y0);
    rung.rotation.set(0, -angleAt(t), Math.PI / 2);
    parent.add(rung);
  }
}

export function createSerum() {
  const group = new THREE.Group();

  cylinder(group, liquid, 0.014, -0.055, 0.055);
  addHelix(group);

  cylinder(group, black, 0.016, 0.055, 0.064);
  cylinder(group, white, 0.0145, 0.064, 0.072);
  cylinder(group, black, 0.012, 0.072, 0.079);
  const button = cylinder(group, yellow, 0.0075, 0.079, 0.085);

  cylinder(group, black, 0.016, -0.064, -0.055);
  cylinder(group, white, 0.0145, -0.071, -0.064);
  cylinder(group, black, 0.017, -0.078, -0.071);
  [0.032, 0.026, 0.03, 0.024].forEach((length, i) => {
    cylinder(group, needle, 0.0007, -0.078 - length, -0.078).position.x = (i - 1.5) * 0.004;
  });

  return { group, button };
}
