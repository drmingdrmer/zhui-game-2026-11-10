import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// A crate of dragon's breath shotgun shells (assets/dragon.glb, a Meshy sculpture without colors), 1.02 long
// and 0.33 tall in its own frame, with a barrel lying across its +Z end. The barrel is painted black,
// the lid yellow with the name and a flame on it, and the rest white.

const SCALE = 0.6;
const BARREL = { minZ: 0.499, maxY: 0.1 };
const LID_Y = 0.305;
const LABEL_Y = 0.333;
const COLORS = { barrel: new THREE.Color(0x111111), lid: new THREE.Color(0xf2c21b), body: new THREE.Color(0xf4f4ef) };

const gltf = await new GLTFLoader().loadAsync('assets/dragon.glb');
const source = gltf.scene.getObjectByProperty('isMesh', true);
source.updateWorldMatrix(true, false);
const geometry = source.geometry.toNonIndexed().applyMatrix4(source.matrixWorld);

// Each triangle takes one color by its center, so color edges stay sharp.
function paint(geometry) {
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((j) => new THREE.Vector3().fromBufferAttribute(position, i + j));
    const { y, z } = a.add(b).add(c).divideScalar(3);
    const color = z > BARREL.minZ && y < BARREL.maxY ? COLORS.barrel : y > LID_Y ? COLORS.lid : COLORS.body;
    for (let j = 0; j < 3; j++) color.toArray(colors, (i + j) * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}
paint(geometry);
const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, flatShading: true });

// Control points of a flame with three tongues standing on (0, 0), about 1 tall; it is drawn 0.45 as wide.
const FLAME = [[0, 0], [-0.8, -0.15], [-0.75, -0.5], [-0.55, -0.85], [-0.35, -0.5], [0.05, -1.05], [0.35, -0.55], [0.6, -0.85], [0.8, -0.4], [0.7, -0.1]];

function drawFlame(g, x, y, size) {
  const flame = (scale, top, bottom) => {
    const points = FLAME.map(([px, py]) => [x + px * size * 0.45 * scale, y + py * size * scale]);
    const mid = (i) => {
      const [[x0, y0], [x1, y1]] = [points[i], points[(i + 1) % points.length]];
      return [(x0 + x1) / 2, (y0 + y1) / 2];
    };
    g.beginPath();
    g.moveTo(...mid(points.length - 1));
    points.forEach((p, i) => g.quadraticCurveTo(...p, ...mid(i)));

    const gradient = g.createLinearGradient(x, y - size * scale, x, y);
    gradient.addColorStop(0, top);
    gradient.addColorStop(1, bottom);
    g.fillStyle = gradient;
    g.fill();
  };
  flame(1, '#ffb000', '#e01800');
  flame(0.55, '#fff6a0', '#ff9000');
}

// The name and a flame, read from the crate's +X side.
function label() {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [1024, 512];
  const g = canvas.getContext('2d');
  g.font = 'bold 210px sans-serif';
  const text = g.measureText('龙息弹').width;
  const flame = 220;
  const left = (canvas.width - flame - text) / 2;

  drawFlame(g, left + flame / 2 - 20, 380, 280);
  g.textBaseline = 'middle';
  g.lineWidth = 14;
  g.strokeStyle = '#3a0800';
  g.strokeText('龙息弹', left + flame, 270);
  g.fillStyle = '#d42010';
  g.fillText('龙息弹', left + flame, 270);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
const labelGeometry = new THREE.PlaneGeometry(0.9, 0.45).rotateX(-Math.PI / 2).rotateY(Math.PI / 2).translate(0, LABEL_Y, 0);
const labelMaterial = new THREE.MeshStandardMaterial({ map: label(), transparent: true, roughness: 0.6 });

// The crate standing on its base at the origin, in meters.
export function createDragonCrate() {
  const crate = new THREE.Group();
  const body = new THREE.Mesh(geometry, material);
  body.castShadow = true;
  crate.add(body, new THREE.Mesh(labelGeometry, labelMaterial));
  crate.scale.setScalar(SCALE);
  return crate;
}
