(async()=>{
 'use strict';const $=id=>document.getElementById(id),access=window.cleanPlanAreaAccess;
 if(!access?.enabled()||cleanPlanConfig.photoEnabled!==true){location.replace('index.html');return;}
 const q=new URLSearchParams(location.search),area=q.get('area'),property=q.get('property'),floor=q.get('floor'),assignment=q.get('assignment');
 $('photoBack').href='area-cleaning.html?'+new URLSearchParams({area,property,floor});
 let camera,blob,pending,key,scope,own,busy=false,checked=false;const urls=[];const imageViews=new Map();let imageGeneration=0,pageLeft=false,cameraGeneration=0;
 function clearImages(){imageGeneration++;for(const {img,url} of imageViews.values()){img.remove();URL.revokeObjectURL(url);}imageViews.clear();}
 const rpc=async(name,args)=>{const r=await supabaseClient.rpc(name,args);if(r.error)throw r.error;return r.data;};
 function stop(){cameraGeneration++;camera?.stop();camera=null;$('photoVideo').hidden=true;$('photoCapture').hidden=true;$('photoOpen').textContent='Åpne kamera';}
 function clearPreview(){blob=null;urls.splice(0).forEach(u=>URL.revokeObjectURL(u));$('photoPreview').hidden=true;}
 function controls(){document.querySelectorAll('button').forEach(b=>b.disabled=busy);$('photoOpen').disabled=busy||!!pending;$('photoSave').disabled=busy||!!pending;$('photoRetake').disabled=busy||!!pending;$('photoSign').disabled=busy||!!pending;$('photoResume').hidden=!pending||!checked;$('photoCancel').hidden=!pending||!checked;}
 async function run(fn){if(busy)return;busy=true;controls();cleanPlanOnboarding.message('');try{await fn();}catch(e){checked=false;clearImages();stop();$('photoContent').hidden=true;const cameraMessage={NotAllowedError:'Gi tilgang til kameraet for å ta et nytt bilde.',NotFoundError:'Fant ikke et tilgjengelig kamera.',NotReadableError:'Kameraet er opptatt eller utilgjengelig.'}[e?.name];cleanPlanOnboarding.message(cameraMessage||cleanPlanOnboarding.safeError(e),'error');}finally{busy=false;controls();}}
 async function context(){
  scope=await access.cleaningScope(area,property,floor);
  const rows=await access.rows('cleaning_week_assignments','id,profile_id,status,signed_at,cleaning_date,opens_at,deadline_at,schedule_timezone,tasks_finished_at,tasks_late,signing_late',{area_id:area,property_id:property,floor_id:floor,id:assignment});
  if(rows.length!==1||rows[0].id!==assignment)throw {code:'42501'};
  const w=rows[0];$('photoTiming').replaceChildren();$('photoTiming').textContent='Rengjøringsdag: '+(w.cleaning_date||'')+' · Frist: '+cleanPlanCleaningTime.format(w.deadline_at,w.schedule_timezone);$('photoTiming').append(document.createElement('br'));cleanPlanCleaningTime.appendStatus($('photoTiming'),'Oppgaver ferdige',w.tasks_finished_at,w.tasks_late,w.schedule_timezone);cleanPlanCleaningTime.appendStatus($('photoTiming'),'Signert',w.signed_at,w.signing_late,w.schedule_timezone);
  own=rows[0].profile_id===scope.user.id&&rows[0].status==='pending'&&!rows[0].signed_at;
  key='cp-photo:'+scope.user.id+':'+assignment;pending=JSON.parse(sessionStorage.getItem(key)||'null');
 }
 const persist=()=>pending?sessionStorage.setItem(key,JSON.stringify(pending)):sessionStorage.removeItem(key);
 async function refresh(){
  stop();clearImages();$('photoContent').hidden=true;await context();
  const list=await rpc('cp_photo_list',{p_assignment:assignment});$('photoList').replaceChildren();
  // Existing object URLs are revoked on refresh; downloaded bytes cannot be recalled.
  if(!blob)urls.splice(0).forEach(u=>URL.revokeObjectURL(u));
  for(const item of list){const li=document.createElement('li'),button=document.createElement('button');li.dataset.documentationId=item.id;li.textContent=item.name+' ';button.textContent='Vis bilde';button.onclick=()=>run(async()=>{
   const generation=imageGeneration;const current=()=>!pageLeft&&generation===imageGeneration&&li.isConnected&&li.parentElement===$('photoList');
   await context();const session=await supabaseClient.auth.getSession();if(!current())return;const response=await fetch('/documentation/'+encodeURIComponent(item.id),{headers:{Authorization:'Bearer '+session.data.session?.access_token},cache:'no-store',redirect:'error'});
   if(!response.ok||response.headers.get('Content-Type')?.split(';')[0]!=='image/jpeg')throw {code:'42501'};
   const bytes=await response.blob();if(!current())return;
   const img=document.createElement('img'),url=URL.createObjectURL(bytes);img.src=url;img.alt=item.name;img.style.maxWidth='100%';
   const previous=imageViews.get(item.id);if(previous){previous.img.remove();URL.revokeObjectURL(previous.url);}imageViews.set(item.id,{img,url});li.append(img);
  });li.append(button);$('photoList').append(li);}
  if(pending){const status=await rpc('cp_photo_status',{p_assignment:assignment,p_request:pending.request});
   if(status?.state==='registered'){pending=null;persist();clearPreview();cleanPlanOnboarding.message('Bildet er ferdigregistrert.');}
   else{checked=true;cleanPlanOnboarding.message('Uferdig bilde. Status er kontrollert; fortsett eller avbryt.');}
  }else cleanPlanOnboarding.message(own?'Status er kontrollert.':'Oppdraget er signert eller bare tilgjengelig for lesing.');
  $('photoWriter').hidden=!own;$('photoContent').hidden=false;
 }
 async function upload(){
  await context();if(!own||!pending)throw {code:'42501'};
  let r=await rpc('cp_photo_status',{p_assignment:assignment,p_request:pending.request});
  if(r?.state==='registered'){await refresh();return;}
  if(!r)r=await rpc('cp_photo_reserve',{p_assignment:assignment,p_request:pending.request});
  if(r.state!=='reserved')throw {code:'42501'};
  // Check the same reservation again before uploading. A lost response never creates another intent.
  r=await rpc('cp_photo_status',{p_assignment:assignment,p_request:pending.request});
  if(!r.object_exists){if(!blob)throw new Error('Bildet finnes ikke i denne fanen. Avbryt reservasjonen og ta et nytt bilde.');
   const session=await supabaseClient.auth.getSession();const response=await fetch('/photo-upload/'+r.id,{method:'POST',headers:{Authorization:'Bearer '+session.data.session?.access_token,'Content-Type':'image/jpeg'},body:blob});if(!response.ok)throw new Error('Opplasting må statuskontrolleres.');}
  await rpc('cp_photo_register_named',{p_reservation:r.id,p_name:pending.name});pending=null;persist();clearPreview();checked=false;await refresh();
 }
 $('photoRefresh').onclick=()=>run(refresh);
 async function openCamera(retake=false){
  const generation=cameraGeneration,current=()=>generation===cameraGeneration&&!pageLeft&&!document.hidden;
  await context();if(!current())return;if(!own||pending)throw {code:'42501'};
  const opened=await cleanPlanCamera.open($('photoVideo'));
  if(!current()){opened.stop();return;}
  camera=opened;if(retake)clearPreview();$('photoVideo').hidden=false;$('photoCapture').hidden=false;$('photoOpen').textContent='Lukk kamera';
 }
 $('photoOpen').onclick=()=>run(async()=>{if(camera){stop();return;}await openCamera();});
 $('photoCapture').onclick=()=>run(async()=>{blob=await camera.capture();stop();const u=URL.createObjectURL(blob);urls.push(u);$('photoPreviewImage').src=u;$('photoName').value='';$('photoPreview').hidden=false;});
 $('photoRetake').onclick=()=>run(async()=>{stop();await openCamera(true);});
 $('photoSave').onclick=()=>run(async()=>{const name=$('photoName').value.trim();if(!blob||!name||name.length>120||/[\x00-\x1f\x7f]/.test(name))throw new Error('Ugyldig bildenavn');await context();if(!own||pending)throw {code:'42501'};pending={request:crypto.randomUUID(),name};persist();checked=false;await upload();});
 $('photoResume').onclick=()=>run(async()=>{if(!checked)throw new Error('Kontroller status først');checked=false;await upload();});
 $('photoCancel').onclick=()=>run(async()=>{await context();const r=await rpc('cp_photo_status',{p_assignment:assignment,p_request:pending.request});if(r)await rpc('cp_photo_cancel',{p_reservation:r.id});pending=null;persist();clearPreview();await refresh();});
 $('photoSign').onclick=()=>run(async()=>{await context();if(!own||pending)throw {code:'42501'};await rpc('sign_cleaning_week',{p_assignment_id:assignment});await refresh();});
 addEventListener('pagehide',()=>{pageLeft=true;clearImages();stop();clearPreview();});addEventListener('pageshow',()=>{pageLeft=false;});document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});await run(refresh);
})();
