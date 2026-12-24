/** Colour script for the lit 3D scenes: one place decides sun, shade, haze and sky per hour and weather. */
import { mixPixelColors as mix } from "./pixelArt";
import { TimePeriod } from "./daynight";
import { WeatherType } from "./weather";

export interface SceneLight {
  readonly ambient: number;
  readonly sun: number;
  readonly sunIntensity: number;
  readonly haze: number;
  readonly skyTop: number;
  readonly skyLow: number;
  /** Colour and strength of the light shafts; zero hides them. */
  readonly shaft: number;
  readonly shaftAlpha: number;
  /** Lamps, windows and torches carry the scene when this is high. */
  readonly lamps: number;
}

const PERIOD_LIGHT: Readonly<Record<TimePeriod, SceneLight>> = {
  [TimePeriod.Dawn]: {
    ambient: 0x8c86a8, sun: 0xffc48c, sunIntensity: 0.95, haze: 0xe9b9a2, skyTop: 0x5a77b4, skyLow: 0xffd0a0, shaft: 0xffd9a8, shaftAlpha: 0.34, lamps: 0.35,
  },
  [TimePeriod.Day]: {
    ambient: 0x8a9cb0, sun: 0xfff0cf, sunIntensity: 0.95, haze: 0xb9d6d8, skyTop: 0x3f86c6, skyLow: 0xd8ecdf, shaft: 0xfff3c8, shaftAlpha: 0.26, lamps: 0,
  },
  [TimePeriod.Dusk]: {
    ambient: 0x8a7698, sun: 0xffb27e, sunIntensity: 1, haze: 0xc98479, skyTop: 0x3b3569, skyLow: 0xff9d6a, shaft: 0xffb070, shaftAlpha: 0.34, lamps: 0.7,
  },
  [TimePeriod.Night]: {
    ambient: 0x6f88c0, sun: 0x9dbcff, sunIntensity: 0.7, haze: 0x22365c, skyTop: 0x070d24, skyLow: 0x28406e, shaft: 0x9cc4ff, shaftAlpha: 0.16, lamps: 1,
  },
  [TimePeriod.Dungeon]: {
    ambient: 0x7f92a8, sun: 0xb4cade, sunIntensity: 0.55, haze: 0x0b1118, skyTop: 0x05070b, skyLow: 0x0b1118, shaft: 0xa9d4e4, shaftAlpha: 0.14, lamps: 1,
  },
};

const WEATHER_VEIL: Readonly<Record<WeatherType, { readonly color: number; readonly amount: number; readonly sun: number }>> = {
  [WeatherType.Clear]: { color: 0xffffff, amount: 0, sun: 1 },
  [WeatherType.Rain]: { color: 0x5d7186, amount: 0.5, sun: 0.5 },
  [WeatherType.Snow]: { color: 0xc9dbe8, amount: 0.45, sun: 0.75 },
  [WeatherType.Sandstorm]: { color: 0xcfa468, amount: 0.65, sun: 0.7 },
  [WeatherType.Storm]: { color: 0x39475e, amount: 0.65, sun: 0.35 },
  [WeatherType.Fog]: { color: 0xa9b8bc, amount: 0.65, sun: 0.5 },
};

export function getSceneLight(period: TimePeriod, weather: WeatherType, hazeTint?: number): SceneLight {
  const base = PERIOD_LIGHT[period];
  const veil = WEATHER_VEIL[period === TimePeriod.Dungeon ? WeatherType.Clear : weather];
  // Weather keeps its hue but takes the brightness of the hour, so night fog stays dark.
  const veilColor = period === TimePeriod.Night ? mix(veil.color, 0x22365c, 0.72) : veil.color;
  const haze = mix(hazeTint === undefined ? base.haze : mix(base.haze, hazeTint, 0.4), veilColor, veil.amount);
  return {
    ...base,
    ambient: mix(base.ambient, veilColor, veil.amount * 0.4),
    sunIntensity: base.sunIntensity * veil.sun,
    haze,
    skyTop: mix(base.skyTop, veilColor, veil.amount * 0.8),
    skyLow: mix(base.skyLow, haze, 0.35 + veil.amount * 0.5),
    shaftAlpha: base.shaftAlpha * (veil.amount > 0 ? veil.sun * 0.6 : 1),
  };
}
