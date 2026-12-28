import type { ShotType } from "@tennis-manager/engine";
import { TRAIL_COLORS } from "./colors";

/** Serves share the color of the related shot type (docs/design/06-darstellung.md). */
const ENTRIES: readonly { readonly shotType: ShotType; readonly label: string }[] = [
  { shotType: "power", label: "Power" },
  { shotType: "topspin", label: "Topspin, Kick-Aufschlag" },
  { shotType: "slice", label: "Slice" },
  { shotType: "dropShot", label: "Stop" },
  { shotType: "lob", label: "Lob" },
  { shotType: "volley", label: "Volley" },
  { shotType: "smash", label: "Schmetterball" },
];

/** Explains the colors of the ball trail. */
export function TrailLegend() {
  return (
    <section className="trail-legend" aria-labelledby="trail-legend-title">
      <h2 id="trail-legend-title">Farben der Ballspur</h2>
      <ul>
        {ENTRIES.map(({ shotType, label }) => (
          <li key={shotType}>
            <span className="trail-sample" style={{ backgroundColor: TRAIL_COLORS[shotType] }} />
            {label}
          </li>
        ))}
      </ul>
    </section>
  );
}
