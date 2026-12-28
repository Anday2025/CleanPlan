(async()=>{
 'use strict';
 const form=document.getElementById('resetPasswordForm'),button=document.getElementById('resetPasswordButton');
 const password=document.getElementById('newPassword'),confirm=document.getElementById('confirmPassword'),message=document.getElementById('resetPasswordMessage');
 const flow=window.cleanPlanPasswordReturn,messages=window.cleanPlanPasswordReturnApi.messages;
 const show=(text,type='error')=>{message.textContent=text;message.className='message '+type;};
 const safe=e=>messages[e?.safeCode]||messages.verify;
 button.disabled=true;
 form.addEventListener('submit',async event=>{
  event.preventDefault();if(button.disabled)return;button.disabled=true;button.textContent='Lagrer...';
  try{await flow.save(password.value,confirm.value);password.value=confirm.value='';show('Passordet er lagret. Du blir sendt til innlogging...','success');setTimeout(()=>location.replace('index.html'),1500);}
  catch(e){show(safe(e));}
  finally{button.disabled=!flow.ready;button.textContent='Lagre passord';}
 });
 try{
  // Isolated, nonpersistent client: never change the ordinary browser session.
  const client=window.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{auth:{storageKey:'cp-password-return',persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const existing=await supabaseClient.auth.getSession();if(existing.error)throw new Error();
  await flow.initialize(client.auth,existing.data?.session?.user?.id);
  show(flow.type==='invite'?'Invitasjonen er bekreftet. Velg et passord.':'Passordgjenopprettingen er bekreftet. Velg et nytt passord.','info');button.disabled=false;
 }catch(e){show(safe(e));}
})();
