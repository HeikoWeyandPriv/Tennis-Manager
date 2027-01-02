/**
 * Type of the balancing values the engine calculates with. The values themselves live in
 * `config/` and are passed in as data (ADR 0013). A missing value is a compiler error there.
 * Meaning and source of every value: docs/design/balancing.md.
 *
 * Units: decimeters, seconds, meters per second. Fields in centimeters say so in their name.
 * Probabilities and weights run from 0 to 1, mixes are whole percentages that add up to 100.
 * A frequency and a risk from the tactics are single whole percentages.
 */

/** Shot type of the shot mix (Schlagmix): a player chooses it from his tactics. */
export type ShotMixType = "power" | "topspin" | "slice" | "dropShot" | "lob";

/** Shot type of the rally (Schlagtyp). Volley and smash follow only from the situation. */
export type ShotType = ShotMixType | "volley" | "smash";

/** Serve type (Aufschlagtyp). */
export type ServeType = "power" | "kick" | "slice";

/** Results at the lowest and at the highest input; between them the result changes steadily. */
export type Span = { readonly atLowest: number; readonly atHighest: number };

/** Logistic curve: input with the middle result, and how gradual the change around it is. */
export type Curve = { readonly center: number; readonly width: number };

/** Range of an input in which an effect grows from none (`from`) to full (`to`). */
export type Transition = { readonly from: number; readonly to: number };

/** Position of a player, as distances so that it holds for both halves and both sides. */
export type CourtPosition = {
  readonly distanceFromCenter: number;
  readonly distanceFromNet: number;
};

/**
 * Preferred side of the opponent's field: where his forehand or backhand lies. For a serve
 * this translates to wide or down the middle of the service box.
 */
export type TargetSideMix = { readonly forehand: number; readonly backhand: number };

/**
 * Risk of the tactics (Risiko): a whole number from 0 (safe) to 100 (aggressive). At 100 a
 * player aims exactly at the lines (issue #215).
 */
export type Risk = number;

/** Tactics for one of the two serves. */
export type ServeTactics = {
  readonly serveMix: { readonly [T in ServeType]: number };
  readonly targetSide: TargetSideMix;
  readonly risk: Risk;
};

/** Tactics settings (docs/design/04-taktik.md). */
export type Tactics = {
  readonly rally: {
    readonly shotMix: { readonly [T in ShotMixType]: number };
    readonly targetSide: TargetSideMix;
    readonly risk: Risk;
    /** Frequency of net attacks; the arrival quality decides how much of it applies. */
    readonly netAttackPercentage: number;
  };
  readonly firstServe: ServeTactics;
  readonly secondServe: ServeTactics;
  readonly return: { readonly risk: Risk };
};

/**
 * Distance of the target from the lines at two risks; the engine interpolates. The distance
 * at risk 100 is decided and therefore not part of the balancing (issue #215).
 */
export type LineMargins = { readonly atRisk0: number; readonly atRisk50: number };

/** All balancing values of the point simulation. */
export type Balancing = {
  readonly positions: {
    readonly server: CourtPosition;
    readonly receiver: CourtPosition;
    readonly recovery: CourtPosition;
    /** Where a player runs in a net attack instead of recovering. */
    readonly net: CourtPosition;
  };

  /** Skill of a shot, combined from side and shot type. */
  readonly skill: {
    /** Weight of forehand or backhand; the shot type gets the rest. */
    readonly sideWeight: number;
    /**
     * Added only to the backhand shots the backhand type favors: slice and drop shot if
     * one-handed, power and topspin if two-handed (docs/design/05-attribute.md).
     */
    readonly backhandTypeBonus: number;
  };

  /** Effects of body height that start at a threshold and grow with every centimeter. */
  readonly tallPlayer: {
    readonly fromHeightCm: number;
    /** Share of the running speed lost per centimeter. */
    readonly runningSpeedLossPerCm: number;
    /** May raise the serve skill above 100 (issue #163). */
    readonly serveSkillBonusPerCm: number;
  };

  readonly ballSpeed: {
    readonly rally: { readonly [T in ShotType]: Span };
    /** Initial speed of the serve. */
    readonly serve: { readonly [T in ServeType]: Span };
    readonly riskWeight: number;
    readonly skillWeight: number;
    /** The serve slows down on its way; its flight time uses this share of the speed. */
    readonly serveFlightTimeFactor: number;
    /**
     * Share of the full speed that is left after a poor arrival: 1 from the threshold
     * upwards, falling linearly to the share of the shot type at arrival quality 0.
     */
    readonly speedShare: {
      readonly belowArrivalQuality: number;
      readonly atArrivalQuality0: { readonly [T in ShotType]: number };
    };
  };

  /** Distance from the bounce point to the optimal hit point, in flight direction. */
  readonly flightProfile: {
    readonly rally: { readonly [T in ShotType]: number };
    readonly serve: number;
  };

  readonly movement: {
    /** By quickness. */
    readonly runningSpeed: Span;
    /** By game intelligence. */
    readonly reactionTime: Span;
    readonly followThrough: { readonly rally: number; readonly serve: number };
  };

  readonly arrival: {
    /** Optimal distance to the contact point as a share of the body height. */
    readonly optimalDistancePerHeight: {
      readonly forehand: number;
      readonly oneHandedBackhand: number;
      readonly twoHandedBackhand: number;
    };
    /** Time reserve from which the arrival quality is 100. */
    readonly fullQualityTimeReserve: number;
    /** Arrival quality without any time reserve and without remaining deviation. */
    readonly justInTimeQuality: number;
    /** Remaining deviation from which the ball is missed. */
    readonly missedDeviationCm: number;
    /** Lowest arrival quality of a band; below both the ball is barely reached. Logs only. */
    readonly bands: { readonly comfortable: number; readonly underPressure: number };
  };

  readonly scatter: {
    /** Standard deviation from the worst to the best situation. */
    readonly deviation: Span;
    readonly arrivalQualityWeight: number;
    readonly skillWeight: number;
    readonly curve: Curve;
  };

  readonly net: {
    /** Probability of hitting the net from the worst to the best situation. */
    readonly probability: Span;
    readonly skillWeight: number;
    /** Weight of the safety, which is 100 minus the risk. */
    readonly safetyWeight: number;
    readonly curve: Curve;
  };

  /**
   * Surcharges for a poor arrival: zero at the threshold, growing with the square of the
   * shortfall to their maximum at arrival quality 0.
   */
  readonly poorArrival: {
    readonly belowArrivalQuality: number;
    readonly maxScatterFactor: number;
    readonly maxNetProbabilityIncrease: number;
  };

  readonly situationFilter: {
    /** Arrival quality at which the feasibility is 50 %. */
    readonly shotDemand: { readonly [T in ShotMixType]: number };
    readonly feasibilityCurveWidth: number;
    readonly suitability: {
      /**
       * Suitability of the drop shot: 1 against an opponent at the baseline, changing by
       * the factor e over this distance, higher the deeper he stands.
       */
      readonly dropShotDistanceScale: number;
      /** Suitability of lob and power against an opponent at the net; 1 at the baseline. */
      readonly lobAndPowerAtNet: number;
    };
  };

  readonly targetChoice: {
    readonly lineMargin: { readonly rally: LineMargins; readonly serve: LineMargins };
    /** Only the drop shot has its own depth; for the others the line margin decides. */
    readonly dropShotTacticalDepth: number;
    readonly safeTargetDepth: { readonly [T in ShotType]: number };
    /** By arrival quality, from the safe to the tactical target. */
    readonly depthTransition: Transition;
    readonly sideTransition: Transition;
    /**
     * Highest probability of the free side when the opponent stands at a sideline. Below 1:
     * at 1 the free side would be certain as soon as he leaves the center.
     */
    readonly openCourtMaxProbability: number;
  };

  /** When a player runs to the net after his own rally shot (issue #200). */
  readonly netAttack: {
    /** Share of the frequency from the tactics that applies at an arrival quality. */
    readonly arrivalQualityCurve: Curve;
    /** Distance from the net: no influence up to `from`, always to the net from `to` on. */
    readonly closeness: Transition;
  };

  /** Where on its way a ball can be taken out of the air, in decimeters before its bounce. */
  readonly volley: {
    /** Any later the ball is too low. */
    readonly minDistanceBeforeBounce: number;
    /** Any earlier a lob is too high; the other shots have no such limit. */
    readonly maxLobDistanceBeforeBounce: number;
  };

  /** Safeguard against endless rallies, not a rule of the game (issue #107). */
  readonly maxShotsPerPoint: number;

  /** Applies to all players until M6; then it becomes part of the players (issue #45). */
  readonly defaultTactics: Tactics;
};
