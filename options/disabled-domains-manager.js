// disabled-domains-manager.js
// Manages the disabled domains list in the options page

import { debugLog } from '../lib/debug-logger.js';
import { getSettings, updateSettings } from '../lib/storage-utils.js';
import { validateDomainPattern } from '../lib/domain-utils.js';

/**
 * Load and display disabled domains
 */
export async function loadDisabledDomains() {
  const settings = await getSettings();
  const disabledDomains = settings.disabledHighlightDomains || [];

  const listElement = document.getElementById('disabled-domains-list');
  if (!listElement) return;

  listElement.innerHTML = '';

  if (disabledDomains.length === 0) {
    // CSS will show "No disabled domains" message via ::after
    return;
  }

  disabledDomains.forEach((domain, index) => {
    const li = document.createElement('li');

    const domainSpan = document.createElement('span');
    domainSpan.className = 'domain-value';
    domainSpan.textContent = domain;
    domainSpan.title = domain + '\n\nDouble-click to edit';

    // Make domain editable on double-click
    domainSpan.addEventListener('dblclick', () => {
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'domain-value-input';
      input.value = domain;

      const saveEdit = async () => {
        const newDomain = input.value.trim();

        if (!newDomain) {
          alert('Domain cannot be empty');
          input.focus();
          return;
        }

        // Validate the domain pattern
        const validation = validateDomainPattern(newDomain);
        if (!validation.valid) {
          alert(`Invalid domain pattern: ${validation.message}`);
          input.focus();
          return;
        }

        // Check for duplicates (excluding current)
        const currentDomains = (await getSettings()).disabledHighlightDomains || [];
        if (currentDomains.some((d, i) => i !== index && d === newDomain)) {
          alert(`Domain "${newDomain}" already exists in the list.`);
          input.focus();
          return;
        }

        // Update domain
        const settings = await getSettings();
        const domains = settings.disabledHighlightDomains || [];
        if (index >= 0 && index < domains.length) {
          domains[index] = newDomain;
          await updateSettings({ disabledHighlightDomains: domains });
          debugLog('[Disabled Domains] Domain updated:', newDomain);

          // Reload list
          loadDisabledDomains();
        }
      };

      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          saveEdit();
        } else if (e.key === 'Escape') {
          loadDisabledDomains();
        }
      });

      input.addEventListener('blur', saveEdit);

      domainSpan.replaceWith(input);
      input.focus();
      input.select();
    });

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'icon-btn';
    deleteBtn.innerHTML = '🗑️';
    deleteBtn.title = `Remove ${domain}`;
    deleteBtn.addEventListener('click', () => deleteDomain(index));

    li.appendChild(domainSpan);
    li.appendChild(deleteBtn);
    listElement.appendChild(li);
  });
}

/**
 * Add a new domain to the disabled list
 * @param {string} domain - The domain pattern to add
 */
export async function addDisabledDomain(domain) {
  const trimmed = domain.trim();

  if (!trimmed) {
    return; // Silently ignore empty input
  }

  // Validate the domain pattern
  const validation = validateDomainPattern(trimmed);
  if (!validation.valid) {
    // Invalid pattern - focus input for user to correct
    const input = document.getElementById('disabled-domain-input');
    if (input) {
      input.focus();
    }
    return;
  }

  const settings = await getSettings();
  const disabledDomains = settings.disabledHighlightDomains || [];

  // Check for duplicates
  if (disabledDomains.includes(trimmed)) {
    // Duplicate - focus input, visual feedback already shown by real-time validation
    const input = document.getElementById('disabled-domain-input');
    if (input) {
      input.focus();
    }
    return;
  }

  // Add to list
  disabledDomains.push(trimmed);
  await updateSettings({ disabledHighlightDomains: disabledDomains });

  // Refresh display
  await loadDisabledDomains();

  // Clear input and reset styling
  const input = document.getElementById('disabled-domain-input');
  if (input) {
    input.value = '';
    input.style.backgroundColor = '';
    input.style.borderColor = '';
    input.style.color = '';
    input.title = 'Enter a domain pattern';
  }

  console.log('[Disabled Domains] Added:', trimmed);
}

/**
 * Delete a domain from the disabled list
 * @param {number} index - The index of the domain to remove
 */
export async function deleteDomain(index) {
  const settings = await getSettings();
  const disabledDomains = settings.disabledHighlightDomains || [];

  if (index < 0 || index >= disabledDomains.length) {
    console.error('[Disabled Domains] Invalid index:', index);
    return;
  }

  const domain = disabledDomains[index];

  // Confirm deletion
  if (!confirm(`Remove "${domain}" from disabled domains?`)) {
    return;
  }

  // Remove from array
  disabledDomains.splice(index, 1);
  await updateSettings({ disabledHighlightDomains: disabledDomains });

  // Refresh display
  await loadDisabledDomains();

  console.log('[Disabled Domains] Removed:', domain);
}

/**
 * Initialize disabled domains manager event listeners
 */
export function setupDisabledDomainsEvents() {
  const input = document.getElementById('disabled-domain-input');
  const addBtn = document.getElementById('add-disabled-domain-btn');

  if (input) {
    // Real-time validation as user types
    input.addEventListener('input', async () => {
      const domain = input.value.trim();

      // Clear validation if empty
      if (!domain) {
        input.style.backgroundColor = '';
        input.style.borderColor = '';
        input.title = 'Enter a domain pattern';
        return;
      }

      const settings = await getSettings();
      const disabledDomains = settings.disabledHighlightDomains || [];

      // Check for duplicates
      const isDuplicate = disabledDomains.some(d => d === domain);

      if (isDuplicate) {
        // Invalid - red background
        input.style.backgroundColor = '#fee2e2';
        input.style.borderColor = '#fca5a5';
        input.style.color = '#1e1e1e';
        input.title = 'This domain already exists in the disabled list';
      } else {
        // Valid - green background
        input.style.backgroundColor = '#dcfce7';
        input.style.borderColor = '#86efac';
        input.style.color = '#1e1e1e';
        input.title = 'Domain is unique and can be added';
      }
    });

    // Allow pressing Enter to add
    input.addEventListener('keypress', async (e) => {
      if (e.key === 'Enter') {
        await addDisabledDomain(input.value);
      }
    });
  }

  if (addBtn) {
    addBtn.addEventListener('click', async () => {
      if (input) {
        await addDisabledDomain(input.value);
      }
    });
  }

  // Load initial list
  loadDisabledDomains();
}
