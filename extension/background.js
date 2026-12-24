// Right-click selected text -> "Annotate selection" -> small popup window to type a note.
chrome.runtime.onInstalled.addListener(function () {
    chrome.contextMenus.create({ id: 'annotate', title: 'Annotate selection', contexts: ['selection'] });
});

chrome.action.onClicked.addListener(function () { chrome.runtime.openOptionsPage(); });

chrome.contextMenus.onClicked.addListener(function (info, tab) {
    if (info.menuItemId !== 'annotate') return;
    const params = new URLSearchParams({
        quote: info.selectionText || '',
        url: info.pageUrl || (tab && tab.url) || '',
        title: (tab && tab.title) || ''
    });
    chrome.windows.create({
        url: chrome.runtime.getURL('note.html') + '?' + params.toString(),
        type: 'popup', width: 460, height: 560
    });
});
