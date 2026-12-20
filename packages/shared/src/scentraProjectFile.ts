import * as Exit from "effect/Exit";
import * as Schema from "effect/Schema";

import { ScentraProjectFile, SCENTRA_PROJECT_FILE_SCHEMA_URL } from "@scentra/contracts";

import { fromLenientJson } from "./schemaJson.ts";

export const ScentraProjectFileFromJson = fromLenientJson(ScentraProjectFile);

const decodeScentraProjectFile = Schema.decodeExit(ScentraProjectFileFromJson);

export function parseScentraProjectFile(contents: string): ScentraProjectFile | null {
  const decoded = decodeScentraProjectFile(contents);
  return Exit.isSuccess(decoded) ? decoded.value : null;
}

export function buildScentraProjectFileJsonSchema(): Record<string, unknown> {
  const document = Schema.toJsonSchemaDocument(ScentraProjectFile, { onExcessProperty: "error" });
  const jsonSchema: Record<string, unknown> = {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: SCENTRA_PROJECT_FILE_SCHEMA_URL,
    ...document.schema,
  };
  if (document.definitions && Object.keys(document.definitions).length > 0) {
    jsonSchema.$defs = document.definitions;
  }
  return jsonSchema;
}
