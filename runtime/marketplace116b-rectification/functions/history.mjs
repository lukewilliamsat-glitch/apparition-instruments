export const WINDOW_DAYS=31;
const DAY=86400000;
const recordDate=value=>Date.parse(value);

export function historyWindows(from,through,now=Date.now()){
 const oldest=new Date(now);oldest.setUTCFullYear(oldest.getUTCFullYear()-5);
 const start=recordDate(from),end=recordDate(through);
 if(!Number.isFinite(start)||!Number.isFinite(end)||start<+oldest||end<=start||end>now+60000)throw Error('Choose an explicit range within the last five years.');
 const windows=[];
 for(let next=start;next<=end;){
  const last=Math.min(end,next+WINDOW_DAYS*DAY-1);
  windows.push({from:new Date(next).toISOString(),through:new Date(last).toISOString()});
  next=last+1;
 }
 return windows;
}
