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

function loadJSON(name) {
    // no-cache: always revalidate, so admin edits show up as soon as GitHub Pages publishes them
    return fetch('data/' + name + '.json', { cache: 'no-cache' }).then(response => {
        if (!response.ok) throw new Error(name + '.json: ' + response.status);
        return response.json();
    });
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
                        <div class="lector-item">
                            <img src="${esc(lector.image)}" alt="${esc(lector.name)}" class="lector-img">
                            <h3>${esc(lector.name)}</h3>
                            <p>${esc(lector.role)}</p>
                            <div class="lector-click-indicator">
                                <span>Viac informácií</span>
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M9 18L15 12L9 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                </svg>
                            </div>
                        </div>`).join('');
    setSection('#lectors .container', `
            <h2>${esc(lectors.title)}</h2>
            <p>${esc(lectors.subtitle)}</p>
            <div class="lectors-slider">
                <button class="slider-btn slider-btn-prev" aria-label="Predchádzajúci lektor">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M15 18L9 12L15 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                    </svg>
                </button>
                <div class="lectors-wrapper">
                    <div class="lectors-list">${items}
                    </div>
                </div>
                <button class="slider-btn slider-btn-next" aria-label="Nasledujúci lektor">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M9 18L15 12L9 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                    </svg>
                </button>
            </div>
    `);
    initializeLectorsSlider();
    initializeLectorPopups(lectors.items);
}

function renderBook(book, excerpts) {
    const cards = excerpts.items.map(excerpt => `
                        <div class="poem-glimpse-card" onclick="openPoemPopup('${esc(excerpt.id)}')">
                            <div class="glimpse-icon">${esc(excerpt.icon)}</div>
                            <div class="glimpse-content">
                                <h5>${esc(excerpt.title)}</h5>
                            </div>
                            <div class="glimpse-more">Čítať viac</div>
                        </div>`).join('\n');
    const poems = excerpts.items.map(excerpt => `
                        <div id="${esc(excerpt.id)}">
                            <h4>${esc(excerpt.title)}</h4>
                            <div class="full-poem">
                                <p>${excerpt.text.replace(/\n/g, '<br>')}</p>${excerpt.author ? `
                                <div class="poem-author">- ${esc(excerpt.author)}</div>` : ''}
                            </div>
                        </div>`).join('\n');
    setSection('#book .container', `
            <div class="book-content">
                <div class="book-description">
                    <h2>${esc(book.heading)} <br><br></h2>

                    <p><b>sprievodca</b> :   ${esc(book.guide)}</p>
                    <p><b>autor</b> : ${esc(book.author)}</p>

                    <h4>${esc(book.prefaceTitle)}</h4>
                    <p>${multiline(book.preface)}</p>
                </div>

                <div class="book-image">
                    <div class="book-cover">
                        <div class="book-spine"></div>
                        <div class="book-front">
                            <div class="book-title">${esc(book.coverTitle)}</div>
                            <div class="book-decoration">📖</div>
                        </div>
                    </div>
                </div>

                <div class="book-poems-section">
                    <div class="poems-glimpse">${cards}
                    </div>

                    <div id="poem-data" style="display: none;">${poems}
                    </div>
                </div>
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
    const cards = contacts.items.map((person, index) => `
                <div class="contact-card${person.featured ? ' featured' : ''}">
                    <div class="contact-info">
                        <h3>${esc(person.name)}</h3>

                        <div class="contact-details">
                            <div class="contact-item">
                                <div class="contact-icon">📱</div>
                                <span>${esc(person.phone)}</span>
                            </div>
                        </div>

                        <div class="contact-description" id="contact-description-${index}" style="display: none;">
                            <p>${esc(person.role)}</p>
                            <p>${esc(person.description)}</p>
                        </div>

                        <div class="contact-actions">
                            <button class="contact-btn primary" onclick="toggleDescription('contact-description-${index}')">
                                <span>Viac informácií</span>
                            </button>
                            <a href="tel:${esc(person.phone.replace(/\s+/g, ''))}" class="contact-btn secondary">
                                <span>Zavolať</span>
                            </a>
                        </div>
                    </div>
                </div>`).join('\n');
    return `
            <h2>${esc(contacts.title)}</h2>
            <h4>${esc(contacts.subtitle)}</h4>

            <div class="contact-grid">${cards}
            </div>
    `;
}

function generalHtml(general) {
    const org = general.organization;
    return `
            <div class="general-contact">
                <div class="general-contact-content">
                    <h3>${esc(general.title)}</h3>
                    <div class="general-info">
                        <div class="info-item">
                            <div class="info-icon">🏢</div>
                            <div>
                                <strong>Adresa:</strong>
                                <span>${esc(general.address)}</span>
                            </div>
                        </div>
                        <div class="info-item">
                            <div class="info-icon">🌐</div>
                            <div>
                                <strong>Web:</strong>
                                <span>${esc(general.web)}</span>
                            </div>
                        </div>
                        <div class="info-item">
                            <div class="info-icon">📧</div>
                            <div>
                                <strong>Všeobecný email:</strong>
                                <span>${esc(general.email)}</span>
                            </div>
                        </div>
                    </div>
                    <div class="info-item">
                        <div>
                            <span>${esc(org.name)} <br></span>
                            <span>${esc(org.street)} <br></span>
                            <span>${esc(org.city)} <br></span>
                            <span>IČO: ${esc(org.ico)}</span>
                        </div>
                    </div>
                </div>
            </div>
    `;
}

function logLoadError(name, error) {
    console.error('Nepodarilo sa načítať obsah (' + name + '):', error);
}

document.addEventListener('DOMContentLoaded', function() {
    loadJSON('about').then(renderAbout).catch(e => logLoadError('about', e));
    loadJSON('services').then(renderServices).catch(e => logLoadError('services', e));
    loadJSON('lectors').then(renderLectors).catch(e => logLoadError('lectors', e));
    loadJSON('events').then(renderEvents).catch(e => logLoadError('events', e));
    Promise.all([loadJSON('book'), loadJSON('excerpts')])
        .then(([book, excerpts]) => renderBook(book, excerpts))
        .catch(e => logLoadError('book', e));
    Promise.all([
        loadJSON('contacts').catch(e => { logLoadError('contacts', e); return null; }),
        loadJSON('general').catch(e => { logLoadError('general', e); return null; })
    ]).then(([contacts, general]) => {
        setSection('#contact .container', (contacts ? contactsHtml(contacts) : '') + (general ? generalHtml(general) : ''));
    });
});
