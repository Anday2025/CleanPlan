// ============================================================
// CLEANING APP
// AUTHENTICATION
// ============================================================


// ============================================================
// LOGIN ELEMENTS
// ============================================================

const loginForm =
    document.getElementById(
        "loginForm"
    );

const emailInput =
    document.getElementById(
        "email"
    );

const passwordInput =
    document.getElementById(
        "password"
    );

const loginButton =
    document.getElementById(
        "loginButton"
    );

const forgotPasswordButton =
    document.getElementById(
        "forgotPasswordButton"
    );

const loginMessage =
    document.getElementById(
        "loginMessage"
    );


// ============================================================
// LOGIN MODAL ELEMENTS
// ============================================================

const loginModal =
    document.getElementById(
        "loginModal"
    );

const openLoginButton =
    document.getElementById(
        "openLoginButton"
    );

const closeLoginButton =
    document.getElementById(
        "closeLoginButton"
    );

const loginModalBackdrop =
    document.getElementById(
        "loginModalBackdrop"
    );


// ============================================================
// MESSAGE
// ============================================================

function showMessage(
    message,
    type = ""
) {

    if (!loginMessage) {
        return;
    }


    loginMessage.textContent =
        message;


    loginMessage.className =
        "message " +
        type;

}


// ============================================================
// OPEN LOGIN MODAL
// ============================================================

function openLoginModal() {

    if (!loginModal) {
        return;
    }


    loginModal.hidden =
        false;


    document.body.classList.add(
        "login-modal-open"
    );


    if (openLoginButton) {

        openLoginButton.setAttribute(
            "aria-expanded",
            "true"
        );

    }


    window.setTimeout(
        function () {

            if (emailInput) {

                emailInput.focus();

            }

        },
        50
    );

}


// ============================================================
// CLOSE LOGIN MODAL
// ============================================================

function closeLoginModal() {

    if (!loginModal) {
        return;
    }


    loginModal.hidden =
        true;
    setLoginPasswordVisible(false);
    window.cleanPlanOnboarding?.closeSignup?.();


    document.body.classList.remove(
        "login-modal-open"
    );


    if (openLoginButton) {

        openLoginButton.setAttribute(
            "aria-expanded",
            "false"
        );

        openLoginButton.focus();

    }

}


// ============================================================
// OPEN LOGIN BUTTON
// ============================================================

if (openLoginButton) {

    openLoginButton.addEventListener(
        "click",
        function () {

            openLoginModal();

        }
    );

}


// ============================================================
// CLOSE LOGIN BUTTON
// ============================================================

if (closeLoginButton) {

    closeLoginButton.addEventListener(
        "click",
        function () {

            closeLoginModal();

        }
    );

}


// ============================================================
// CLICK ON BACKDROP
// ============================================================

if (loginModalBackdrop) {

    loginModalBackdrop.addEventListener(
        "click",
        function () {

            closeLoginModal();

        }
    );

}


// ============================================================
// ESCAPE KEY
// ============================================================

document.addEventListener(
    "keydown",
    function (event) {

        if (
            event.key !==
            "Escape"
        ) {

            return;

        }


        if (
            !loginModal ||
            loginModal.hidden
        ) {

            return;

        }


        closeLoginModal();

    }
);


// ============================================================
// REDIRECT BY ROLE
// ============================================================

async function redirectByRole(
    userId
) {
    if (window.cleanPlanOnboarding?.enabled()) {
        await window.cleanPlanOnboarding.afterLogin();
        return;
    }

    const {
        data: profile,
        error
    } =
        await supabaseClient
            .from(
                "profiles"
            )
            .select(
                "id, full_name, email, role, is_active"
            )
            .eq(
                "id",
                userId
            )
            .single();


    if (
        error
    ) {

        console.error("PROFILE ERROR: detaljer skjult");


        await supabaseClient
            .auth
            .signOut();


        showMessage(
            "Kunne ikke finne brukerprofilen.",
            "error"
        );


        return;

    }


    if (!profile || Array.isArray(profile) || typeof profile !== 'object' ||
        profile.id !== userId || typeof profile.is_active !== 'boolean' ||
        typeof profile.role !== 'string') {
        await supabaseClient.auth.signOut();
        showMessage('Ugyldig svarformat for brukerprofilen. Tilgang er avvist.', 'error');
        return;
    }

    if (profile.is_active === false) {

        await supabaseClient
            .auth
            .signOut();


        showMessage(
            "Denne kontoen er deaktivert.",
            "error"
        );


        return;

    }


    switch (
        profile.role
        ) {

        case "superadmin":

        case "admin":

            window.location.href =
                "admin.html";

            break;


        case "resident":

            window.location.href =
                "resident.html";

            break;


        default:

            await supabaseClient
                .auth
                .signOut();


            showMessage(
                "Ugyldig brukerrolle.",
                "error"
            );

    }

}


// ============================================================
// LOGIN
// ============================================================

if (loginForm) {

    loginForm.addEventListener(
        "submit",
        async function (
            event
        ) {

            event.preventDefault();


            const email =
                emailInput
                    ? emailInput.value.trim()
                    : "";


            const password =
                passwordInput
                    ? passwordInput.value
                    : "";


            if (
                !email ||
                !password
            ) {

                showMessage(
                    "Fyll inn e-post og passord.",
                    "error"
                );


                return;

            }


            if (loginButton) {

                loginButton.disabled =
                    true;


                loginButton.textContent =
                    (window.CleanPlanI18n?.t("loggingIn") || "Logger inn...");

            }


            showMessage(
                ""
            );


            const {
                data,
                error
            } =
                await supabaseClient
                    .auth
                    .signInWithPassword(
                        {
                            email,
                            password
                        }
                    );


            if (error) {

                console.error("LOGIN ERROR: detaljer skjult");


                showMessage(
                    error.code === "email_not_confirmed" ? "Bekreft e-postadressen din før innlogging." : "Feil e-post eller passord.",
                    "error"
                );


                if (loginButton) {

                    loginButton.disabled =
                        false;


                    loginButton.textContent =
                        (window.CleanPlanI18n?.t("login") || "Logg inn");

                }


                return;

            }


            if (
                !data ||
                !data.user
            ) {

                showMessage(
                    "Kunne ikke logge inn.",
                    "error"
                );


                if (loginButton) {

                    loginButton.disabled =
                        false;


                    loginButton.textContent =
                        (window.CleanPlanI18n?.t("login") || "Logg inn");

                }


                return;

            }


            await redirectByRole(
                data.user.id
            );
            // Permit a deliberate retry if profile/bootstrap failed before navigation.
            if (loginButton) {
                loginButton.disabled = false;
                loginButton.textContent = (window.CleanPlanI18n?.t("login") || "Logg inn");
            }

        }
    );

}


// ============================================================
// FORGOT PASSWORD
// ============================================================

if (forgotPasswordButton) {

    forgotPasswordButton.addEventListener(
        "click",
        async function () {

            const email =
                emailInput
                    ? emailInput.value.trim()
                    : "";


            if (!email) {

                showMessage(
                    "Skriv inn e-postadressen din først.",
                    "error"
                );


                if (emailInput) {

                    emailInput.focus();

                }


                return;

            }


            forgotPasswordButton.disabled =
                true;


            showMessage(
                "Sender tilbakestillingslenke...",
                "info"
            );


            const {
                error
            } =
                await supabaseClient
                    .auth
                    .resetPasswordForEmail(
                        email,
                        {
                            redirectTo:
                                window.location
                                    .origin +
                                window.location
                                    .pathname
                                    .replace(
                                        /index\.html$/,
                                        ""
                                    ) +
                                "reset-password.html"
                        }
                    );


            if (error) {

                console.error("RESET PASSWORD ERROR: detaljer skjult");


                showMessage(
                    "Kunne ikke sende tilbakestillingslenken.",
                    "error"
                );


                forgotPasswordButton.disabled =
                    false;


                return;

            }


            showMessage(
                "Tilbakestillingslenke er sendt til e-posten din.",
                "success"
            );


            forgotPasswordButton.disabled =
                false;

        }
    );

}


// ============================================================
// CHECK EXISTING SESSION
// ============================================================

async function checkExistingSession() {

    const {
        data: {
            session
        },
        error
    } =
        await supabaseClient
            .auth
            .getSession();


    if (error) {

        console.error("SESSION ERROR: detaljer skjult");


        return;

    }


    if (!session) {

        return;

    }


    await redirectByRole(
        session.user.id
    );

}


// ============================================================
// START
// ============================================================

if (window.cleanPlanOnboarding?.enabled()) {
    window.cleanPlanOnboarding.startLogin();
} else {
    checkExistingSession();
}

// Password visibility is presentation only; reset whenever the dialog closes.
function setLoginPasswordVisible(visible) {
    const toggle = document.getElementById('toggleLoginPassword');
    if (!passwordInput || !toggle) return;
    passwordInput.type = visible ? 'text' : 'password';
    toggle.setAttribute('aria-pressed', String(visible));
    const key = visible ? 'hidePassword' : 'showPassword';
    toggle.setAttribute('data-i18n-aria-label', key);
    toggle.setAttribute('aria-label', window.CleanPlanI18n?.t(key) || (visible ? 'Skjul passord' : 'Vis passord'));
}
document.getElementById('toggleLoginPassword')?.addEventListener('click', () => {
    setLoginPasswordVisible(passwordInput.type === 'password');
});
// Keep keyboard focus inside the visible modal.
document.addEventListener('keydown', event => {
    if (event.key !== 'Tab' || !loginModal || loginModal.hidden) return;
    const items = [...loginModal.querySelectorAll('button:not(:disabled), input:not(:disabled), a[href]')].filter(el => el.getClientRects().length);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
});
