(() => {
    'use strict';
    const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
    const enabled = () => window.cleanPlanOnboarding?.enabled() && window.cleanPlanConfig?.housingEnabled === true;
    async function rows(table, columns, filters={}) {
        let q=supabaseClient.from(table).select(columns);
        for (const [key,value] of Object.entries(filters)) q=q.eq(key,value);
        const {data,error}=await q;
        if(error) throw error;
        if(!Array.isArray(data)) throw {code:'42501'};
        return data;
    }
    async function areas() {
        if(!enabled()) throw {code:'42501'};
        const user=await cleanPlanOnboarding.ownProfile();
        const profiles=await rows('profiles','id,role,is_active',{id:user.id});
        if(profiles.length!==1||profiles[0].id!==user.id||profiles[0].is_active!==true)throw {code:'42501'};
        const superadmin=profiles[0].role==='superadmin';
        const memberships=await rows('cp_area_memberships','area_id,is_admin,is_resident,active',{profile_id:user.id,active:true});
        const visible=await rows('cp_customer_areas','id,name,owner_profile_id');
        return {user,superadmin,areas:visible.filter(a=>superadmin||memberships.some(m=>m.area_id===a.id)),memberships};
    }
    async function scope(area, property) {
        if(!uuid.test(area||'') || (property && !uuid.test(property))) throw {code:'42501'};
        const state=await areas(),a=state.areas.find(a=>a.id===area);
        if(!a) throw {code:'42501'};
        const properties=await rows('properties','id,name,address,area_id,is_active',{area_id:area,is_active:true});
        const owner=state.superadmin||a.owner_profile_id===state.user.id;
        if(!property) return {...state,area:a,properties,owner};
        const p=properties.find(p=>p.id===property);
        if(!p) throw {code:'42501'};
        const m=state.memberships.find(m=>m.area_id===area);
        const assignments=await rows('cp_property_admin_assignments','property_id,profile_id,area_id,active',{profile_id:state.user.id,area_id:area,property_id:property,active:true});
        const admin=owner || (m?.is_admin===true && assignments.some(x=>x.property_id===property&&x.active===true));
        const floors=await rows('floors','id,name,floor_number,property_id,area_id',{area_id:area,property_id:property});
        return {...state,area:a,property:p,owner,admin,floors};
    }
    async function create(area,property,values) {
        const access=await scope(area,property);
        if(property ? !access.admin : !access.owner) throw {code:'42501'};
        const name=values.name?.trim();if(!name || name.length>120) throw new Error('Ugyldig navn');
        if(property && (!Number.isInteger(values.number)||values.number<1)) throw new Error('Ugyldig etasjenummer');
        const {error}=await supabaseClient.rpc(property?'cp_create_floor':'cp_create_property',property?
            {p_property:property,p_number:values.number,p_name:name}:{p_area:area,p_name:name,p_address:values.address?.trim()||''});
        if(error) throw error;
    }
    async function cleaningScope(area,property,floor){
        if(window.cleanPlanConfig?.cleaningEnabled!==true||!uuid.test(floor||''))throw {code:'42501'};
        const a=await scope(area,property);if(!a.floors.some(f=>f.id===floor))throw {code:'42501'};
        const filters={area_id:area,property_id:property,floor_id:floor};
        const tasks=await rows('cleaning_tasks','id,name,description,is_active,area_id,property_id,floor_id',filters);
        const plans=await rows('cleaning_plans','id,name,start_date,is_active,area_id,property_id,floor_id',filters);
        return {...a,floor,tasks,plans,filters};
    }
    async function cleaningAction(area,property,floor,operation,values){
        const a=await cleaningScope(area,property,floor);let name,args;
        if(['task','plan','link','schedule'].includes(operation)&&!a.admin)throw {code:'42501'};
        if(operation==='task'||operation==='plan'){
            const title=values.name?.trim();if(!title||title.length>120)throw new Error('Ugyldig navn');
            if(operation==='plan'&&(!/^\d{4}-\d{2}-\d{2}$/.test(values.start||'')||new Date(values.start+'T12:00:00Z').getUTCDay()!==5))throw new Error('Ugyldig startdato: velg fredag');
            name=operation==='task'?'cp_create_cleaning_task':'cp_create_cleaning_plan';args={p_property:property,p_floor:floor,p_name:title,...(operation==='task'?{p_description:values.description?.trim()||''}:{p_start:values.start})};
        }else{
            const plan=a.plans.find(p=>p.id===values.plan&&p.is_active);if(!plan)throw {code:'42501'};
            if(operation==='schedule'){if(!uuid.test(values.request||''))throw {code:'42501'};name='cp_set_cleaning_schedule';args={p_plan:plan.id,p_effective:values.effective,p_day:values.day,p_deadline:values.deadline,p_timezone:values.timezone,p_before:values.before,p_request:values.request};}
            else if(operation==='link'){if(!a.tasks.some(t=>t.id===values.task))throw {code:'42501'};name='cp_link_cleaning_task';args={p_plan:plan.id,p_task:values.task};}
            else if(operation==='assignment'){if(!/^\d{4}-\d{2}-\d{2}$/.test(values.week||'')||new Date(values.week+'T12:00:00Z').getUTCDay()!==5)throw new Error('Ugyldig uke: velg fredag');name='cp_cleaning_assignment';args={p_plan:plan.id,p_week:values.week};}
            else if(operation==='finish'){
                if(!uuid.test(values.assignment||'')||!uuid.test(values.task||''))throw {code:'42501'};
                const assignments=await rows('cleaning_week_assignments','id,profile_id,status,signed_at,required_task_ids',{...a.filters,id:values.assignment,plan_id:plan.id});
                const items=await rows('cleaning_plan_items','task_id',{...a.filters,plan_id:plan.id,task_id:values.task});
                if(assignments.length!==1||assignments[0].id!==values.assignment||assignments[0].profile_id!==a.user.id||assignments[0].status!=='pending'||assignments[0].signed_at||items.length!==1||items[0].task_id!==values.task||!a.tasks.some(t=>t.id===values.task)||(assignments[0].required_task_ids&&!assignments[0].required_task_ids.includes(values.task)))throw {code:'42501'};
                name='cp_finish_cleaning_task';args={p_assignment:values.assignment,p_task:values.task,p_undo:false};
            }else throw {code:'42501'};
        }
        const r=await supabaseClient.rpc(name,args);if(r.error){
            if(operation==='plan'&&r.error.code==='23505'&&r.error.message?.includes('\"cleaning_plans_property_floor_key\"'))throw {...r.error,cleanPlanConflict:true};
            throw r.error;
        }return r.data;
    }
    window.cleanPlanAreaAccess=Object.freeze({enabled,areas,scope,create,rows,cleaningScope,cleaningAction});
})();
