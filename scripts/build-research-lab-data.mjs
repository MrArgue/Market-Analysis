import {createHash} from "node:crypto";
import {readFileSync, writeFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {parseCsv} from "./research-csv.mjs";
import {studies} from "../src/research-lab-catalog.js";

const root = new URL("../", import.meta.url);
const output = new URL("src/research-lab-data.json", root);
const snapshots = {};

for (const study of studies) {
  const tables = {};
  for (const [id, table] of Object.entries(study.tables)) {
    const sources = [];
    const rows = [];
    const fields = [...Object.keys(table.filters), ...Object.keys(table.columns)];
    for (const {path, array, values, fields: constants = {}} of table.sources) {
      let bytes = readFileSync(new URL(path, root));
      const compressed = path.endsWith(".gz");
      if (!compressed) bytes = Buffer.from(bytes.toString("utf8").replaceAll("\r\n", "\n"));
      sources.push({path, sha256: createHash("sha256").update(bytes).digest("hex")});
      const contents = (compressed ? gunzipSync(bytes) : bytes).toString("utf8");
      const records = array ? JSON.parse(contents)[array] : parseCsv(contents);
      for (const record of records) {
        if (table.groups && !table.groups.includes(record.group)) continue;
        if (Object.entries(table.where ?? {}).some(([key, value]) => record[key] !== value)) continue;
        const row = {...record, ...constants};
        rows.push(fields.map(field => {
          const value = values?.[field]?.[row[field]] ?? row[field];
          if (value === undefined) throw new Error(`Missing ${field} in ${path}`);
          return value === null ? "" : String(value);
        }));
      }
    }
    if (!rows.length) throw new Error(`No saved rows for ${study.id}/${id}`);
    tables[id] = {sources, rows};
  }
  snapshots[study.id] = tables;
}

const studiesJson = Object.entries(snapshots).map(([study, tables]) => {
  const tablesJson = Object.entries(tables).map(([table, {sources, rows}]) =>
    `    ${JSON.stringify(table)}: {"sources": ${JSON.stringify(sources)}, "rows": [\n` +
    rows.map(row => "      " + JSON.stringify(row)).join(",\n") + "\n    ]}",
  );
  return `  ${JSON.stringify(study)}: {\n${tablesJson.join(",\n")}\n  }`;
});
const contents = "{\n" + studiesJson.join(",\n") + "\n}\n";
if (process.argv.includes("--check")) {
  if (readFileSync(output, "utf8").replaceAll("\r\n", "\n") !== contents) {
    throw new Error("Research Lab data differs from the frozen source projection");
  }
} else {
  writeFileSync(output, contents);
}
console.log(`Verified ${studies.length} study snapshots (${Buffer.byteLength(contents)} bytes)`);
