// Offline, causal classification helpers; no production defaults are changed.
export const obosState=p=>!Number.isFinite(p)?null:p<=5?'OS':p>=95?'OB':'Neutral';
export const strength=s=>!Number.isFinite(s)?null:s<=1?'Weak':s>=5?'Strong':'Mid';
export const percentileBand=p=>!Number.isFinite(p)?null:p<=5?'[0,5]':p<=20?'(5,20]':p<=40?'(20,40]':p<=60?'(40,60]':p<=80?'(60,80]':p<95?'(80,95)':'[95,100]';
export const direction=d=>!Number.isFinite(d)?null:d>0?'Rising':d<0?'Falling':'Unchanged';
const obos=['OS','Neutral','OB'],tech=['Weak','Mid','Strong'];
export const obosGroups=['All',...obos,...['[0,5]','(5,20]','(20,40]','(40,60]','(60,80]','(80,95)','[95,100]'].map(b=>'Band '+b),'Entry OS','Entry OB','Exit OS','Exit OB'];
export const diagnosticGroups=['All',...tech.map(s=>'Tech '+s),'Score Rising','Score Falling','Score Unchanged',...Array.from({length:6},(_,k)=>['C'+(k+1)+'=0','C'+(k+1)+'=1']).flat(),...['00','01','10','11'].map(s=>'Sector50/100 '+s),'New Strong','Persistent Strong','New Weak','Persistent Weak','Strong Entry','Weak Entry',...tech.flatMap(t=>['1-5','6-21','22+'].map(a=>t+' Age '+a)),...['above','below'].flatMap(l=>['rising','falling'].map(d=>'Ratio '+l+'100 / '+d+'21')),'Ratio equal100','Ratio unchanged21'];
export const matchedGroups=['All',...obos,...tech.map(s=>'Tech '+s),'Score Rising','Score Falling','Score Unchanged',...obos.flatMap(o=>tech.map(t=>o+' / '+t)),...obos.flatMap(o=>['Rising','Falling','Unchanged'].map(d=>o+' '+d)),'Entry OS','Entry OB','Exit OS','Exit OB'];
export function classifyTechnical(a,offset,cohort){
 const score=a[offset],p=a[offset+1],dir=direction(a[offset+7]);if(a[offset+12]!==1)return[];
 if(cohort==='OBOS-only'&&!Number.isFinite(p)||cohort==='Technical-only'&&!Number.isFinite(score)||cohort==='Matched'&&(!Number.isFinite(score)||!Number.isFinite(p)||!dir))return[];
 const result=['All'],o=obosState(p),t=strength(score),flags=a[offset+11]||0;
 if(cohort!=='Technical-only'){result.push(o);if(cohort==='OBOS-only')result.push('Band '+percentileBand(p));for(const [bit,label]of [[1,'Entry OS'],[2,'Entry OB'],[4,'Exit OS'],[8,'Exit OB']])if(flags&bit)result.push(label);}
 if(cohort!=='OBOS-only'){result.push('Tech '+t);if(dir)result.push('Score '+dir);if(cohort==='Matched'){result.push(o+' / '+t,o+' '+dir);}else{
  const mask=a[offset+2],valid=a[offset+14];for(let k=0;k<6;k++)if(valid&(1<<k))result.push('C'+(k+1)+'='+((mask>>k)&1));result.push('Sector50/100 '+(mask&1?1:0)+(mask&2?1:0));
  const age=a[offset+6];if(t==='Strong'||t==='Weak')result.push((age<=5?'New ':'Persistent ')+t);result.push(t+' Age '+(age<=5?'1-5':age<=21?'6-21':'22+'));if(flags&16)result.push('Strong Entry');if(flags&32)result.push('Weak Entry');
  const level=a[offset+5],change=a[offset+4];if(Number.isFinite(level)&&Number.isFinite(change)){if(level!==0&&change!==0)result.push('Ratio '+(level>0?'above':'below')+'100 / '+(change>0?'rising':'falling')+'21');if(level===0)result.push('Ratio equal100');if(change===0)result.push('Ratio unchanged21');}
 }}return result;
}
export function kaplanMeier(observations){const usable=observations.filter(x=>!x.leftCensored&&Number.isFinite(x.time)),times=[...new Set(usable.map(x=>x.time))].sort((a,b)=>a-b);let risk=usable.length,survival=1,median=null;const curve=[];for(const time of times){const at=usable.filter(x=>x.time===time),events=at.filter(x=>x.event).length;survival*=1-events/risk;curve.push({time,risk,events,censored:at.length-events,survival});if(median===null&&survival<=.5)median=time;risk-=at.length;}return{n:usable.length,median,curve};}
export function ols(X,y){if(!X.length||X.length<=X[0].length)return null;const k=X[0].length,A=Array.from({length:k},()=>Array(k+1).fill(0));for(let i=0;i<X.length;i++)for(let j=0;j<k;j++){for(let h=0;h<k;h++)A[j][h]+=X[i][j]*X[i][h];A[j][k]+=X[i][j]*y[i];}for(let j=0;j<k;j++){let pivot=j;for(let h=j+1;h<k;h++)if(Math.abs(A[h][j])>Math.abs(A[pivot][j]))pivot=h;if(Math.abs(A[pivot][j])<1e-10)return null;[A[j],A[pivot]]=[A[pivot],A[j]];const d=A[j][j];for(let h=j;h<=k;h++)A[j][h]/=d;for(let l=0;l<k;l++)if(l!==j){const z=A[l][j];for(let h=j;h<=k;h++)A[l][h]-=z*A[j][h];}}const beta=A.map(r=>r[k]),mean=y.reduce((a,b)=>a+b,0)/y.length,sse=y.reduce((s,v,i)=>s+(v-X[i].reduce((t,x,j)=>t+x*beta[j],0))**2,0),sst=y.reduce((s,v)=>s+(v-mean)**2,0);return{beta,n:y.length,r2:sst>0?1-sse/sst:null};}
