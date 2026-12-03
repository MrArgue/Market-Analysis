import { milestoneFullManifest } from "./ingestion-milestones.js";
import { planMaintenance, maintenanceKinds } from "./maintenance-core.js";
import { returnHistoryKey } from "./fundamental-return-basis.js";
const reply = (v, s = 200) =>
  Response.json(v, {
    status: s,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
// Called only behind the existing native Access guard. Deliberately SELECT-only.
export async function maintenancePreview(request, env) {
  if (request.method !== "GET")
    return reply(
      {
        error:
          "Maintenance execution is not wired; review and endpoint verification required.",
        providerRequests: 0,
      },
      405,
    );
  try {
    const url = new URL(request.url),
      symbol = (url.searchParams.get("symbol") ?? "APH").toUpperCase();
    const member = milestoneFullManifest.members.find(
      (c) => c.representative === symbol,
    );
    if (!member)
      return reply({ error: "Select a frozen representative ticker." }, 400);
    const read = async (key) => {
      const r = await env.DB.prepare(
        "SELECT payload,fetched_at FROM market_history_cache WHERE cache_key=?",
      )
        .bind(key)
        .first();
      return r
        ? { data: JSON.parse(r.payload), validatedAt: r.fetched_at }
        : null;
    };
    const engine = (await read("fundamental-milestone-full-queue-v1:job"))
      ?.data;
    const coverage = (
      await read("fundamental-milestone-full-queue-v1:coverage:" + symbol)
    )?.data;
    const price = await env.DB.prepare(
      "SELECT json_extract(payload,'$.rows[#-1][0]') lastDate,fetched_at FROM market_history_cache WHERE cache_key=?",
    )
      .bind(returnHistoryKey(symbol, "total"))
      .first();
    const installed = await env.DB.prepare(
      "SELECT 1 n FROM sqlite_schema WHERE type='table' AND name='maintenance_runs'",
    ).first();
    const jobs = installed
      ? (
          await env.DB.prepare(
            "SELECT id,state,cursor,initial_used,retry_used,last_checkpoint,error_code FROM maintenance_runs ORDER BY last_checkpoint DESC LIMIT 5",
          ).all()
        ).results
      : [];
    let plan = null;
    if (url.searchParams.get("plan") === "1") {
      if (engine?.state !== "ready")
        throw Error("Completed frozen baseline required for a plan");
      const p = await planMaintenance({
        kind: url.searchParams.get("kind"),
        session: url.searchParams.get("session"),
        from: url.searchParams.get("from"),
        exceptions: engine?.quarantines ?? [],
      });
      plan = {
        ...p,
        units: p.units.slice(0, 3),
        unitsCount: p.units.length,
        unitsTruncated: true,
      };
    }
    return reply({
      executionAvailable: false,
      schedulesEnabled: false,
      status: "review-only",
      migrationInstalled: !!installed,
      jobs,
      baseline: {
        state: engine?.state ?? "unknown",
        finishedAt: engine?.finishedAt,
        financial: engine
          ? [
              ...(engine.reusedCompanies ?? []),
              ...(engine.completedCompanies ?? []),
            ].length
          : null,
        exceptions: engine?.quarantines ?? [],
      },
      company: {
        symbol,
        frozen: true,
        lastPriceObservation: price?.lastDate ?? null,
        financialData: coverage?.byKind ?? null,
        lastBaselineValidation: price?.fetched_at ?? null,
        lastSuccessfulMaintenancePrice: null,
        lastSuccessfulMaintenanceFinancial: null,
      },
      plan,
      providerRequests: 0,
      limitations: [
        "Frozen baseline is not current maintenance freshness.",
        "No scheduler, execution route or public latest pointer has been enabled.",
        "Endpoint probes and additional monthly-budget/queue publication gates remain prerequisites.",
      ],
    });
  } catch {
    return reply(
      {
        error:
          "Stored maintenance preview unavailable or invalid plan. No update started.",
        providerRequests: 0,
      },
      400,
    );
  }
}
export const maintenanceControls = `<fieldset><legend>Incremental Maintenance — Review Only</legend><p>Frozen baseline status and request-plan preview. No provider requests or schedules. Execution controls await reviewed rollout and endpoint checks.</p><label>Maintenance Company <input id="maintenance-symbol" value="APH" maxlength="12"></label><label>Maintenance Dataset <select id="maintenance-kind">${maintenanceKinds.map((k) => "<option>" + k + "</option>").join("")}</select></label><label>Expected Completed Session <input type="date" id="maintenance-session"></label><label>Overlap Begins <input type="date" id="maintenance-from"></label><button type="button" id="maintenance-read">Read Maintenance Status</button><button type="button" id="maintenance-plan">Preview Request Budget</button><button type="button" disabled>Refresh Now — Not Enabled</button><button type="button" disabled>Pause Maintenance — Not Enabled</button><button type="button" disabled>Disable Schedule — Not Enabled</button><pre id="maintenance-result" aria-live="polite"></pre></fieldset>`;
export const maintenanceClient = String.raw`for(const id of ['maintenance-read','maintenance-plan'])document.getElementById(id).addEventListener('click',async()=>{const b=document.getElementById(id),out=document.getElementById('maintenance-result');b.disabled=true;try{const p=new URLSearchParams({symbol:document.getElementById('maintenance-symbol').value,...(id==='maintenance-plan'?{plan:'1',kind:document.getElementById('maintenance-kind').value,session:document.getElementById('maintenance-session').value,from:document.getElementById('maintenance-from').value}:{})});const r=await fetch('/diagnostics/maintenance?'+p,{redirect:'error'});out.textContent=JSON.stringify(await r.json(),null,2);}catch{out.textContent='Read-only preview unavailable. No update started.';}finally{b.disabled=false;}});`;
