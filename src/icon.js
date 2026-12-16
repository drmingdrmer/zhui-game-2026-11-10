import * as THREE from 'three';

// Renders `object` seen from +Z, fitted into a transparent [width, height] image, and returns it as a data URL.
export function renderIcon(object, [width, height]) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(width, height);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x666666, 2.5));
  const light = new THREE.DirectionalLight(0xffffff, 1.5);
  light.position.set(1, 2, 3);
  scene.add(light, object);

  const box = new THREE.Box3().setFromObject(object);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const half = Math.max(size.x / width, size.y / height) * 0.55;
  const camera = new THREE.OrthographicCamera(-half * width, half * width, half * height, -half * height, 0.01, 10);
  camera.position.set(center.x, center.y, center.z + 5);
  renderer.render(scene, camera);

  const url = renderer.domElement.toDataURL();
  renderer.dispose();
  renderer.forceContextLoss();
  return url;
}
