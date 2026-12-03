import fs from "node:fs";

// Plain research records can exceed V8's single-string limit. Serialize their
// arrays incrementally without changing values, order or calculation methods.
export function writeResearchJson(file, value) {
  const partial = file + ".partial";
  const fd = fs.openSync(partial, "w");
  let buffer = "";
  const emit = (text) => {
    buffer += text;
    if (buffer.length > 262144) {
      fs.writeFileSync(fd, buffer);
      buffer = "";
    }
  };
  const write = (item) => {
    if (Array.isArray(item)) {
      emit("[");
      let first = true;
      for (const row of item) {
        if (!first) emit(",");
        first = false;
        emit(JSON.stringify(row) ?? "null");
      }
      emit("]");
    } else if (
      item &&
      typeof item === "object" &&
      typeof item.toJSON !== "function"
    ) {
      emit("{");
      let first = true;
      for (const [key, row] of Object.entries(item)) {
        if (["undefined", "function", "symbol"].includes(typeof row)) continue;
        if (!first) emit(",");
        first = false;
        emit(JSON.stringify(key) + ":");
        write(row);
      }
      emit("}");
    } else {
      const text = JSON.stringify(item);
      if (text === undefined)
        throw new TypeError("Research JSON root must be serializable");
      emit(text);
    }
  };
  try {
    write(value);
    if (buffer) fs.writeFileSync(fd, buffer);
  } finally {
    fs.closeSync(fd);
  }
  // A failed serialization retains the prior complete artifact and the partial
  // evidence, instead of replacing a published research snapshot.
  fs.renameSync(partial, file);
}
