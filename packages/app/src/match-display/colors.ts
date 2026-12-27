/**
 * Every color of the match display in one place, so the look can be changed here only.
 * Source: docs/design/mockups/ (hard court); see docs/design/06-darstellung.md ("Umfang in M3").
 */
import type { PlayerId, ShotType } from "@tennis-manager/engine";

export type ShirtColors = { readonly shirt: string; readonly hair: string };

export const COLORS = {
  outline: "#232A3A",
  courtInside: "#8DB4E0",
  courtOutside: "#6E9AC8",
  line: "#FFFFFF",
  ball: "#FFFFFF",
  shadow: "#232A3A",
  skin: "#F6CFAE",
  shoe: "#4A5670",
  racketHandle: "#8A6A4F",
  racketStrings: "#FFFFFF",
  page: "#FBFAF6",
  button: "#FFFFFF",
  pressedButton: "#F7D774",
} as const;

export const PLAYER_COLORS: { readonly [P in PlayerId]: ShirtColors } = {
  playerA: { shirt: "#5B7FC0", hair: "#44629C" },
  playerB: { shirt: "#EC8466", hair: "#CC6548" },
};

/** Ball trail per shot type, from a palette that stays readable with color blindness. */
export const TRAIL_COLORS: { readonly [T in ShotType]: string } = {
  power: "#D55E00",
  topspin: "#0072B2",
  slice: "#009E73",
  dropShot: "#E69F00",
  lob: "#CC79A7",
  volley: "#F0E442",
  smash: "#000000",
};
