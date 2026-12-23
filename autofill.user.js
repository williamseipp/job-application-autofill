// ==UserScript==
// @name Job application autofill
// @namespace williamseipp.job-application-autofill
// @version 0.4.0
// @description Fill applicant names, links, salary and authorization fields, and reuse a saved résumé PDF.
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
  const normalize = value => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/([a-z])([A-Z])/g, '$1 $2')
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
    // Upload support is optional and must never interrupt ordinary field filling.
    try { resumeUpload?.fill(); } catch { /* Leave the upload manual. */ }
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
  let resumeUpload = null;
  fill();
  try { resumeUpload = setupResumeUpload(); resumeUpload.fill(); }
  catch { /* Missing APIs or damaged storage must not stop other fields. */ }

  function setupResumeUpload() {
    const storageKey = 'resumePDF';
    const attempted = new WeakSet();
    let file = null;
    let panel = null;
    let status = null;
    const report = text => { if (status) status.textContent = text; };

    function decode(saved) {
      if (!saved || typeof saved.base64 !== 'string' || saved.base64.length > 7_000_000 ||
          typeof saved.name !== 'string' || !/\.pdf$/i.test(saved.name)) return null;
      const binary = atob(saved.base64);
      if (!binary.startsWith('%PDF-') || binary.length > 5 * 1024 * 1024) return null;
      return new File([Uint8Array.from(binary, char => char.charCodeAt(0))], saved.name,
        { type: 'application/pdf', lastModified: saved.lastModified || 0 });
    }
    try { file = decode(GM_getValue(storageKey, null)); } catch { /* Invalid saved PDF. */ }

    function candidates() {
      return [...document.querySelectorAll('input[type="file"]')].filter(input => {
        if (panel?.contains(input) || input.disabled || input.files?.length || attempted.has(input) || input.closest('[inert]')) return false;
        // Upload inputs are often hidden behind a visible Attach button.
        const texts = questionTexts(input);
        const identifiers = normalize([input.id, input.name, input.getAttribute('aria-label') || ''].join(' '));
        const captions = texts.join(' ');
        if (/\b(cover|letter|photo|image|portfolio|transcript|additional|supporting|other)\b/.test(captions+' '+identifiers)) return false;
        if (!/\b(resume|curriculum vitae|cv)\b/.test(captions+' '+identifiers)) return false;
        const accept = input.accept.toLowerCase().split(',').map(value => value.trim()).filter(Boolean);
        return !accept.length || accept.some(value => ['.pdf','application/pdf','application/*','*/*'].includes(value));
      });
    }

    function fillResume() {
      if (!file) return;
      const inputs = candidates();
      // Multiple empty résumé inputs can belong to different applications or steps.
      if (inputs.length !== 1) return;
      const input = inputs[0];
      attempted.add(input);
      try {
        const transfer = new DataTransfer();
        transfer.items.add(file);
        input.files = transfer.files;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        report(input.files?.[0]?.name === file.name ?
          'Attached '+file.name+'. Check the application shows it. Nothing submitted.' :
          'The site did not retain the attachment. Use the application’s upload button. Other fields still fill.');
      } catch {
        report('Automatic attachment failed. Other fields still fill. Use the application’s upload button.');
      }
    }

    GM_registerMenuCommand('Save résumé for automatic uploads', () => {
      try {
        if (panel?.isConnected) { panel.scrollIntoView(); return; }
        panel = document.createElement('section');
        panel.setAttribute('aria-label', 'Saved résumé');
        panel.style.cssText = 'position:fixed;bottom:12px;left:3%;width:94%;max-height:70vh;overflow:auto;z-index:2147483647;padding:16px;box-sizing:border-box;background:white;color:#111;border:2px solid #333;border-radius:8px;font:16px system-ui';
        const title = document.createElement('p');
        title.textContent = 'Choose your résumé PDF once. A copy stays in Violentmonkey and is shared with matching application uploads. Choose the September William_Seipp_Resume.pdf from Drive or Downloads. It will not sync later Drive edits.';
        const picker = document.createElement('input');
        picker.type = 'file'; picker.accept = '.pdf,application/pdf';
        picker.setAttribute('aria-label', 'Choose résumé PDF to save');
        status = document.createElement('p'); status.setAttribute('role', 'status');
        report(file ? 'Saved: '+file.name : 'No résumé saved.');
        const close = document.createElement('button'); close.type = 'button'; close.textContent = 'Close';
        close.onclick = () => panel.remove();
        picker.onchange = async () => {
          const selected = picker.files?.[0];
          if (!selected) return;
          try {
            if (!/\.pdf$/i.test(selected.name) || selected.size > 5 * 1024 * 1024) throw new Error();
            const bytes = new Uint8Array(await selected.arrayBuffer());
            let binary = '';
            for (const byte of bytes) binary += String.fromCharCode(byte);
            const saved = { name: selected.name, base64: btoa(binary), lastModified: selected.lastModified };
            const next = decode(saved);
            if (!next) throw new Error();
            await GM_setValue(storageKey, saved);
            file = next;
            report('Saved '+file.name+'. It will attach to matching empty résumé fields.');
            fillResume();
          } catch {
            report('Could not save this PDF. Choose a PDF under 5 MB. Other fields still fill.');
          }
        };
        panel.append(title, picker, status, close);
        document.body.append(panel);
      } catch { /* Menu failure must not affect the application. */ }
    });
    GM_registerMenuCommand('Forget saved résumé', async () => {
      try {
        await GM_setValue(storageKey, null);
        file = null;
        report('Saved copy deleted. Files already attached to applications remain.');
      } catch { report('Could not delete the saved copy.'); }
    });
    return { fill: fillResume };
  }
})();
