// Runs before the SDK. Confirmation secrets are kept in memory only, then erased.
(() => {
    if (!['localhost', '127.0.0.1'].includes(location.hostname)) return;
    const query = new URLSearchParams(location.search);
    const fragment = new URLSearchParams(location.hash.slice(1));
    const sensitive = ['access_token', 'refresh_token', 'code', 'token_hash', 'error', 'error_description', 'type'];
    const received = sensitive.some(key => query.has(key) || fragment.has(key));
    const invitation = query.get('invitation');
    const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
    if (invitation && uuid.test(invitation)) sessionStorage.setItem('cp.invitation', invitation);
    if (received) {
        window.cleanPlanReturn = {
            token: fragment.get('access_token') || query.get('access_token'),
            type: fragment.get('type') || query.get('type'),
            failed: fragment.has('error') || query.has('error'),
            codeOnly: query.has('code')
        };
    }
    // No confirmation values reach SDK URL detection, request Referer, or storage.
    if (received || invitation) history.replaceState(null, '', location.pathname);
})();
