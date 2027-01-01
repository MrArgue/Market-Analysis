import { privateResearchResponse, verifyResearchAccess } from "./research-access.js";
import {consumeHistorical,repairHistorical} from './historical-runtime.js';
import { consumeFeasibility, feasibilityMessage, feasibilityPrefix, handleFeasibility } from './fmp-feasibility.js';
import {handleHistoricalOperator} from './historical-routes.js';
import {researchLabResponse} from './research-lab-page.js';
import {technicalResearchResponse} from './technical-research-page.js';
import {handleFinancialFactor} from './financial-factor-data.js';
import {consumeIngestion,repairIngestion} from './ingestion-jobs.js';
import {consumeMaintenance,repairMaintenance} from './maintenance-runtime.js';
import {financialFactorPage,financialFactorScript} from './financial-factor-page.js';
import {handleFundamentalStudy,handleFrozenModels} from './fundamental-study-data.js';
import {fundamentalResearchPage,fundamentalResearchScript} from './fundamental-study-page.js';
import { handleFundamentals } from './fundamental-data.js';
import { fundamentalPage, fundamentalScript } from './fundamental-page.js';
import {forwardScript} from './forward-panel.js';
import {forwardMathScript} from './forward-returns.js';
import { signaturePage as collarPage } from './signature-page.js';
import { signatureModelScript } from './signature-model.js';
import { signatureScript as collarScript } from './signature-client.js';
import { handleConstituents } from './constituent-data.js';
import { handleMonitor,consumeMonitor } from './monitor-data.js';
import {monitorMessage,repairMonitorDispatch} from './monitor-budget.js';
import {handleHistoricalResearch} from './historical-research-data.js';
import {historicalResearchPage,historicalResearchScript} from './historical-research-page.js';
import { handleExclusionAudit } from './exclusion-audit.js';
import { exclusionAuditPage, exclusionAuditScript } from './exclusion-audit-page.js';
import { monitorSampleScript } from './monitor-sample.js';
import { sectorPage, sectorScript } from './sector-page.js';
import { handleDiagnostics } from './diagnostics.js';
import { chartPage, chartScript } from './chart-page.js';
import { handleMarket } from './market.js';
import { chartMathScript } from './chart-math.js';
import { sampleScript } from './sample-data.js';
import { handleOwnerStockReport } from './stock-report-data.js';
import { handleWarehouse, warehousePrefix } from './warehouse-api.js';
import { stockReportPage, stockReportScript } from './stock-report-page.js';

export default {
  async queue(batch,env){const feasibility=batch.messages.filter(m=>m.body?.type===feasibilityMessage),historical=batch.messages.filter(m=>m.body?.type==='historical-v1'),monitor=batch.messages.filter(m=>m.body?.type===monitorMessage),maintenance=batch.messages.filter(m=>m.body?.type==='maintenance-v1'),ingestion=batch.messages.filter(m=>m.body?.type!==feasibilityMessage&&m.body?.type!=='maintenance-v1'&&m.body?.type!==monitorMessage&&m.body?.type!=='historical-v1');if(ingestion.length)await consumeIngestion({...batch,messages:ingestion},env);if(maintenance.length)await consumeMaintenance({...batch,messages:maintenance},env);if(monitor.length)await consumeMonitor({...batch,messages:monitor},env);if(historical.length)await consumeHistorical({...batch,messages:historical},env);if(feasibility.length)await consumeFeasibility({...batch,messages:feasibility},env);},
  scheduled(_event,env,ctx){ctx.waitUntil((async()=>{await repairIngestion(env);await repairMaintenance(env);})());ctx.waitUntil(repairMonitorDispatch(env));ctx.waitUntil(repairHistorical(env));},
  async fetch(request, env = {}, ctx) {
    const path = new URL(request.url).pathname;
    if (path === warehousePrefix || path.startsWith(warehousePrefix + '/')) return handleWarehouse(request, env);
    if (path === feasibilityPrefix || path.startsWith(feasibilityPrefix + '/')) return handleFeasibility(request, env);
    if(['/diagnostics/historical-ingestion','/diagnostics/historical-ingestion.js'].includes(path))return handleHistoricalOperator(request,env,ctx);
    if (path === '/diagnostics' || path.startsWith('/diagnostics/')) return handleDiagnostics(request, env, ctx);
    if (path === '/health') {
      if (!['GET', 'HEAD'].includes(request.method))
        return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD', 'Cache-Control': 'no-store' } });
      return new Response(request.method === 'HEAD' ? null : '{"status":"ok"}', {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      });
    }
    const auth = await verifyResearchAccess(request, env, ctx);
    if (auth.status !== 200)
      return privateResearchResponse(request.method === 'HEAD'
        ? new Response(null, { status: auth.status })
        : Response.json({ error: auth.error }, { status: auth.status }));
    return privateResearchResponse(await handleResearch(request, env, ctx, path));
  },
};

function handleResearch(request, env, ctx, path) {
  if (path === '/api/stock-report') return handleOwnerStockReport(request, env);
  if(path==='/research-lab'||path.startsWith('/research-lab/'))return researchLabResponse(request);
  if(['/technical-research','/technical-research.js','/technical-research-data.json','/technical-research.csv'].includes(path))return technicalResearchResponse(request);
  if(path==='/api/financial-factor')return handleFinancialFactor(request,env);
  if(['/financial-factors','/financial-factors.js'].includes(path))return new Response(request.method==='HEAD'?null:path.endsWith('.js')?financialFactorScript:financialFactorPage,{status:['GET','HEAD'].includes(request.method)?200:405,headers:{'Content-Type':path.endsWith('.js')?'text/javascript; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}});
  if(['/exclusion-audit','/exclusion-audit.js'].includes(path)&&['GET','HEAD'].includes(request.method))return new Response(request.method==='HEAD'?null:path.endsWith('.js')?exclusionAuditScript:exclusionAuditPage,{headers:{'Content-Type':path.endsWith('.js')?'text/javascript; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}});
  if(path==='/monitor-sample.js'&&['GET','HEAD'].includes(request.method))return new Response(request.method==='HEAD'?null:monitorSampleScript,{headers:{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  if (path === '/api/signature-proposal') return new Response('PDF proposals are postponed while the page features are tested.', {status:503,headers:{'Cache-Control':'no-store'}});
  if (path === '/signature-model.js' && ['GET','HEAD'].includes(request.method)) return new Response(request.method === 'HEAD' ? null : signatureModelScript, {headers:{'Content-Type':'text/javascript; charset=utf-8','X-Content-Type-Options':'nosniff'}});
  if (path === '/api/sectors') return handleConstituents(request, env);
  if (path === '/api/monitor') return handleMonitor(request, env);
  if (path === '/api/fundamental-study') return handleFundamentalStudy(request,env);
  if (path === '/api/fundamental-models') return handleFrozenModels(request,env);
  if(path==='/fundamental-research'||path==='/fundamental-research.js')return new Response(request.method==='HEAD'?null:path.endsWith('.js')?fundamentalResearchScript:fundamentalResearchPage,{status:['GET','HEAD'].includes(request.method)?200:405,headers:{'Content-Type':path.endsWith('.js')?'text/javascript; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}});
  if (path === '/api/fundamental-momentum') return handleFundamentals(request, env);
  if (path === '/api/historical-research') return handleHistoricalResearch(request,env);
  if (path === '/api/exclusion-audit') return handleExclusionAudit(request, env);
  if (path === '/api/chart') return handleMarket(request, env, ctx);
  const { pathname } = new URL(request.url);
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  let response;
  if (pathname === '/stock-report' || pathname === '/stock-report/') {
    response = new Response(stockReportPage, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'unsafe-inline'; font-src 'self' https://seia.com; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'", 'X-Content-Type-Options': 'nosniff' } });
  } else if (pathname === '/stock-report.js') {
    response = new Response(stockReportScript, { headers: { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
  } else if (pathname === '/collar' || pathname === '/collar/') {
    response = new Response(collarPage, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'unsafe-inline'; font-src 'self' https://fonts.gstatic.com; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'", 'X-Content-Type-Options': 'nosniff' } });
  } else if (pathname === '/collar.js') {
    response = new Response(collarScript, { headers: { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
  } else if (pathname === '/' || pathname === '/sectors' || pathname === '/historical-research' || pathname === '/fundamental-momentum') {
    response = new Response(pathname === '/fundamental-momentum' ? fundamentalPage : pathname === '/sectors' ? sectorPage : pathname === '/historical-research' ? historicalResearchPage : chartPage, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'unsafe-inline'; font-src 'self' https://seia.com; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'", 'X-Content-Type-Options': 'nosniff' } });
  } else if (pathname === '/fundamental-momentum.js') {
    response = new Response(fundamentalScript, {headers:{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  } else if (pathname === '/historical-research.js') {
    response = new Response(historicalResearchScript,{headers:{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  } else if (pathname === '/forward.js' || pathname === '/forward-math.js') {
    response = new Response(pathname === '/forward.js' ? forwardScript : forwardMathScript, {headers:{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  } else if (pathname === '/chart.js' || pathname === '/chart-math.js' || pathname === '/sample-data.js' || pathname === '/sectors.js') {
    response = new Response(pathname === '/sectors.js' ? sectorScript : pathname === '/chart.js' ? chartScript : pathname === '/chart-math.js' ? chartMathScript : sampleScript, { headers: { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
  } else {
    response = new Response('Not Found', { status: 404 });
  }
  return request.method === 'HEAD'
    ? new Response(null, { status: response.status, headers: response.headers })
    : response;
}
