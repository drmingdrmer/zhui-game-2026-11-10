// `keys` is a list of [time, ...values]; returns the values at time `t` on a smooth curve through the keys.
// Motion flows through a key at a speed set by its neighbors, so it does not stop at every key; the speed is zero
// at a key where the value turns back or holds, so the curve never overshoots a key (monotone cubic, as in PCHIP).
// The curve rests at the first and last keys, unless `loop` joins them: then they must hold the same values.
export function track(keys, t, loop = false) {
  const i = keys.findIndex((k) => k[0] > t);
  if (i === -1) return keys.at(-1).slice(1);
  if (i === 0) return keys[0].slice(1);

  const [a, b] = [keys[i - 1], keys[i]];
  const h = b[0] - a[0];
  const s = (t - a[0]) / h;
  const [h00, h10, h01, h11] = [2 * s ** 3 - 3 * s * s + 1, s ** 3 - 2 * s * s + s, 3 * s * s - 2 * s ** 3, s ** 3 - s * s];
  return a.slice(1).map((v, j) => h00 * v + h10 * h * slope(keys, i - 1, j + 1, loop) + h01 * b[j + 1] + h11 * h * slope(keys, i, j + 1, loop));
}

// The slope of value `j` at key `i`.
function slope(keys, i, j, loop) {
  const period = keys.at(-1)[0] - keys[0][0];
  const before = i > 0 ? keys[i - 1] : loop && [keys.at(-2)[0] - period, ...keys.at(-2).slice(1)];
  const after = i < keys.length - 1 ? keys[i + 1] : loop && [keys[1][0] + period, ...keys[1].slice(1)];
  if (!before || !after) return 0;

  const [h0, h1] = [keys[i][0] - before[0], after[0] - keys[i][0]];
  const [d0, d1] = [(keys[i][j] - before[j]) / h0, (after[j] - keys[i][j]) / h1];
  if (!h0 || !h1 || d0 * d1 <= 0) return 0;
  const [w0, w1] = [2 * h1 + h0, h1 + 2 * h0];
  return (w0 + w1) / (w0 / d0 + w1 / d1);
}
