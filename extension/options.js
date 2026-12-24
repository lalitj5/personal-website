chrome.storage.local.get(['siteUrl', 'token']).then(function (c) {
    document.getElementById('siteUrl').value = c.siteUrl || '';
    document.getElementById('token').value = c.token || '';
});
document.getElementById('save').addEventListener('click', function () {
    chrome.storage.local.set({
        siteUrl: document.getElementById('siteUrl').value.trim(),
        token: document.getElementById('token').value.trim()
    }).then(function () { document.getElementById('status').textContent = 'Saved'; });
});
