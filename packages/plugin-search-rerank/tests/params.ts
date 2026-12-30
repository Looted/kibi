import { BAND_FEATURES, type BandParams } from "../src/bands.js";

export const PARAMS: BandParams = {
  version: "kibi.a1-bands.v1",
  features: BAND_FEATURES,
  scaler: {
    mean: [0.5, 0.1, 0.6, 1.2, 0.4, 0.8, 0.9],
    scale: [1.5, 1.2, 0.3, 0.7, 0.5, 0.6, 0.4],
  },
  coef: [-0.9, -0.4, -0.3, 0.2, -0.5, -0.1, 0.3],
  intercept: 0.2,
  thresholds: { t_low: 0.3, t_high: 0.7 },
  probes: ["what colour is the moon"],
};
