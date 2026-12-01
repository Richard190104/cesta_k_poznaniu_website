// Admin UI: login, session handling, content editors and API calls to the Worker.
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
    const DRAFT_PREFIX = 'ckp-admin-draft:';

    // Editable sections. Each field maps to a key of the JSON file.
    const EDITORS = {
        about: {
            label: 'O nás',
            file: 'about',
            fields: [
                { key: 'title', label: 'Nadpis', type: 'text', maxLength: 200 },
                {
                    key: 'text',
                    label: 'Text',
                    type: 'textarea',
                    rows: 14,
                    maxLength: 20000,
                    help: 'Nový odsek začnete prázdnym riadkom.'
                }
            ]
        }
    };
    const COMING_SOON = ['Podujatia', 'Lektori', 'Naše služby', 'Kniha a úryvky', 'Kontakty a všeobecné informácie'];

    const loginView = document.getElementById('login-view');
    const loginForm = document.getElementById('login-form');
    const loginButton = document.getElementById('login-button');
    const loginMessage = document.getElementById('login-message');
    const passwordInput = document.getElementById('password');
    const appView = document.getElementById('app-view');
    const appMessage = document.getElementById('app-message');
    const sessionInfo = document.getElementById('session-info');
    const logoutButton = document.getElementById('logout-button');
    const dashboardView = document.getElementById('dashboard-view');
    const sectionList = document.getElementById('section-list');
    const editorView = document.getElementById('editor-view');
    const editorTitle = document.getElementById('editor-title');
    const editorMessage = document.getElementById('editor-message');
    const editorForm = document.getElementById('editor-form');
    const editorFields = document.getElementById('editor-fields');
    const editorSave = document.getElementById('editor-save');
    const editorDiscard = document.getElementById('editor-discard');
    const editorReload = document.getElementById('editor-reload');
    const editorBack = document.getElementById('editor-back');

    let expiryTimer = null;
    // Currently open editor: { name, config, sha, original, inputs, busy }
    let editor = null;

    // Storage helpers (sessionStorage is cleared when the tab is closed)

    function storageGet(key) {
        try {
            return JSON.parse(sessionStorage.getItem(key));
        } catch (error) {
            return null;
        }
    }

    function storageSet(key, value) {
        try {
            sessionStorage.setItem(key, JSON.stringify(value));
        } catch (error) {
            // Storage unavailable: nothing is persisted.
        }
    }

    function storageRemove(key) {
        try {
            sessionStorage.removeItem(key);
        } catch (error) {
            // ignore
        }
    }

    function getSession() {
        const session = storageGet(SESSION_KEY);
        if (session && typeof session.token === 'string' && session.expiresAt > Date.now()) return session;
        return null;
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
        constructor(code, message, status, details) {
            super(message);
            this.code = code;
            this.status = status;
            this.details = details || [];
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
            throw new ApiError((data && data.error) || 'http_' + response.status, message, response.status, data && data.details);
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
            logout('Prihlásenie vypršalo. Neuložené zmeny sa obnovia po prihlásení.', 'info');
        }, Math.max(0, session.expiresAt - Date.now()));
        route();
    }

    function logout(message, type = 'info') {
        clearTimeout(expiryTimer);
        storageRemove(SESSION_KEY);
        editor = null;
        sessionInfo.textContent = '';
        showMessage(appMessage, '');
        showLogin(message, type);
    }

    function renderDashboard() {
        sectionList.textContent = '';
        for (const [name, config] of Object.entries(EDITORS)) {
            const item = document.createElement('li');
            const link = document.createElement('a');
            link.href = '#' + name;
            link.className = 'section-link';
            link.textContent = config.label;
            const action = document.createElement('span');
            action.className = 'section-action';
            action.textContent = 'Upraviť →';
            link.appendChild(action);
            item.appendChild(link);
            sectionList.appendChild(item);
        }
        for (const label of COMING_SOON) {
            const item = document.createElement('li');
            item.className = 'section-disabled';
            const name = document.createElement('span');
            name.textContent = label;
            const badge = document.createElement('span');
            badge.className = 'badge';
            badge.textContent = 'Pripravujeme';
            item.append(name, badge);
            sectionList.appendChild(item);
        }
    }

    function showDashboard() {
        editor = null;
        editorView.hidden = true;
        dashboardView.hidden = false;
        document.title = 'Administrácia – Cesta k Poznaniu';
        renderDashboard();
    }

    function route() {
        if (appView.hidden) return;
        const name = location.hash.slice(1);
        if (Object.hasOwn(EDITORS, name)) {
            openEditor(name);
        } else {
            showDashboard();
        }
    }

    // Editor

    function isDirty() {
        return Boolean(editor && editor.original && editor.config.fields.some(field => {
            return editor.inputs[field.key].value !== (editor.original[field.key] ?? '');
        }));
    }

    function currentValues() {
        const values = {};
        for (const field of editor.config.fields) values[field.key] = editor.inputs[field.key].value;
        return values;
    }

    function draftKey() {
        return DRAFT_PREFIX + editor.name;
    }

    function updateEditorState() {
        if (!editor) return;
        const dirty = isDirty();
        editorSave.disabled = editor.busy || !dirty;
        editorDiscard.disabled = editor.busy || !dirty;
        if (editor.original === null) return; // not loaded yet: keep any stored draft
        if (dirty) {
            storageSet(draftKey(), { sha: editor.sha, values: currentValues() });
        } else {
            storageRemove(draftKey());
        }
    }

    function buildField(field) {
        const wrapper = document.createElement('div');
        wrapper.className = 'field';
        const id = 'field-' + field.key;

        const label = document.createElement('label');
        label.htmlFor = id;
        label.textContent = field.label;

        const input = document.createElement(field.type === 'textarea' ? 'textarea' : 'input');
        input.id = id;
        input.name = field.key;
        if (field.type === 'textarea') {
            input.rows = field.rows || 6;
        } else {
            input.type = 'text';
        }
        if (field.maxLength) input.maxLength = field.maxLength;
        input.required = true;
        input.addEventListener('input', updateEditorState);

        wrapper.append(label, input);
        if (field.help) {
            const help = document.createElement('p');
            help.className = 'field-help';
            help.textContent = field.help;
            wrapper.appendChild(help);
        }
        return { wrapper, input };
    }

    function fillInputs(values) {
        for (const field of editor.config.fields) {
            editor.inputs[field.key].value = values[field.key] ?? '';
        }
    }

    async function openEditor(name) {
        const config = EDITORS[name];
        editor = { name, config, sha: null, original: null, inputs: {}, busy: true };
        const current = editor;

        dashboardView.hidden = true;
        editorView.hidden = false;
        editorTitle.textContent = config.label;
        document.title = config.label + ' – Administrácia';
        editorReload.hidden = true;
        editorFields.textContent = '';
        for (const field of config.fields) {
            const { wrapper, input } = buildField(field);
            input.disabled = true;
            editor.inputs[field.key] = input;
            editorFields.appendChild(wrapper);
        }
        updateEditorState();
        showMessage(editorMessage, 'Načítavam aktuálny obsah…', 'info');

        try {
            const result = await api('/data/' + config.file);
            if (editor !== current) return;
            editor.sha = result.sha;
            editor.original = result.data;
            fillInputs(result.data);

            const draft = storageGet(DRAFT_PREFIX + name);
            if (draft && draft.sha === result.sha && draft.values) {
                fillInputs(draft.values);
                showMessage(editorMessage, 'Obnovili sa vaše neuložené zmeny. Uložte ich alebo ich zrušte.', 'info');
            } else {
                if (draft) storageRemove(DRAFT_PREFIX + name);
                showMessage(editorMessage, '');
            }
        } catch (error) {
            if (editor !== current) return;
            showMessage(editorMessage, error.message, 'error');
            editorReload.hidden = false;
            return;
        } finally {
            if (editor === current) {
                editor.busy = false;
                for (const input of Object.values(editor.inputs)) input.disabled = editor.original === null;
                updateEditorState();
            }
        }
    }

    function validateEditor() {
        for (const field of editor.config.fields) {
            const input = editor.inputs[field.key];
            if (input.value.trim() === '') {
                input.focus();
                return field.label + ': nesmie byť prázdne.';
            }
        }
        return null;
    }

    async function saveEditor() {
        const error = validateEditor();
        if (error) {
            showMessage(editorMessage, error, 'error');
            return;
        }
        const current = editor;
        const data = { ...editor.original, ...currentValues() };

        editor.busy = true;
        editorSave.textContent = 'Ukladám…';
        updateEditorState();
        showMessage(editorMessage, '');
        try {
            const result = await api('/data/' + editor.config.file, { method: 'PUT', body: { data, sha: editor.sha } });
            if (editor !== current) return;
            editor.sha = result.sha;
            editor.original = data;
            showMessage(editorMessage, 'Uložené. Zmena sa na webe prejaví približne o 1–2 minúty.', 'success');
        } catch (saveError) {
            if (editor !== current) return;
            let message = saveError.message;
            if (saveError.details.length) message += ' ' + saveError.details.join(' ');
            showMessage(editorMessage, message, 'error');
            if (saveError.code === 'conflict') editorReload.hidden = false;
        } finally {
            if (editor === current) {
                editor.busy = false;
                editorSave.textContent = 'Uložiť zmeny';
                updateEditorState();
            }
        }
    }

    function confirmLeave() {
        return !isDirty() || window.confirm('Máte neuložené zmeny. Naozaj chcete odísť bez uloženia?');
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
            storageSet(SESSION_KEY, session);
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
        if (!confirmLeave()) return;
        if (editor) storageRemove(draftKey());
        logout('Odhlásenie prebehlo úspešne.', 'success');
    });

    editorForm.addEventListener('submit', event => {
        event.preventDefault();
        if (editor && !editor.busy && isDirty()) saveEditor();
    });

    editorDiscard.addEventListener('click', () => {
        if (!editor || !window.confirm('Zrušiť všetky neuložené zmeny?')) return;
        fillInputs(editor.original);
        updateEditorState();
        showMessage(editorMessage, 'Zmeny boli zrušené.', 'info');
    });

    editorReload.addEventListener('click', () => {
        if (!editor) return;
        if (isDirty() && !window.confirm('Načítaním aktuálnej verzie prídete o svoje neuložené zmeny. Pokračovať?')) return;
        storageRemove(draftKey());
        openEditor(editor.name);
    });

    editorBack.addEventListener('click', () => {
        if (!confirmLeave()) return;
        if (editor) storageRemove(draftKey());
        editor = null;
        location.hash = '';
    });

    // Remember the editor that is open, so a cancelled navigation can restore its URL.
    let currentHash = location.hash;
    window.addEventListener('hashchange', () => {
        if (editor && isDirty() && location.hash !== '#' + editor.name) {
            if (!confirmLeave()) {
                history.replaceState(null, '', currentHash || '#');
                return;
            }
            storageRemove(draftKey());
        }
        currentHash = location.hash;
        route();
    });

    window.addEventListener('beforeunload', event => {
        if (isDirty()) event.preventDefault();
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
            storageSet(SESSION_KEY, session);
            showApp(session);
        } catch (error) {
            if (error.status !== 401) showLogin(error.message, 'error');
        }
    }

    init();
})();
