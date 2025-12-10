/**
 * Options Page Tab Navigation
 * Handles switching between different settings tabs
 */

function initializeTabs() {
  console.log('[Tabs] Initializing tabs...');
  const tabButtons = document.querySelectorAll('.tab-button');
  const tabPanels = document.querySelectorAll('.tab-panel');

  console.log('[Tabs] Found', tabButtons.length, 'tab buttons');
  console.log('[Tabs] Found', tabPanels.length, 'tab panels');

  // Add click handlers to all tab buttons
  tabButtons.forEach(button => {
    button.addEventListener('click', () => {
      const tabName = button.dataset.tab;
      console.log('[Tabs] Tab clicked:', tabName);
      switchTab(tabName);
    });
  });

  // Handle URL hash navigation (e.g., #categories)
  if (window.location.hash) {
    const tabName = window.location.hash.slice(1); // Remove the # character
    const validTabs = ['general', 'ioc-patterns', 'disabled-domains', 'categories', 'import-export'];
    if (validTabs.includes(tabName)) {
      switchTab(tabName);
    }
  }

  // Listen for hash changes (back/forward navigation)
  window.addEventListener('hashchange', () => {
    if (window.location.hash) {
      const tabName = window.location.hash.slice(1);
      switchTab(tabName, false); // Don't update hash since it's already changed
    }
  });
}

function switchTab(tabName, updateHash = true) {
  console.log('[Tabs] Switching to tab:', tabName);
  const tabButtons = document.querySelectorAll('.tab-button');
  const tabPanels = document.querySelectorAll('.tab-panel');

  // Remove active class from all buttons and panels
  tabButtons.forEach(btn => btn.classList.remove('active'));
  tabPanels.forEach(panel => panel.classList.remove('active'));

  // Add active class to selected button and panel
  const selectedButton = document.querySelector(`[data-tab="${tabName}"]`);
  const selectedPanel = document.querySelector(`#tab-${tabName}`);

  console.log('[Tabs] Selected button:', selectedButton);
  console.log('[Tabs] Selected panel:', selectedPanel);

  if (selectedButton && selectedPanel) {
    selectedButton.classList.add('active');
    selectedPanel.classList.add('active');
    console.log('[Tabs] Tab switched successfully');

    // Update URL hash for bookmarking (optional)
    if (updateHash) {
      window.location.hash = tabName;
    }

    // Scroll to top of page when switching tabs
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } else {
    console.error('[Tabs] Could not find button or panel for:', tabName);
  }
}

// Export for use in other modules
export { initializeTabs, switchTab };
