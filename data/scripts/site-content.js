// Úvod, Oblasti, O nás, Programy, Podujatia (karta), Časté otázky a Pätička: texty z data/*.json.
// Statické HTML v index.html slúži ako záloha (bez JS / pri chybe načítania); keď sú dáta k dispozícii, nahradí sa.
// Používa esc(), multiline(), loadJSON() z content.js.
(function () {
    'use strict';

    const $ = (s) => document.querySelector(s);
    const has = (v) => v != null && String(v).trim() !== '';
    const val = (v, d) => (has(v) ? v : d);
    // „Text →" -> pevná medzera pred šípkou, aby sa šípka nezalomila na nový riadok
    const arrow = (t) => esc(t).replace(/\s*→\s*$/, '&nbsp; →');
    const safeUrl = (u) => String(u || '').replace(/["<>\s]/g, (c) => encodeURIComponent(c));
    // vnútorné odkazy (#sekcia) alebo http(s)/mailto/tel; všetko ostatné sa zahodí
    const safeHref = (h) => (/^(#[\w-]*|https?:\/\/|mailto:|tel:)/i.test(String(h || '')) ? esc(h) : '#');

    function renderHero(h) {
        const box = $('.main-top');
        if (!h || !box) return;
        box.innerHTML = `
            <span class="main-top-tag">${esc(h.tag)}</span>
            <h1>${esc(h.title)}</h1>
            <div class="hero-subtitle">${esc(h.subtitle)}</div>
            <p>${esc(h.text)}</p>
            <div class="hero-actions">
                <a href="#events" class="hero-btn primary" data-events-popup>${arrow(h.primaryBtn)}</a>
                <a href="#about" class="hero-btn secondary">${esc(h.secondaryBtn)}</a>
            </div>
            <span class="hero-note">${esc(h.note)}</span>`;
        const bg = $('#home');
        if (bg && has(h.image)) bg.style.backgroundImage = 'url("' + safeUrl(h.image) + '")';
    }

    function renderAreas(list) {
        const box = $('#areas');
        if (!Array.isArray(list) || !list.length || !box) return;
        box.innerHTML = list.map((a, i) => `
        <article class="area"><span class="area-num">${String(i + 1).padStart(2, '0')}</span><h3>${esc(a.title)}</h3><p>${esc(a.text)}</p><a href="${safeHref(a.link)}">${arrow(a.linkLabel)}</a></article>`).join('');
    }

    function renderStory(about) {
        const box = $('#about .story-inner');
        if (!about || !has(about.heading) || !box) return;
        box.innerHTML = `
            <img class="story-photo" src="${esc(val(about.photo, 'data/images/main-bg.jpg'))}" alt="${esc(about.photoAlt)}">
            <div class="story-text">
                <span class="story-tag">${esc(about.tag)}</span>
                <h2>${multiline(about.heading)}</h2>
                <p class="story-lead">${esc(about.lead)}</p>
                <p class="story-body">${esc(about.body)}</p>
                <p class="story-quote">${esc(about.quote)}</p>
                <button type="button" class="story-link" id="story-more">${arrow(about.linkLabel)}</button>
            </div>`;
    }

    function renderPrograms(s) {
        const box = $('#services');
        if (!s || !Array.isArray(s.items) || !s.items.length || !box || !has(s.heading)) return;
        box.innerHTML = `
        <div class="programs-head">
            <div class="programs-title">
                <span class="programs-tag">${esc(s.tag)}</span>
                <h2>${multiline(s.heading)}</h2>
            </div>
            <p class="programs-intro">${esc(s.intro)}</p>
        </div>
        <div class="programs-grid">${s.items.map((p) => `
            <article class="program">
                <span class="program-tag">${esc(p.tag)}</span>
                <h3>${esc(p.title)}</h3>
                <p>${esc(p.text)}</p>
                <a href="#lectors" class="program-link" data-topic>${arrow(p.linkLabel || 'Preskúmať tému →')}</a>
            </article>`).join('')}
        </div>`;
    }

    // Najbližšie podujatie sa berie automaticky z data/events.json (najskorší dnešný alebo budúci dátum).
    function renderMeetings(m, events) {
        const box = $('#events');
        if (!m || !has(m.title) || !box) return;
        const next = upcomingEvents(events)[0] || null;
        const year = next ? parseEventDate(next.date).getFullYear() : new Date().getFullYear();
        const firstPara = (t) => String(t || '').split(/\n\s*\n/)[0].trim();
        const facts = next
            ? [['TERMÍN', formatEventDate(next)], ['MIESTO', next.location], ['VSTUP', next.entry]].filter((f) => has(f[1]))
            : [];
        const card = next ? `
                <article class="meeting-card">
                    <img src="data/images/events-map.png" alt="Mapa miesta stretnutia" class="meeting-img">
                    <div class="meeting-detail">
                        <span class="meeting-tag">NAJBLIŽŠIE STRETNUTIE</span>
                        <h3>${esc(next.title)}</h3>
                        <p>${esc(firstPara(next.description))}</p>
                        <hr>
                        <dl class="meeting-facts">${facts.map((f) => `
                            <div><dt>${f[0]}</dt><dd>${esc(f[1])}</dd></div>`).join('')}
                        </dl>
                        <a href="#contact" class="meeting-btn">${arrow('Registrovať sa →')}</a>
                    </div>
                </article>` : `
                <article class="meeting-card meeting-empty">
                    <img src="data/images/events-map.png" alt="" class="meeting-img">
                    <div class="meeting-detail">
                        <span class="meeting-tag">PRIPRAVUJEME</span>
                        <h3>Ďalšie podujatia pripravujeme</h3>
                        <p>Konkrétne termíny a miesta zverejníme čoskoro. Sledujte nás alebo nám napíšte.</p>
                        <a href="#contact" class="meeting-btn">${arrow('Napíšte nám →')}</a>
                    </div>
                </article>`;
        box.innerHTML = `
        <div class="meetings-head">
            <div class="meetings-title">
                <span class="meetings-tag">${esc(m.tag)}</span>
                <h2>${esc(m.title)}</h2>
            </div>
            <a href="#events" class="meetings-all" data-events-popup>${arrow(m.allLink)}</a>
        </div>
        <div class="meetings-year">
            <div class="year-side">
                <span class="year-num">${esc(year)}</span>
                <span class="year-label">${esc(next ? 'PRIPRAVUJEME' : 'ČOSKORO')}</span>
                <span class="year-place">${esc(next && has(next.location) ? next.location : 'Slovensko')}</span>
            </div>
            <div class="year-main">${card}
            </div>
        </div>`;
        window.siteMeetings = m;
    }

    function renderFaq(faq, items) {
        const box = $('#faq');
        if (!faq || !Array.isArray(items) || !items.length || !box || !has(faq.title)) return;
        box.innerHTML = `
        <div class="faq-side">
            <span class="faq-tag">${esc(faq.tag)}</span>
            <h2>${multiline(faq.title)}</h2>
            <p>${multiline(faq.text)}</p>
            <a href="#contact" class="faq-link">${arrow(faq.linkLabel)}</a>
        </div>
        <div class="faq-list">${items.map((q, i) => `
            <details class="faq-item"${i === 0 ? ' open' : ''}>
                <summary>${esc(q.question)}</summary>
                <p>${multiline(q.answer)}</p>
            </details>`).join('')}
        </div>`;
    }

    function renderFooter(general) {
        const f = general && general.footer;
        const box = $('.site-footer');
        if (!f || !box) return;
        const org = general.organization || {};
        const addr = document.getElementById('footer-address');
        box.querySelector('.footer-name').textContent = val(f.name, 'Cesta k poznaniu');
        box.querySelector('.footer-org').textContent = val(f.orgLabel, '');
        box.querySelector('.footer-brand p').innerHTML = multiline(f.tagline);
        box.querySelector('.footer-col strong').textContent = val(f.discoverTitle, 'Objavujte');
        const orgTitle = box.querySelectorAll('.footer-col strong')[1];
        if (orgTitle && has(org.name)) orgTitle.textContent = org.name;
        if (addr) addr.innerHTML = `${esc(org.street)}<br>${esc(org.city)}<br>Slovensko<br><br>IČO: ${esc(org.ico)}`;
        const bottom = box.querySelector('.footer-bottom');
        bottom.querySelector('span').textContent = val(f.copyright, '');
        const legal = bottom.querySelectorAll('.footer-legal a');
        if (legal[0]) legal[0].textContent = val(f.privacyLabel, legal[0].textContent);
        if (legal[1]) legal[1].textContent = val(f.cookiesLabel, legal[1].textContent);
        if (legal[0] && has(f.privacyUrl)) legal[0].setAttribute('href', f.privacyUrl);
        if (legal[1] && has(f.cookiesUrl)) legal[1].setAttribute('href', f.cookiesUrl);
    }

    function renderNav(general) {
        const n = general && general.nav;
        if (n) {
            const map = { '#home': n.home, '#about': n.about, '#services': n.areas, '#lectors': n.experts, '#articles': n.articles, '#events': n.events, '#book': n.library, '#contact': n.contact };
            Object.keys(map).forEach((href) => {
                const a = document.querySelector('.nav-menu .nav-link[href="' + href + '"]');
                if (a && has(map[href])) a.textContent = map[href];
            });
            const d = document.querySelector('.nav-menu [data-donate]');
            if (d && has(n.donate)) d.textContent = n.donate;
        }
        const l = general && general.logo;
        const logo = document.querySelector('.nav-logo');
        if (l && logo) {
            const t = logo.querySelector('.logo-title'); if (t && has(l.title)) t.textContent = l.title;
            const o = logo.querySelector('.logo-org'); if (o && has(l.org)) { const svg = o.querySelector('svg'); o.textContent = l.org; if (svg) o.insertBefore(svg, o.firstChild); }
            const s = logo.querySelector('.logo-sub'); if (s && has(l.sub)) s.textContent = l.sub;
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        const safe = (name) => loadJSON(name).catch((e) => { console.warn('site-content:', name, e.message); return null; });
        Promise.all([safe('home'), safe('about'), safe('services'), safe('general'), safe('events')]).then(([home, about, services, general, events]) => {
            if (home) {
                renderHero(home.hero);
                renderAreas(home.areas);
                renderMeetings(home.meetings, events);
                renderFaq(home.faq, home.faqItems);
            }
            renderStory(about);
            renderPrograms(services);
            renderFooter(general);
            renderNav(general);
        });
    });
})();
