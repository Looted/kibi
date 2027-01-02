// Preloaded into a CLI under test (`bun --preload`): the CLI then looks for a
// Git missing from PATH only at the locations named here (none when empty),
// instead of where this machine has one installed.
import { delimiter } from "node:path";
import { overrideGitLookup } from "@getkibi/agent-core/git-executable";

const locations = process.env.KIBI_TEST_GIT_LOCATIONS ?? "";
overrideGitLookup({
  locations: () => locations.split(delimiter).filter(Boolean),
});
