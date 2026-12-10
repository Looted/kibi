/*
 * Changelog generator for Kibi's changesets.
 *
 * A changeset body opens with a `<!-- release: <category>[, highlight] -->`
 * marker that feeds the release notes (scripts/kibi-release.ts). The marker is
 * not part of the changelog, so this module hands the default generator the
 * summary without it.
 */

const defaultChangelog = require("@changesets/cli/changelog");

const base = defaultChangelog.default ?? defaultChangelog;

/** Matches the marker line at the start of a changeset summary. */
const RELEASE_MARKER = /^\s*<!--\s*release:[^>]*-->[ \t]*(?:\r?\n|$)/;

/** The summary without its release marker line. */
function stripReleaseMarker(summary) {
  return summary.replace(RELEASE_MARKER, "").replace(/^\s+/, "");
}

async function getReleaseLine(changeset, type, options) {
  return base.getReleaseLine(
    { ...changeset, summary: stripReleaseMarker(changeset.summary) },
    type,
    options,
  );
}

async function getDependencyReleaseLine(...args) {
  return base.getDependencyReleaseLine(...args);
}

module.exports = {
  default: { getReleaseLine, getDependencyReleaseLine },
  getReleaseLine,
  getDependencyReleaseLine,
  stripReleaseMarker,
};
