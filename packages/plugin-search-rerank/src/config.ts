/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

/**
 * The frozen reranking configuration: model, pinned revision and digests,
 * the gate that leaves a clear first-stage answer alone and the fusion
 * weights. Every value was fixed before it was measured.
 */

export const MODEL_ID = "mixedbread-ai/mxbai-rerank-xsmall-v1";
export const MODEL_REVISION = "b5c6e9da73abc3711f593f705371cdbe9e0fe422";
/** The model a provider stamp discloses. */
export const MODEL_LABEL = `${MODEL_ID}@${MODEL_REVISION.slice(0, 12)}/int8`;

export type ModelFile = Readonly<{
  /** Path inside the Hugging Face repository and the model directory. */
  path: string;
  size: number;
  sha256: string;
}>;

export const MODEL_FILES: readonly ModelFile[] = [
  {
    path: "onnx/model_quantized.onnx",
    size: 87_245_802,
    sha256: "15ef19a6de90be7d52b627f2c784107bd806e64826450f41fb75fa4f0179ab30",
  },
  {
    path: "tokenizer.json",
    size: 8_649_139,
    sha256: "305674b4d785287feecfb5f73f24aa75e9b57c87c579cfe24fbd207987d4b4c4",
  },
  {
    path: "tokenizer_config.json",
    size: 1_447,
    sha256: "aafc9f36a056307bf0cbfcbd42fe00d9df89083d23db6114466c8bfaedb09ce5",
  },
];

export function modelFileUrl(file: ModelFile): string {
  return `https://huggingface.co/${MODEL_ID}/resolve/${MODEL_REVISION}/${file.path}`;
}

/**
 * The native ONNX runtime, fetched like the model so that no install carries
 * it. The integrity values are the registry's `dist.integrity` of each tarball.
 */
export const RUNTIME_VERSION = "1.31.1";

export type RuntimePackage = Readonly<{
  name: string;
  size: number;
  /** `sha512-` and the base64 digest of the tarball. */
  integrity: string;
  /** The entries the platform, such as `linux-x64`, needs from the tarball. */
  wanted(entry: string, platform: string): boolean;
}>;

/** The CPU binaries of each platform the runtime has a build for, by size. */
export const RUNTIME_BINARIES: Readonly<
  Record<string, Readonly<Record<string, number>>>
> = {
  "linux-x64": {
    "libonnxruntime.so.1": 47_552_704,
    "onnxruntime_binding.node": 519_712,
  },
  "linux-arm64": {
    "libonnxruntime.so.1": 25_266_408,
    "onnxruntime_binding.node": 551_752,
  },
  "win32-x64": {
    "onnxruntime.dll": 31_736_672,
    "onnxruntime_binding.node": 358_200,
  },
  "win32-arm64": {
    "onnxruntime.dll": 32_835_936,
    "onnxruntime_binding.node": 504_160,
  },
  "darwin-arm64": {
    "libonnxruntime.1.dylib": 45_331_560,
    "onnxruntime_binding.node": 323_512,
  },
};

/** Where a platform's binaries are inside the onnxruntime-node package. */
export function binaryPath(platform: string, name: string): string {
  return `bin/napi-v6/${platform.replace("-", "/")}/${name}`;
}

export const RUNTIME_PACKAGES: readonly RuntimePackage[] = [
  {
    name: "onnxruntime-node",
    size: 115_391_311,
    integrity:
      "sha512-ijnSghbDHVWaQ2nDPmVccPlCHI8kH1Mx1aJ4a/qzRP16bBcVs4E3EqZQKZCkhWnbqN1tuQWxagimFtDpbPYYQw==",
    wanted: (entry, platform) =>
      /^package\/(package\.json|dist\/[^/]+\.js)$/.test(entry) ||
      Object.keys(RUNTIME_BINARIES[platform] ?? {}).some(
        (name) => entry === `package/${binaryPath(platform, name)}`,
      ),
  },
  {
    name: "onnxruntime-common",
    size: 72_322,
    integrity:
      "sha512-F+nnYNiQtmNJ95V6R/isBJqiVpdANCrsMEg1OaF+Bkbl3GAtzWLR7Ng17Ld0QtYtYJyotOHPJzOQn1Y6PLZjpg==",
    wanted: (entry) =>
      /^package\/(package\.json|dist\/cjs\/[^/]+\.(js|json))$/.test(entry),
  },
];

export function runtimeTarballUrl(name: string): string {
  return `https://registry.npmjs.org/${name}/-/${name}-${RUNTIME_VERSION}.tgz`;
}

/** Most tokens of one question and candidate pair. */
export const MAX_LENGTH = 160;
/**
 * A question of more tokens than this leaves a candidate too little of
 * MAX_LENGTH for its scores to mean anything, so it is not reranked.
 */
export const MAX_QUERY_TOKENS = 96;
/** A loaded model that has scored nothing for this long is released. */
export const IDLE_RELEASE_MS = 10 * 60 * 1000;
/** A started download is not started again by this process for this long. */
export const DOWNLOAD_SPAWN_GRACE_MS = 60 * 1000;
/** Leading first-stage candidates the model scores. */
export const RERANK_TOP_K = 10;

/**
 * The first stage is clear when its best candidate leads the second by this
 * margin and covers this much of the question; a candidate near the files in
 * play needs a little less of both.
 */
export const CLEAR_MARGIN = 0.02;
export const CLEAR_COVERAGE = 0.6;
export const NEAR_CLEAR_MARGIN = 0.015;
export const NEAR_CLEAR_COVERAGE = 0.5;

/** Penalty of the model score of a candidate outside the workspace's scope. */
export const DISTANT_PENALTY = 1;

/**
 * Weights of: scoped model score, near file, in scope, distant, superseded,
 * first-stage score relative to the best, first-stage coverage, reciprocal
 * first-stage rank.
 */
export const FUSION_WEIGHTS: readonly number[] = [
  0.70858, 0.39215, 0.07187, -0.78431, -0.98039, 0.77929, 0.053, 0.76365,
];

/** The rank constant the first stage fuses its rankings with. */
export const RRF_K = 60;

/** The first-stage candidates whose model scores the confidence label reads. */
export const BAND_CANDIDATES = 15;
