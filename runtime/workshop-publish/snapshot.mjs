import {publicBackendConfig as cfg} from '../wc/backend/public-config.mjs'
import {componentColumns,kitColumns} from '../wc/backend/public-read.mjs'
import fs from 'node:fs'
for(const [name,table,cols] of [['rows','catalogue_components',componentColumns],['kits','catalogue_wiring_kits',kitColumns],['permitted','kit_permitted_components','assembly_id,component_id']]){
 const response=await fetch(cfg.url+'/rest/v1/'+table+'?select='+cols,{headers:{apikey:cfg.publishableKey}})
 if(!response.ok)throw Error(table+' '+response.status)
 const data=await response.json()
 fs.writeFileSync(name+'.json',JSON.stringify(data))
}
