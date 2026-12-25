/**
 * The OpenClaw plugin entry. `register` is synchronous, as OpenClaw requires.
 * The id is `kibi-openclaw` because OpenClaw already uses `kibi` for the Kibi
 * agent-plugin bundle.
 */
import type { PluginApi } from "./host-api.js";
import { createKibiOpenClaw } from "./plugin.js";

export default {
  id: "kibi-openclaw",
  name: "Kibi",
  description:
    "Warns the agent about the Kibi requirements behind the code it changes, in whichever project each tool call touches",
  register(api: PluginApi): void {
    createKibiOpenClaw().register(api);
  },
};
