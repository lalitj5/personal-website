const q = new URLSearchParams(location.search);
const $ = function (id) { return document.getElementById(id); };
$('title').value = q.get('title') || '';
$('quote').value = q.get('quote') || '';
const sourceUrl = q.get('url') || '';
const status = $('status');

async function save() {
    const cfg = await chrome.storage.local.get(['siteUrl', 'token']);
    if (!cfg.siteUrl || !cfg.token) { status.textContent = 'Set the site URL and token in the extension options first.'; return; }
    $('save').disabled = true;
    status.textContent = 'Saving…';
    const body = { url: sourceUrl, title: $('title').value.trim(), quote: $('quote').value.trim(), note: $('note').value.trim() };
    const page = parseInt($('page').value, 10);
    if (page > 0) body.page = page;
    try {
        // Only the origin matters; ignore any path the user pasted (e.g. /api/annotations)
        const endpoint = new URL(cfg.siteUrl.trim()).origin + '/api/annotations';
        const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg.token },
            body: JSON.stringify(body)
        });
        if (!res.ok) throw new Error(res.status === 401 ? 'Wrong token' : 'Error ' + res.status + ' from ' + endpoint);
        status.textContent = 'Saved!';
        setTimeout(function () { window.close(); }, 600);
    } catch (e) {
        status.textContent = 'Failed: ' + e.message;
        $('save').disabled = false;
    }
}
$('save').addEventListener('click', save);
document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) save(); });
