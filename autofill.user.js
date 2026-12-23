// ==UserScript==
// @name Job application autofill
// @namespace williamseipp.job-application-autofill
// @version 0.3.0
// @description Fill empty applicant name fields and configured profile and project links.
// @downloadURL https://raw.githubusercontent.com/williamseipp/job-application-autofill/main/autofill.user.js
// @match https://*.greenhouse.io/*
// @match https://apply.workable.com/*
// @match https://jobs.ashbyhq.com/*
// @match https://jobs.lever.co/*
// @match https://*.myworkdayjobs.com/*
// @match https://*.smartrecruiters.com/*
// @match https://*.icims.com/*
// @match https://*.pinpointhq.com/*
// @match https://www.tek4real.com/careers/*
// @match https://rezifi.com/careers/*
// @match https://jobs.gem.com/*/*
// @grant GM_getValue
// @grant GM_setValue
// @grant GM_registerMenuCommand
// @run-at document-idle
// ==/UserScript==

(() => {
  'use strict';

  const profile = { first: 'William', last: 'Seipp', full: 'William Seipp' };
  const linkNames = { linkedin: 'LinkedIn profile', github: 'GitHub profile', project: 'Project' };
  const links = { linkedin: 'https://www.linkedin.com/in/william-seipp-8250b196/',
    github: 'https://github.com/williamseipp', project: 'https://latticeplatform.io/',
    ...GM_getValue('links', {}) };
  GM_registerMenuCommand('Edit application links', () => {
    const next = {};
    for (const [key, name] of Object.entries(linkNames)) {
      const answer = prompt(name + ' URL (blank to skip, reload to apply)', links[key] || '');
      if (answer === null) return;
      const value = answer.trim();
      if (!value) { next[key] = ''; continue; }
      let url;
      try { url = new URL(value); } catch { /* Report invalid URLs below. */ }
      if (url?.protocol !== 'https:' || url.username || url.password ||
          (key === 'github' && !/^https:\/\/(www\.)?github\.com\/[\w-]+\/?$/i.test(value)) ||
          (key === 'linkedin' && !/^https:\/\/([a-z]+\.)?linkedin\.com\/in\/[^/?#]+\/?/i.test(value))) {
        alert('Invalid HTTPS URL for ' + name + '. Nothing saved.');
        return;
      }
      next[key] = value;
    }
    GM_setValue('links', next);
  });

  const touched = new WeakSet();
  const normalize = value => value.replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase().replace(/[^a-z]+/g, ' ').trim();
  const aliases = {
    first: ['first name', 'firstname', 'given name', 'givenname', 'legal first name'],
    last: ['last name', 'lastname', 'family name', 'familyname', 'surname', 'legal last name'],
    full: ['name', 'full name', 'fullname', 'your name', 'legal name', 'applicant name'],
  };

  function linkKey(text) {
    const label = text.replace(/\blinked in\b/g, 'linkedin').replace(/\bgit hub\b/g, 'github')
      .replace(/^(optional|required) /, '').replace(/ (optional|required)$/, '')
      .replace(/^(please )?(provide|share|enter|leave|paste) /, '')
      .replace(/^(a )?(link|url) to /, '').replace(/^your /, '')
      .replace(/ if (you have one|available)$/, '');
    if (/^(personal )?website( url| link)?$/.test(label)) return 'project';
    if (/^(link|url) to (your )?project$/.test(text)) return 'project';
    const match = /^(linkedin|github)( profile)?( link| url)?$/.exec(label);
    if (match) return match[1];
    return /^project (link|url)$/.test(label) ? 'project' : null;
  }

  function classify(input) {
    // Never guess when a field mentions somebody else or a different kind of name.
    const labels = [...input.labels || []].map(label => label.textContent);
    // Gem renders the caption outside the input wrapper without a label association.
    if (location.hostname === 'jobs.gem.com' && !labels.length) {
      for (let node = input.parentElement; node && node !== document.body; node = node.parentElement) {
        if (node.querySelectorAll('input,select,textarea').length !== 1) break;
        if (node.innerText.trim()) {
          labels.push(node.innerText);
          break;
        }
      }
    }
    const ariaLabels = (input.getAttribute('aria-labelledby') || '').split(/\s+/)
      .map(id => document.getElementById(id)?.textContent || '');
    const signals = [input.name, input.id, input.placeholder,
      input.getAttribute('aria-label') || '', ...labels, ...ariaLabels].map(normalize);
    if (signals.some(text => /\b(company|employer|reference|referee|manager|school|emergency|preferred|middle|username)\b/.test(text))) return null;
    const prompts = [...labels, ...ariaLabels, input.getAttribute('aria-label') || '']
      .map(normalize).filter(Boolean);
    const keys = new Set(signals.map(linkKey).filter(Boolean));
    if (keys.size) {
      const [key] = keys;
      // A generic ID or example placeholder must never override a mixed question.
      if (signals.some(text => /\b(portfolio|repository|repo|handle|username)\b/.test(text))) return null;
      if (keys.size !== 1 || prompts.some(text => linkKey(text) !== key)) return null;
      return key;
    }
    if (input.type === 'url' || signals.some(text => /\b(linked ?in|git ?hub|portfolio|project|website|url)\b/.test(text))) return null;
    const autocomplete = input.autocomplete.trim().split(/\s+/).at(-1);
    const standard = { 'given-name': 'first', 'family-name': 'last', name: 'full' };
    if (standard[autocomplete]) return standard[autocomplete];
    const matches = Object.keys(aliases).filter(key => signals.some(text =>
      aliases[key].includes(text.replace(/\s+(required|optional)$/, ''))));
    return matches.length === 1 ? matches[0] : null;
  }

  function fill() {
    for (const input of document.querySelectorAll('input')) {
      if (!['text', 'url'].includes(input.type) || input.disabled || input.readOnly ||
          input.value || touched.has(input) || input === document.activeElement ||
          !input.getClientRects().length || getComputedStyle(input).visibility !== 'visible') continue;
      const key = classify(input);
      const value = Object.hasOwn(linkNames, key) ? links[key] : profile[key];
      if (!value) continue;
      touched.add(input);
      // Use the native setter so controlled React inputs see the subsequent event.
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    fillAuthorization();
    fillSalary();
  }

  function questionTexts(element) {
    const texts = [...element.labels || []].map(label => {
      const copy = label.cloneNode(true);
      copy.querySelectorAll('select,input,textarea').forEach(control => control.remove());
      return copy.textContent;
    });
    texts.push(element.getAttribute('aria-label') || '');
    texts.push(...(element.getAttribute('aria-labelledby') || '').split(/\s+/)
      .map(id => document.getElementById(id)?.textContent || ''));
    return texts.map(normalize).filter(Boolean);
  }

  function fillSalary() {
    const answer = 'Open to compensation within the posted range, depending on responsibilities and the overall package.';
    const questions = new Set(['salary expectations', 'expected salary', 'desired salary',
      'what are your salary expectations', 'what is your desired salary range',
      'please indicate your target salary range for this position',
      'what is your yearly compensation expectation',
      'what are your salary expectations please include the amount and currency']);
    for (const field of document.querySelectorAll('input[type="text"],input:not([type]),textarea')) {
      if (!(field.required || field.getAttribute('aria-required') === 'true') || field.disabled || field.readOnly ||
          field.value || touched.has(field) || field === document.activeElement ||
          field.closest('[role="combobox"],[hidden],[inert]') || field.getAttribute('role') === 'combobox' ||
          field.hasAttribute('pattern') || ['numeric','decimal'].includes(field.inputMode) ||
          (field.maxLength >= 0 && field.maxLength < answer.length) ||
          !field.getClientRects().length || getComputedStyle(field).visibility !== 'visible') continue;
      const texts = questionTexts(field).map(text => text.replace(/ (required|optional)$/, ''));
      if (!texts.length || !texts.every(text => questions.has(text))) continue;
      touched.add(field);
      const prototype = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(prototype, 'value').set.call(field, answer);
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  function authorizationAnswer(element) {
    const answers = questionTexts(element).map(text => {
      text = text.replace(/ (required|optional)$/, '');
      if (/^are you (legally )?(authorized|eligible) to work in (the )?(united states( of america)?|u s|usa)$/.test(text)) return 'yes';
      if (/^will you (now or in the future |now or in future |now or at any time in the future )?require (visa |employment visa |immigration )?sponsorship( (for employment|to work)( in (the )?(united states|u s|usa))?)?$/.test(text)) return 'no';
      return null;
    });
    return answers.length && answers.every(value => value && value === answers[0]) ? answers[0] : null;
  }

  function fillAuthorization() {
    for (const select of document.querySelectorAll('select')) {
      if (select.disabled || select.multiple || select.value || touched.has(select) ||
          select === document.activeElement || !select.getClientRects().length ||
          getComputedStyle(select).visibility !== 'visible') continue;
      const answer = authorizationAnswer(select);
      if (!answer) continue;
      const options = [...select.options].filter(option => !option.disabled && normalize(option.textContent) === answer);
      if (options.length !== 1) continue;
      touched.add(select);
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, options[0].value);
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  // Once the user edits a field, leave it alone even if they clear it.
  document.addEventListener('input', event => {
    if (event.isTrusted && (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.target instanceof HTMLTextAreaElement)) touched.add(event.target);
  }, true);
  let pending = false;
  const observer = new MutationObserver(() => {
    if (pending) return;
    pending = true;
    setTimeout(() => { pending = false; fill(); }, 150);
  });
  observer.observe(document.documentElement, { childList: true, subtree: true,
    attributes: true, attributeFilter: ['style', 'class', 'hidden', 'disabled', 'readonly', 'required', 'aria-required'] });
  fill();
})();
