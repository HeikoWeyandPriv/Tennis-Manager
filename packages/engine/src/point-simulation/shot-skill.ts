/**
 * Skill (Fähigkeit) of a shot. See docs/design/05-attribute.md and
 * docs/design/02-punktsimulation.md ("Ausführung").
 */
import type { Balancing, ServeType, ShotMixType, ShotType } from "../balancing/balancing";
import { centimetersAbove, type BackhandType, type Player } from "../player/player";
import type { ShotSide } from "./arrival";

/**
 * Upper limit in the rally, also with the backhand bonus. A decided limit, not balanced;
 * it does not apply to the height bonus of the serve (issues #161 and #163).
 */
const MAX_RALLY_SKILL = 100;

const FAVORED_BACKHAND_SHOTS: { readonly [B in BackhandType]: readonly ShotMixType[] } = {
  oneHanded: ["slice", "dropShot"],
  twoHanded: ["power", "topspin"],
};

const SERVE_ATTRIBUTES = {
  power: "powerServe",
  kick: "kickServe",
  slice: "sliceServe",
} as const satisfies { readonly [T in ServeType]: keyof Player["technical"] };

/**
 * Skill of a rally shot: weighted mean of side and shot type, plus the backhand bonus.
 * Volley and smash use the attribute for the net play alone.
 */
export function rallySkill(
  player: Player,
  side: ShotSide,
  shotType: ShotType,
  balancing: Pick<Balancing, "skill">,
): number {
  const { sideWeight, backhandTypeBonus } = balancing.skill;
  const { technical, innate } = player;
  if (shotType === "volley" || shotType === "smash") {
    return technical.netPlay;
  }
  const combined = technical[side] * sideWeight + technical[shotType] * (1 - sideWeight);
  const isFavored =
    side === "backhand" && FAVORED_BACKHAND_SHOTS[innate.backhandType].includes(shotType);
  return Math.min(MAX_RALLY_SKILL, combined + (isFavored ? backhandTypeBonus : 0));
}

/** Skill of a serve: the attribute of the serve type plus the bonus of very tall players. */
export function serveSkill(
  player: Player,
  serveType: ServeType,
  balancing: Pick<Balancing, "tallPlayer">,
): number {
  const { fromHeightCm, serveSkillBonusPerCm } = balancing.tallPlayer;
  const extraHeight = centimetersAbove(player, fromHeightCm);
  return player.technical[SERVE_ATTRIBUTES[serveType]] + extraHeight * serveSkillBonusPerCm;
}
