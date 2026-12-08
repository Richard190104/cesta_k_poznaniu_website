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
    const MAX_IMAGE_SIDE = 1600;
    const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
    const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

    // Editable sections
    //
    // fields: fields of the JSON object ("a.b" for nested objects)
    // list:   repeatable items; key = property with the array (null = the file itself is the array)
    // Field types: text, textarea, richtext (tags), image, checkbox. Fields are required unless required: false.

    const BOLD_ITALIC = [['b', 'B', 'Tučné'], ['i', 'I', 'Kurzíva']];
    const STRONG_EM = [['strong', 'B', 'Tučné'], ['em', 'I', 'Kurzíva']];
    const PARAGRAPH_HELP = 'Nový odsek začnete prázdnym riadkom.';

    const EDITORS = {
        events: {
            label: 'Podujatia',
            file: 'events',
            list: {
                key: null,
                itemLabel: 'Podujatie',
                addLabel: 'Pridať podujatie',
                title: item => [item.title, item.date].filter(Boolean).join(' – '),
                newItem: () => ({ title: '', date: '', location: '', description: '' }),
                fields: [
                    { key: 'title', label: 'Názov', type: 'text', maxLength: 300 },
                    { key: 'date', label: 'Dátum', type: 'text', maxLength: 100, placeholder: 'napr. 25. október 2025' },
                    { key: 'location', label: 'Miesto', type: 'text', maxLength: 300 },
                    { key: 'description', label: 'Popis', type: 'textarea', rows: 6, maxLength: 20000, help: 'Na karte sa zobrazí začiatok, celý text po kliknutí. ' + PARAGRAPH_HELP }
                ]
            }
        },
        lectors: {
            label: 'Odborníci (lektori)',
            file: 'lectors',
            fields: [
                { key: 'tag', label: 'Malý štítok nad nadpisom', type: 'text', maxLength: 100 },
                { key: 'heading', label: 'Nadpis sekcie', type: 'text', maxLength: 200 },
                { key: 'allLink', label: 'Text odkazu vpravo hore', type: 'text', maxLength: 100 },
                { key: 'cardLink', label: 'Text odkazu na karte lektora', type: 'text', maxLength: 100 }
            ],
            list: {
                key: 'items',
                itemLabel: 'Lektor',
                addLabel: 'Pridať lektora',
                title: item => item.name,
                newItem: () => ({ name: '', role: '', short: '', image: '', bio: '' }),
                fields: [
                    { key: 'name', label: 'Meno', type: 'text', maxLength: 200 },
                    { key: 'short', label: 'Krátky popis na karte', type: 'text', maxLength: 150 },
                    { key: 'role', label: 'Zameranie (dlhší popis)', type: 'text', maxLength: 300 },
                    { key: 'image', label: 'Fotka', type: 'image' },
                    { key: 'bio', label: 'Životopis', type: 'richtext', tags: BOLD_ITALIC, rows: 12, maxLength: 20000 }
                ]
            }
        },
        about: {
            label: 'O nás',
            file: 'about',
            fields: [
                { key: 'photo', label: 'Fotka', type: 'image' },
                { key: 'photoAlt', label: 'Popis fotky (pre nevidiacich a vyhľadávače)', type: 'text', maxLength: 300, required: false },
                { key: 'tag', label: 'Malý štítok nad nadpisom', type: 'text', maxLength: 100 },
                { key: 'heading', label: 'Nadpis', type: 'textarea', rows: 2, maxLength: 200, help: 'Nový riadok v poli sa na webe zobrazí ako zalomenie riadku.' },
                { key: 'lead', label: 'Úvodný odsek (tučnejší)', type: 'textarea', rows: 3, maxLength: 600 },
                { key: 'body', label: 'Text', type: 'textarea', rows: 4, maxLength: 1000 },
                { key: 'quote', label: 'Citát (kurzíva)', type: 'text', maxLength: 300 },
                { key: 'linkLabel', label: 'Text odkazu na popup', type: 'text', maxLength: 100 },
                { key: 'popupTag', label: 'Popup: štítok', type: 'text', maxLength: 100 },
                { key: 'popupTitle', label: 'Popup: nadpis', type: 'text', maxLength: 200 }
            ],
            list: {
                key: 'timeline',
                itemLabel: 'Krok príbehu',
                addLabel: 'Pridať krok časovej osi',
                title: item => item.title,
                newItem: () => ({ title: '', text: '', tagsText: '' }),
                fields: [
                    { key: 'title', label: 'Nadpis kroku', type: 'text', maxLength: 200 },
                    { key: 'text', label: 'Text kroku', type: 'textarea', rows: 5, maxLength: 3000 },
                    { key: 'tagsText', label: 'Štítky (každý na nový riadok)', type: 'textarea', rows: 4, maxLength: 1000, required: false, help: 'Nepovinné. Zobrazia sa ako malé zelené štítky pod textom kroku.' }
                ]
            }
        },
        articles: {
            label: 'Články',
            file: 'articles',
            fields: [
                { key: 'tag', label: 'Malý štítok nad nadpisom', type: 'text', maxLength: 100 },
                { key: 'heading', label: 'Nadpis', type: 'textarea', rows: 2, maxLength: 300 },
                { key: 'lead', label: 'Text pod nadpisom', type: 'textarea', rows: 2, maxLength: 400 },
                { key: 'visibleCount', label: 'Koľko článkov sa ukáže naraz (číslo)', type: 'text', maxLength: 3 },
                { key: 'readMore', label: 'Text odkazu na karte', type: 'text', maxLength: 60 },
                { key: 'showAll', label: 'Tlačidlo „Zobraziť všetky“', type: 'text', maxLength: 60 },
                { key: 'pageTitle', label: 'Stránka všetkých článkov: nadpis', type: 'text', maxLength: 120 },
                { key: 'pageLead', label: 'Stránka všetkých článkov: text pod nadpisom', type: 'textarea', rows: 2, maxLength: 300 },
                { key: 'back', label: 'Odkaz späť na hlavnú stránku', type: 'text', maxLength: 60 },
                { key: 'prev', label: 'Stránkovanie: Predchádzajúca', type: 'text', maxLength: 40 },
                { key: 'next', label: 'Stránkovanie: Ďalšia', type: 'text', maxLength: 40 },
                { key: 'empty', label: 'Text, keď nie sú články', type: 'text', maxLength: 200 },
                { key: 'close', label: 'Tlačidlo Zavrieť v článku', type: 'text', maxLength: 40 }
            ],
            list: {
                key: 'items',
                itemLabel: 'Článok',
                addLabel: 'Pridať článok',
                title: item => item.title,
                newItem: () => ({ title: '', date: '', tag: '', image: '', excerpt: '', body: '' }),
                fields: [
                    { key: 'title', label: 'Nadpis článku', type: 'text', maxLength: 300 },
                    { key: 'date', label: 'Dátum (napr. 5. 12. 2026)', type: 'text', maxLength: 40 },
                    { key: 'tag', label: 'Rubrika / štítok', type: 'text', maxLength: 60 },
                    { key: 'image', label: 'Obrázok', type: 'image' },
                    { key: 'excerpt', label: 'Krátky popis na karte', type: 'textarea', rows: 3, maxLength: 400 },
                    { key: 'body', label: 'Celý text článku', type: 'textarea', rows: 12, maxLength: 20000, help: PARAGRAPH_HELP }
                ]
            }
        },
        donate: {
            label: 'Podporte nás (dary)',
            file: 'donate',
            fields: [
                { key: 'tag', label: 'Malý štítok', type: 'text', maxLength: 100 },
                { key: 'title', label: 'Nadpis', type: 'text', maxLength: 200 },
                { key: 'intro', label: 'Úvodný text', type: 'textarea', rows: 2, maxLength: 400 },
                { key: 'tabOnce', label: 'Záložka: jednorazový dar', type: 'text', maxLength: 60 },
                { key: 'tabMonthly', label: 'Záložka: mesačný dar', type: 'text', maxLength: 60 },
                { key: 'amounts', label: 'Rýchle sumy (každá na nový riadok, v €)', type: 'textarea', rows: 4, maxLength: 100 },
                { key: 'customLabel', label: 'Popis poľa vlastnej sumy', type: 'text', maxLength: 60 },
                { key: 'buttonLabel', label: 'Text tlačidla (pred sumou)', type: 'text', maxLength: 40 },
                { key: 'methods', label: 'Spôsoby platby (každý na nový riadok)', type: 'textarea', rows: 2, maxLength: 100 },
                { key: 'thanks', label: 'Poďakovanie', type: 'text', maxLength: 200 },
                { key: 'note', label: 'Poznámka pod kartou', type: 'textarea', rows: 2, maxLength: 300 },
                { key: 'recipient', label: 'Príjemca (názov v banke)', type: 'text', maxLength: 140 },
                { key: 'iban', label: 'IBAN', type: 'text', maxLength: 40, help: 'Napr. SK96 1100 0000 0029 1859 9669. Kým je prázdny alebo neplatný, QR kód sa nezobrazí.' },
                { key: 'variableSymbol', label: 'Variabilný symbol (nepovinný)', type: 'text', maxLength: 10 },
                { key: 'paymentMessage', label: 'Správa pre príjemcu', type: 'text', maxLength: 140 },
                { key: 'popupTitle', label: 'Popup: nadpis', type: 'text', maxLength: 100 },
                { key: 'popupQrHint', label: 'Popup: text pod QR kódom', type: 'text', maxLength: 200 },
                { key: 'popupMonthlyHint', label: 'Popup: dodatok pri mesačnom dare', type: 'text', maxLength: 200 },
                { key: 'popupManualTitle', label: 'Popup: nadpis ručných údajov', type: 'text', maxLength: 100 },
                { key: 'popupNoIban', label: 'Popup: text, keď chýba IBAN', type: 'text', maxLength: 200 },
                { key: 'popupClose', label: 'Popup: tlačidlo Zavrieť', type: 'text', maxLength: 40 },
                { key: 'popupThanks', label: 'Popup: poďakovanie', type: 'text', maxLength: 200 }
            ]
        },
        services: {
            label: 'Programy pre rodičov',
            file: 'services',
            fields: [
                { key: 'tag', label: 'Malý štítok nad nadpisom', type: 'text', maxLength: 100 },
                { key: 'heading', label: 'Nadpis', type: 'textarea', rows: 2, maxLength: 200, help: 'Nový riadok v poli sa na webe zobrazí ako zalomenie riadku.' },
                { key: 'intro', label: 'Úvodný text vpravo', type: 'textarea', rows: 3, maxLength: 500 },
                { key: 'note', label: 'Riadok pod kartami (vľavo)', type: 'text', maxLength: 200 },
                { key: 'noteLink', label: 'Riadok pod kartami (odkaz vpravo)', type: 'text', maxLength: 100 },
                { key: 'popupButton', label: 'Tlačidlo v popupe témy', type: 'text', maxLength: 60 }
            ],
            list: {
                key: 'items',
                itemLabel: 'Téma',
                addLabel: 'Pridať tému',
                title: item => item.title,
                newItem: () => ({ tag: '', title: '', text: '', linkLabel: 'Preskúmať tému →', detail: '' }),
                fields: [
                    { key: 'tag', label: 'Štítok (napr. 01 / POROZUMENIE)', type: 'text', maxLength: 100 },
                    { key: 'title', label: 'Názov témy', type: 'text', maxLength: 200 },
                    { key: 'text', label: 'Popis', type: 'textarea', rows: 3, maxLength: 500 },
                    { key: 'linkLabel', label: 'Text odkazu', type: 'text', maxLength: 100 },
                    { key: 'detail', label: 'Dlhší text v popupe', type: 'textarea', rows: 6, maxLength: 1500, help: 'Zobrazí sa po kliknutí na „Preskúmať tému“. Nový riadok = nový odsek.' }
                ]
            }
        },
        book: {
            label: 'Kniha',
            file: 'book',
            fields: [
                { key: 'tag', label: 'Malý štítok nad nadpisom', type: 'text', maxLength: 100 },
                { key: 'heading', label: 'Nadpis', type: 'text', maxLength: 200 },
                { key: 'quote', label: 'Citát (kurzíva)', type: 'textarea', rows: 3, maxLength: 600 },
                { key: 'intro', label: 'Text pod citátom', type: 'textarea', rows: 3, maxLength: 600 },
                { key: 'buttonLabel', label: 'Text tlačidla', type: 'text', maxLength: 100 },
                { key: 'guide', label: 'Sprievodca', type: 'text', maxLength: 200 },
                { key: 'author', label: 'Autor', type: 'text', maxLength: 200 },
                { key: 'coverTitle', label: 'Názov na obálke', type: 'text', maxLength: 100 },
                { key: 'prefaceTitle', label: 'Nadpis predslovu', type: 'text', maxLength: 200 },
                { key: 'preface', label: 'Predslov', type: 'textarea', rows: 12, maxLength: 20000, help: 'Riadky sa na webe zalomia presne tak, ako ich napíšete.' }
            ]
        },
        excerpts: {
            label: 'Úryvky z knihy',
            file: 'excerpts',
            list: {
                key: 'items',
                itemLabel: 'Úryvok',
                addLabel: 'Pridať úryvok',
                title: item => item.title,
                newItem: () => ({ id: 'uryvok-' + Date.now().toString(36), title: '', icon: '📖', author: '', text: '' }),
                fields: [
                    { key: 'title', label: 'Názov', type: 'text', maxLength: 300 },
                    { key: 'icon', label: 'Ikona', type: 'text', maxLength: 16, required: false, help: 'Jeden emoji, napríklad 📖 🌱 ✨' },
                    { key: 'author', label: 'Autor (nepovinné)', type: 'text', maxLength: 200, required: false },
                    { key: 'text', label: 'Text', type: 'richtext', tags: STRONG_EM, rows: 14, maxLength: 50000, help: 'Riadky sa na webe zalomia presne tak, ako ich napíšete.' }
                ]
            }
        },
        contacts: {
            label: 'Kontaktné osoby',
            file: 'contacts',
            fields: [
                { key: 'tag', label: 'Malý štítok nad nadpisom', type: 'text', maxLength: 100 },
                { key: 'heading', label: 'Nadpis sekcie', type: 'text', maxLength: 200 },
                { key: 'lead', label: 'Text vpravo od nadpisu', type: 'textarea', rows: 2, maxLength: 300, help: 'Nový riadok v poli sa na webe zobrazí ako zalomenie riadku.' },
                { key: 'callLabel', label: 'Text tlačidla Zavolať', type: 'text', maxLength: 50 },
                { key: 'mailLabel', label: 'Text pred e-mailom', type: 'text', maxLength: 100 },
                { key: 'email', label: 'E-mail pre kontakt', type: 'text', maxLength: 200 }
            ],
            list: {
                key: 'items',
                itemLabel: 'Kontakt',
                addLabel: 'Pridať kontakt',
                title: item => item.name,
                newItem: () => ({ name: '', phone: '', role: '', short: '', description: '', featured: false }),
                fields: [
                    { key: 'name', label: 'Meno', type: 'text', maxLength: 200 },
                    { key: 'phone', label: 'Telefón', type: 'text', maxLength: 30, placeholder: '+421 900 000 000' },
                    { key: 'short', label: 'Krátka pozícia na karte', type: 'text', maxLength: 100 },
                    { key: 'role', label: 'Pozícia (dlhší popis)', type: 'text', maxLength: 300 },
                    { key: 'description', label: 'Popis (zobrazí sa po kliknutí na „Viac informácií“)', type: 'textarea', rows: 4, maxLength: 5000, required: false },
                    { key: 'featured', label: 'Zvýrazniť kartu', type: 'checkbox' }
                ]
            }
        },
        general: {
            label: 'Všeobecné informácie',
            file: 'general',
            fields: [
                { key: 'title', label: 'Nadpis', type: 'text', maxLength: 200 },
                { key: 'address', label: 'Adresa', type: 'text', maxLength: 300 },
                { key: 'web', label: 'Web', type: 'text', maxLength: 200 },
                { key: 'email', label: 'E-mail', type: 'text', maxLength: 200 },
                { key: 'organization.name', label: 'Názov organizácie', type: 'text', maxLength: 200 },
                { key: 'organization.street', label: 'Ulica', type: 'text', maxLength: 200 },
                { key: 'organization.city', label: 'PSČ a mesto', type: 'text', maxLength: 200 },
                { key: 'organization.ico', label: 'IČO', type: 'text', maxLength: 20 },
                { key: 'nav.home', label: 'Menu: Domov', type: 'text', maxLength: 40 },
                { key: 'nav.about', label: 'Menu: O nás', type: 'text', maxLength: 40 },
                { key: 'nav.areas', label: 'Menu: Naše oblasti', type: 'text', maxLength: 40 },
                { key: 'nav.experts', label: 'Menu: Odborníci', type: 'text', maxLength: 40 },
                { key: 'nav.articles', label: 'Menu: Články', type: 'text', maxLength: 40 },
                { key: 'nav.events', label: 'Menu: Podujatia', type: 'text', maxLength: 40 },
                { key: 'nav.library', label: 'Menu: Digitálna knižnica', type: 'text', maxLength: 40 },
                { key: 'nav.contact', label: 'Menu: Kontakt', type: 'text', maxLength: 40 },
                { key: 'nav.donate', label: 'Menu: tlačidlo Podporte nás', type: 'text', maxLength: 40 },
                { key: 'logo.title', label: 'Logo: názov', type: 'text', maxLength: 60 },
                { key: 'logo.org', label: 'Logo: štítok (napr. OBČIANSKE ZDRUŽENIE)', type: 'text', maxLength: 60 },
                { key: 'logo.sub', label: 'Logo: podtitul', type: 'text', maxLength: 100 },
                { key: 'footer.name', label: 'Pätička: názov', type: 'text', maxLength: 100 },
                { key: 'footer.orgLabel', label: 'Pätička: štítok pod názvom', type: 'text', maxLength: 100 },
                { key: 'footer.tagline', label: 'Pätička: text pod názvom', type: 'textarea', rows: 2, maxLength: 300, help: 'Nový riadok v poli sa na webe zobrazí ako zalomenie riadku.' },
                { key: 'footer.discoverTitle', label: 'Pätička: nadpis stĺpca s odkazmi', type: 'text', maxLength: 50 },
                { key: 'footer.copyright', label: 'Pätička: copyright', type: 'text', maxLength: 200 },
                { key: 'footer.privacyLabel', label: 'Pätička: odkaz Ochrana súkromia', type: 'text', maxLength: 50 },
                { key: 'footer.cookiesLabel', label: 'Pätička: odkaz Cookies', type: 'text', maxLength: 50 },
                { key: 'footer.privacyUrl', label: 'Pätička: adresa odkazu Ochrana súkromia', type: 'text', maxLength: 300, help: 'Napr. https://… alebo # ak ešte nie je stránka.' },
                { key: 'footer.cookiesUrl', label: 'Pätička: adresa odkazu Cookies', type: 'text', maxLength: 300 }
            ]
        },
        hero: {
            label: 'Úvod (hlavný banner)',
            file: 'home',
            fields: [
                { key: 'hero.image', label: 'Obrázok na pozadí', type: 'image' },
                { key: 'hero.tag', label: 'Malý štítok nad nadpisom', type: 'text', maxLength: 100 },
                { key: 'hero.title', label: 'Hlavný nadpis', type: 'text', maxLength: 100 },
                { key: 'hero.subtitle', label: 'Podnadpis', type: 'text', maxLength: 200 },
                { key: 'hero.text', label: 'Text', type: 'textarea', rows: 3, maxLength: 500 },
                { key: 'hero.primaryBtn', label: 'Hlavné tlačidlo (otvorí popup podujatí)', type: 'text', maxLength: 100 },
                { key: 'hero.secondaryBtn', label: 'Druhé tlačidlo (vedie na O nás)', type: 'text', maxLength: 100 },
                { key: 'hero.note', label: 'Malý riadok pod tlačidlami', type: 'text', maxLength: 200 }
            ]
        },
        areas: {
            label: 'Naše oblasti (4 stĺpce pod bannerom)',
            file: 'home',
            list: {
                key: 'areas',
                itemLabel: 'Oblasť',
                addLabel: 'Pridať oblasť',
                title: item => item.title,
                newItem: () => ({ title: '', text: '', linkLabel: 'Zistiť viac →', link: '#services' }),
                fields: [
                    { key: 'title', label: 'Názov', type: 'text', maxLength: 100 },
                    { key: 'text', label: 'Popis', type: 'textarea', rows: 3, maxLength: 300 },
                    { key: 'linkLabel', label: 'Text odkazu', type: 'text', maxLength: 50 },
                    { key: 'link', label: 'Kam odkaz vedie', type: 'text', maxLength: 100, help: 'Sekcia na stránke: #about, #services, #lectors, #book, #events, #faq alebo #contact.' }
                ]
            }
        },
        meetings: {
            label: 'Podujatia 2027 (karta a popup)',
            file: 'home',
            fields: [
                { key: 'meetings.tag', label: 'Malý štítok nad nadpisom', type: 'text', maxLength: 100 },
                { key: 'meetings.title', label: 'Nadpis', type: 'text', maxLength: 200 },
                { key: 'meetings.allLink', label: 'Odkaz vpravo hore (otvorí popup)', type: 'text', maxLength: 100 },
                { key: 'meetings.year', label: 'Rok (veľké číslo vľavo)', type: 'text', maxLength: 10 },
                { key: 'meetings.yearLabel', label: 'Štítok pod rokom', type: 'text', maxLength: 50 },
                { key: 'meetings.yearPlace', label: 'Miesto pod rokom', type: 'text', maxLength: 100 },
                { key: 'meetings.cardTag', label: 'Karta: štítok', type: 'text', maxLength: 100 },
                { key: 'meetings.cardTitle', label: 'Karta: názov stretnutia', type: 'text', maxLength: 200 },
                { key: 'meetings.cardText', label: 'Karta: popis', type: 'textarea', rows: 3, maxLength: 400 },
                { key: 'meetings.cardDate', label: 'Karta: termín', type: 'text', maxLength: 100, help: 'Napr. 25. marec 2027, 18:00.' },
                { key: 'meetings.cardPlace', label: 'Karta: miesto', type: 'text', maxLength: 100 },
                { key: 'meetings.cardEntry', label: 'Karta: vstup', type: 'text', maxLength: 100 },
                { key: 'meetings.cardBtn', label: 'Karta: text tlačidla (vedie na Kontakt)', type: 'text', maxLength: 100 },
                { key: 'meetings.claim', label: 'Veta pod kartou', type: 'text', maxLength: 200 },
                { key: 'meetings.moreLink', label: 'Odkaz pod vetou (otvorí popup)', type: 'text', maxLength: 100 },
                { key: 'meetings.popupTag', label: 'Popup: štítok', type: 'text', maxLength: 100 },
                { key: 'meetings.popupTitle', label: 'Popup: nadpis', type: 'text', maxLength: 200 },
                { key: 'meetings.popupSoonDate', label: 'Popup: termín, ak ešte nie je žiadne podujatie', type: 'text', maxLength: 100 },
                { key: 'meetings.popupSoonPlace', label: 'Popup: miesto, ak ešte nie je žiadne podujatie', type: 'text', maxLength: 100 },
                { key: 'meetings.popupButton', label: 'Popup: text tlačidla na lístku', type: 'text', maxLength: 100 },
                { key: 'meetings.popupFoot', label: 'Popup: text dole', type: 'text', maxLength: 200 },
                { key: 'meetings.popupFootLink', label: 'Popup: odkaz dole', type: 'text', maxLength: 100 }
            ]
        },
        faq: {
            label: 'Časté otázky',
            file: 'home',
            fields: [
                { key: 'faq.tag', label: 'Malý štítok nad nadpisom', type: 'text', maxLength: 100 },
                { key: 'faq.title', label: 'Nadpis', type: 'textarea', rows: 2, maxLength: 200, help: 'Nový riadok v poli sa na webe zobrazí ako zalomenie riadku.' },
                { key: 'faq.text', label: 'Text pod nadpisom', type: 'textarea', rows: 2, maxLength: 300 },
                { key: 'faq.linkLabel', label: 'Text odkazu (vedie na Kontakt)', type: 'text', maxLength: 100 }
            ],
            list: {
                key: 'faqItems',
                itemLabel: 'Otázka',
                addLabel: 'Pridať otázku',
                title: item => item.question,
                newItem: () => ({ question: '', answer: '' }),
                fields: [
                    { key: 'question', label: 'Otázka', type: 'text', maxLength: 300 },
                    { key: 'answer', label: 'Odpoveď', type: 'textarea', rows: 5, maxLength: 3000, help: PARAGRAPH_HELP }
                ]
            }
        }
    };

    // Poradie kariet na úvodnej obrazovke administrácie (zhora nadol ako na stránke)
    const EDITOR_ORDER = ['hero', 'areas', 'about', 'services', 'meetings', 'articles', 'donate', 'events', 'lectors', 'book', 'excerpts', 'faq', 'contacts', 'general'];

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
    let fieldCounter = 0;
    // Local previews of images uploaded in this session (GitHub Pages publishes them only after a deploy).
    const uploadedPreviews = new Map();
    // Currently open editor:
    // { name, config, sha, original, originalJson, working, busy, uploads, openItems, inputs }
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

    // Small helpers

    function showMessage(element, text, type) {
        element.textContent = text || '';
        element.className = 'alert' + (type ? ' alert-' + type : '');
        element.hidden = !text;
    }

    function formatTime(timestamp) {
        return new Date(timestamp).toLocaleTimeString('sk-SK', { hour: '2-digit', minute: '2-digit' });
    }

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function button(label, className, onClick, title) {
        const node = el('button', className, label);
        node.type = 'button';
        if (title) {
            node.title = title;
            node.setAttribute('aria-label', title);
        }
        node.addEventListener('click', onClick);
        return node;
    }

    function clone(value) {
        return JSON.parse(JSON.stringify(value));
    }

    function getPath(object, path) {
        return path.split('.').reduce((value, key) => (value == null ? undefined : value[key]), object);
    }

    function setPath(object, path, value) {
        const keys = path.split('.');
        const last = keys.pop();
        let target = object;
        for (const key of keys) {
            if (target[key] == null || typeof target[key] !== 'object') target[key] = {};
            target = target[key];
        }
        target[last] = value;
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

    // body: JSON payload; raw + contentType: binary payload (image upload)
    async function api(path, { method = 'GET', body, raw, contentType, auth = true } = {}) {
        const headers = {};
        if (body !== undefined) headers['Content-Type'] = 'application/json';
        if (raw !== undefined) headers['Content-Type'] = contentType;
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
                body: raw !== undefined ? raw : (body !== undefined ? JSON.stringify(body) : undefined),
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
        for (const [name, config] of Object.entries(EDITORS).sort((a, b) => EDITOR_ORDER.indexOf(a[0]) - EDITOR_ORDER.indexOf(b[0]))) {
            const item = el('li');
            const link = el('a', 'section-link', config.label);
            link.href = '#' + name;
            link.appendChild(el('span', 'section-action', 'Upraviť →'));
            item.appendChild(link);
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

    // Editor state

    function isDirty() {
        return Boolean(editor && editor.working !== null && JSON.stringify(editor.working) !== editor.originalJson);
    }

    function draftKey() {
        return DRAFT_PREFIX + editor.name;
    }

    function updateEditorState() {
        if (!editor) return;
        const dirty = isDirty();
        const blocked = editor.busy || editor.uploads > 0;
        editorSave.disabled = blocked || !dirty;
        editorDiscard.disabled = blocked || !dirty;
        if (editor.working === null) return; // not loaded yet: keep any stored draft
        if (dirty) {
            storageSet(draftKey(), { sha: editor.sha, data: editor.working });
        } else {
            storageRemove(draftKey());
        }
    }

    function listItems() {
        const list = editor.config.list;
        return list.key ? editor.working[list.key] : editor.working;
    }

    function itemTitle(item) {
        const list = editor.config.list;
        return list.title(item) || 'Nová položka (' + list.itemLabel.toLowerCase() + ')';
    }

    // Field builders

    function buildField(field, target, context) {
        const id = 'field-' + (++fieldCounter);
        const wrapper = el('div', 'field field-' + field.type);
        const value = getPath(target, field.key);
        let input;

        const onInput = newValue => {
            setPath(target, field.key, newValue);
            if (context.onChange) context.onChange();
            updateEditorState();
        };

        if (field.type === 'checkbox') {
            const label = el('label', 'checkbox');
            input = el('input');
            input.type = 'checkbox';
            input.id = id;
            input.checked = value === true;
            input.addEventListener('change', () => onInput(input.checked));
            label.append(input, document.createTextNode(' ' + field.label));
            wrapper.appendChild(label);
        } else if (field.type === 'image') {
            input = buildImageField(field, wrapper, id, value, onInput);
        } else {
            const label = el('label', '', field.label);
            label.htmlFor = id;
            wrapper.appendChild(label);

            const multiline = field.type === 'textarea' || field.type === 'richtext';
            input = el(multiline ? 'textarea' : 'input');
            input.id = id;
            if (multiline) {
                input.rows = field.rows || 6;
            } else {
                input.type = 'text';
            }
            if (field.maxLength) input.maxLength = field.maxLength;
            if (field.placeholder) input.placeholder = field.placeholder;
            input.value = value ?? '';
            input.addEventListener('input', () => onInput(input.value));

            if (field.type === 'richtext') wrapper.appendChild(buildToolbar(field, input));
            wrapper.appendChild(input);
        }

        const help = field.type === 'richtext'
            ? 'Pre tučné písmo alebo kurzívu označte text a kliknite na B alebo I. ' + (field.help || '')
            : field.help;
        if (help) wrapper.appendChild(el('p', 'field-help', help.trim()));

        editor.inputs.push({ field, target, input, details: context.details || null, prefix: context.prefix || '' });
        return wrapper;
    }

    function buildToolbar(field, textarea) {
        const toolbar = el('div', 'richtext-toolbar');
        for (const [tag, text, title] of field.tags) {
            const node = button(text, 'btn btn-secondary btn-small richtext-' + tag, () => {
                const start = textarea.selectionStart;
                const end = textarea.selectionEnd;
                const selected = textarea.value.slice(start, end);
                textarea.setRangeText('<' + tag + '>' + selected + '</' + tag + '>', start, end, 'select');
                textarea.focus();
                textarea.dispatchEvent(new Event('input'));
            }, title);
            toolbar.appendChild(node);
        }
        return toolbar;
    }

    function buildImageField(field, wrapper, id, value, onInput) {
        const label = el('span', 'field-label', field.label);
        const box = el('div', 'image-field');
        const preview = el('img', 'image-preview');
        preview.alt = '';
        const info = el('div', 'image-info');
        const path = el('span', 'image-path');
        const fileInput = el('input');
        fileInput.type = 'file';
        fileInput.accept = IMAGE_TYPES.join(',');
        fileInput.id = id;
        fileInput.hidden = true;
        const status = el('span', 'image-status');
        const pick = button('', 'btn btn-secondary btn-small', () => fileInput.click());

        preview.addEventListener('error', () => {
            preview.hidden = true;
        });

        function show(currentPath) {
            preview.hidden = !currentPath;
            if (currentPath) preview.src = uploadedPreviews.get(currentPath) || '../' + currentPath;
            path.textContent = currentPath ? currentPath.replace(/^data\/images\//, '') : 'Žiadny obrázok';
            pick.textContent = currentPath ? 'Zmeniť obrázok' : 'Nahrať obrázok';
        }
        show(value);

        fileInput.addEventListener('change', async () => {
            const file = fileInput.files[0];
            fileInput.value = '';
            if (!file || !editor) return;
            const current = editor;
            editor.uploads++;
            pick.disabled = true;
            status.textContent = 'Nahrávam…';
            updateEditorState();
            try {
                const blob = await prepareImage(file);
                const result = await api('/upload?name=' + encodeURIComponent(file.name), {
                    method: 'POST',
                    raw: blob,
                    contentType: blob.type
                });
                uploadedPreviews.set(result.path, URL.createObjectURL(blob));
                if (editor !== current) return;
                show(result.path);
                status.textContent = 'Nahrané. Nezabudnite uložiť zmeny.';
                showMessage(editorMessage, '');
                onInput(result.path);
            } catch (error) {
                if (editor === current) status.textContent = '';
                if (editor === current) showMessage(editorMessage, 'Obrázok sa nepodarilo nahrať: ' + error.message, 'error');
            } finally {
                if (editor === current) {
                    editor.uploads--;
                    pick.disabled = false;
                    updateEditorState();
                }
            }
        });

        info.append(path, el('span', 'field-help', 'JPG, PNG alebo WebP. Veľké obrázky sa pred nahraním automaticky zmenšia.'), pick, status);
        box.append(preview, info, fileInput);
        wrapper.append(label, box);
        return pick;
    }

    function canvasToBlob(canvas, type) {
        return new Promise(resolve => canvas.toBlob(resolve, type, 0.85));
    }

    // Downscales large images in the browser so the repository stays small.
    async function prepareImage(file) {
        if (!IMAGE_TYPES.includes(file.type)) throw new Error('podporované sú len obrázky JPG, PNG a WebP.');
        let bitmap;
        try {
            bitmap = await createImageBitmap(file);
        } catch (error) {
            throw new Error('súbor sa nepodarilo načítať ako obrázok.');
        }
        const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height));
        if (scale === 1 && file.size <= MAX_IMAGE_BYTES) {
            bitmap.close();
            return file;
        }
        const width = Math.round(bitmap.width * scale);
        const height = Math.round(bitmap.height * scale);
        const draw = type => {
            const canvas = el('canvas');
            canvas.width = width;
            canvas.height = height;
            const context = canvas.getContext('2d');
            if (type === 'image/jpeg') {
                context.fillStyle = '#fff';
                context.fillRect(0, 0, width, height);
            }
            context.drawImage(bitmap, 0, 0, width, height);
            return canvasToBlob(canvas, type);
        };
        let blob = await draw(file.type === 'image/png' ? 'image/png' : 'image/jpeg');
        if (blob && blob.size > MAX_IMAGE_BYTES && blob.type === 'image/png') blob = await draw('image/jpeg');
        bitmap.close();
        if (!blob || blob.size > MAX_IMAGE_BYTES) throw new Error('obrázok je príliš veľký ani po zmenšení (najviac 2 MB).');
        return blob;
    }

    // List editor

    function buildList() {
        const list = editor.config.list;
        const section = el('div', 'list-section');
        const items = listItems();
        const header = el('div', 'list-header');
        header.appendChild(el('h3', '', 'Položky (' + items.length + ')'));
        section.appendChild(header);

        if (items.length === 0) section.appendChild(el('p', 'muted list-empty', 'Zoznam je prázdny.'));
        items.forEach((item, index) => section.appendChild(buildItem(item, index, items.length)));

        section.appendChild(button('+ ' + list.addLabel, 'btn btn-secondary list-add', () => {
            const created = list.newItem();
            listItems().push(created);
            editor.openItems.add(created);
            renderForm();
            updateEditorState();
            const last = editorFields.querySelector('.list-item:last-of-type');
            if (last) {
                last.scrollIntoView({ block: 'center' });
                const first = last.querySelector('input, textarea');
                if (first) first.focus();
            }
        }));
        return section;
    }

    function moveItem(index, delta) {
        const items = listItems();
        const target = index + delta;
        if (target < 0 || target >= items.length) return;
        [items[index], items[target]] = [items[target], items[index]];
        renderForm();
        updateEditorState();
    }

    function buildItem(item, index, total) {
        const list = editor.config.list;
        const details = el('details', 'list-item');
        details.open = editor.openItems.has(item);
        details.addEventListener('toggle', () => {
            if (details.open) editor.openItems.add(item);
            else editor.openItems.delete(item);
        });

        const summary = el('summary', 'list-item-summary');
        const title = el('span', 'list-item-title', itemTitle(item));
        const actions = el('span', 'list-item-actions');
        const action = (label, title, handler, disabled) => {
            const node = button(label, 'btn btn-ghost btn-small', event => {
                event.preventDefault();
                event.stopPropagation();
                handler();
            }, title);
            node.disabled = disabled;
            return node;
        };
        actions.append(
            action('↑', 'Posunúť vyššie', () => moveItem(index, -1), index === 0),
            action('↓', 'Posunúť nižšie', () => moveItem(index, 1), index === total - 1),
            action('Odstrániť', 'Odstrániť položku', () => {
                if (!window.confirm('Odstrániť položku „' + itemTitle(item) + '“? Zmena sa prejaví až po uložení.')) return;
                listItems().splice(index, 1);
                renderForm();
                updateEditorState();
            }, false)
        );
        summary.append(title, actions);
        details.appendChild(summary);

        const body = el('div', 'list-item-body');
        const context = {
            details,
            prefix: list.itemLabel + ' ' + (index + 1),
            onChange: () => {
                title.textContent = itemTitle(item);
            }
        };
        for (const field of list.fields) body.appendChild(buildField(field, item, context));
        details.appendChild(body);
        return details;
    }

    function renderForm() {
        editorFields.textContent = '';
        editor.inputs = [];
        const config = editor.config;
        if (config.fields) {
            for (const field of config.fields) editorFields.appendChild(buildField(field, editor.working, {}));
        }
        if (config.list) editorFields.appendChild(buildList());
    }

    // Editor lifecycle

    async function openEditor(name) {
        const config = EDITORS[name];
        editor = {
            name, config, sha: null, original: null, originalJson: null, working: null,
            busy: true, uploads: 0, openItems: new WeakSet(), inputs: []
        };
        const current = editor;

        dashboardView.hidden = true;
        editorView.hidden = false;
        editorTitle.textContent = config.label;
        document.title = config.label + ' – Administrácia';
        editorReload.hidden = true;
        editorFields.textContent = '';
        updateEditorState();
        showMessage(editorMessage, 'Načítavam aktuálny obsah…', 'info');

        try {
            const result = await api('/data/' + config.file);
            if (editor !== current) return;
            editor.sha = result.sha;
            editor.original = result.data;
            editor.originalJson = JSON.stringify(result.data);
            editor.working = clone(result.data);

            const draft = storageGet(DRAFT_PREFIX + name);
            if (draft && draft.sha === result.sha && draft.data !== undefined) {
                editor.working = draft.data;
                showMessage(editorMessage, 'Obnovili sa vaše neuložené zmeny. Uložte ich alebo ich zrušte.', 'info');
            } else {
                if (draft) storageRemove(DRAFT_PREFIX + name);
                showMessage(editorMessage, '');
            }
            renderForm();
        } catch (error) {
            if (editor !== current) return;
            showMessage(editorMessage, error.message, 'error');
            editorReload.hidden = false;
        } finally {
            if (editor === current) {
                editor.busy = false;
                updateEditorState();
            }
        }
    }

    function validateEditor() {
        for (const { field, target, input, details, prefix } of editor.inputs) {
            if (field.required === false || field.type === 'checkbox') continue;
            const value = getPath(target, field.key);
            if (typeof value === 'string' && value.trim() !== '') continue;
            if (details) details.open = true;
            input.focus();
            const what = (prefix ? prefix + ' („' + (itemTitleFor(target) || 'bez názvu') + '“) – ' : '') + field.label;
            return what + (field.type === 'image' ? ': nahrajte obrázok.' : ': nesmie byť prázdne.');
        }
        return null;
    }

    function itemTitleFor(target) {
        return editor.config.list ? editor.config.list.title(target) : '';
    }

    async function saveEditor() {
        const error = validateEditor();
        if (error) {
            showMessage(editorMessage, error, 'error');
            return;
        }
        const current = editor;
        const data = clone(editor.working);

        editor.busy = true;
        editorSave.textContent = 'Ukladám…';
        updateEditorState();
        showMessage(editorMessage, '');
        try {
            const result = await api('/data/' + editor.config.file, { method: 'PUT', body: { data, sha: editor.sha } });
            if (editor !== current) return;
            editor.sha = result.sha;
            editor.original = data;
            editor.originalJson = JSON.stringify(data);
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
        if (editor && !editor.busy && editor.uploads === 0 && isDirty()) saveEditor();
    });

    editorDiscard.addEventListener('click', () => {
        if (!editor || !window.confirm('Zrušiť všetky neuložené zmeny?')) return;
        editor.working = clone(editor.original);
        renderForm();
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
