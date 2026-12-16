import * as THREE from 'three';

const loader = new THREE.TextureLoader();

export function texture(name, repeat = true) {
  const t = loader.load(`assets/textures/${name}`);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// A lacquered board with a gold border and gold text; on a tall board the text runs top to bottom.
export function boardTexture(text, [width, height], background) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');

  g.fillStyle = background;
  g.fillRect(0, 0, width, height);
  g.strokeStyle = '#c9a23a';
  g.lineWidth = 14;
  g.strokeRect(24, 24, width - 48, height - 48);

  const size = Math.min(width, height) * 0.6;
  g.fillStyle = '#e0b44a';
  g.font = `bold ${size}px "STKaiti", "Kaiti SC", "KaiTi", serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const chars = [...text];
  if (height > width) {
    chars.forEach((c, i) => g.fillText(c, width / 2, (height * (i + 0.5)) / chars.length));
  } else {
    g.letterSpacing = `${size * 0.17}px`;
    g.fillText(text, width / 2 + size * 0.085, height / 2);
  }

  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const decal = (map) => new THREE.MeshStandardMaterial({
  map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, roughness: 0.6,
});

// Sets UVs from vertex positions so a repeating texture keeps the same scale on every face.
export function worldUV(geometry, tile) {
  const pos = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  const uv = geometry.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const [nx, ny] = [Math.abs(normal.getX(i)), Math.abs(normal.getY(i))];
    if (ny > 0.5) uv.setXY(i, x / tile, z / tile);
    else if (nx > 0.5) uv.setXY(i, z / tile, y / tile);
    else uv.setXY(i, x / tile, y / tile);
  }
  return geometry;
}

export function scaleUV(geometry, su, sv) {
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  return geometry;
}

// With `tile` the texture repeats every `tile` meters; with 0 each face shows it once.
export function block(parent, material, [w, h, d], [x, y, z], tile = 2) {
  const geometry = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(tile ? worldUV(geometry, tile) : geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function panel(parent, material, [w, h], [x, y, z], mirrored = false) {
  const geometry = new THREE.PlaneGeometry(w, h);
  if (mirrored) {
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
  }
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
