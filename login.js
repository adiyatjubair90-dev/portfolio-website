(function () {
    'use strict';
    const { client, isAdmin } = window.AdminAuth;

    const form = document.getElementById('loginForm');
    const alertBox = document.getElementById('loginAlert');
    const button = document.getElementById('loginButton');

    function showAlert(message) {
        alertBox.textContent = message;
        alertBox.hidden = !message;
    }

    const reason = new URLSearchParams(location.search).get('reason');
    if (reason === 'unauthorized') showAlert('That account does not have admin access.');
    if (reason === 'expired') showAlert('Your session ended. Please sign in again.');

    // Already signed in as admin? Go straight to the dashboard.
    client.auth.getSession().then(async ({ data }) => {
        if (data.session && await isAdmin().catch(() => false)) location.replace('./');
    });

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const email = form.email.value.trim();
        const password = form.password.value;
        if (!email || !password) {
            showAlert('Enter your email and password.');
            return;
        }

        showAlert('');
        button.disabled = true;
        button.textContent = 'Signing in…';

        try {
            const { error } = await client.auth.signInWithPassword({ email, password });
            if (error) {
                showAlert(error.status === 429
                    ? 'Too many attempts. Please wait a few minutes and try again.'
                    : 'Incorrect email or password.');
                return;
            }
            if (!(await isAdmin())) {
                await client.auth.signOut();
                showAlert('That account does not have admin access.');
                return;
            }
            location.replace('./');
        } catch (error) {
            console.error(error);
            showAlert('Could not reach the server. Check your connection and try again.');
        } finally {
            button.disabled = false;
            button.textContent = 'Sign in';
        }
    });
})();
