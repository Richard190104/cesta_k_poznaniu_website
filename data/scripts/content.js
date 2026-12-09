// Renders page content from data/*.json (single source of truth)

function esc(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

// Plain text with line breaks -> HTML
function multiline(value) {
    return esc(value).replace(/\n/g, '<br>');
}

// Plain text -> <p> per paragraph (paragraphs are separated by an empty line)
function paragraphs(value) {
    return String(value == null ? '' : value)
        .split(/\n\s*\n/)
        .map(part => part.trim())
        .filter(Boolean)
        .map(part => '<p>' + multiline(part) + '</p>')
        .join('\n            ');
}

// „Text →" -> pevná medzera pred šípkou
function arrowText(t) {
    return esc(t).replace(/\s*→\s*$/, '&nbsp; →');
}

function loadJSON(name) {
    // no-cache: always revalidate, so admin edits show up as soon as GitHub Pages publishes them
    return fetch('data/' + name + '.json', { cache: 'no-cache' }).then(response => {
        if (!response.ok) throw new Error(name + '.json: ' + response.status);
        return response.json();
    });
}

// ===== Podujatia: dátum, najbližšie podujatie =====
const SK_MONTHS_GEN = ['januára', 'februára', 'marca', 'apríla', 'mája', 'júna', 'júla', 'augusta', 'septembra', 'októbra', 'novembra', 'decembra'];

// "2027-03-25" alebo "25. 3. 2027" -> Date (lokálna polnoc), inak null
function parseEventDate(value) {
    const s = String(value || '');
    let m = s.match(/^\s*(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    m = s.match(/(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/);
    if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
    return null;
}

// "25. marca 2027, 18:00"; pri neplatnom dátume vráti pôvodný text
function formatEventDate(ev) {
    const d = parseEventDate(ev.date);
    if (!d) return String(ev.date || '').trim();
    const time = String(ev.time || '').trim();
    return d.getDate() + '. ' + SK_MONTHS_GEN[d.getMonth()] + ' ' + d.getFullYear() + (time ? ', ' + time : '');
}

// podujatia s dátumom dnes alebo neskôr, od najbližšieho
function upcomingEvents(events) {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    return (Array.isArray(events) ? events : [])
        .map((ev) => ({ ev: ev, d: parseEventDate(ev.date) }))
        .filter((x) => x.d && x.d >= today)
        .sort((a, b) => a.d - b.d)
        .map((x) => x.ev);
}

function setSection(selector, html) {
    const el = document.querySelector(selector);
    if (el) el.innerHTML = html;
    return el;
}

function renderAbout(about) {
    setSection('#about .container', `
            <h2>${esc(about.title)}</h2>
            ${paragraphs(about.text)}
    `);
}

function renderServices(services) {
    setSection('#services .container', `
            <div class="services-content">
                <div class="services-text">
                    <h2>${esc(services.title)}</h2>
                    <h3>${esc(services.subtitle)}</h3>
                    ${paragraphs(services.text)}
                </div>
                <div>
                    <img src="${esc(services.image)}" alt="${esc(services.imageAlt)}" class="services-img">
                </div>
            </div>
    `);
}

function renderLectors(lectors) {
    const items = lectors.items.map(lector => `
                <article class="expert" tabindex="0">
                    <img src="${esc(lector.image)}" alt="${esc(lector.name)}" class="expert-img">
                    <div class="expert-info">
                        <h3>${esc(lector.name)}</h3>
                        <p>${esc(lector.short || lector.role)}</p>
                        <span class="expert-link">${arrowText(lectors.cardLink || 'Spoznať lektorku →')}</span>
                    </div>
                </article>`).join('');
    setSection('#lectors .experts-inner', `
            <div class="experts-head">
                <div class="experts-title">
                    <span class="experts-tag">${esc(lectors.tag || 'ĽUDIA, KTORÍ NÁS SPÁJAJÚ')}</span>
                    <h2>${esc(lectors.heading || 'Spoznajte našich odborníkov.')}</h2>
                </div>
                <a href="#lectors" class="experts-all">${arrowText(lectors.allLink || 'Všetci odborníci →')}</a>
            </div>
            <div class="experts-grid">${items}
            </div>
    `);
    initializeLectorPopups(lectors.items);
}

function renderBook(book, excerpts) {
    // Dáta pre čítačku knihy (data/scripts/book-reader.js)
    window.bookChapters = excerpts.items;
    window.bookMeta = book;

    const poems = excerpts.items.map(excerpt => `
                        <div id="${esc(excerpt.id)}">
                            <h4>${esc(excerpt.title)}</h4>
                            <div class="full-poem">
                                <p>${excerpt.text.replace(/\n/g, '<br>')}</p>${excerpt.author ? `
                                <div class="poem-author">- ${esc(excerpt.author)}</div>` : ''}
                            </div>
                        </div>`).join('\n');
    const quote = book.quote || String(book.preface || '').split('\n')[0];
    const author = String(book.author || '').replace(/["„“”]/g, '');
    setSection('#book .library-inner', `
            <div class="lib-cover-wrap">
                <div class="lib-cover" role="button" tabindex="0" aria-label="Otvoriť knihu: ${esc(book.coverTitle)}">
                    <span class="lib-cover-top">${esc(author.toUpperCase())}</span>
                    <span class="lib-cover-title">${esc(book.coverTitle)}</span>
                    <span class="lib-cover-sub">${esc(book.heading)}.</span>
                </div>
            </div>
            <div class="lib-text">
                <span class="lib-tag">${esc(book.tag || 'DIGITÁLNA KNIŽNICA')}</span>
                <h2>${esc(book.heading)}.</h2>
                <p class="lib-sub">${esc(book.coverTitle)} · „${esc(author)}“</p>
                <blockquote class="lib-quote">„${esc(quote)}“</blockquote>
                <p class="lib-body">${esc(book.intro || '')}</p>
                <button type="button" class="lib-btn">${arrowText(book.buttonLabel || 'Otvoriť sprievodcu →')}</button>
            </div>
            <div id="poem-data" style="display: none;">${poems}
            </div>
    `);
}

function renderEvents(events) {
    const eventsSection = document.getElementById('events-list');
    if (!eventsSection) return;
    eventsSection.innerHTML = '';
    if (events.length === 0) {
        eventsSection.innerHTML = '<p class="events-empty">Momentálne nemáme naplánované žiadne podujatia.</p>';
        return;
    }
    const cards = events.map((event, index) => `
                <article class="event-card" data-index="${index}">
                    <div class="event-date">
                        <span class="event-day">${esc(event.date)}</span>
                    </div>
                    <div class="event-content">
                        <h3 class="event-title">${esc(event.title)}</h3>
                        <p class="event-location">📍 ${esc(event.location)}</p>
                        <p class="event-description">${esc(event.description)}</p>
                        <button type="button" class="event-more">Viac informácií</button>
                    </div>
                </article>`).join('');
    eventsSection.innerHTML = `
            <div class="events-slider">
                <button type="button" class="slider-btn slider-btn-prev" aria-label="Predchádzajúce podujatia">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M15 18L9 12L15 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                    </svg>
                </button>
                <div class="events-track">${cards}
                </div>
                <button type="button" class="slider-btn slider-btn-next" aria-label="Ďalšie podujatia">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M9 18L15 12L9 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                    </svg>
                </button>
            </div>
    `;
    const slider = eventsSection.querySelector('.events-slider');
    slider.querySelectorAll('.event-card').forEach(card => {
        card.addEventListener('click', () => openEventPopup(events[Number(card.dataset.index)]));
    });
    initializeEventsSlider(slider);
}

// Horizontal scroll with snapping; arrows page by the number of visible cards.
function initializeEventsSlider(slider) {
    const track = slider.querySelector('.events-track');
    const prev = slider.querySelector('.slider-btn-prev');
    const next = slider.querySelector('.slider-btn-next');

    function update() {
        const max = track.scrollWidth - track.clientWidth;
        slider.classList.toggle('is-static', max <= 1);
        prev.disabled = track.scrollLeft <= 1;
        next.disabled = track.scrollLeft >= max - 1;
    }

    function page(direction) {
        const card = track.querySelector('.event-card');
        const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
        const step = card ? card.getBoundingClientRect().width + gap : track.clientWidth;
        const perView = Math.max(1, Math.round((track.clientWidth + gap) / step));
        track.scrollBy({ left: direction * step * perView, behavior: 'smooth' });
    }

    prev.addEventListener('click', () => page(-1));
    next.addEventListener('click', () => page(1));
    track.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
}

function openEventPopup(event) {
    const previousFocus = document.activeElement;
    const overlay = document.createElement('div');
    overlay.className = 'poem-popup-overlay';
    overlay.innerHTML = `
        <div class="poem-popup event-popup" role="dialog" aria-modal="true" aria-labelledby="event-popup-title">
            <button type="button" class="popup-close" aria-label="Zavrieť">×</button>
            <p class="event-popup-date">${esc(event.date)}</p>
            <h3 id="event-popup-title">${esc(event.title)}</h3>
            <p class="event-popup-location">📍 ${esc(event.location)}</p>
            <div class="event-popup-description">
                ${paragraphs(event.description)}
            </div>
        </div>
    `;

    function close() {
        overlay.remove();
        document.removeEventListener('keydown', onKeydown);
        if (previousFocus && previousFocus.focus) previousFocus.focus();
    }

    function onKeydown(e) {
        if (e.key === 'Escape') close();
    }

    overlay.addEventListener('click', e => {
        if (e.target === overlay) close();
    });
    overlay.querySelector('.popup-close').addEventListener('click', close);
    document.addEventListener('keydown', onKeydown);
    document.body.appendChild(overlay);
    overlay.querySelector('.popup-close').focus();
}

function contactsHtml(contacts) {
    const cards = contacts.items.map(person => `
                <article class="contact-person">
                    <span class="contact-role">${esc(person.short || person.role)}</span>
                    <h3>${esc(person.name)}</h3>
                    <span class="contact-phone">${esc(person.phone)}</span>
                    <a href="tel:${esc(person.phone.replace(/\s+/g, ''))}" class="contact-call">${arrowText(contacts.callLabel || 'Zavolať ↗')}</a>
                </article>`).join('\n');
    return `
            <div class="contact-head">
                <div class="contact-title">
                    <span class="contact-tag">${esc(contacts.tag || 'SME TU PRE VÁS')}</span>
                    <h2>${esc(contacts.heading || contacts.title)}</h2>
                </div>
                <p class="contact-lead">${multiline(contacts.lead || '')}</p>
            </div>
            <div class="contact-people">${cards}
            </div>
            <div class="contact-mail">
                <span>${esc(contacts.mailLabel || 'Radšej nám napíšete?')}</span>
                <a href="mailto:${esc(contacts.email || 'ozcestakpoznaniu@gmail.com')}">${esc(contacts.email || 'ozcestakpoznaniu@gmail.com')}</a>
            </div>
    `;
}

function logLoadError(name, error) {
    console.error('Nepodarilo sa načítať obsah (' + name + '):', error);
}

document.addEventListener('DOMContentLoaded', function() {
    // O nás: statický obsah podľa Figma dizajnu (index.html), about.json sa už nevykresľuje
    // loadJSON('about').then(renderAbout).catch(e => logLoadError('about', e));
    // O nás/Programy sú statické (Figma redesign)
    // loadJSON('services').then(renderServices).catch(e => logLoadError('services', e));
    loadJSON('lectors').then(renderLectors).catch(e => logLoadError('lectors', e));
    // Podujatia sú statické (Figma redesign)
    // loadJSON('events').then(renderEvents).catch(e => logLoadError('events', e));
    Promise.all([loadJSON('book'), loadJSON('excerpts')])
        .then(([book, excerpts]) => renderBook(book, excerpts))
        .catch(e => logLoadError('book', e));
    Promise.all([
        loadJSON('contacts').catch(e => { logLoadError('contacts', e); return null; }),
        loadJSON('general').catch(e => { logLoadError('general', e); return null; })
    ]).then(([contacts, general]) => {
        if (contacts) setSection('#contact .contact-inner', contactsHtml(contacts));
    });
});


// Popup „Viac o našom príbehu" — časová os z data/about.json (tlačidlo sa vykresľuje dynamicky, preto delegácia)
document.addEventListener('click', async (e) => {
    const btn = e.target.closest('#story-more');
    if (!btn) return;
    let about;
    try { about = await loadJSON('about'); } catch (err) { logLoadError('about', err); return; }
    const parts = String(about.text || '').split(/\s+-\s{2,}|\n+/).map(t => t.trim()).filter(Boolean);
    const steps = Array.isArray(about.timeline) && about.timeline.length ? about.timeline : null;
    const tagsOf = (step) => Array.isArray(step.tags) ? step.tags : String(step.tagsText || '').split('\n').map(t => t.trim()).filter(Boolean);
    const body = steps
        ? `<ol class="story-timeline">${steps.map((step, i) => { const tags = tagsOf(step); return `
                <li style="--i:${i}">
                    <span class="tl-dot">${i + 1}</span>
                    <h4>${esc(step.title)}</h4>
                    <p>${esc(step.text)}</p>${tags.length ? `
                    <div class="tl-tags">${tags.map(t => `<span>${esc(t)}</span>`).join('')}</div>` : ''}
                </li>`; }).join('')}
            </ol>`
        : parts.map(t => `<p>${esc(t)}</p>`).join('');
    const overlay = document.createElement('div');
    overlay.className = 'story-modal-overlay';
    overlay.innerHTML = `
        <div class="story-modal" role="dialog" aria-modal="true" aria-label="${esc(about.popupTag || 'Náš príbeh')}">
            <button type="button" class="story-modal-close" aria-label="Zavrieť">×</button>
            <span class="story-tag">${esc(about.popupTag || 'NÁŠ PRÍBEH')}</span>
            <h3>${esc(about.popupTitle || about.title || 'O nás')}</h3>
            ${body}
        </div>`;
    const close = () => { overlay.remove(); document.body.style.overflow = ''; document.removeEventListener('keydown', onKey); btn.focus(); };
    const onKey = (ev) => { if (ev.key === 'Escape') close(); };
    overlay.addEventListener('click', (ev) => { if (ev.target === overlay || ev.target.closest('.story-modal-close')) close(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);
    document.body.style.overflow = 'hidden';
    overlay.querySelector('.story-modal-close').focus();
});

// Popup témy z „Programov“ (Preskúmať tému) — text z data/services.json
document.addEventListener('click', async (e) => {
    const btn = e.target.closest('.program-link[data-topic]');
    if (!btn) return;
    e.preventDefault();
    let data;
    try { data = await loadJSON('services'); } catch (err) { logLoadError('services', err); return; }
    const idx = Array.from(document.querySelectorAll('.program-link[data-topic]')).indexOf(btn);
    const item = (data.items || [])[idx];
    if (!item) return;
    const paras = String(item.detail || item.text || '').split(/\n+/).map(t => t.trim()).filter(Boolean);
    const overlay = document.createElement('div');
    overlay.className = 'story-modal-overlay';
    overlay.innerHTML = `
        <div class="story-modal topic-modal" role="dialog" aria-modal="true" aria-label="${esc(item.title)}">
            <button type="button" class="story-modal-close" aria-label="Zavrieť">×</button>
            <span class="story-tag">${esc(item.tag)}</span>
            <h3>${esc(item.title)}</h3>
            ${paras.map(t => `<p>${esc(t)}</p>`).join('')}
            <a href="#contact" class="hero-btn primary topic-cta" data-close-topic>${esc(data.popupButton || 'Napíšte nám')}&nbsp; →</a>
        </div>`;
    const close = () => { overlay.remove(); document.body.style.overflow = ''; document.removeEventListener('keydown', onKey); };
    const onKey = (ev) => { if (ev.key === 'Escape') close(); };
    overlay.addEventListener('click', (ev) => {
        if (ev.target === overlay || ev.target.closest('.story-modal-close')) { close(); return; }
        const cta = ev.target.closest('[data-close-topic]');
        if (cta) {
            ev.preventDefault();
            close();
            const t = document.getElementById('contact');
            const nav = document.querySelector('nav');
            if (t) window.scrollTo({ top: t.getBoundingClientRect().top + window.scrollY - (nav ? nav.offsetHeight : 0), behavior: 'smooth' });
        }
    });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);
    document.body.style.overflow = 'hidden';
    overlay.querySelector('.story-modal-close').focus();
});

// ===== Popup „Pripravované podujatia" — lístky, ktoré postupne vyskočia =====
(function () {
    const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MÁJ', 'JÚN', 'JÚL', 'AUG', 'SEP', 'OKT', 'NOV', 'DEC'];
    const NAMES = { 'január': 0, 'januára': 0, 'február': 1, 'februára': 1, 'marec': 2, 'marca': 2, 'apríl': 3, 'apríla': 3, 'máj': 4, 'mája': 4, 'jún': 5, 'júna': 5, 'júl': 6, 'júla': 6, 'august': 7, 'augusta': 7, 'september': 8, 'septembra': 8, 'október': 9, 'októbra': 9, 'november': 10, 'novembra': 10, 'december': 11, 'decembra': 11 };

    // z textu „25. október 2025" / „25.10.2025" vytiahne deň a mesiac pre odznak na lístku
    function dayMonth(text) {
        const t = String(text || '').toLowerCase();
        let m = t.match(/(\d{1,2})\s*\.\s*(\d{1,2})\s*\./);
        if (m && +m[2] >= 1 && +m[2] <= 12) return { day: m[1], month: MONTHS[+m[2] - 1] };
        m = t.match(/(\d{1,2})\s*\.\s*([a-záäčďéíĺľňóôŕšťúýž]+)/i);
        if (m && NAMES[m[2]] !== undefined) return { day: m[1], month: MONTHS[NAMES[m[2]]] };
        return null;
    }

    function ticket(ev, i, m) {
        const pd = parseEventDate(ev.date);
        const dm = pd ? { day: String(pd.getDate()), month: MONTHS[pd.getMonth()] } : dayMonth(ev.date);
        const dateText = formatEventDate(ev);
        const stub = dm
            ? `<span class="tk-day">${esc(dm.day)}</span><span class="tk-month">${esc(dm.month)}</span>`
            : `<span class="tk-soon">${ev.soon ? 'SKORO' : '✦'}</span>`;
        const meta = [dateText ? `<span>🗓&nbsp;${esc(dateText)}</span>` : '', ev.location ? `<span>📍&nbsp;${esc(ev.location)}</span>` : ''].filter(Boolean).join('');
        const desc = ev.description ? `<p>${esc(String(ev.description).split(/\n\s*\n/)[0])}</p>` : '';
        return `
            <article class="tk" style="--i:${i}">
                <div class="tk-stub">${stub}</div>
                <div class="tk-body">
                    <h4>${esc(ev.title)}</h4>
                    ${meta ? `<div class="tk-meta">${meta}</div>` : ''}
                    ${desc}
                    <a href="#contact" class="tk-btn" data-close-popup>${arrowText((m && m.popupButton) || 'Registrovať sa →')}</a>
                </div>
            </article>`;
    }

    async function openEventsPopup(trigger) {
        let events = [];
        try { events = await loadJSON('events'); } catch (e) { logLoadError('events', e); }
        const m = window.siteMeetings || {};
        const dated = upcomingEvents(events);
        const undated = (Array.isArray(events) ? events : []).filter((ev) => !parseEventDate(ev.date));
        events = dated.concat(undated);
        if (!events.length) {
            events = [{
                soon: true,
                title: 'Ďalšie podujatia pripravujeme',
                date: 'Termín oznámime čoskoro',
                location: 'Slovensko',
                description: 'Konkrétne termíny a miesta zverejníme čoskoro. Sledujte nás alebo nám napíšte.'
            }];
        }
        const popupYear = dated.length ? parseEventDate(dated[0].date).getFullYear() : new Date().getFullYear();
        const overlay = document.createElement('div');
        overlay.className = 'evp-overlay';
        overlay.innerHTML = `
            <div class="evp" role="dialog" aria-modal="true" aria-label="Pripravované podujatia">
                <span class="evp-bubble evp-b1"></span><span class="evp-bubble evp-b2"></span><span class="evp-bubble evp-b3"></span>
                <button type="button" class="evp-close" aria-label="Zavrieť">×</button>
                <header class="evp-head">
                    <span class="evp-year" aria-hidden="true">${esc(popupYear)}</span>
                    <span class="evp-tag">${esc(m.popupTag || 'PRIPRAVUJEME')}</span>
                    <h3>${esc(m.popupTitle || 'Čo nás čaká na ceste.')}</h3>
                    <svg class="evp-path" viewBox="0 0 320 16" preserveAspectRatio="none" aria-hidden="true"><path d="M2 9 C 30 2, 44 15, 76 8 S 126 2, 160 9 S 214 15, 248 7 S 296 3, 318 9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="3 7"/></svg>
                </header>
                <div class="evp-list">${events.map((ev, i) => ticket(ev, i, m)).join('')}</div>
                <footer class="evp-foot">
                    <span>${esc(m.popupFoot || 'Ďalšie termíny pridávame priebežne.')}</span>
                    <a href="#contact" data-close-popup>${arrowText(m.popupFootLink || 'Napíšte nám, dáme vám vedieť →')}</a>
                </footer>
            </div>`;
        const close = () => {
            overlay.classList.add('evp-out');
            document.removeEventListener('keydown', onKey);
            setTimeout(() => { overlay.remove(); document.body.style.overflow = ''; if (trigger && trigger.focus) trigger.focus(); }, 260);
        };
        const onKey = (e) => { if (e.key === 'Escape') close(); };
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay || e.target.closest('.evp-close')) { close(); return; }
            const link = e.target.closest('[data-close-popup]');
            if (link) {
                // popup zamyká scroll stránky, preto najprv zatvoriť a až potom odskrolovať na cieľ
                e.preventDefault();
                const target = document.querySelector(link.getAttribute('href'));
                close();
                if (target) {
                    setTimeout(() => {
                        const nav = document.querySelector('.navbar');
                        const offset = nav ? nav.offsetHeight : 0;
                        window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - offset, behavior: 'smooth' });
                    }, 300);
                }
            }
        });
        document.addEventListener('keydown', onKey);
        document.body.appendChild(overlay);
        document.body.style.overflow = 'hidden';
        overlay.querySelector('.evp-close').focus();
    }

    document.addEventListener('click', (e) => {
        const t = e.target.closest('[data-events-popup]');
        if (!t) return;
        e.preventDefault();
        openEventsPopup(t);
    });
})();
