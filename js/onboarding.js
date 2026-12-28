(async () => {
    const flow = window.cleanPlanOnboarding;
    if (!flow?.enabled()) { location.replace('index.html'); return; }
    const byId = id => document.getElementById(id);
    let busy = false;
    let usable = false;
    const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
    function controls(disabled) {
        for (const id of ['createAreaButton','acceptInvitationButton','chooseCustomer','chooseInvitation','refreshAccess']) byId(id).disabled = disabled;
    }
    function choose(invited) {
        if (!usable || busy) return;
        byId('createAreaForm').hidden = invited;
        byId('acceptInvitationForm').hidden = !invited;
        if (invited) byId('invitationId').focus(); else byId('areaName').focus();
    }
    async function refresh() {
        const user = await flow.ownProfile();
        const {data:profiles,error:profileError} = await supabaseClient.from('profiles').select('id,full_name').eq('id',user.id);
        if (profileError || profiles?.length !== 1) throw {code:'42501'};
        byId('ownProfileName').textContent = profiles[0].full_name;
        // Only own active memberships; RLS and RPC are the authorization boundary.
        const {data:members,error} = await supabaseClient.from('cp_area_memberships')
            .select('area_id,is_admin,is_resident,active').eq('profile_id',user.id).eq('active',true);
        if (error || !Array.isArray(members)) throw error || {code:'42501'};
        const {data:areas,error:areaError} = await supabaseClient.from('cp_customer_areas').select('id,name');
        if (areaError || !Array.isArray(areas)) throw areaError || {code:'42501'};
        const list = byId('areaMemberships');list.replaceChildren();
        for (const member of members) {
            const area = areas.find(a => a.id === member.area_id);
            if (!area || member.active !== true) throw {code:'42501'};
            const item = document.createElement('li');
            const roles = [member.is_admin ? 'Områdeadministrator' : '',member.is_resident ? 'Beboertilgang' : ''].filter(Boolean);
            if (!roles.length) throw {code:'42501'};
            item.textContent = area.name + ': ' + roles.join(', ');
            if(window.cleanPlanConfig?.housingEnabled){const link=document.createElement('a');link.textContent=' – Boliger og etasjer';link.href='properties.html?area='+encodeURIComponent(area.id);item.append(link);}
            list.append(item);
        }
        byId('areaAccess').hidden = members.length === 0;
        byId('onboardingChoices').hidden = false;byId('refreshAccess').hidden = false;
        usable = true;
    }
    async function run(operation, success) {
        if (busy || !usable) return;
        busy = true;controls(true);
        try {
            await flow.verifiedUser();
            const {error} = await operation();if (error) throw error;
            await refresh();flow.message(success, 'success');
        } catch (error) {
            if (error?.code === '42501' || error?.code === 'email_not_confirmed') {
                usable = false;byId('areaAccess').hidden = true;
                byId('onboardingChoices').hidden = true;byId('createAreaForm').hidden = true;byId('acceptInvitationForm').hidden = true;
            }
            flow.message(flow.safeError(error),'error');
        } finally { busy = false;controls(!usable); }
    }
    byId('chooseCustomer').onclick = () => choose(false);
    byId('chooseInvitation').onclick = () => choose(true);
    byId('createAreaForm').onsubmit = event => {
        event.preventDefault();const name = byId('areaName').value.trim();
        if (!name || name.length > 120) return;
        run(() => supabaseClient.rpc('cp_create_customer_area',{p_name:name}), 'Kundeområdet er opprettet. Du er kontoeier og områdeadministrator bare her.');
    };
    byId('acceptInvitationForm').onsubmit = event => {
        event.preventDefault();const invitation = byId('invitationId').value.trim();
        if (!uuid.test(invitation)) { flow.message('Oppgi en gyldig invitasjons-ID.','error');return; }
        run(() => supabaseClient.rpc('cp_accept_email_invitation',{p_invitation:invitation}), 'Invitasjonen er akseptert. Tilgangen er kontrollert mot kundeområdet.');
    };
    byId('refreshAccess').onclick = async () => {
        if (busy) return;busy = true;controls(true);
        try { await refresh();flow.message('Tilgangen er kontrollert.'); }
        catch (error) { usable=false;byId('areaAccess').hidden=true;flow.message(flow.safeError(error),'error'); }
        finally { busy=false;controls(!usable); }
    };
    byId('onboardingLogout').onclick = async () => {
        const {error} = await supabaseClient.auth.signOut({scope:'local'});
        if(error){flow.message('Kunne ikke logge ut. Prøv igjen.','error');return;}
        sessionStorage.removeItem('cp.invitation');location.replace('index.html');
    };
    try {
        await refresh();controls(false);
        const invitation = sessionStorage.getItem('cp.invitation');
        if (invitation && uuid.test(invitation)) { byId('invitationId').value = invitation;choose(true); }
    } catch (error) { usable=false;controls(true);flow.message(flow.safeError(error),'error'); }
})();
