export const diagnosticChallenge='phase-a-runcheck-8dc66ddbd7f14f09';
const verificationChallenge='phase-a-independent-cb-8284a66d012b43d8';
const stopAt=Date.parse('2026-12-07T15:55:03.482Z');
const visible=value=>typeof value==='string';
const tokenPattern=/^[A-Za-z0-9_-]{32,80}$/;
const saltPattern=/^[A-Za-z0-9_-]{32,128}$/;

export function withRuntimeDiagnostics(callback,{get,endpoint,log=console.info,request=fetch,now=Date.now}){
  let emitted=false;
  return async req=>{
    const result=await callback(req);
    if(emitted||req.method!=='GET'||now()>=stopAt||
      new URL(req.url).searchParams.get('challenge_code')!==diagnosticChallenge)return result;
    emitted=true;
    const flag=get('EBAY116_DELETION_ENABLED');
    const token=get('EBAY116_DELETION_VERIFICATION_TOKEN');
    const salt=get('EBAY116_DELETION_SALT');
    const client=get('EBAY116_CLIENT_ID');
    const secret=get('EBAY116_CLIENT_SECRET');
    const enabledValid=flag==='true',tokenValid=tokenPattern.test(token??''),saltValid=saltPattern.test(salt??'');
    const clientValid=Boolean(client?.trim()),secretValid=Boolean(secret?.trim());
    const liveAttempted=result.status===200&&enabledValid&&tokenValid&&saltValid&&clientValid&&secretValid;
    let liveHttpsOk=false,liveShapeOk=false,liveMatches=false;
    if(liveAttempted){
      try{
        const url=new URL(endpoint);
        url.searchParams.set('challenge_code',verificationChallenge);
        const live=await request(url,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(5500)});
        liveHttpsOk=live.status===200&&live.url===url.href&&!live.redirected;
        if(liveHttpsOk&&live.headers.get('content-type')?.startsWith('application/json')){
          const body=await live.json();
          liveShapeOk=Object.keys(body).length===1&&/^[0-9a-f]{64}$/.test(body.challengeResponse??'');
          const bytes=new TextEncoder().encode(verificationChallenge+token+endpoint);
          const expected=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
            byte=>byte.toString(16).padStart(2,'0')).join('');
          liveMatches=liveShapeOk&&body.challengeResponse===expected;
        }
      }catch{/* Public callback behaviour remains unchanged. */}
    }
    log(JSON.stringify({event:'marketplace116b_config_check',flagVisible:visible(flag),tokenVisible:visible(token),
      saltVisible:visible(salt),clientVisible:visible(client),secretVisible:visible(secret),
      enabledValid,tokenValid,saltValid,clientValid,secretValid,liveAttempted,liveHttpsOk,liveShapeOk,liveMatches}));
    return result;
  };
}
