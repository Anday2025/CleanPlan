(() => {
    'use strict';
    const text = (key, fallback) => window.CleanPlanI18n?.t(key) || fallback;
    const TEST = 'ulhtuveoonhrpmxtzsha';
    const enabled = () => window.cleanPlanConfig?.registrationEnabled === true &&
        window.cleanPlanConfig.project === TEST && (['localhost', '127.0.0.1'].includes(location.hostname) ||
            (location.protocol === 'https:' && typeof window.cleanPlanConfig.mobileOrigin === 'string' &&
                location.origin === window.cleanPlanConfig.mobileOrigin));
    const message = (text, type = 'info') => {
        const node = document.getElementById('loginMessage') || document.getElementById('onboardingMessage');
        if (node) { node.textContent = text; node.className = 'message ' + type; }
    };
    const safeError = error => {
        if (error?.cleanPlanConflict === true && error?.code === '23505') return 'Etasjen har allerede en plan';
        if (error?.code === 'email_not_confirmed') return 'Bekreft e-postadressen din før innlogging.';
        if (error?.code === '42501') return 'Tilgangen er avvist. Kontoen eller invitasjonen kan være sperret eller utløpt.';
        return 'Kunne ikke fullføre. Kontroller forbindelsen og prøv igjen.';
    };
    async function verifiedUser() {
        const {data, error} = await supabaseClient.auth.getUser();
        if (error) {
            if (error.name === 'AuthRetryableFetchError' || error.status === 0 || error.code === 'network_error') throw {code:'network_error'};
            throw {code:'42501'};
        }
        if (!data?.user) throw {code: '42501'};
        if (!data.user.email_confirmed_at || data.user.is_anonymous) throw {code: 'email_not_confirmed'};
        return data.user;
    }
    async function ownProfile() {
        const user = await verifiedUser();
        const {data, error} = await supabaseClient.rpc('cp_ensure_own_profile', {});
        if (error) throw error;
        if (!Array.isArray(data) || data.length !== 1 || data[0].profile_id !== user.id) throw {code: '42501'};
        return user;
    }
    async function afterLogin() {
        try {
            await ownProfile();
            // Every test user stays in the area flow, never a legacy global-role page.
            location.assign('onboarding.html');
        } catch (error) { message(safeError(error), 'error'); }
    }
    async function confirmationReturn() {
        const returned = window.cleanPlanReturn;
        if (!returned) return false;
        window.cleanPlanReturn = null;
        try {
            if (returned.failed || !returned.token || (returned.type && returned.type !== 'signup')) throw {code:'42501'};
            const {data, error} = await supabaseClient.auth.getUser(returned.token);
            if (error || !data?.user?.email_confirmed_at || data.user.is_anonymous) throw {code:'42501'};
            message('E-postadressen er bekreftet. Logg inn for å fortsette.', 'success');
        } catch {
            message('Bekreftelsen kunne ikke verifiseres. Prøv vanlig innlogging. En brukt eller utløpt lenke gir ikke ny tilgang.', 'error');
        } finally { returned.token = null; }
        return true;
    }
    async function startLogin() {
        if (!enabled()) return;
        const signup = document.getElementById('openSignup');
        if (signup) signup.hidden = false;
        if (window.cleanPlanReturn) {
            if (typeof openLoginModal === 'function') openLoginModal();
            await confirmationReturn();
            return;
        }
        const {data, error} = await supabaseClient.auth.getSession();
        if (!error && data?.session) await afterLogin();
    }
    const open = document.getElementById('openSignup');
    const panel = document.getElementById('signupPanel');
    let signupBusy = false, signupSent = false;
    function clearSignupPasswords() {
        for (const id of ['signupPassword','signupConfirmPassword']) {
            const field = document.getElementById(id);
            if (field) { field.value = ''; field.setCustomValidity(''); }
        }
    }
    function validateConfirmation() {
        const password = document.getElementById('signupPassword');
        const confirm = document.getElementById('signupConfirmPassword');
        confirm?.setCustomValidity(confirm.value && confirm.value !== password?.value ? text('passwordMismatch', 'Passordene må være like.') : '');
    }
    for (const id of ['signupPassword','signupConfirmPassword']) document.getElementById(id)?.addEventListener('input', validateConfirmation);
    function signupMode(show) {
        if (panel) panel.hidden = !show;
        for (const id of ['loginForm','forgotPasswordButton','openSignup']) {
            const el = document.getElementById(id); if (el) el.hidden = show;
        }
        const divider = document.querySelector('.login-divider'); if (divider) divider.hidden = show;
        const title = document.getElementById('loginModalTitle');
        if (title) {
            title.setAttribute('data-i18n', show ? 'signupTitle' : 'loginTitle');
            title.textContent = show ? text('signupTitle','Opprett ny konto') : text('loginTitle','Logg inn på CleanPlan');
        }
        const welcome = document.getElementById('loginWelcome'); if (welcome) welcome.hidden = show;
        const notice = document.getElementById('signupUnavailable'); if (notice) notice.hidden = enabled();
        const submit = document.getElementById('signupSubmit'); if (submit) submit.disabled = !enabled() || signupBusy || signupSent;
        message('');
        if (show) document.getElementById('signupName')?.focus();
    }
    open?.addEventListener('click', () => signupMode(true));
    document.getElementById('cancelSignup')?.addEventListener('click', () => {
        clearSignupPasswords(); signupMode(false); document.getElementById('email')?.focus();
    });
    document.getElementById('signupForm')?.addEventListener('submit', async event => {
        event.preventDefault();
        if (!enabled()) { message(text('signupUnavailable','Registrering er ikke tilgjengelig ennå.'), 'info'); return; }
        if (signupBusy || signupSent) return;
        const name = document.getElementById('signupName').value.trim();
        const email = document.getElementById('signupEmail').value.trim();
        const password = document.getElementById('signupPassword').value;
        validateConfirmation();
        if (!document.getElementById('signupForm').reportValidity()) return;
        if (!name || name.length > 120 || /[\x00-\x1f\x7f]/.test(name) || password.length < 12) { message(text('signupInvalid','Fyll inn navn, gyldig e-post og passord på minst 12 tegn.'), 'error'); return; }
        signupBusy = true;
        const button = document.getElementById('signupSubmit'); button.disabled = true;
        try {
            // An uncertain network response must never trigger an automatic second email.
            signupSent = true;
            const {data, error} = await supabaseClient.auth.signUp({email, password, options:{data:{full_name:name}}});
            if (error) throw error;
            if (data?.session) { await supabaseClient.auth.signOut({scope:'local'}); throw {code:'42501'}; }
            message(text('signupSuccess','Bekreft e-postadressen din gjennom meldingen du mottar. Logg deretter inn for å fortsette.'));
        } catch { message(text('signupUncertain','Registreringen kunne ikke bekreftes. Kontroller innboksen før et nytt forsøk; ingen ny melding sendes automatisk.'), 'error'); }
        finally { clearSignupPasswords(); signupBusy = false; }
    });
    window.cleanPlanOnboarding = Object.freeze({enabled, closeSignup: () => { clearSignupPasswords(); signupMode(false); }, startLogin, afterLogin, verifiedUser, ownProfile, message, safeError});
})();
