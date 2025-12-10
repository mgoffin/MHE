// custom-patterns-manager.js
// Handles custom IOC regex pattern management in options page

import { getSettings, updateSettings } from '../lib/storage-utils.js';
import { debugLog } from '../lib/debug-logger.js';

/**
 * Set up custom patterns event listeners
 */
export function setupCustomPatternsEvents() {
  const addBtn = document.getElementById('add-custom-pattern-btn');
  const nameInput = document.getElementById('custom-pattern-name-input');
  const typeInput = document.getElementById('custom-pattern-type-input');
  const regexInput = document.getElementById('custom-pattern-regex-input');
  const colorInput = document.getElementById('custom-pattern-color-input');
  const testInput = document.getElementById('custom-pattern-test-input');
  const patternsList = document.getElementById('custom-patterns-list');

  if (!addBtn || !nameInput || !typeInput || !regexInput || !colorInput || !patternsList) {
    console.warn('[MH options] Custom patterns elements not found');
    return;
  }

  // Load existing patterns
  loadCustomPatterns();

  // Real-time regex testing for the Add Pattern form
  if (testInput) {
    const testRegex = () => {
      const regexValue = regexInput.value.trim();
      const testValue = testInput.value.trim();

      // Clear styling if either is empty
      if (!regexValue || !testValue) {
        testInput.style.backgroundColor = '';
        testInput.style.borderColor = '';
        testInput.title = 'Test your regex here (optional)';
        return;
      }

      try {
        const regex = new RegExp(regexValue, 'i'); // Case-insensitive test
        const matches = regex.test(testValue);

        if (matches) {
          // Match - green background
          testInput.style.backgroundColor = '#dcfce7';
          testInput.style.borderColor = '#86efac';
          testInput.title = '✓ Matches the regex pattern';
        } else {
          // No match - red background
          testInput.style.backgroundColor = '#fee2e2';
          testInput.style.borderColor = '#fca5a5';
          testInput.title = '✗ Does not match the regex pattern';
        }
      } catch (e) {
        // Invalid regex - yellow/warning background
        testInput.style.backgroundColor = '#fef3c7';
        testInput.style.borderColor = '#fbbf24';
        testInput.title = `Invalid regex: ${e.message}`;
      }
    };

    // Test on both inputs changing
    regexInput.addEventListener('input', testRegex);
    testInput.addEventListener('input', testRegex);
  }

  // Real-time validation for name input
  nameInput.addEventListener('input', async () => {
    const name = nameInput.value.trim();

    if (!name) {
      nameInput.style.backgroundColor = '';
      nameInput.style.borderColor = '';
      nameInput.style.color = '';
      return;
    }

    const settings = await getSettings();
    const patterns = settings.customIocPatterns || [];
    const isDuplicate = patterns.some(p => p.name.toLowerCase() === name.toLowerCase());

    if (isDuplicate) {
      nameInput.style.backgroundColor = '#fee2e2';
      nameInput.style.borderColor = '#fca5a5';
      nameInput.style.color = '#1e1e1e';
      nameInput.title = 'This pattern name already exists';
    } else {
      nameInput.style.backgroundColor = '#dcfce7';
      nameInput.style.borderColor = '#86efac';
      nameInput.style.color = '#1e1e1e';
      nameInput.title = 'Pattern name is available';
    }
  });

  // Real-time validation for type input
  typeInput.addEventListener('input', async () => {
    const type = typeInput.value.trim();

    if (!type) {
      typeInput.style.backgroundColor = '';
      typeInput.style.borderColor = '';
      typeInput.style.color = '';
      return;
    }

    const settings = await getSettings();
    const patterns = settings.customIocPatterns || [];
    const isDuplicate = patterns.some(p => p.type && p.type.toLowerCase() === type.toLowerCase());

    if (isDuplicate) {
      typeInput.style.backgroundColor = '#fee2e2';
      typeInput.style.borderColor = '#fca5a5';
      typeInput.style.color = '#1e1e1e';
      typeInput.title = 'This pattern type already exists';
    } else {
      typeInput.style.backgroundColor = '#dcfce7';
      typeInput.style.borderColor = '#86efac';
      typeInput.style.color = '#1e1e1e';
      typeInput.title = 'Pattern type is available';
    }
  });

  // Add pattern button
  addBtn.addEventListener('click', async () => {
    const name = nameInput.value.trim();
    const type = typeInput.value.trim();
    const regex = regexInput.value.trim();
    const color = colorInput.value;

    if (!name) {
      nameInput.focus();
      return;
    }

    if (!type) {
      typeInput.focus();
      return;
    }

    if (!regex) {
      regexInput.focus();
      return;
    }

    // Validate regex
    try {
      new RegExp(regex);
    } catch (e) {
      alert(`Invalid regex pattern: ${e.message}`);
      regexInput.focus();
      return;
    }

    // Get current patterns
    const settings = await getSettings();
    const patterns = settings.customIocPatterns || [];

    // Check if pattern name already exists (should already be visually indicated)
    if (patterns.some(p => p.name.toLowerCase() === name.toLowerCase())) {
      nameInput.focus();
      return;
    }

    // Check if pattern type already exists (should already be visually indicated)
    if (patterns.some(p => p.type && p.type.toLowerCase() === type.toLowerCase())) {
      typeInput.focus();
      return;
    }

    // Add new pattern
    patterns.push({
      name,
      type,
      regex,
      color: color || '#dddddd',
      enabled: true
    });

    // Save
    await updateSettings({ customIocPatterns: patterns });
    debugLog('[MH options] Custom pattern added:', name);

    // Clear inputs and reset validation styles
    nameInput.value = '';
    nameInput.style.backgroundColor = '';
    nameInput.style.borderColor = '';
    nameInput.style.color = '';
    nameInput.title = '';

    typeInput.value = '';
    typeInput.style.backgroundColor = '';
    typeInput.style.borderColor = '';
    typeInput.style.color = '';
    typeInput.title = '';

    regexInput.value = '';
    colorInput.value = '#fff3b0';

    // Clear test input
    if (testInput) {
      testInput.value = '';
      testInput.style.backgroundColor = '';
      testInput.style.borderColor = '';
      testInput.title = 'Test your regex here (optional)';
    }

    // Reload list
    loadCustomPatterns();
  });

  // Enter key support
  nameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      typeInput.focus();
    }
  });

  typeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      regexInput.focus();
    }
  });

  regexInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      addBtn.click();
    }
  });
}

/**
 * Load and display custom patterns
 */
async function loadCustomPatterns() {
  const patternsList = document.getElementById('custom-patterns-list');
  if (!patternsList) return;

  const settings = await getSettings();
  const patterns = settings.customIocPatterns || [];

  // Clear list
  patternsList.innerHTML = '';

  if (patterns.length === 0) {
    const emptyNote = document.createElement('li');
    emptyNote.style.gridColumn = '1 / -1';
    emptyNote.style.padding = '40px 20px';
    emptyNote.style.textAlign = 'center';
    emptyNote.style.color = '#999';
    emptyNote.style.fontSize = '14px';
    emptyNote.style.fontStyle = 'italic';
    emptyNote.innerHTML = 'No IOC patterns configured.<br>Add one above to start detecting indicators of compromise.';
    patternsList.appendChild(emptyNote);
    return;
  }

  // Sort patterns alphabetically by name (case-insensitive)
  // Create a sorted copy with original indices preserved
  const sortedPatterns = patterns
    .map((pattern, index) => ({ pattern, originalIndex: index }))
    .sort((a, b) => {
      const nameA = (a.pattern.name || '').toLowerCase();
      const nameB = (b.pattern.name || '').toLowerCase();
      return nameA.localeCompare(nameB);
    });

  // Add all patterns in sorted order
  sortedPatterns.forEach(({ pattern, originalIndex }) => {
    patternsList.appendChild(createPatternRow(pattern, originalIndex));
  });
}

/**
 * Create a pattern row element
 * @param {object} pattern - Pattern object
 * @param {number} index - Pattern index in settings array
 * @returns {HTMLElement} Pattern row element
 */
function createPatternRow(pattern, index) {
  const li = document.createElement('li');
  li.dataset.testMode = 'false'; // Track test mode state

  // Pattern name (editable on double-click)
  const nameSpan = document.createElement('span');
  nameSpan.className = 'pattern-name';
  nameSpan.textContent = pattern.name;
  nameSpan.title = pattern.name + '\n\nDouble-click to edit';

  // Make name editable on double-click
  nameSpan.addEventListener('dblclick', async () => {
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'pattern-name-edit-input';
    input.value = pattern.name;

    // Create warning icon (initially hidden)
    const warningIcon = document.createElement('span');
    warningIcon.className = 'pattern-name-warning-icon';
    warningIcon.innerHTML = '⚠️';
    warningIcon.style.display = 'none';
    warningIcon.style.marginLeft = '4px';
    warningIcon.style.color = '#b91c1c';
    warningIcon.style.fontSize = '14px';
    warningIcon.title = 'Duplicate IOC name detected';

    // Validation function
    const validateName = async (value) => {
      const trimmedValue = value.trim();
      if (!trimmedValue) {
        input.style.backgroundColor = '#fee2e2';
        input.style.borderColor = '#fca5a5';
        input.style.color = '#1e1e1e';
        warningIcon.style.display = 'none';
        return false;
      }

      // Check for duplicates (excluding current pattern)
      const settings = await getSettings();
      const patterns = settings.customIocPatterns || [];
      const isDuplicate = patterns.some((p, i) =>
        i !== index && p.name.toLowerCase() === trimmedValue.toLowerCase()
      );

      if (isDuplicate) {
        input.style.backgroundColor = '#fee2e2';
        input.style.borderColor = '#fca5a5';
        input.style.color = '#1e1e1e';
        warningIcon.style.display = 'inline';
        warningIcon.title = 'Duplicate IOC name detected';
        return false;
      } else {
        input.style.backgroundColor = '#dcfce7';
        input.style.borderColor = '#86efac';
        input.style.color = '#1e1e1e';
        warningIcon.style.display = 'none';
        return true;
      }
    };

    // Real-time validation
    input.addEventListener('input', () => {
      validateName(input.value);
    });

    let isSaving = false;

    const saveEdit = async () => {
      if (isSaving) return; // Prevent double-save

      const newName = input.value.trim();

      // Validate - if invalid, just revert without saving
      const isValid = await validateName(newName);
      if (!isValid) {
        // Invalid - revert to original
        loadCustomPatterns();
        return;
      }

      // Valid - save the change
      isSaving = true;
      const settings = await getSettings();
      const patterns = settings.customIocPatterns || [];
      if (index >= 0 && index < patterns.length) {
        patterns[index].name = newName;
        await updateSettings({ customIocPatterns: patterns });
        debugLog('[MH options] Pattern name updated:', newName);

        // Reload list
        loadCustomPatterns();
      }
    };

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        saveEdit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        loadCustomPatterns(); // Cancel - revert without saving
      }
    });

    input.addEventListener('blur', () => {
      if (!isSaving) {
        saveEdit();
      }
    });

    // Replace name span with input and warning icon wrapper
    const wrapper = document.createElement('div');
    wrapper.style.display = 'flex';
    wrapper.style.alignItems = 'center';
    wrapper.appendChild(input);
    wrapper.appendChild(warningIcon);

    nameSpan.replaceWith(wrapper);
    input.focus();
    input.select();

    // Initial validation
    validateName(input.value);
  });

  // Pattern type (editable on double-click)
  const typeSpan = document.createElement('span');
  typeSpan.className = 'pattern-type';
  typeSpan.textContent = pattern.type || 'other';
  typeSpan.title = (pattern.type || 'other') + '\n\nDouble-click to edit';

  // Make type editable on double-click
  typeSpan.addEventListener('dblclick', async () => {
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'pattern-type-edit-input';
    input.value = pattern.type || 'other';

    // Create warning icon (initially hidden)
    const warningIcon = document.createElement('span');
    warningIcon.className = 'pattern-type-warning-icon';
    warningIcon.innerHTML = '⚠️';
    warningIcon.style.display = 'none';
    warningIcon.style.marginLeft = '4px';
    warningIcon.style.color = '#b91c1c';
    warningIcon.style.fontSize = '14px';
    warningIcon.title = 'Duplicate type detected';

    // Validation function
    const validateType = async (value) => {
      const trimmedValue = value.trim();
      if (!trimmedValue) {
        input.style.backgroundColor = '#fee2e2';
        input.style.borderColor = '#fca5a5';
        input.style.color = '#1e1e1e';
        warningIcon.style.display = 'none';
        return false;
      }

      // Check for duplicates (excluding current pattern)
      const settings = await getSettings();
      const patterns = settings.customIocPatterns || [];
      const isDuplicate = patterns.some((p, i) =>
        i !== index && p.type && p.type.toLowerCase() === trimmedValue.toLowerCase()
      );

      if (isDuplicate) {
        input.style.backgroundColor = '#fee2e2';
        input.style.borderColor = '#fca5a5';
        input.style.color = '#1e1e1e';
        warningIcon.style.display = 'inline';
        warningIcon.title = 'Duplicate type detected';
        return false;
      } else {
        input.style.backgroundColor = '#dcfce7';
        input.style.borderColor = '#86efac';
        input.style.color = '#1e1e1e';
        warningIcon.style.display = 'none';
        return true;
      }
    };

    // Real-time validation
    input.addEventListener('input', () => {
      validateType(input.value);
    });

    let isSaving = false;

    const saveEdit = async () => {
      if (isSaving) return; // Prevent double-save

      const newType = input.value.trim();

      // Validate - if invalid, just revert without saving
      const isValid = await validateType(newType);
      if (!isValid) {
        // Invalid - revert to original
        loadCustomPatterns();
        return;
      }

      // Valid - save the change
      isSaving = true;
      const settings = await getSettings();
      const patterns = settings.customIocPatterns || [];
      if (index >= 0 && index < patterns.length) {
        patterns[index].type = newType;
        await updateSettings({ customIocPatterns: patterns });
        debugLog('[MH options] Pattern type updated:', newType);

        // Reload list
        loadCustomPatterns();
      }
    };

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        saveEdit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        loadCustomPatterns(); // Cancel - revert without saving
      }
    });

    input.addEventListener('blur', () => {
      if (!isSaving) {
        saveEdit();
      }
    });

    // Replace type span with input and warning icon wrapper
    const wrapper = document.createElement('div');
    wrapper.style.display = 'flex';
    wrapper.style.alignItems = 'center';
    wrapper.appendChild(input);
    wrapper.appendChild(warningIcon);

    typeSpan.replaceWith(wrapper);
    input.focus();
    input.select();

    // Initial validation
    validateType(input.value);
  });

  // Regex pattern (editable on double-click)
  const regexSpan = document.createElement('span');
  regexSpan.className = 'pattern-regex';
  regexSpan.textContent = pattern.regex;
  regexSpan.title = pattern.regex + '\n\nDouble-click to edit';

  // Make regex editable on double-click
  regexSpan.addEventListener('dblclick', () => {
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'pattern-regex-input';
    input.value = pattern.regex;

    const saveEdit = async () => {
      const newRegex = input.value.trim();

      if (!newRegex) {
        alert('Regex pattern cannot be empty');
        input.focus();
        return;
      }

      // Validate regex
      try {
        new RegExp(newRegex);
      } catch (e) {
        alert(`Invalid regex pattern: ${e.message}`);
        input.focus();
        return;
      }

      // Update pattern
      const settings = await getSettings();
      const patterns = settings.customIocPatterns || [];
      if (index >= 0 && index < patterns.length) {
        patterns[index].regex = newRegex;
        await updateSettings({ customIocPatterns: patterns });
        debugLog('[MH options] Pattern regex updated:', patterns[index].name, newRegex);

        // Reload list
        loadCustomPatterns();
      }
    };

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        saveEdit();
      } else if (e.key === 'Escape') {
        loadCustomPatterns();
      }
    });

    input.addEventListener('blur', saveEdit);

    regexSpan.replaceWith(input);
    input.focus();
    input.select();
  });

  // Color picker
  const colorInput = document.createElement('input');
  colorInput.type = 'color';
  colorInput.value = pattern.color || '#dddddd';
  colorInput.style.width = '40px';
  colorInput.style.height = '30px';
  colorInput.style.border = '1px solid #ccc';
  colorInput.style.borderRadius = '3px';
  colorInput.style.cursor = 'pointer';
  colorInput.title = 'Change highlight color';
  colorInput.addEventListener('change', async () => {
    await updatePatternColor(index, colorInput.value);
  });

  // Test button (using icon)
  const testBtn = document.createElement('button');
  testBtn.className = 'icon-btn';
  testBtn.innerHTML = '🧪';
  testBtn.title = 'Test pattern';
  testBtn.addEventListener('click', () => toggleTestMode(li, pattern, regexSpan));

  // Delete button (using icon like categories)
  const deleteBtn = document.createElement('button');
  deleteBtn.className = 'icon-btn';
  deleteBtn.innerHTML = '🗑️';
  deleteBtn.title = 'Delete pattern';
  deleteBtn.addEventListener('click', async () => {
    if (confirm(`Delete pattern "${pattern.name}"?\n\nThis will permanently remove this IOC detection pattern.`)) {
      await deletePattern(index);
    }
  });

  li.appendChild(nameSpan);
  li.appendChild(typeSpan);
  li.appendChild(regexSpan);
  li.appendChild(colorInput);
  li.appendChild(testBtn);
  li.appendChild(deleteBtn);

  return li;
}

/**
 * Toggle a pattern's enabled state
 * @param {number} index - Pattern index to toggle
 * @param {boolean} enabled - New enabled state
 */
async function togglePattern(index, enabled) {
  const settings = await getSettings();
  const patterns = settings.customIocPatterns || [];

  if (index >= 0 && index < patterns.length) {
    patterns[index].enabled = enabled;
    await updateSettings({ customIocPatterns: patterns });
    debugLog('[MH options] Pattern toggled:', patterns[index].name, enabled);
  }
}

/**
 * Update a pattern's color
 * @param {number} index - Pattern index
 * @param {string} color - New color hex value
 */
async function updatePatternColor(index, color) {
  const settings = await getSettings();
  const patterns = settings.customIocPatterns || [];

  if (index >= 0 && index < patterns.length) {
    patterns[index].color = color;
    await updateSettings({ customIocPatterns: patterns });
    debugLog('[MH options] Pattern color updated:', patterns[index].name, color);
  }
}

/**
 * Delete a custom pattern
 * @param {number} index - Pattern index to delete
 */
async function deletePattern(index) {
  const settings = await getSettings();
  const patterns = settings.customIocPatterns || [];

  patterns.splice(index, 1);

  await updateSettings({ customIocPatterns: patterns });
  debugLog('[MH options] Custom pattern deleted at index:', index);

  loadCustomPatterns();
}

/**
 * Toggle test mode for a pattern row
 * @param {HTMLElement} li - The list item element
 * @param {object} pattern - Pattern object
 * @param {HTMLElement} regexSpan - The regex span element
 */
function toggleTestMode(li, pattern, regexSpan) {
  const isTestMode = li.dataset.testMode === 'true';

  if (isTestMode) {
    // Exit test mode - remove wrapper and restore regex span
    const wrapper = li.querySelector('.pattern-test-wrapper');
    if (wrapper) {
      // Get the regex span before removing wrapper
      const regex = wrapper.querySelector('.pattern-regex');
      if (regex) {
        // Insert regex span back into the list item at position 2 (after name and type)
        const children = Array.from(li.children);
        // Insert at position 2 (after name and type, before color picker)
        if (children.length >= 2) {
          li.insertBefore(regex, children[2]);
        } else {
          li.appendChild(regex);
        }
      }
      // Remove the wrapper completely
      wrapper.remove();
    }
    li.dataset.testMode = 'false';
    // Reset grid to normal alignment
    li.style.alignItems = 'center';
  } else {
    // Enter test mode - create and insert test input
    const testInput = document.createElement('input');
    testInput.type = 'text';
    testInput.className = 'pattern-test-input';
    testInput.placeholder = 'Enter test text to validate against pattern...';

    // Validate input against pattern in real-time
    testInput.addEventListener('input', () => {
      const testValue = testInput.value.trim();

      if (!testValue) {
        // Empty - neutral state
        testInput.style.backgroundColor = '';
        testInput.style.borderColor = '#ccc';
        testInput.style.color = '';
        testInput.title = '';
        return;
      }

      try {
        const regex = new RegExp(pattern.regex, 'gi');
        const matches = testValue.match(regex);

        if (matches && matches.length > 0) {
          // Match found - green background with dark text
          testInput.style.backgroundColor = '#dcfce7'; // light green
          testInput.style.borderColor = '#86efac';
          testInput.style.color = '#1e1e1e'; // dark text for readability
          testInput.title = `✅ Match found! (${matches.length} match(es))`;
        } else {
          // No match - red background with dark text
          testInput.style.backgroundColor = '#fee2e2'; // light red
          testInput.style.borderColor = '#fca5a5';
          testInput.style.color = '#1e1e1e'; // dark text for readability
          testInput.title = '❌ No match';
        }
      } catch (e) {
        // Invalid regex - yellow background with dark text
        testInput.style.backgroundColor = '#fef3c7'; // light yellow
        testInput.style.borderColor = '#fcd34d';
        testInput.style.color = '#1e1e1e'; // dark text for readability
        testInput.title = `⚠️ Error: ${e.message}`;
      }
    });    // Create a wrapper div to hold both regex and test input
    const wrapper = document.createElement('div');
    wrapper.className = 'pattern-test-wrapper';
    wrapper.style.display = 'flex';
    wrapper.style.flexDirection = 'column';
    wrapper.style.gap = '4px';
    wrapper.style.width = '100%';

    // Move regex span into wrapper
    const parent = regexSpan.parentElement;
    regexSpan.remove();
    wrapper.appendChild(regexSpan);
    wrapper.appendChild(testInput);

    // Find the position where regex was (column 2, after name and type)
    const children = Array.from(li.children);
    // Insert wrapper at position 2 (after name and type, before color picker)
    if (children.length >= 2) {
      li.insertBefore(wrapper, children[2]);
    } else {
      li.appendChild(wrapper);
    }

    // Adjust grid alignment for test mode
    li.style.alignItems = 'start';

    // Focus the input
    testInput.focus();

    li.dataset.testMode = 'true';
  }
}