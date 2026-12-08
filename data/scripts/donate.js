// „Podporte nás“ — popup s darom: výber sumy -> QR kód (PAY by square) + údaje na bankový prevod. Bez platobnej brány.
(function () {
    const DEFAULTS = {
        tag: 'PODPORTE NÁS', title: 'Podporte Cestu k poznaniu',
        intro: 'Pomôžte nám vytvárať priestor pre poznanie, vzdelávanie a podporu rodín.',
        tabOnce: 'Jednorazový dar', tabMonthly: 'Pravidelný mesačný dar', amounts: '5\n10\n20\n50',
        customLabel: 'Vlastná suma (€)', buttonLabel: 'Darovať', methods: 'QR kód\nBankový prevod',
        thanks: 'Ďakujeme, že nám pomáhate rásť.', note: '', recipient: 'Cesta k poznaniu', iban: '',
        variableSymbol: '', paymentMessage: 'Dar - Cesta k poznaniu', popupTitle: 'Váš dar',
        popupQrHint: 'Naskenujte QR kód v bankovej aplikácii.',
        popupMonthlyHint: 'Aplikácia z QR kódu vytvorí trvalý príkaz s mesačnou platbou.',
        popupManualTitle: 'Alebo zadajte platbu ručne', popupNoIban: 'Číslo účtu bude doplnené.',
        popupClose: 'Zavrieť', popupThanks: 'Ďakujeme za vašu podporu!'
    };
    const ICONS = [
        '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h3M20 17v4"/></svg>',
        '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/></svg>'
    ];

    let d = DEFAULTS;
    let dataPromise = null;
    const loadData = () => dataPromise || (dataPromise = loadJSON('donate').then(x => { d = Object.assign({}, DEFAULTS, x); }).catch(err => console.warn('donate.json', err)));

    const fmt = (n) => String(n).replace('.', ',');
    const lines = (t) => String(t || '').split('\n').map(s => s.trim()).filter(Boolean);
    const amountList = () => lines(d.amounts).map(x => Number(x.replace(',', '.'))).filter(n => n > 0);
    const clean = (s) => String(s || '').replace(/\s+/g, '').toUpperCase();
    const prettyIban = (s) => clean(s).replace(/(.{4})/g, '$1 ').trim();

    function ibanValid(raw) {
        const iban = clean(raw);
        if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]{10,30}$/.test(iban)) return false;
        const r = iban.slice(4) + iban.slice(0, 4);
        let rem = 0;
        for (const ch of r) {
            const v = ch >= 'A' ? String(ch.charCodeAt(0) - 55) : ch;
            for (const c of v) rem = (rem * 10 + Number(c)) % 97;
        }
        return rem === 1;
    }

    let qrLoading = null;
    function loadQr() {
        if (window.DonateQR) return Promise.resolve();
        if (!qrLoading) qrLoading = new Promise((res, rej) => {
            const s = document.createElement('script');
            s.src = 'data/scripts/vendor/donate-qr.js?v=1';
            s.onload = res; s.onerror = rej;
            document.head.appendChild(s);
        });
        return qrLoading;
    }

    function row(label, value, copy) {
        return `<div class="dp-row"><span class="dp-k">${esc(label)}</span><span class="dp-v">${esc(value)}</span>${copy ? `<button type="button" class="dp-copy" data-copy="${esc(copy)}">Kopírovať</button>` : ''}</div>`;
    }

    async function openDonate(opener) {
        if (document.querySelector('.donate-modal')) return;
        await loadData();

        let mode = 'once', amount = amountList().includes(10) ? 10 : (amountList()[0] || 10);

        const overlay = document.createElement('div');
        overlay.className = 'story-modal-overlay';
        overlay.innerHTML = `<div class="story-modal donate-modal" role="dialog" aria-modal="true" aria-label="${esc(d.title)}"><button type="button" class="story-modal-close" aria-label="Zavrieť">×</button><div class="dm-body"></div></div>`;
        const body = overlay.querySelector('.dm-body');

        function formView() {
            body.innerHTML = `
            <span class="donate-tag">${esc(d.tag)}</span>
            <h3>${esc(d.title)}</h3>
            <p class="donate-intro">${esc(d.intro)}</p>
            <div class="donate-tabs" role="tablist">
                <button type="button" role="tab" data-mode="once" class="${mode === 'once' ? 'is-on' : ''}">${esc(d.tabOnce)}</button>
                <button type="button" role="tab" data-mode="monthly" class="${mode === 'monthly' ? 'is-on' : ''}">${esc(d.tabMonthly)}</button>
            </div>
            <div class="donate-amounts">${amountList().map(a => `<button type="button" data-amount="${a}" class="${a === amount ? 'is-on' : ''}">${fmt(a)} €</button>`).join('')}</div>
            <label class="donate-label" for="donate-custom">${esc(d.customLabel)}</label>
            <input id="donate-custom" class="donate-input" type="text" inputmode="decimal" autocomplete="off" value="${fmt(amount)}">
            <button type="button" class="donate-go" id="donate-go"></button>
            <div class="donate-methods">${lines(d.methods).map((m, i) => `<span>${ICONS[i % 2]}${esc(m)}</span>`).join('')}</div>
            <p class="donate-thanks">${esc(d.thanks)}</p>
            ${d.note ? `<p class="donate-note">${esc(d.note)}</p>` : ''}`;
            refresh();
        }

        function refresh() {
            body.querySelectorAll('[data-amount]').forEach(b => b.classList.toggle('is-on', Number(b.dataset.amount) === amount));
            const go = body.querySelector('#donate-go');
            if (!go) return;
            go.textContent = amount > 0 ? `${d.buttonLabel} ${fmt(amount)} €` : d.buttonLabel;
            go.disabled = !(amount > 0);
        }

        function setAmount(v) {
            const n = Number(String(v).replace(',', '.'));
            amount = isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
        }

        async function payView() {
            const monthly = mode === 'monthly';
            const valid = ibanValid(d.iban);
            const amountText = fmt(amount.toFixed(2)) + ' €' + (monthly ? ' / mes.' : '');
            const rows = valid ? [
                row('Príjemca', d.recipient, d.recipient),
                row('IBAN', prettyIban(d.iban), clean(d.iban)),
                row('Suma', amountText, amount.toFixed(2)),
                d.variableSymbol ? row('Variabilný symbol', d.variableSymbol, d.variableSymbol) : '',
                d.paymentMessage ? row('Správa pre príjemcu', d.paymentMessage, d.paymentMessage) : ''
            ].join('') : `<p class="dp-warn">${esc(d.popupNoIban)}</p>`;
            body.innerHTML = `
            <span class="donate-tag">${esc(monthly ? d.tabMonthly : d.tabOnce).toUpperCase()}</span>
            <h3>${esc(d.popupTitle)} · ${esc(amountText)}</h3>
            ${valid ? `<div class="dp-qr" id="dp-qr" aria-label="QR kód"></div>
            <p class="dp-hint">${esc(d.popupQrHint)}${monthly ? ' ' + esc(d.popupMonthlyHint) : ''}</p>
            <h4>${esc(d.popupManualTitle)}</h4>` : ''}
            <div class="dp-rows">${rows}</div>
            <p class="dp-thanks">${esc(d.popupThanks)}</p>
            <div class="dp-actions">
                <button type="button" class="dp-back">← Späť</button>
                <button type="button" class="hero-btn primary dp-close">${esc(d.popupClose)}</button>
            </div>`;
            overlay.querySelector('.story-modal').scrollTop = 0;
            if (valid) {
                const box = body.querySelector('#dp-qr');
                try {
                    await loadQr();
                    const text = window.DonateQR.payBySquare({
                        amount: Number(amount.toFixed(2)), iban: clean(d.iban), name: d.recipient,
                        variableSymbol: d.variableSymbol || '', note: d.paymentMessage || '', monthly
                    });
                    box.innerHTML = window.DonateQR.qrSvg(text);
                } catch (err) {
                    console.error('QR kód sa nepodarilo vytvoriť', err);
                    box.remove();
                    const h = body.querySelector('.dp-hint'); if (h) h.remove();
                }
            }
        }

        const close = () => { overlay.remove(); document.body.style.overflow = ''; document.removeEventListener('keydown', onKey); if (opener) opener.focus(); };
        const onKey = (ev) => { if (ev.key === 'Escape') close(); };

        overlay.addEventListener('click', (ev) => {
            if (ev.target === overlay || ev.target.closest('.story-modal-close, .dp-close')) { close(); return; }
            const tab = ev.target.closest('[data-mode]');
            if (tab) { mode = tab.dataset.mode; body.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('is-on', b === tab)); return; }
            const chip = ev.target.closest('[data-amount]');
            if (chip) { setAmount(chip.dataset.amount); body.querySelector('#donate-custom').value = fmt(amount); refresh(); return; }
            if (ev.target.closest('#donate-go') && amount > 0) { payView(); return; }
            if (ev.target.closest('.dp-back')) { formView(); return; }
            const c = ev.target.closest('.dp-copy');
            if (c) {
                const done = () => { const t = c.textContent; c.textContent = 'Skopírované'; c.classList.add('is-done'); setTimeout(() => { c.textContent = t; c.classList.remove('is-done'); }, 1400); };
                if (navigator.clipboard) navigator.clipboard.writeText(c.dataset.copy).then(done, done); else done();
            }
        });
        overlay.addEventListener('input', (ev) => {
            if (ev.target.id === 'donate-custom') { setAmount(ev.target.value); refresh(); }
        });

        formView();
        document.addEventListener('keydown', onKey);
        document.body.appendChild(overlay);
        document.body.style.overflow = 'hidden';
        overlay.querySelector('.story-modal-close').focus();
    }

    document.addEventListener('click', (e) => {
        const link = e.target.closest('[data-donate]');
        if (!link) return;
        e.preventDefault();
        const menu = document.querySelector('.nav-menu.active');
        if (menu) { menu.classList.remove('active'); const t = document.querySelector('.nav-toggle'); if (t) t.classList.remove('active'); }
        openDonate(link);
    });
})();
