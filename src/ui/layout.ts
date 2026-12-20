export interface UpgradeAxisLayout {
  panelX: number;
  panelY: number;
  panelWidth: number;
  panelHeight: number;
  firstCardX: number;
  firstCardY: number;
  cardWidth: number;
  cardHeight: number;
  cardStepX: number;
}

export type UpgradeCardLayout = UpgradeAxisLayout;

export interface DifficultySelectorLayout {
  firstX: number;
  y: number;
  width: number;
  height: number;
  gap: number;
}

/** Title-screen difficulty pills, shared by rendering and pointer hit-testing. */
export const DIFFICULTY_SELECTOR_LAYOUT: DifficultySelectorLayout = {
  firstX: 428,
  y: 578,
  width: 136,
  height: 34,
  gap: 8,
};

// The lowest playable arena coordinate is y=640. Keep the upgrade strip below
// that line so its panel never obscures player, enemy, or pickup sprites.
export const UPGRADE_AXIS_LAYOUT: UpgradeAxisLayout = {
  panelX: 40,
  panelY: 650,
  panelWidth: 1200,
  panelHeight: 64,
  firstCardX: 172,
  firstCardY: 658,
  cardWidth: 208,
  cardHeight: 48,
  cardStepX: 212,
};

/** Backwards-compatible alias for callers migrated from the card system. */
export const UPGRADE_CARD_LAYOUT = UPGRADE_AXIS_LAYOUT;
