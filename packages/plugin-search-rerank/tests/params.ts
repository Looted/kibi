import { BAND_FEATURES, type BandParams } from "../src/bands.js";

export const PARAMS: BandParams = {
  version: "kibi.s4-bands.v1",
  provenance: { frozenAtUtc: "2026-01-01T00:00:00Z", configSha256: "abc" },
  features: BAND_FEATURES,
  stdFloor: 0.25,
  emptyDefaultLogit: -10,
  freshKbNull: { mean: -2, std: 1, p90: -0.5 },
  scaler: {
    mean: [0.5, 0.1, 0.6, 1.2, 0.4],
    scale: [1.5, 1.2, 0.3, 0.7, 0.5],
  },
  coef: [-0.9, -0.4, -0.3, 0.2, -0.5],
  intercept: 0.2,
  thresholds: { t_low: 0.3, t_high: 0.7 },
};
