import {
  numericPlanAllowed,
  stockReportNumericId,
} from "./stock-report-capture.js";
import { validDate } from "./technical.js";

import {
  feasibilityCatalog,
  providerQuery,
} from "./fmp-feasibility-catalog.js";

const stockReport = "stock-report-assessment-v1";
const stockUniverse = new Set(["APH", "AAPL", "JPM", "XOM", "AMZN"]);
const encoder = new TextEncoder();

function exactKeys(value, keys) {
  return (
    value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).every((key) => keys.includes(key))
  );
}

export async function feasibilityPlan(env) {
  const raw = env.FMP_FEASIBILITY_MANIFEST;
  const approval = env.FMP_FEASIBILITY_APPROVAL_SHA256;
  if (
    typeof raw !== "string" ||
    raw.length > 65536 ||
    !/^[a-f0-9]{64}$/.test(approval ?? "")
  )
    return null;
  const bytes = encoder.encode(raw);
  if (bytes.length > 65536) return null;
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  const digest = Array.from(new Uint8Array(hash), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  if (digest !== approval) return null;
  let plan;
  try {
    plan = JSON.parse(raw);
  } catch {
    return null;
  }
  if (
    !exactKeys(plan, [
      "id",
      "expiresAt",
      "initialCeiling",
      "retryCeiling",
      "slots",
    ]) ||
    typeof plan.id !== "string" ||
    !/^[a-z][a-z0-9-]{0,63}$/.test(plan.id) ||
    !Number.isSafeInteger(plan.expiresAt) ||
    !Number.isFinite(new Date(plan.expiresAt).getTime()) ||
    !Number.isSafeInteger(plan.initialCeiling) ||
    !Number.isSafeInteger(plan.retryCeiling) ||
    plan.initialCeiling < 1 ||
    plan.initialCeiling > 250 ||
    plan.retryCeiling < 0 ||
    plan.retryCeiling > plan.initialCeiling ||
    !Array.isArray(plan.slots) ||
    plan.slots.length < 1 ||
    plan.slots.length > plan.initialCeiling
  )
    return null;
  if (
    plan.id.startsWith("stock-report") &&
    plan.id !== stockReportNumericId &&
    (plan.id !== stockReport ||
      plan.initialCeiling !== 100 ||
      plan.retryCeiling !== 0)
  )
    return null;
  const seen = new Set();
  const estimatePageSizes = new Map();
  for (const slot of plan.slots) {
    const endpoint =
      typeof slot?.endpoint === "string" &&
      Object.hasOwn(feasibilityCatalog, slot.endpoint)
        ? feasibilityCatalog[slot.endpoint]
        : null;
    if (
      !exactKeys(slot, [
        "symbol",
        "endpoint",
        "period",
        "from",
        "to",
        "page",
        "year",
        "quarter",
        "limit",
        "fields",
        "retry",
        ...(plan.id === stockReportNumericId ? ["ifMissing"] : []),
      ]) ||
      typeof slot.endpoint !== "string" ||
      !endpoint ||
      typeof slot.symbol !== "string" ||
      !/^[A-Z0-9][A-Z0-9.-]{0,14}$/.test(slot.symbol) ||
      (plan.id === stockReport && !stockUniverse.has(slot.symbol)) ||
      !Number.isSafeInteger(slot.limit) ||
      slot.limit < 1 ||
      slot.limit > 100 ||
      typeof slot.retry !== "boolean" ||
      (slot.retry && !plan.retryCeiling) ||
      !Array.isArray(slot.fields) ||
      !slot.fields.length ||
      slot.fields.length > 32 ||
      slot.fields.length !== new Set(slot.fields).size ||
      !slot.fields.every(
        (field) =>
          typeof field === "string" &&
          endpoint.fields.split(" ").includes(field),
      )
    )
      return null;
    const params = endpoint.params?.split(" ") ?? [];
    if (
      params.includes("period")
        ? !["annual", "quarter"].includes(slot.period)
        : slot.period !== undefined
    )
      return null;
    if (params.includes("from")) {
      if (
        !validDate(slot.from) ||
        !validDate(slot.to) ||
        slot.from > slot.to ||
        Date.parse(slot.to) - Date.parse(slot.from) > 366 * 86400000
      )
        return null;
    } else if (slot.from !== undefined || slot.to !== undefined) return null;
    if (
      slot.page !== undefined &&
      (!params.includes("page") ||
        !Number.isInteger(slot.page) ||
        slot.page < 0 ||
        slot.page > 9)
    )
      return null;
    if (
      params.includes("year")
        ? !Number.isInteger(slot.year) ||
          slot.year < 1990 ||
          slot.year > new Date(plan.expiresAt).getUTCFullYear() ||
          ![1, 2, 3, 4].includes(slot.quarter)
        : slot.year !== undefined || slot.quarter !== undefined
    )
      return null;
    if (slot.endpoint === "analyst-estimates") {
      const series = JSON.stringify([slot.symbol, slot.period]);
      if (
        estimatePageSizes.has(series) &&
        estimatePageSizes.get(series) !== slot.limit
      )
        return null;
      estimatePageSizes.set(series, slot.limit);
    }
    // Bind distinct initial attempts to distinct on-wire queries.
    const key = JSON.stringify([slot.endpoint, providerQuery(slot, endpoint)]);
    if (seen.has(key)) return null;
    seen.add(key);
  }
  if (plan.id === stockReportNumericId && !numericPlanAllowed(plan))
    return null;
  return { ...plan, raw, digest };
}
