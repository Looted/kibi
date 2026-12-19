import { readFileSync } from "node:fs";
import path from "node:path";
import {
  createAwkwardRepo,
  installKibi,
} from "../../../packages/cli/tests/helpers/awkward-workspace.js";
import {
  parseCorpusFile,
  restoreScenario,
} from "../../../packages/cli/tests/helpers/upgrade-corpus.js";
import type { Scenario } from "../../../scripts/differential/types.js";

const FIXTURE = path.resolve(
  import.meta.dirname,
  "../../../packages/cli/tests/fixtures/upgrade-corpus/2.44.0.json",
);

const scenario: Scenario = {
  id: "upgrade-migrate-then-commit",
  findings: [19],
  summary:
    "after kibi migrate --yes, a requirement an older release wrote and nobody committed can be committed through the hook",
  expect: {
    includes: ["migrate --yes: exit 0"],
    excludes: ["semantic-inventory-drift", "blocking: [semantic"],
  },
  async run(context) {
    const repo = createAwkwardRepo(path.join(context.dir, "upgraded"));
    restoreScenario(
      parseCorpusFile(readFileSync(FIXTURE, "utf8")),
      "staged-new",
      repo.root,
    );
    installKibi(repo, context.side.kibi);
    const kibi = (args: string[]) => context.kibi(args, { cwd: repo.root });
    // The migrate text names the schema number, which moves with every schema change: keep the facts.
    const migrate = await kibi(["migrate", "--yes"]);
    context.observe("migrate", `migrate --yes: exit ${migrate.code}`);
    const sync = await kibi(["sync"]);
    context.observe(
      "sync",
      `sync: exit ${sync.code}, quarantined: ${/quarantined/.test(sync.stdout + sync.stderr)}`,
    );
    await kibi(["hooks", "install"]);
    repo.git("add", "-A");
    const commit = await context.run(
      "git",
      ["commit", "-q", "-m", "upgraded"],
      { cwd: repo.root },
    );
    const blocking = [
      ...`${commit.stdout}${commit.stderr}`.matchAll(/^\[([a-z-]+)\] (\S+)/gm),
    ].map((match) => `[${match[1]}] ${match[2]}`);
    context.observe(
      "commit",
      `git commit through the hook: exit ${commit.code}, blocking: ${blocking.join("; ") || "none"}`,
    );
  },
};
export default scenario;
