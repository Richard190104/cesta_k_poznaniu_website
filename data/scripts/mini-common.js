// Spoločné pomocné funkcie pre podstránky (na hlavnej stránke ich dodáva content.js)
function esc(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function multiline(value) { return esc(value).replace(/\n/g, '<br>'); }
function arrowText(t) { return esc(t).replace(/\s*→\s*$/, '&nbsp; →'); }
function loadJSON(name) {
    return fetch('data/' + name + '.json', { cache: 'no-cache' }).then(function (r) {
        if (!r.ok) throw new Error(name + '.json: ' + r.status);
        return r.json();
    });
}
function logLoadError(name, error) { console.warn('Nepodarilo sa načítať ' + name, error); }
