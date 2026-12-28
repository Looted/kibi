import {
  type SchemaSnapshotInput,
  validateSchemaSnapshotResult,
} from "@getkibi/plugin-sdk";
import { runSnapshot } from "../src/index.js";

export const input = (
  files: string[],
  extra: Partial<SchemaSnapshotInput> = {},
): SchemaSnapshotInput => ({
  dialect: "postgresql",
  files: files.map((content, index) => ({ path: `${index + 1}.sql`, content })),
  ...extra,
});

export async function objects(files: string[], extra = {}) {
  const request = input(files, extra);
  const result = validateSchemaSnapshotResult(
    await runSnapshot(request),
    request.files.map((file) => file.path),
  );
  if (result.status !== "ok") throw new Error(result.message);
  return new Map(result.objects.map((object) => [object.name, object]));
}
