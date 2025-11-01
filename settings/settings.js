(function() {
  'use strict';

  const wordInput = document.getElementById('wordInput');
  const addWordBtn = document.getElementById('addWordBtn');
  const wordList = document.getElementById('wordList');
  const emptyMessage = document.getElementById('emptyMessage');
  const colorPicker = document.getElementById('colorPicker');
  const colorDisplay = document.getElementById('colorDisplay');
  const statusMessage = document.getElementById('statusMessage');

  let words = [];
  let highlightColor = '#ffff00';

  // Show status message
  function showStatus(message, isError = false) {
    statusMessage.textContent = message;
    statusMessage.className = `status-message show ${isError ? 'error' : 'success'}`;
    setTimeout(() => {
      statusMessage.classList.remove('show');
    }, 3000);
  }

  // Load settings from storage
  function loadSettings() {
    chrome.storage.sync.get(['words', 'highlightColor'], (result) => {
      words = result.words || [];
      highlightColor = result.highlightColor || '#ffff00';
      colorPicker.value = highlightColor;
      colorDisplay.textContent = highlightColor;
      renderWordList();
    });
  }

  // Save settings to storage
  function saveSettings() {
    chrome.storage.sync.set({
      words: words,
      highlightColor: highlightColor
    }, () => {
      if (chrome.runtime.lastError) {
        showStatus('Error saving settings: ' + chrome.runtime.lastError.message, true);
      } else {
        showStatus('Settings saved successfully');
      }
    });
  }

  // Render word list
  function renderWordList() {
    wordList.innerHTML = '';
    if (words.length === 0) {
      emptyMessage.classList.add('show');
      wordList.style.display = 'none';
    } else {
      emptyMessage.classList.remove('show');
      wordList.style.display = 'block';
      words.forEach((word, index) => {
        const li = document.createElement('li');
        li.className = 'word-item';
        li.innerHTML = `
          <span class="word-text">${escapeHtml(word)}</span>
          <button class="remove-btn" data-index="${index}">Remove</button>
        `;
        wordList.appendChild(li);
      });

      // Add event listeners to remove buttons
      wordList.querySelectorAll('.remove-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          const index = parseInt(e.target.getAttribute('data-index'));
          removeWord(index);
        });
      });
    }
  }

  // Escape HTML to prevent XSS
  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // Add word to list
  function addWord() {
    const word = wordInput.value.trim();
    if (!word) {
      showStatus('Please enter a word', true);
      return;
    }

    if (words.includes(word)) {
      showStatus('Word already exists in the list', true);
      wordInput.value = '';
      return;
    }

    words.push(word);
    wordInput.value = '';
    renderWordList();
    saveSettings();
    showStatus(`"${word}" added successfully`);
  }

  // Remove word from list
  function removeWord(index) {
    if (index >= 0 && index < words.length) {
      const removedWord = words[index];
      words.splice(index, 1);
      renderWordList();
      saveSettings();
      showStatus(`"${removedWord}" removed successfully`);
    }
  }

  // Update highlight color
  function updateColor(color) {
    highlightColor = color;
    colorDisplay.textContent = color;
    saveSettings();
  }

  // Event listeners
  addWordBtn.addEventListener('click', addWord);

  wordInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      addWord();
    }
  });

  colorPicker.addEventListener('input', (e) => {
    updateColor(e.target.value);
  });

  // Load settings on page load
  loadSettings();
})();

