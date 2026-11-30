import type { Area } from '../../data/types';

/** De echte omtrek van het gebied als kleine tekening. */
export default function AreaShape({ area, size = 96 }: { area: Pick<Area, 'polygons' | 'bbox'>; size?: number }) {
  const [[south, west], [north, east]] = area.bbox;
  const k = Math.cos((((south + north) / 2) * Math.PI) / 180);
  const width = (east - west) * k;
  const height = north - south;
  const scale = 100 / Math.max(width, height);
  const offsetX = (100 - width * scale) / 2;
  const offsetY = (100 - height * scale) / 2;
  const d = area.polygons.flatMap((polygon) => polygon.map((ring) => `M${ring
    .map(([lon, lat]) => `${(offsetX + (lon - west) * k * scale).toFixed(1)} ${(offsetY + (north - lat) * scale).toFixed(1)}`)
    .join('L')}Z`)).join('');
  return (
    <svg className="shape" width={size} height={size} viewBox="-3 -3 106 106" aria-hidden="true">
      <path d={d} fillRule="evenodd" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
