/**
 * Getekend nachtlandschap onderin de nachtband van de startpagina: een berg met graatlijnen,
 * bergruggen, dennen, water met golven, sterren en wolken – dezelfde beeldtaal als het logo.
 * Alleen decoratie (aria-hidden), geen gegevens. Vast patroon, dus elke keer gelijk.
 */

const W = 1200;
const SHORE = 352; // waterlijn

/** Vierpuntige ster zoals in het logo. */
function star(x: number, y: number, r: number) {
  const k = r * 0.28;
  return `M${x} ${y - r}L${x + k} ${y - k}L${x + r} ${y}L${x + k} ${y + k}L${x} ${y + r}L${x - k} ${y + k}L${x - r} ${y}L${x - k} ${y - k}Z`;
}

/** Een wolk als omtrek, in de stijl van het logo. */
function cloud(x: number, y: number, s: number) {
  const p = (dx: number, dy: number) => `${(x + dx * s).toFixed(1)} ${(y + dy * s).toFixed(1)}`;
  return `M${p(0, 0)}C${p(-4, -16)} ${p(14, -26)} ${p(28, -20)}C${p(32, -40)} ${p(66, -44)} ${p(76, -24)}`
    + `C${p(90, -34)} ${p(112, -26)} ${p(110, -10)}C${p(122, -10)} ${p(128, 0)} ${p(122, 0)}Z`;
}

/** Dennen langs de oevers: hoogte en afstand variëren volgens een vast patroon. */
function trees() {
  const out: string[] = [];
  for (let i = 0; i < 120; i++) {
    const x = i * 10.4 + 4 * Math.sin(i * 1.7);
    const fromCentre = Math.abs(x - W / 2);
    if (fromCentre < 120) continue; // het midden blijft open: daar ligt de berg aan het water
    const h = 16 + 10 * (1 + Math.sin(i * 0.9)) + 8 * (1 + Math.sin(i * 2.3)) + Math.min(18, fromCentre / 22);
    const w = h * 0.42;
    const base = SHORE + 2;
    out.push(`M${(x - w / 2).toFixed(1)} ${base}L${x.toFixed(1)} ${(base - h).toFixed(1)}L${(x + w / 2).toFixed(1)} ${base}Z`);
  }
  return out.join('');
}

const PEAK = 'M280 352L430 270L505 205L555 150L600 108L645 155L705 215L790 275L950 352Z';
/** Schaduwkant van de berg (rechts), voor wat diepte. */
const PEAK_SHADE = 'M600 108L645 155L705 215L790 275L950 352L622 352L608 262L620 196Z';
const RIDGES = [
  'M600 108L590 160L606 210L582 270L594 335',
  'M600 108L640 175L698 222L742 296',
  'M600 108L560 175L504 228L448 292',
  'M555 150L534 210L510 252',
  'M645 155L672 210L700 262',
];
const FAR = 'M0 300L70 248L140 276L230 206L300 250L380 214L450 262L600 200L760 250L840 214L930 258L1010 210L1100 262L1200 232L1200 352L0 352Z';
const MID = 'M0 320L110 262L190 292L300 238L380 280L460 300L740 300L820 270L900 246L1000 286L1100 250L1200 296L1200 352L0 352Z';
const NEAR_LEFT = 'M0 326C90 286 180 280 260 304C330 324 400 340 470 352L0 352Z';
const NEAR_RIGHT = 'M1200 318C1110 282 1020 284 940 306C870 324 800 340 730 352L1200 352Z';
const WAVES = [
  'M0 372C80 364 160 380 240 372S400 364 480 372S640 380 720 372S880 364 960 372S1120 380 1200 372',
  'M60 392C140 384 220 398 300 392S460 384 540 392S700 398 780 392S940 384 1020 392S1160 398 1200 394',
  'M0 410C100 404 200 416 300 410S500 404 600 410S800 416 900 410S1100 404 1200 410',
];
const CURLS = ['M470 386c18-16 46-12 46 6c0 12-16 15-22 7', 'M700 402c16-14 42-10 42 5c0 11-14 13-20 6', 'M240 404c14-12 36-9 36 4c0 9-12 11-17 5'];
const STARS: [number, number, number][] = [[150, 70, 7], [330, 30, 5], [880, 40, 8], [1040, 110, 6], [760, 96, 4], [60, 160, 5], [1150, 40, 4]];
const CLOUDS: [number, number, number][] = [[200, 150, 1], [860, 160, 0.85], [1000, 60, 0.6]];
const TREES = trees();

export default function HeroLandscape() {
  return (
    <svg className="hero-landscape" viewBox={`0 0 ${W} 420`} preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="hl-water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#123447" />
          <stop offset="1" stopColor="#0b0d0c" />
        </linearGradient>
        <linearGradient id="hl-peak" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#24493c" />
          <stop offset="1" stopColor="#0f211b" />
        </linearGradient>
      </defs>

      <g className="hl-stars">{STARS.map(([x, y, r]) => <path key={`${x}-${y}`} d={star(x, y, r)} />)}</g>
      <path className="hl-far" d={FAR} />
      <path className="hl-mid" d={MID} />
      <path className="hl-peak" d={PEAK} fill="url(#hl-peak)" />
      <path className="hl-shade" d={PEAK_SHADE} />
      <g className="hl-ridges">{RIDGES.map((d) => <path key={d} d={d} />)}</g>
      <g className="hl-clouds">{CLOUDS.map(([x, y, s]) => <path key={`${x}-${y}`} d={cloud(x, y, s)} />)}</g>
      <path className="hl-near" d={NEAR_LEFT} />
      <path className="hl-near" d={NEAR_RIGHT} />
      <path className="hl-trees" d={TREES} />
      <rect x="0" y={SHORE} width={W} height={420 - SHORE} fill="url(#hl-water)" />
      <path className="hl-reflection" d={PEAK} transform={`translate(0 ${SHORE * 2}) scale(1 -1)`} />
      <g className="hl-waves">
        {WAVES.map((d) => <path key={d} d={d} />)}
        {CURLS.map((d) => <path key={d} d={d} />)}
      </g>
    </svg>
  );
}
