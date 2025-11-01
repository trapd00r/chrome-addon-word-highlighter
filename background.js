(function() {
  'use strict';

  // Create context menu item on extension install
  chrome.runtime.onInstalled.addListener(() => {
    chrome.contextMenus.create({
      id: 'add-to-highlighter',
      title: 'Add "%s" to highlighter',
      contexts: ['selection']
    });
  });

  // Handle context menu click
  chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === 'add-to-highlighter') {
      const selectedText = info.selectionText.trim();

      if (!selectedText) {
        return;
      }

      // Get current word list from storage
      chrome.storage.sync.get(['words'], (result) => {
        let words = result.words || [];

        // Check if word already exists (case-insensitive)
        const normalizedSelected = selectedText.toLowerCase();
        const alreadyExists = words.some(word => word.toLowerCase() === normalizedSelected);

        if (alreadyExists) {
          // Notify user that word already exists
          chrome.tabs.sendMessage(tab.id, {
            action: 'showNotification',
            message: `"${selectedText}" is already in your highlight list`,
            isError: true
          }).catch(() => {
            // Content script might not be loaded yet, that's okay
          });
        } else {
          // Add word to list
          words.push(selectedText);
          chrome.storage.sync.set({ words: words }, () => {
            if (chrome.runtime.lastError) {
              console.error('Error saving word:', chrome.runtime.lastError);
            } else {
              // Notify content script to show confirmation
              chrome.tabs.sendMessage(tab.id, {
                action: 'showNotification',
                message: `"${selectedText}" added to highlight list`,
                isError: false
              }).catch(() => {
                // Content script might not be loaded yet, that's okay
                // The word is still added to storage
              });
            }
          });
        }
      });
    }
  });
})();

