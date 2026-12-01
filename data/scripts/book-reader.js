// Čítačka knihy: klik na obálku otvorí knihu (animácia), ukážky z excerpts.json sú kapitoly.
// Dáta nastavuje renderBook() v content.js: window.bookChapters, window.bookMeta.
(function () {
    'use strict';

    var overlay = null;
    var index = 0;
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
            return '<li><button type="button" data-ch="' + i + '">' + esc(ch.title) + '</button></li>';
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
                        '<div class="br-scroll" tabindex="0"></div>' +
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
                            '<h2 class="br-book-name">' + esc(title) + '</h2>' +
                            '<ol class="br-toc">' + toc + '</ol>' +
                        '</div>' +
                    '</div>' +
                '</div>' +
            '</div>';
        return el;
    }

    function show(i) {
        var list = chapters();
        if (!overlay || !list.length) return;
        index = Math.max(0, Math.min(i, list.length - 1));
        var ch = list[index];

        var chips = list.map(function (c, n) {
            return '<button type="button" data-ch="' + n + '"' + (n === index ? ' aria-current="true"' : '') + '>Kap. ' + (n + 1) + '</button>';
        }).join('');

        var scroll = overlay.querySelector('.br-scroll');
        scroll.innerHTML =
            '<div class="br-chips">' + chips + '</div>' +
            '<div class="br-chapter br-turn">' +
                '<div class="br-chapter-label">Kapitola ' + (index + 1) + '</div>' +
                '<h3 class="br-chapter-title">' + esc(ch.title) + '</h3>' +
                chapterBody(ch.text) +
                (ch.author ? '<div class="br-chapter-author">&mdash; ' + esc(ch.author) + '</div>' : '') +
            '</div>';
        scroll.scrollTop = 0;

        Array.prototype.forEach.call(overlay.querySelectorAll('.br-toc button'), function (btn, n) {
            if (n === index) btn.setAttribute('aria-current', 'true');
            else btn.removeAttribute('aria-current');
        });
        overlay.querySelector('.br-count').textContent = (index + 1) + ' / ' + list.length;
        overlay.querySelector('[data-step="-1"]').disabled = index === 0;
        overlay.querySelector('[data-step="1"]').disabled = index === list.length - 1;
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
            show(index + 1);
        } else if (e.key === 'ArrowLeft') {
            show(index - 1);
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
        var step = e.target.closest('[data-step]');
        if (step) {
            show(index + parseInt(step.getAttribute('data-step'), 10));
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
        overlay.querySelector('.br-close').focus();
        // dva snímky: najprv sa vykreslí zatvorená kniha, potom sa spustí otvorenie
        requestAnimationFrame(function () {
            requestAnimationFrame(function () {
                if (overlay) overlay.classList.add('br-in', 'br-open');
            });
        });
    };

    document.addEventListener('click', function (e) {
        if (e.target.closest && e.target.closest('.book-cover, .book-open-hint')) {
            window.openBookReader();
        }
    });

    document.addEventListener('keydown', function (e) {
        if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('book-cover')) {
            e.preventDefault();
            window.openBookReader();
        }
    });
})();
