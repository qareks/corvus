const { ipcRenderer } = require('electron');

window.addEventListener('DOMContentLoaded', () => {
  const titleElement = document.querySelector('title');

  if (titleElement) {
    const observer = new MutationObserver(() => {
      const title = document.title;
      const match = title.match(/\((\d+)\)/);
      const count = match ? parseInt(match[1]) : 0;
      
      ipcRenderer.send('update-unread-count', count);
    });

    observer.observe(titleElement, { childList: true, characterData: true, subtree: true });
  }
});