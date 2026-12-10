import { describe, expect, test } from "bun:test";

import {
  isConfigurationFile,
  isTestFile,
  settingKeys,
} from "../src/config-settings";

describe("isConfigurationFile", () => {
  test("the last word of the name, or a directory named config, configs, configuration or settings", () => {
    for (const file of [
      "src/config/db.ts",
      "billing.config.ts",
      "src/appConfig.ts",
      "app/settings.py",
      "conf/configuration.yaml",
      ".env",
      ".env.production",
      "deploy/prod.env",
      "src\\config\\db.ts",
      "src/config.ts",
      "packages/x/organizations.config.ts",
      "src/db-config.ts",
      "src/settings/panel.tsx",
      "src/configs/a.ts",
    ])
      expect(isConfigurationFile(file)).toBe(true);
    for (const file of [
      "src/orders/service.ts",
      "src/reconfigure.ts",
      "src/environment.ts",
      "src/envelope.ts",
      "packages/cli/src/operations/mutation/config-links.ts",
      "src/configParser.ts",
      "src/settings-panel.tsx",
      "src/config-loader/index.ts",
      "src/configurator/a.ts",
    ])
      expect(isConfigurationFile(file)).toBe(false);
  });
});

describe("isTestFile", () => {
  test("test files are told apart", () => {
    expect(isTestFile("src/a.test.ts")).toBe(true);
    expect(isTestFile("tests/helpers/a.ts")).toBe(true);
    expect(isTestFile("src/latest.ts")).toBe(false);
  });
});

describe("settingKeys", () => {
  test("keys of at least six characters at any depth, each once", () => {
    const text = `export const orderLimits = {
  maxRefundsPerDay: 5,
  nested: { refundWindow: 1, tiny: 2 },
  other: { maxRefundsPerDay: 6 },
};`;
    expect(settingKeys(text)).toEqual([
      "maxRefundsPerDay",
      "nested",
      "refundWindow",
    ]);
  });
});
