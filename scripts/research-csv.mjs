import fs from "node:fs";
export function readCsv(file) {
  const text = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""),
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
