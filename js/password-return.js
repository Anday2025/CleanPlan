// Loaded before the SDK: capture once, then remove all query/fragment data.
(function(root){
 'use strict';
 const messages=Object.freeze({
  missing:'Lenkedata mangler. Åpne en ny lenke fra e-posten, eller bruk vanlig innlogging.',
  expired:'Lenken er utløpt. Be om en ny passordgjenopprettingslenke.',
  used:'Denne lenken er allerede brukt til å lagre passord. Bruk vanlig innlogging.',
  unavailable:'Lenken er utløpt eller allerede brukt. Årsaken kan ikke skilles sikkert. Bruk innlogging eller be om en ny passordgjenopprettingslenke.',
  invalid:'Lenken er ikke gyldig for invitasjon eller passordgjenoppretting.',
  different:'En annen bruker er innlogget. Logg ut av appen, og åpne en ny lenke i et privat vindu.',
  verify:'Kunne ikke verifisere lenken mot Auth. Ingen passordendring er sendt.',
  uncertain:'Svaret på passordendringen er uavklart. Prøv vanlig innlogging med det nye passordet før du ber om en ny gjenopprettingslenke.',
  password:'Passordene må være like og ha minst 8 tegn.'
 });
 const failure=key=>Object.assign(new Error(messages[key]),{safeCode:key});
 function errorKey(error){return error?.code==='otp_expired'||error?.code==='invite_not_found'?'unavailable':error?.code==='session_expired'?'expired':'verify';}
 function create(href,clear){
  let tokens=null,type=null,initial=null,auth=null,userId=null,ready=false,busy=false,done=false,started=false;
  try{
   const u=new URL(href),h=new URLSearchParams(u.hash.slice(1)),q=u.searchParams;
   const code=h.get('error_code')||q.get('error_code');
   if(code||h.has('error')||q.has('error'))initial=errorKey({code});
   else if(!h.has('access_token')&&!h.has('refresh_token'))initial=q.has('code')||q.has('token_hash')?'invalid':'missing';
   else if(!['invite','recovery'].includes(h.get('type'))||['type','access_token','refresh_token'].some(k=>h.getAll(k).length!==1)||!h.get('access_token')||!h.get('refresh_token'))initial='invalid';
   else {type=h.get('type');tokens={access_token:h.get('access_token'),refresh_token:h.get('refresh_token')};}
  }catch{initial='invalid';}
  finally{clear();}
  return Object.freeze({
   get type(){return type;},get ready(){return ready;},get done(){return done;},
   async initialize(client,existingId){
    if(started)throw failure(done?'used':'invalid');started=true;
    if(initial)throw failure(initial);auth=client;
    try{
     const verified=await auth.getUser(tokens.access_token);
     if(verified.error||!verified.data?.user?.id)throw failure(errorKey(verified.error));
     userId=verified.data.user.id;
     if(existingId&&existingId!==userId)throw failure('different');
     const result=await auth.setSession(tokens);
     if(result.error)throw failure(errorKey(result.error));
     const current=await auth.getUser();
     if(current.error||current.data?.user?.id!==userId)throw failure('different');
     ready=true;
    }catch(e){throw e?.safeCode?e:failure('verify');}
    finally{tokens=null;}
   },
   async save(password,confirmation){
    if(done)throw failure('used');if(!ready||busy)throw failure('invalid');
    if(typeof password!=='string'||password.length<8||password!==confirmation)throw failure('password');
    busy=true;let sent=false;
    try{
     const verified=await auth.getUser();
     if(verified.error||verified.data?.user?.id!==userId){ready=false;throw failure('different');}
     sent=true;ready=false;const result=await auth.updateUser({password});
     if(result.error)throw failure('uncertain');
     done=true;await auth.signOut({scope:'local'}).catch(()=>{});
    }catch(e){throw e?.safeCode?e:failure(sent?'uncertain':'verify');}
    finally{busy=false;}
   }
  });
 }
 const api=Object.freeze({create,messages});
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 else {root.cleanPlanPasswordReturnApi=api;root.cleanPlanPasswordReturn=create(root.location.href,()=>root.history.replaceState(null,'',root.location.pathname));}
})(typeof window!=='undefined'?window:globalThis);
