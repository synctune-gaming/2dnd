import { MAP_HEIGHT, MAP_WIDTH, type Terrain } from "./mapTypes";

/** Turn drawn rows into tiles; a typo fails at load instead of leaving a hole in the map. */
export function parseAsciiMap(
  name: string, rows: readonly string[], legend: Readonly<Record<string, Terrain>>,
): Terrain[][] {
  if (rows.length !== MAP_HEIGHT) {
    throw new Error(`[maps] ${name} has ${rows.length} rows instead of ${MAP_HEIGHT}.`);
  }
  return rows.map((row, y) => {
    if (row.length !== MAP_WIDTH) {
      throw new Error(`[maps] ${name} row ${y} has ${row.length} columns instead of ${MAP_WIDTH}.`);
    }
    return Array.from(row, (symbol, x) => {
      const terrain = legend[symbol];
      if (terrain === undefined) throw new Error(`[maps] ${name} uses unknown symbol "${symbol}" at ${x},${y}.`);
      return terrain;
    });
  });
}
