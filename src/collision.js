// Solid boxes on the XZ plane, each standing from the ground up to `top`.
// A walker steps onto a box that is at most STEP_HEIGHT above its feet; a taller box blocks it.

const STEP_HEIGHT = 0.4;
const colliders = [];

export function addCollider(minX, maxX, minZ, maxZ, top) {
  const collider = { minX, maxX, minZ, maxZ, top };
  colliders.push(collider);
  return collider;
}

export function removeCollider(collider) {
  colliders.splice(colliders.indexOf(collider), 1);
}

export function isBlocked(x, z, radius, feet = 0) {
  return colliders.some((c) => c.top > feet + STEP_HEIGHT
    && x + radius > c.minX && x - radius < c.maxX && z + radius > c.minZ && z - radius < c.maxZ);
}

// Height of the highest box under (x, z) that a walker with its feet at `feet` can stand on.
export function groundHeight(x, z, feet) {
  let height = 0;
  for (const c of colliders) {
    const under = x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ;
    if (under && c.top <= feet + STEP_HEIGHT) height = Math.max(height, c.top);
  }
  return height;
}

// A random [x, z] on open ground between `near` and `far` from the origin, at least `clearance` from any box.
export function openSpot(near, far, clearance) {
  for (;;) {
    const angle = Math.random() * Math.PI * 2;
    const distance = near + Math.random() * (far - near);
    const [x, z] = [Math.cos(angle) * distance, Math.sin(angle) * distance];
    if (!isBlocked(x, z, clearance) && groundHeight(x, z, Infinity) === 0) return [x, z];
  }
}

// Moves `position` by `delta`, one axis at a time, so a blocked axis still lets it slide along the other.
export function moveBy(position, delta, radius, blocked) {
  if (!blocked(position.x + delta.x, position.z, radius)) position.x += delta.x;
  if (!blocked(position.x, position.z + delta.z, radius)) position.z += delta.z;
}
