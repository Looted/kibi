// One skill loader for both packages: it lives in @getkibi/cli, and the build
// inlines it here, where it reads the skills copied beside the bundle.
export {
  listBundledSkills,
  loadBundledSkill,
  loadBundledSkillFrom,
  readBundledSkillResource,
  readBundledSkillResourceFrom,
  resetBundledSkillsDir,
  setBundledSkillsDir,
  validateSkillBundle,
} from "@getkibi/cli/skills";
export type { SkillBundle, SkillManifest } from "@getkibi/cli/skills";
