/** Beyond this, extra pixels cost memory without looking sharper. */
const MAX_DENSITY = 3;
let density = 1;

/** Whole number of real pixels behind each game unit, so pixel art keeps even edges. */
export function chooseDisplayDensity(shownWidth: number, pixelRatio: number, gameWidth: number): number {
  const wanted = Math.ceil(shownWidth * pixelRatio / gameWidth - 0.05);
  return Math.min(MAX_DENSITY, Math.max(1, Number.isFinite(wanted) ? wanted : 1));
}

export function getDisplayDensity(): number {
  return density;
}

export function setDisplayDensity(value: number): void {
  density = value;
}
