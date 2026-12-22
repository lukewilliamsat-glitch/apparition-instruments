from pathlib import Path
import hashlib,sys
p=Path(sys.argv[1]);data=p.read_bytes();assert hashlib.sha256(data).hexdigest()==sys.argv[2]
s=data.decode()
s="import {promotionRows} from './promotion.mjs';\n"+s
old="const dedup=[...new Map(raw.map(row=>[row.orderId,row])).values()].map(item);"
new="""if(env==='production' && trustedJob?.operation==='Order retrieval' && body.incremental===true && compliance.scopeReady===true && id.test(body.job??'') && account.subject){
      try {
       const rows=promotionRows(raw,clearCancellation);
       if(rows.length)await rpc('marketplace116a_vanguard_promotions',{p_job:body.job,p_subject:account.subject,p_rows:rows});
      } catch { /* Keep the core order-reader available. Missing evidence never proves zero advertising. */ }
     }
     """+old
assert s.count(old)==1;s=s.replace(old,new)
old="{action:'orders',incremental:true,from,to:through}"
assert s.count(old)==1;s=s.replace(old,"{action:'orders',incremental:true,from,to:through,job}")
p.write_text(s)
