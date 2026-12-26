// Maps the flat board (millimetres) to the picture (pixels). Matrices are row-major arrays of 9.

export function apply(m, x, y) {
  const w = m[6] * x + m[7] * y + m[8];
  return { x: (m[0] * x + m[1] * y + m[2]) / w, y: (m[3] * x + m[4] * y + m[5]) / w };
}

export function invert([a, b, c, d, e, f, g, h, i]) {
  const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g;
  const det = a * A + b * B + c * C;
  return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map((v) => v / det);
}

function solve(rows) {
  const n = rows.length;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(rows[r][col]) > Math.abs(rows[pivot][col])) pivot = r;
    [rows[col], rows[pivot]] = [rows[pivot], rows[col]];
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const k = rows[r][col] / rows[col][col];
      for (let c = col; c <= n; c++) rows[r][c] -= k * rows[col][c];
    }
  }
  return rows.map((row, i) => row[n] / row[i]);
}

export function fromPoints(from, to) {
  return [...solve(from.flatMap(({ x, y }, i) => {
    const { x: u, y: v } = to[i];
    return [[x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]];
  })), 1];
}

// Recovers where the camera is from the board's shape in the picture, assuming the lens
// is centred and pixels are square. Gives a projector for points off the board's surface.
export function pose(m, width, height) {
  const cx = width / 2, cy = height / 2;
  const h = [0, 1, 2].map((c) => [m[c] - cx * m[6 + c], m[3 + c] - cy * m[6 + c], m[6 + c]]);
  const [[a1, a2, a3], [b1, b2, b3]] = h;
  const A1 = a1 * b1 + a2 * b2, B1 = a3 * b3;
  const A2 = a1 * a1 + a2 * a2 - b1 * b1 - b2 * b2, B2 = a3 * a3 - b3 * b3;
  const inverseSquare = -(A1 * B1 + A2 * B2) / (A1 * A1 + A2 * A2);
  const focal = inverseSquare > 0 ? 1 / Math.sqrt(inverseSquare) : Math.max(width, height);

  const rays = h.map(([x, y, z]) => [x / focal, y / focal, z]);
  const scale = Math.sign(rays[2][2]) / Math.hypot(...rays[0]);
  const [r1, r2, t] = rays.map((v) => v.map((n) => n * scale));
  const into = [r1[1] * r2[2] - r1[2] * r2[1], r1[2] * r2[0] - r1[0] * r2[2], r1[0] * r2[1] - r1[1] * r2[0]];
  const dot = (v) => v[0] * t[0] + v[1] * t[1] + v[2] * t[2];

  return {
    focal,
    // Camera position in board millimetres; z is the distance out from the wall.
    camera: { x: -dot(r1), y: -dot(r2), z: dot(into) },
    project(x, y, out) {
      const [px, py, pz] = [0, 1, 2].map((k) => r1[k] * x + r2[k] * y - into[k] * out + t[k]);
      return { x: (focal * px) / pz + cx, y: (focal * py) / pz + cy, scale: focal / pz };
    }
  };
}
