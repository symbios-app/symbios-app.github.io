import { activeArea } from './areas';

/** Samenvatting van de getoonde kaartwaarden binnen het gevolgde gebied. */
export default function AreaStats({ mean, min, max, unit }: { mean: number; min: number; max: number; unit: string }) {
  return (
    <p className="areastats">
      In <b>{activeArea()?.name}</b>: gemiddeld <b>{mean} {unit}</b>, van {min} tot {max} {unit}.
    </p>
  );
}
