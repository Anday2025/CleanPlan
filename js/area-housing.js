(async()=>{
 const access=window.cleanPlanAreaAccess,byId=id=>document.getElementById(id);
 if(!access?.enabled()){location.replace('index.html');return;}
 const params=new URLSearchParams(location.search);let area=params.get('area'),property=params.get('property'),busy=false,pending=null,pendingKey=null,notice='',knownIds=[];
 const message=s=>cleanPlanOnboarding.message(s,'error');
 function clear(){byId('housingContent').hidden=true;byId('housingCreate').hidden=true;byId('housingList').replaceChildren();}
 async function refresh(){
  clear();const state=await access.areas();
  byId('housingArea').replaceChildren();
  for(const a of state.areas){const o=document.createElement('option');o.value=a.id;o.textContent=a.name;byId('housingArea').append(o);}
  area=area||state.areas[0]?.id;if(!area)throw {code:'42501'};byId('housingArea').value=area;
  const scoped=await access.scope(area,property);pendingKey='cp-housing-create:'+scoped.user.id+':'+area+':'+(property||'');pending=JSON.parse(sessionStorage.getItem(pendingKey)||'null');byId('housingTitle').textContent=property?'Etasjer':'Boliger';
  byId('addressGroup').hidden=!!property;byId('numberGroup').hidden=!property;
  for(const row of property?scoped.floors:scoped.properties){const li=document.createElement('li');if(property){li.textContent=row.floor_number+': '+row.name;if(window.cleanPlanConfig?.cleaningEnabled){const link=document.createElement('a');link.textContent=' – Rengjøring';link.href='area-cleaning.html?area='+encodeURIComponent(area)+'&property='+encodeURIComponent(property)+'&floor='+encodeURIComponent(row.id);li.append(link);}}else{const link=document.createElement('a');link.textContent=row.name;link.href='floors.html?area='+encodeURIComponent(area)+'&property='+encodeURIComponent(row.id);li.append(link);}byId('housingList').append(li);}
  knownIds=(property?scoped.floors:scoped.properties).map(r=>r.id);notice='';
  if(pending){const matches=(property?scoped.floors:scoped.properties).filter(r=>!pending.beforeIds?.includes(r.id)&&r.name===pending.name&&(property?r.floor_number===pending.number:r.address===pending.address));
   if(matches.length===1){sessionStorage.removeItem(pendingKey);pending=null;byId('housingName').value='';byId('housingAddress').value='';notice='Opprettelsen er funnet. Ingen ny forespørsel er sendt.';}
   else notice='Resultatet er uavklart. Ny opprettelse er sperret; kontroller status igjen eller kontakt administrator. Ingen automatisk gjentakelse.';
  }
  byId('housingContent').hidden=false;byId('housingCreate').hidden=!(property?scoped.admin:scoped.owner);
 }
 async function run(action){if(busy)return;busy=true;cleanPlanOnboarding.message('');byId('housingSubmit').disabled=true;byId('housingArea').disabled=true;try{await action();cleanPlanOnboarding.message(notice||'Tilgangen er kontrollert.');}catch(e){clear();message(cleanPlanOnboarding.safeError(e));}finally{busy=false;byId('housingSubmit').disabled=!!pending;byId('housingArea').disabled=false;}}
 byId('housingArea').onchange=()=>{area=byId('housingArea').value;property=null;history.replaceState(null,'','properties.html?area='+encodeURIComponent(area));run(refresh);};
 byId('housingRetry').onclick=()=>run(refresh);
 byId('housingCreate').onsubmit=e=>{e.preventDefault();if(pending)return;run(async()=>{
  const values={name:byId('housingName').value.trim(),address:byId('housingAddress').value.trim(),number:Number(byId('housingNumber').value),beforeIds:knownIds};
  pending=values;sessionStorage.setItem(pendingKey,JSON.stringify(values));
  try{await access.create(area,property,values);}catch(error){if(/^(42501|23[0-9A-Z]{3}|22[0-9A-Z]{3})$/.test(error?.code||'')||/^Ugyldig/.test(error?.message||'')){sessionStorage.removeItem(pendingKey);pending=null;}throw error;}
  sessionStorage.removeItem(pendingKey);pending=null;await refresh();});};
 await run(refresh);
})();
