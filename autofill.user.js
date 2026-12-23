// ==UserScript==
// @name Job application autofill
// @namespace williamseipp.job-application-autofill
// @version 0.1.0
// @description Fill empty applicant name fields with William Seipp.
// @downloadURL https://raw.githubusercontent.com/williamseipp/job-application-autofill/main/autofill.user.js
// @match https://*.greenhouse.io/*
// @match https://apply.workable.com/*
// @match https://jobs.ashbyhq.com/*
// @match https://jobs.lever.co/*
// @match https://*.myworkdayjobs.com/*
// @match https://*.smartrecruiters.com/*
// @match https://*.icims.com/*
// @match https://*.pinpointhq.com/*
// @grant none
// @run-at document-idle
// ==/UserScript==

(() => {
  'use strict';

  const profile = { first: 'William', last: 'Seipp', full: 'William Seipp' };
  const touched = new WeakSet();
  const normalize = value => value.replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase().replace(/[^a-z]+/g, ' ').trim();
  const aliases = {
    first: ['first name', 'firstname', 'given name', 'givenname', 'legal first name'],
    last: ['last name', 'lastname', 'family name', 'familyname', 'surname', 'legal last name'],
    full: ['name', 'full name', 'fullname', 'your name', 'legal name', 'applicant name'],
  };

  function classify(input) {
    // Never guess when a field mentions somebody else or a different kind of name.
    const labels = [...input.labels || []].map(label => label.textContent);
    const ariaLabels = (input.getAttribute('aria-labelledby') || '').split(/\s+/)
      .map(id => document.getElementById(id)?.textContent || '');
    const signals = [input.name, input.id, input.placeholder,
      input.getAttribute('aria-label') || '', ...labels, ...ariaLabels].map(normalize);
    if (signals.some(text => /\b(company|employer|reference|referee|manager|school|emergency|preferred|middle|username)\b/.test(text))) return null;
    const autocomplete = input.autocomplete.trim().split(/\s+/).at(-1);
    const standard = { 'given-name': 'first', 'family-name': 'last', name: 'full' };
    if (standard[autocomplete]) return standard[autocomplete];
    const matches = Object.keys(aliases).filter(key => signals.some(text =>
      aliases[key].includes(text.replace(/\s+(required|optional)$/, ''))));
    return matches.length === 1 ? matches[0] : null;
  }

  function fill() {
    for (const input of document.querySelectorAll('input')) {
      if (!['text', ''].includes(input.type) || input.disabled || input.readOnly ||
          input.value || touched.has(input) || input === document.activeElement ||
          !input.getClientRects().length || getComputedStyle(input).visibility !== 'visible') continue;
      const key = classify(input);
      if (!key) continue;
      touched.add(input);
      // Use the native setter so controlled React inputs see the subsequent event.
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, profile[key]);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  // Once the user edits a field, leave it alone even if they clear it.
  document.addEventListener('input', event => {
    if (event.isTrusted && event.target instanceof HTMLInputElement) touched.add(event.target);
  }, true);
  let pending = false;
  const observer = new MutationObserver(() => {
    if (pending) return;
    pending = true;
    setTimeout(() => { pending = false; fill(); }, 150);
  });
  observer.observe(document.documentElement, { childList: true, subtree: true,
    attributes: true, attributeFilter: ['style', 'class', 'hidden', 'disabled', 'readonly'] });
  fill();
})();
