import {isolationStop} from './automatic-quarantine.js';
// Finite rejection policy. No provider value or issuer mapping is accepted here.
const isolated=new Set(['adjusted_ohlc_integrity','adjusted_session_integrity','missing_or_invalid_volume','previous_volume_invalid','overlap_missing','historical_adjustment_or_revision','future_availability','isolated_profile_issuer_conflict','malformed_financial_record','unresolved_financial_reporting_entity','empty_required_financial_dataset','invalid_financial_period','unverifiable_financial_issuer','identity_or_classification_review']);
export const references=new Set(['SPY','XLB','XLC','XLE','XLF','XLI','XLK','XLP','XLRE','XLU','XLV','XLY']);
export const routineHold=q=>q.rule==='historical_adjustment_or_revision'||(q.rule==='identity_or_classification_review'&&q.identityConflict===false);
export function maintenanceIsolationStop(exceptions,candidate,id,cursor){
 if(!isolated.has(candidate.rule))return 'unclassified_dataset_failure';
 if(references.has(candidate.symbol))return candidate.rule==='historical_adjustment_or_revision'?null:'shared_reference_validation_failure';
 // Valid but changed historical prices/classifications are reconciliation holds,
 // not evidence of malformed responses. Keep them excluded and visibly stale.
 if(routineHold(candidate))return null;
 return isolationStop(exceptions.filter(q=>!routineHold(q)),candidate,id,cursor,1011)?'systemic_dataset_exception_boundary':null;
}
export class MaintenanceValidationStop extends Error{constructor(rule,details){super(rule);this.rule=rule;this.details=details;}}
