(function() {
  'use strict';

  let words = [];
  let highlightColor = '#ffff00';
  let observer = null;

  // Show notification toast
  function showNotification(message, isError = false) {
    // Wait for body to be available
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', () => showNotification(message, isError));
      return;
    }

    // Remove existing notification if any
    const existingNotification = document.getElementById('highlighter-notification');
    if (existingNotification) {
      existingNotification.remove();
    }

    // Create notification element
    const notification = document.createElement('div');
    notification.id = 'highlighter-notification';
    notification.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      padding: 12px 20px;
      border-radius: 6px;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
      z-index: 999999;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
      font-size: 14px;
      font-weight: 500;
      max-width: 300px;
      animation: slideIn 0.3s ease-out;
      ${isError 
        ? 'background-color: #f8d7da; color: #721c24; border: 1px solid #f5c6cb;'
        : 'background-color: #d4edda; color: #155724; border: 1px solid #c3e6cb;'
      }
    `;
    notification.textContent = message;

    // Add animation keyframes if not already added
    if (!document.getElementById('highlighter-notification-styles')) {
      const style = document.createElement('style');
      style.id = 'highlighter-notification-styles';
      style.textContent = `
        @keyframes slideIn {
          from {
            transform: translateX(100%);
            opacity: 0;
          }
          to {
            transform: translateX(0);
            opacity: 1;
          }
        }
        @keyframes slideOut {
          from {
            transform: translateX(0);
            opacity: 1;
          }
          to {
            transform: translateX(100%);
            opacity: 0;
          }
        }
      `;
      document.head.appendChild(style);
    }

    document.body.appendChild(notification);

    // Auto-remove after 3 seconds
    setTimeout(() => {
      notification.style.animation = 'slideOut 0.3s ease-out';
      setTimeout(() => {
        if (notification.parentNode) {
          notification.remove();
        }
      }, 300);
    }, 3000);
  }

  // Load settings from storage
  function loadSettings() {
    chrome.storage.sync.get(['words', 'highlightColor'], (result) => {
      words = result.words || [];
      highlightColor = result.highlightColor || '#ffff00';
      highlightPage();
    });
  }

  // Check if node is already highlighted
  function isHighlighted(node) {
    return node.parentElement && node.parentElement.tagName === 'MARK' &&
           node.parentElement.hasAttribute('data-highlighter');
  }

  // Convert hex color to RGB
  function hexToRgb(hex) {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
      r: parseInt(result[1], 16),
      g: parseInt(result[2], 16),
      b: parseInt(result[3], 16)
    } : null;
  }

  // Check if element should be skipped
  function shouldSkipElement(element) {
    const skipTags = ['SCRIPT', 'STYLE', 'NOSCRIPT', 'IFRAME', 'OBJECT', 'EMBED'];
    return skipTags.includes(element.tagName) ||
           element.hasAttribute('data-highlighter-skip') ||
           element.closest('[data-highlighter-skip]');
  }

  // Detect if an element is in dark mode context
  function isDarkMode(element) {
    if (!element || !element.parentElement) return false;

    try {
      const parent = element.parentElement;
      const computedStyle = window.getComputedStyle(parent);
      const bgColor = computedStyle.backgroundColor;
      const textColor = computedStyle.color;

      // Check if prefers-color-scheme is dark
      if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        return true;
      }

      // Parse RGB color
      const parseRgb = (rgbStr) => {
        const match = rgbStr.match(/\d+/g);
        return match ? match.map(Number) : null;
      };

      // Calculate luminance
      const getLuminance = (rgb) => {
        const [r, g, b] = rgb.map(val => {
          val = val / 255;
          return val <= 0.03928 ? val / 12.92 : Math.pow((val + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };

      const bgRgb = parseRgb(bgColor);
      const textRgb = parseRgb(textColor);

      if (bgRgb) {
        const bgLuminance = getLuminance(bgRgb);
        // If background is dark (luminance < 0.5), it's dark mode
        if (bgLuminance < 0.5) return true;
      }

      if (textRgb) {
        const textLuminance = getLuminance(textRgb);
        // If text is light (luminance > 0.5), background is likely dark
        if (textLuminance > 0.5) return true;
      }

      return false;
    } catch (e) {
      return false;
    }
  }

  // Check if text matches any word in the list (whole word, case-insensitive)
  function matchesWord(text) {
    if (words.length === 0) return false;
    const normalizedText = text.toLowerCase().trim();
    return words.some(word => {
      const normalizedWord = word.toLowerCase().trim();
      if (normalizedWord.length === 0) return false;
      // Whole word matching using word boundaries
      const regex = new RegExp(`\\b${normalizedWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      return regex.test(normalizedText);
    });
  }

  // Highlight text in a text node
  function highlightTextNode(textNode) {
    if (shouldSkipElement(textNode.parentElement)) return;
    if (isHighlighted(textNode)) return;
    if (words.length === 0) return;

    const text = textNode.textContent;
    if (!text || text.trim().length === 0) return;

    // Check if text contains any word
    let hasMatch = false;
    const regex = new RegExp(
      words
        .filter(w => w.trim().length > 0)
        .map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join('|'),
      'gi'
    );

    if (!regex.test(text)) return;

    // Find all matches
    regex.lastIndex = 0; // Reset regex
    const matches = [];
    let match;
    while ((match = regex.exec(text)) !== null) {
      // Verify it's a whole word match
      const beforeChar = match.index > 0 ? text[match.index - 1] : ' ';
      const afterChar = match.index + match[0].length < text.length ? text[match.index + match[0].length] : ' ';
      const wordBoundaryBefore = /[\s\W]/.test(beforeChar) || match.index === 0;
      const wordBoundaryAfter = /[\s\W]/.test(afterChar) || match.index + match[0].length === text.length;

      if (wordBoundaryBefore && wordBoundaryAfter) {
        matches.push({
          index: match.index,
          length: match[0].length
        });
      }
    }

    if (matches.length === 0) return;

    // Create document fragment with highlighted parts
    const fragment = document.createDocumentFragment();
    let lastIndex = 0;

    matches.forEach(match => {
      // Add text before match
      if (match.index > lastIndex) {
        fragment.appendChild(document.createTextNode(text.substring(lastIndex, match.index)));
      }

      // Add highlighted match
      const mark = document.createElement('mark');
      mark.setAttribute('data-highlighter', 'true');
      mark.style.backgroundColor = highlightColor;

      // Enhance styling for dark mode
      const darkMode = isDarkMode(textNode);
      if (darkMode) {
        // Make it more prominent in dark mode
        mark.style.boxShadow = '0 0 4px rgba(255, 255, 255, 0.3), 0 0 8px rgba(255, 255, 255, 0.2)';
        mark.style.border = '1px solid rgba(255, 255, 255, 0.4)';
        mark.style.borderRadius = '3px';
        mark.style.padding = '2px 1px';
        mark.style.fontWeight = '600';
        // Brighten the color if it's too dark
        const rgb = hexToRgb(highlightColor);
        if (rgb) {
          const luminance = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
          if (luminance < 0.6) {
            // Brighten the color for better visibility
            const factor = 1.3;
            const brightenedRgb = {
              r: Math.min(255, Math.round(rgb.r * factor)),
              g: Math.min(255, Math.round(rgb.g * factor)),
              b: Math.min(255, Math.round(rgb.b * factor))
            };
            mark.style.backgroundColor = `rgb(${brightenedRgb.r}, ${brightenedRgb.g}, ${brightenedRgb.b})`;
          }
        }
      }

      mark.appendChild(document.createTextNode(text.substring(match.index, match.index + match.length)));
      fragment.appendChild(mark);

      lastIndex = match.index + match.length;
    });

    // Add remaining text
    if (lastIndex < text.length) {
      fragment.appendChild(document.createTextNode(text.substring(lastIndex)));
    }

    // Replace text node with fragment
    textNode.parentNode.replaceChild(fragment, textNode);
  }

  // Recursively process all text nodes in an element
  function processElement(element) {
    if (shouldSkipElement(element)) return;

    const walker = document.createTreeWalker(
      element,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: function(node) {
          if (shouldSkipElement(node.parentElement)) {
            return NodeFilter.FILTER_REJECT;
          }
          if (isHighlighted(node)) {
            return NodeFilter.FILTER_REJECT;
          }
          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );

    const textNodes = [];
    let node;
    while ((node = walker.nextNode())) {
      textNodes.push(node);
    }

    textNodes.forEach(highlightTextNode);
  }

  // Highlight the entire page
  function highlightPage() {
    if (words.length === 0) return;
    processElement(document.body);
  }

  // Setup mutation observer for dynamically loaded content
  function setupObserver() {
    if (observer) {
      observer.disconnect();
    }

    observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        mutation.addedNodes.forEach((node) => {
          if (node.nodeType === Node.ELEMENT_NODE) {
            processElement(node);
          } else if (node.nodeType === Node.TEXT_NODE && node.parentElement) {
            if (!shouldSkipElement(node.parentElement) && !isHighlighted(node)) {
              highlightTextNode(node);
            }
          }
        });
      });
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  // Initialize
  function init() {
    if (document.body) {
      loadSettings();
      setupObserver();
    } else {
      document.addEventListener('DOMContentLoaded', () => {
        loadSettings();
        setupObserver();
      });
    }

    // Listen for settings updates
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'sync') {
        if (changes.words || changes.highlightColor) {
          loadSettings();
          // Reload observer to pick up new content
          setupObserver();
        }
      }
    });

    // Listen for messages from background script (context menu)
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (message.action === 'showNotification') {
        showNotification(message.message, message.isError);
        sendResponse({ success: true });
      }
      return true;
    });
  }

  init();
})();

