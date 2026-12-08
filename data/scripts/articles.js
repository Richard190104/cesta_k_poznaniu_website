// Články: sekcia na hlavnej stránke (3 najnovšie + odkaz) a stránka articles.html (všetky, po 20 na stranu).
// Údaje z data/articles.json, najnovšie hore.
(function () {
    const home = document.getElementById('articles');
    const page = document.getElementById('articles-all');
    if (!home && !page) return;
    const PER_PAGE = 20;
    const has = (v) => v != null && String(v).trim() !== '';
    const safeUrl = (u) => String(u || '').replace(/["<>\s]/g, (c) => encodeURIComponent(c));
    let data = null, sorted = [];

    function timeOf(a) {
        const s = String(a.date || '');
        let m = s.match(/(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/);
        if (m) return Date.UTC(+m[3], +m[2] - 1, +m[1]);
        m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
        if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3]);
        return 0;
    }
    // najnovšie hore; pri rovnakom dátume zostáva poradie zo zoznamu
    function prepare(items) {
        return (items || []).map((a, i) => ({ a: a, i: i, t: timeOf(a) }))
            .sort((x, y) => (y.t - x.t) || (x.i - y.i)).map((x) => x.a);
    }

    function card(a, i) {
        return `
        <article class="art-card">
            ${has(a.image) ? `<img class="art-img" src="${esc(safeUrl(a.image))}" alt="" loading="lazy">` : ''}
            <div class="art-body">
                <div class="art-meta">${has(a.tag) ? `<span class="art-tag">${esc(a.tag)}</span>` : ''}${has(a.date) ? `<span class="art-date">${esc(a.date)}</span>` : ''}</div>
                <h3>${esc(a.title)}</h3>
                <p>${esc(a.excerpt)}</p>
                <button type="button" class="art-more" data-article="${i}">${arrowText(data.readMore || 'Čítať viac →')}</button>
            </div>
        </article>`;
    }

    function openArticle(a, opener) {
        const paras = String(a.body || a.excerpt || '').split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean);
        const overlay = document.createElement('div');
        overlay.className = 'story-modal-overlay';
        overlay.innerHTML = `
        <div class="story-modal article-modal" role="dialog" aria-modal="true" aria-label="${esc(a.title)}">
            <button type="button" class="story-modal-close" aria-label="Zavrieť">×</button>
            ${has(a.image) ? `<img class="art-modal-img" src="${esc(safeUrl(a.image))}" alt="">` : ''}
            <div class="art-meta">${has(a.tag) ? `<span class="art-tag">${esc(a.tag)}</span>` : ''}${has(a.date) ? `<span class="art-date">${esc(a.date)}</span>` : ''}</div>
            <h3>${esc(a.title)}</h3>
            ${paras.map((t) => `<p>${multiline(t)}</p>`).join('')}
            <button type="button" class="hero-btn primary art-close">${esc(data.close || 'Zavrieť')}</button>
        </div>`;
        const close = () => { overlay.remove(); document.body.style.overflow = ''; document.removeEventListener('keydown', onKey); if (opener) opener.focus(); };
        const onKey = (ev) => { if (ev.key === 'Escape') close(); };
        overlay.addEventListener('click', (ev) => { if (ev.target === overlay || ev.target.closest('.story-modal-close, .art-close')) close(); });
        document.addEventListener('keydown', onKey);
        document.body.appendChild(overlay);
        document.body.style.overflow = 'hidden';
        overlay.querySelector('.story-modal-close').focus();
    }

    // ---- hlavná stránka ----
    function renderHome() {
        if (!sorted.length) { home.hidden = true; return; }
        home.hidden = false;
        const limit = Math.max(1, parseInt(data.visibleCount, 10) || 3);
        const shown = sorted.slice(0, limit);
        home.innerHTML = `
        <div class="articles-inner">
            <div class="articles-head">
                <div class="articles-title">
                    ${has(data.tag) ? `<span class="articles-tag">${esc(data.tag)}</span>` : ''}
                    <h2>${multiline(data.heading)}</h2>
                </div>
                ${has(data.lead) ? `<p class="articles-lead">${esc(data.lead)}</p>` : ''}
            </div>
            <div class="articles-grid">${shown.map((a) => card(a, sorted.indexOf(a))).join('')}</div>
            <a class="articles-toggle" href="articles.html">${arrowText(data.showAll || 'Všetky články →')}</a>
        </div>`;
    }

    // ---- stránka všetkých článkov ----
    function pageNo() {
        const n = parseInt(new URLSearchParams(location.search).get('page'), 10);
        return n > 0 ? n : 1;
    }
    function pagesList(cur, total) {
        const set = new Set([1, total, cur - 1, cur, cur + 1]);
        const nums = Array.from(set).filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
        const out = [];
        nums.forEach((n, k) => { if (k && n - nums[k - 1] > 1) out.push('…'); out.push(n); });
        return out;
    }
    function renderPage(p, push) {
        const total = Math.max(1, Math.ceil(sorted.length / PER_PAGE));
        const cur = Math.min(Math.max(1, p), total);
        const slice = sorted.slice((cur - 1) * PER_PAGE, cur * PER_PAGE);
        const nav = total > 1 ? `
            <nav class="art-pager" aria-label="Stránkovanie">
                <button type="button" data-page="${cur - 1}" ${cur === 1 ? 'disabled' : ''}>← ${esc(data.prev || 'Predchádzajúca')}</button>
                <span class="art-pages">${pagesList(cur, total).map((n) => n === '…' ? '<span class="art-gap">…</span>' : `<button type="button" data-page="${n}" class="${n === cur ? 'is-on' : ''}" ${n === cur ? 'aria-current="page"' : ''}>${n}</button>`).join('')}</span>
                <button type="button" data-page="${cur + 1}" ${cur === total ? 'disabled' : ''}>${esc(data.next || 'Ďalšia')} →</button>
            </nav>` : '';
        page.innerHTML = `
        <div class="articles-inner">
            <a class="art-back" href="index.html#articles">← ${esc(data.back || 'Späť na hlavnú stránku')}</a>
            <div class="articles-head">
                <div class="articles-title">
                    ${has(data.tag) ? `<span class="articles-tag">${esc(data.tag)}</span>` : ''}
                    <h1>${esc(data.pageTitle || 'Všetky články')}</h1>
                </div>
                ${has(data.pageLead) ? `<p class="articles-lead">${esc(data.pageLead)}</p>` : ''}
            </div>
            ${slice.length ? `<div class="articles-grid">${slice.map((a) => card(a, sorted.indexOf(a))).join('')}</div>` : `<p class="art-empty">${esc(data.empty || 'Zatiaľ tu nie sú žiadne články.')}</p>`}
            ${nav}
        </div>`;
        if (push) {
            const url = cur === 1 ? 'articles.html' : 'articles.html?page=' + cur;
            history.pushState({ page: cur }, '', url);
            window.scrollTo({ top: 0 });
        }
    }

    const root = home || page;
    root.addEventListener('click', (e) => {
        const more = e.target.closest('[data-article]');
        if (more) { const a = sorted[Number(more.dataset.article)]; if (a) openArticle(a, more); return; }
        const pg = e.target.closest('[data-page]');
        if (pg && page && !pg.disabled) renderPage(Number(pg.dataset.page), true);
    });
    if (page) window.addEventListener('popstate', () => { if (data) renderPage(pageNo(), false); });

    if (home) home.hidden = true;
    loadJSON('articles').then((d) => {
        data = d; sorted = prepare(d.items);
        if (home) renderHome(); else { document.title = (d.pageTitle || 'Všetky články') + ' – Cesta k poznaniu'; renderPage(pageNo(), false); }
    }).catch((err) => { console.warn('articles.json', err); });
})();
