// Admin UI: login, session handling and API calls to the Worker.
'use strict';

(function () {
    // Do not run inside a frame (clickjacking protection; GitHub Pages cannot send frame-ancestors).
    if (window.top !== window.self) {
        document.body.textContent = '';
        return;
    }

    const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
    const API_BASE = isLocal
        ? 'http://localhost:8787'
        : document.querySelector('meta[name="admin-api"]').content;
    const SESSION_KEY = 'ckp-admin-session';

    const loginView = document.getElementById('login-view');
    const loginForm = document.getElementById('login-form');
    const loginButton = document.getElementById('login-button');
    const loginMessage = document.getElementById('login-message');
    const passwordInput = document.getElementById('password');
    const appView = document.getElementById('app-view');
    const appMessage = document.getElementById('app-message');
    const sessionInfo = document.getElementById('session-info');
    const logoutButton = document.getElementById('logout-button');

    let expiryTimer = null;

    // Session storage (cleared when the tab is closed)

    function getSession() {
        try {
            const session = JSON.parse(sessionStorage.getItem(SESSION_KEY));
            if (session && typeof session.token === 'string' && session.expiresAt > Date.now()) return session;
        } catch (error) {
            // ignore
        }
        return null;
    }

    function saveSession(session) {
        try {
            sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
        } catch (error) {
            // Storage unavailable: the session lasts until reload.
        }
    }

    function clearSession() {
        try {
            sessionStorage.removeItem(SESSION_KEY);
        } catch (error) {
            // ignore
        }
    }

    // UI helpers

    function showMessage(element, text, type) {
        element.textContent = text || '';
        element.className = 'alert' + (type ? ' alert-' + type : '');
        element.hidden = !text;
    }

    function formatTime(timestamp) {
        return new Date(timestamp).toLocaleTimeString('sk-SK', { hour: '2-digit', minute: '2-digit' });
    }

    // API

    class ApiError extends Error {
        constructor(code, message, status) {
            super(message);
            this.code = code;
            this.status = status;
        }
    }

    async function api(path, { method = 'GET', body, auth = true } = {}) {
        const headers = {};
        if (body !== undefined) headers['Content-Type'] = 'application/json';
        if (auth) {
            const session = getSession();
            if (!session) {
                logout('Prihlásenie vypršalo. Prihláste sa znova.');
                throw new ApiError('unauthorized', 'Prihlásenie vypršalo.', 401);
            }
            headers.Authorization = 'Bearer ' + session.token;
        }

        let response;
        try {
            response = await fetch(API_BASE + path, {
                method,
                headers,
                body: body !== undefined ? JSON.stringify(body) : undefined,
                credentials: 'omit',
                cache: 'no-store'
            });
        } catch (error) {
            throw new ApiError('network', 'Nepodarilo sa spojiť so serverom. Skontrolujte pripojenie a skúste to znova.', 0);
        }

        let data = null;
        try {
            data = await response.json();
        } catch (error) {
            // non-JSON response
        }

        if (!response.ok) {
            const message = (data && data.message) || 'Chyba servera (' + response.status + ').';
            if (auth && response.status === 401) logout(message);
            throw new ApiError((data && data.error) || 'http_' + response.status, message, response.status);
        }
        return data;
    }

    // Views

    function showLogin(message, type) {
        appView.hidden = true;
        loginView.hidden = false;
        showMessage(loginMessage, message, type);
        passwordInput.focus();
    }

    function showApp(session) {
        loginView.hidden = true;
        appView.hidden = false;
        sessionInfo.textContent = 'Prihlásenie platí do ' + formatTime(session.expiresAt);
        clearTimeout(expiryTimer);
        expiryTimer = setTimeout(() => {
            logout('Prihlásenie vypršalo. Prihláste sa znova.', 'info');
        }, Math.max(0, session.expiresAt - Date.now()));
    }

    function logout(message, type = 'info') {
        clearTimeout(expiryTimer);
        clearSession();
        sessionInfo.textContent = '';
        showMessage(appMessage, '');
        showLogin(message, type);
    }

    // Events

    loginForm.addEventListener('submit', async event => {
        event.preventDefault();
        const password = passwordInput.value;
        if (!password) {
            showMessage(loginMessage, 'Zadajte heslo.', 'error');
            passwordInput.focus();
            return;
        }

        loginButton.disabled = true;
        loginButton.textContent = 'Prihlasujem…';
        showMessage(loginMessage, '');
        try {
            const data = await api('/login', { method: 'POST', body: { password }, auth: false });
            const session = { token: data.token, expiresAt: data.expiresAt };
            saveSession(session);
            passwordInput.value = '';
            showApp(session);
        } catch (error) {
            passwordInput.select();
            showMessage(loginMessage, error.message, 'error');
        } finally {
            loginButton.disabled = false;
            loginButton.textContent = 'Prihlásiť sa';
        }
    });

    logoutButton.addEventListener('click', () => {
        logout('Odhlásenie prebehlo úspešne.', 'success');
    });

    // Init: reuse a stored session only if the server still accepts it.

    async function init() {
        const session = getSession();
        if (!session) {
            showLogin();
            return;
        }
        try {
            const data = await api('/session');
            session.expiresAt = data.expiresAt;
            saveSession(session);
            showApp(session);
        } catch (error) {
            if (error.status !== 401) showLogin(error.message, 'error');
        }
    }

    init();
})();
