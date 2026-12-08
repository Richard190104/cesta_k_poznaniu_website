// Čítačka knihy: klik na obálku otvorí knihu (animácia), ukážky z excerpts.json sú kapitoly.
// Dáta nastavuje renderBook() v content.js: window.bookChapters, window.bookMeta.
(function () {
    'use strict';

    var overlay = null;
    var index = 0;
    var pageIdx = 0;
    var pages = [];
    var fontReady = false;
    var SQUIGGLE = '<svg class="br-squiggle" viewBox="0 0 240 14" preserveAspectRatio="none" aria-hidden="true"><path d="M2 8 C 22 2, 32 13, 52 7 S 84 2, 104 8 S 140 13, 162 6 S 205 3, 238 8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
    var lastFocus = null;
    var closing = false;
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

    function esc(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function chapters() {
        return Array.isArray(window.bookChapters) ? window.bookChapters : [];
    }

    function meta() {
        return window.bookMeta || {};
    }

    // Text kapitoly môže obsahovať jednoduché HTML (<strong>), rovnako ako doteraz v popupe
    function chapterBody(text) {
        return String(text == null ? '' : text)
            .split(/\n\s*\n/)
            .map(function (part) { return part.trim(); })
            .filter(Boolean)
            .map(function (part) { return '<p>' + part.replace(/\n/g, '<br>') + '</p>'; })
            .join('');
    }

    function build() {
        var list = chapters();
        var book = meta();
        var title = book.coverTitle || book.heading || 'Kniha';
        var toc = list.map(function (ch, i) {
            return '<li><button type="button" data-ch="' + i + '"><span class="br-toc-text">' + esc(ch.title) + '</span></button></li>';
        }).join('');

        var el = document.createElement('div');
        el.className = 'br-overlay';
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        el.setAttribute('aria-label', 'Kniha: ' + title);
        el.innerHTML =
            '<button type="button" class="br-close" aria-label="Zavrieť knihu">&times;</button>' +
            '<div class="br-stage">' +
                '<div class="br-book">' +
                    '<div class="br-page br-page-right">' +
                        '<div class="br-scroll"><div class="br-chips"></div><div class="br-sheet"></div></div>' +
                        '<div class="br-nav">' +
                            '<button type="button" data-step="-1">&larr; Predchádzajúca</button>' +
                            '<span class="br-count"></span>' +
                            '<button type="button" data-step="1">Ďalšia &rarr;</button>' +
                        '</div>' +
                    '</div>' +
                    '<div class="br-cover">' +
                        '<div class="br-face br-front">' +
                            '<div class="br-front-title">' + esc(title) + '</div>' +
                            (book.author ? '<div class="br-front-sub">' + esc(book.author) + '</div>' : '') +
                            '<div class="br-front-deco" aria-hidden="true">&#128214;</div>' +
                        '</div>' +
                        '<div class="br-face br-back">' +
                            '<p class="br-toc-title">Obsah</p>' +
                            '<h2 class="br-book-name">' + esc(title) + '</h2>' + SQUIGGLE +
                            '<ol class="br-toc">' + toc + '</ol>' +
                        '</div>' +
                    '</div>' +
                '</div>' +
            '</div>';
        return el;
    }

    // Kapitola -> jednotky (riadky básne / odseky); medzera pred novým odsekom
    function chapterUnits(text) {
        var units = [];
        String(text == null ? '' : text).split(/\n\s*\n/).forEach(function (part) {
            var lines = part.trim().split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
            lines.forEach(function (l, n) { units.push({ html: l, gap: n === 0 && units.length > 0 }); });
        });
        return units;
    }

    function unitEl(u, first) {
        var d = document.createElement('div');
        d.className = 'br-line' + (u.gap && !first ? ' br-gap' : '');
        d.innerHTML = u.html;
        return d;
    }


    function sheetShell(ch, first) {
        var head = first
            ? '<div class="br-head"><div class="br-chapter-label">Kapitola ' + (index + 1) + '</div>' +
              '<h3 class="br-chapter-title">' + esc(ch.title) + '</h3>' + SQUIGGLE + '</div>'
            : '<div class="br-head br-head-small"><div class="br-chapter-title">' + esc(ch.title) + '</div>' + SQUIGGLE + '</div>';
        return head + '<div class="br-body"></div>';
    }

    // Rozdelí kapitolu na strany podľa skutočnej výšky stránky (bez posuvníka)
    function paginate(ch) {
        var sheet = overlay.querySelector('.br-sheet');
        var units = chapterUnits(ch.text);
        var out = [];
        var i = 0;
        var first = true;
        while (i < units.length || first) {
            sheet.innerHTML = sheetShell(ch, first);
            var body = sheet.querySelector('.br-body');
            var cur = [];
            while (i < units.length) {
                var el = unitEl(units[i], cur.length === 0);
                body.appendChild(el);
                if (body.scrollHeight > body.clientHeight + 1) {
                    // Dlhý odsek sa rozdelí po slovách, aby strana nezostala poloprázdna
                    var u = units[i];
                    if (u.html.indexOf('<') < 0 && u.html.indexOf(' ') > 0) {
                        var words = u.html.split(' ');
                        var lo = 0, hi = words.length - 1;
                        while (lo < hi) {
                            var mid = Math.ceil((lo + hi) / 2);
                            el.innerHTML = words.slice(0, mid).join(' ');
                            if (body.scrollHeight > body.clientHeight + 1) hi = mid - 1; else lo = mid;
                        }
                        if (lo >= 1) {
                            el.innerHTML = words.slice(0, lo).join(' ');
                            cur.push(el.outerHTML);
                            units[i] = { html: words.slice(lo).join(' '), gap: false };
                            break;
                        }
                    }
                    if (cur.length > 0) {
                        body.removeChild(el);
                        break;
                    }
                    el.innerHTML = u.html;
                }
                cur.push(el.outerHTML);
                i++;
            }
            out.push({ first: first, html: cur.join('') });
            first = false;
            if (!units.length) break;
        }
        if (ch.author && out.length) out[out.length - 1].html += '<div class="br-chapter-author">&mdash; ' + esc(ch.author) + '</div>';
        return out;
    }

    // Prelistovanie: stará strana sa otáča okolo chrbta knihy (dopredu) alebo nová dopadá späť (dozadu)
    function snapshot() {
        var pg = overlay.querySelector('.br-page-right');
        if (!pg.querySelector('.br-sheet-in')) return null;
        return pg.cloneNode(true);
    }

    var flipping = false;

    // Kópia nesmie znova spustiť CSS animáciu .br-turn (inak by obsah listu zmizol a znova sa objavil)
    function stripTurn(node) {
        node.classList.remove('br-turn');
        Array.prototype.forEach.call(node.querySelectorAll('.br-turn'), function (n) { n.classList.remove('br-turn'); });
        return node;
    }

    function el(cls) {
        var d = document.createElement('div');
        d.className = cls;
        return d;
    }

    // Dvojstranný list: predná strana = kópia knižnej strany, zadná = prázdny papier
    function makeLeaf(front, rect, z) {
        var wrap = el('br-leaf-wrap');
        wrap.style.cssText = rect + 'z-index:' + z;
        stripTurn(front);
        front.classList.add('br-leaf-front');
        front.style.cssText = 'left:0;top:0;width:100%;height:100%;bottom:auto';
        Array.prototype.forEach.call(front.querySelectorAll('[tabindex],button'), function (n) { n.setAttribute('tabindex', '-1'); });
        var shadeF = el('br-shade');
        front.appendChild(shadeF);
        // zadná strana listu = skutočný obsah ľavej strany, takže po dopade nič neskočí
        var back = overlay.querySelector('.br-back').cloneNode(true);
        stripTurn(back);
        back.classList.add('br-leaf-back');
        back.style.cssText = 'position:absolute;left:0;top:0;right:0;bottom:0;';
        Array.prototype.forEach.call(back.querySelectorAll('[tabindex],button'), function (n) { n.setAttribute('tabindex', '-1'); });
        var shadeB = el('br-shade');
        back.appendChild(shadeB);
        wrap.appendChild(front);
        wrap.appendChild(back);
        return { wrap: wrap, shadeF: shadeF, shadeB: shadeB };
    }

    // Prelistovanie: list sa otáča okolo chrbta knihy (dopredu) alebo sa vracia späť (dozadu)
    function playFlip(snap, dir) {
        if (!snap || reduced.matches || !overlay || !overlay.classList.contains('br-open') || !window.Element.prototype.animate) return;
        var page = overlay.querySelector('.br-page-right');
        var book = overlay.querySelector('.br-book');
        var rect = 'top:' + page.offsetTop + 'px;left:' + page.offsetLeft + 'px;width:' + page.offsetWidth + 'px;height:' + page.offsetHeight + 'px;';
        var cast = el('br-cast');
        cast.style.cssText = rect;
        book.appendChild(cast);
        var extra = [cast];
        var persp = 'perspective(3200px) ';
        var frames = [
            { offset: 0,    transform: persp + 'rotateY(0deg) translateZ(0px) skewY(0deg)' },
            { offset: 0.22, transform: persp + 'rotateY(-38deg) translateZ(14px) skewY(-0.6deg)' },
            { offset: 0.5,  transform: persp + 'rotateY(-90deg) translateZ(24px) skewY(-1deg)' },
            { offset: 0.78, transform: persp + 'rotateY(-142deg) translateZ(12px) skewY(-0.5deg)' },
            { offset: 1,    transform: persp + 'rotateY(-180deg) translateZ(1px) skewY(0deg)' }
        ];
        var opts = { duration: 760, easing: 'cubic-bezier(0.37, 0.0, 0.25, 1)', fill: 'forwards' };
        var leaf;
        var nodes;
        flipping = true;
        var finish = function () {
            nodes.concat(extra).forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
            flipping = false;
        };
        var castFrames = [{ offset: 0, opacity: 0 }, { offset: 0.45, opacity: 0.55 }, { offset: 1, opacity: 0 }];
        if (dir > 0) {
            leaf = makeLeaf(snap, rect, 6);
            book.appendChild(leaf.wrap);
            nodes = [leaf.wrap];
            leaf.wrap.animate(frames, opts).onfinish = finish;
            leaf.shadeF.animate([{ opacity: 0 }, { opacity: 0.4, offset: 0.5 }, { opacity: 0.4 }], opts);
            leaf.shadeB.animate([{ opacity: 0.4 }, { opacity: 0.4, offset: 0.5 }, { opacity: 0 }], opts);
            cast.animate(castFrames, opts);
        } else {
            var base = snap;
            stripTurn(base);
            base.classList.add('br-leaf-static');
            base.style.cssText = rect + 'z-index:5;left:' + page.offsetLeft + 'px;top:' + page.offsetTop + 'px;width:' + page.offsetWidth + 'px;height:' + page.offsetHeight + 'px;bottom:auto';
            Array.prototype.forEach.call(base.querySelectorAll('[tabindex],button'), function (n) { n.setAttribute('tabindex', '-1'); });
            book.appendChild(base);
            leaf = makeLeaf(page.cloneNode(true), rect, 6);
            book.appendChild(leaf.wrap);
            nodes = [base, leaf.wrap];
            var rev = frames.slice().reverse().map(function (f) { return { offset: 1 - f.offset, transform: f.transform }; });
            leaf.wrap.animate(rev, opts).onfinish = finish;
            leaf.shadeF.animate([{ opacity: 0.4 }, { opacity: 0.4, offset: 0.5 }, { opacity: 0 }], opts);
            leaf.shadeB.animate([{ opacity: 0 }, { opacity: 0.4, offset: 0.5 }, { opacity: 0.4 }], opts);
            cast.animate(castFrames, opts);
        }
        // poistka, ak by sa onfinish nespustil
        setTimeout(function () { if (flipping) finish(); }, opts.duration + 300);
    }

    function renderPage(dir, pre) {
        var snap = dir ? (pre || snapshot()) : null;
        var list = chapters();
        var ch = list[index];
        var sheet = overlay.querySelector('.br-sheet');
        var pg = pages[pageIdx];
        sheet.innerHTML = '';
        var wrap = document.createElement('div');
        wrap.className = 'br-sheet-in' + (dir && !reduced.matches ? '' : ' br-turn');
        wrap.innerHTML = sheetShell(ch, pg.first);
        wrap.querySelector('.br-body').innerHTML = pg.html;
        sheet.appendChild(wrap);

        Array.prototype.forEach.call(overlay.querySelectorAll('.br-toc button'), function (btn, n) {
            if (n === index) btn.setAttribute('aria-current', 'true');
            else btn.removeAttribute('aria-current');
        });
        Array.prototype.forEach.call(overlay.querySelectorAll('.br-chips button'), function (btn, n) {
            if (n === index) btn.setAttribute('aria-current', 'true');
            else btn.removeAttribute('aria-current');
        });
        overlay.querySelector('.br-count').textContent = 'Kap. ' + (index + 1) + ' · ' + (pageIdx + 1) + ' / ' + pages.length;
        overlay.querySelector('[data-step="-1"]').disabled = index === 0 && pageIdx === 0;
        overlay.querySelector('[data-step="1"]').disabled = index === list.length - 1 && pageIdx === pages.length - 1;
        playFlip(snap, dir);
    }

    function show(i, page) {
        var list = chapters();
        if (!overlay || !list.length) return;
        if (flipping) return;
        var prevIndex = index;
        var firstShow = !overlay.querySelector('.br-sheet-in');
        index = Math.max(0, Math.min(i, list.length - 1));
        var dir = firstShow ? 0 : (index === prevIndex ? 0 : (index > prevIndex ? 1 : -1));
        var ch = list[index];

        if (!overlay.querySelector('.br-chips').innerHTML) {
            overlay.querySelector('.br-chips').innerHTML = list.map(function (c, n) {
                return '<button type="button" data-ch="' + n + '">Kap. ' + (n + 1) + '</button>';
            }).join('');
        }
        var run = function () {
            if (!overlay) return;
            var snap = dir ? snapshot() : null;
            pages = paginate(ch);
            pageIdx = page === 'last' ? pages.length - 1 : Math.max(0, Math.min(page || 0, pages.length - 1));
            renderPage(dir, snap);
        };
        if (!fontReady && document.fonts && document.fonts.load) {
            Promise.race([
                document.fonts.load('400 24px Caveat'),
                new Promise(function (r) { setTimeout(r, 1500); })
            ]).then(function () { fontReady = true; run(); });
        } else {
            run();
        }
    }

    function step(delta) {
        if (flipping) return;
        var list = chapters();
        var next = pageIdx + delta;
        if (next >= 0 && next < pages.length) {
            pageIdx = next;
            renderPage(delta);
        } else if (delta > 0 && index < list.length - 1) {
            show(index + 1, 0);
        } else if (delta < 0 && index > 0) {
            show(index - 1, 'last');
        }
    }

    var resizeTimer = null;
    function onResize() {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(function () {
            if (!overlay) return;
            var keep = pageIdx;
            show(index, keep);
        }, 150);
    }

    function focusables() {
        return Array.prototype.filter.call(
            overlay.querySelectorAll('button:not(:disabled), [tabindex="0"]'),
            function (el) {
                return el.offsetParent !== null && getComputedStyle(el).visibility !== 'hidden';
            }
        );
    }

    function onKey(e) {
        if (!overlay || closing) return;
        if (e.key === 'Escape') {
            closeReader();
        } else if (e.key === 'ArrowRight') {
            step(1);
        } else if (e.key === 'ArrowLeft') {
            step(-1);
        } else if (e.key === 'Tab') {
            var f = focusables();
            if (!f.length) return;
            var first = f[0];
            var last = f[f.length - 1];
            if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first.focus();
            }
        }
    }

    function onClick(e) {
        var chBtn = e.target.closest('[data-ch]');
        if (chBtn) {
            show(parseInt(chBtn.getAttribute('data-ch'), 10));
            return;
        }
        var stepBtn = e.target.closest('[data-step]');
        if (stepBtn) {
            step(parseInt(stepBtn.getAttribute('data-step'), 10));
            return;
        }
        if (e.target.closest('.br-close') || e.target === overlay || e.target.classList.contains('br-stage')) {
            closeReader();
        }
    }

    function closeReader() {
        if (!overlay || closing) return;
        closing = true;
        var el = overlay;
        document.removeEventListener('keydown', onKey);
        window.removeEventListener('resize', onResize);
        var finish = function () {
            if (el.parentNode) el.parentNode.removeChild(el);
            document.body.classList.remove('br-lock');
            overlay = null;
            closing = false;
            if (lastFocus && lastFocus.focus) lastFocus.focus();
        };
        if (reduced.matches) {
            finish();
            return;
        }
        el.classList.add('br-closing');
        el.classList.remove('br-open');
        setTimeout(function () { el.classList.remove('br-in'); }, 300);
        setTimeout(finish, 620);
    }

    window.openBookReader = function (chapterId) {
        var list = chapters();
        if (!list.length || overlay) return;
        index = 0;
        if (chapterId) {
            for (var i = 0; i < list.length; i++) {
                if (list[i].id === chapterId) { index = i; break; }
            }
        }
        lastFocus = document.activeElement;
        overlay = build();
        overlay.addEventListener('click', onClick);
        document.body.appendChild(overlay);
        document.body.classList.add('br-lock');
        show(index);
        document.addEventListener('keydown', onKey);
        window.addEventListener('resize', onResize);
        overlay.querySelector('.br-close').focus();
        // dva snímky: najprv sa vykreslí zatvorená kniha, potom sa spustí otvorenie
        requestAnimationFrame(function () {
            requestAnimationFrame(function () {
                if (overlay) overlay.classList.add('br-in', 'br-open');
            });
        });
    };

    document.addEventListener('click', function (e) {
        if (e.target.closest && e.target.closest('.book-cover, .book-open-hint, .lib-cover, .lib-btn')) {
            window.openBookReader();
        }
    });

    document.addEventListener('keydown', function (e) {
        if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && (e.target.classList.contains('book-cover') || e.target.classList.contains('lib-cover'))) {
            e.preventDefault();
            window.openBookReader();
        }
    });
})();
