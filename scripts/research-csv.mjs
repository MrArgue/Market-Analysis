import fs from "node:fs";
export function readCsv(file) {
  return parseCsv(fs.readFileSync(file, "utf8"));
}

export function parseCsv(contents) {
  const text = contents.replace(/^\uFEFF/, ""),
    lines = text.split(/\r?\n/).filter(Boolean),
    parse = (line) =>
      [...line.matchAll(/"((?:[^"]|"")*)"(?:,|$)/g)].map((x) =>
        x[1].replaceAll('""', '"'),
      );
  const keys = parse(lines.shift());
  return lines.map((line) =>
    Object.fromEntries(parse(line).map((v, i) => [keys[i], v])),
  );
}
