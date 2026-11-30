/** Schuift punten (in beeldpunten) uit elkaar tot ze minstens `gap` van elkaar liggen. */
export function spread(points: { x: number; y: number }[], gap: number, rounds = 40) {
  const out = points.map((p) => ({ ...p }));
  for (let round = 0; round < rounds; round++) {
    let moved = false;
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        let dx = out[j].x - out[i].x;
        let dy = out[j].y - out[i].y;
        let distance = Math.hypot(dx, dy);
        if (distance >= gap) continue;
        if (distance < 0.01) { dx = 1; dy = 0; distance = 1; }
        const push = (gap - distance) / 2 + 0.1;
        out[i].x -= (dx / distance) * push;
        out[i].y -= (dy / distance) * push;
        out[j].x += (dx / distance) * push;
        out[j].y += (dy / distance) * push;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return out;
}
