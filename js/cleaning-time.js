// Display only. Authorization and lateness come from server-stored fields.
(function(root){
 'use strict';
 function format(value,zone='Europe/Oslo'){return value?new Intl.DateTimeFormat('nb-NO',{dateStyle:'short',timeStyle:'short',timeZone:zone}).format(new Date(value)):'';}
 function appendStatus(parent,label,time,late,zone){
  if(!time)return;const span=document.createElement('span');span.textContent=label+': '+format(time,zone)+(late?' – Forsinket / Late':' – Rettidig');
  if(late){span.className='cleaning-late';span.style.color='#b42318';span.style.fontWeight='700';}parent.append(span);parent.append(document.createElement('br'));
 }
 const api=Object.freeze({format,appendStatus});root.cleanPlanCleaningTime=api;
 if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
