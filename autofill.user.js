// ==UserScript==
// @name Job application autofill
// @namespace williamseipp.job-application-autofill
// @version 0.6.1
// @description Fill agreed application answers, use private demographic preferences, and reuse a saved résumé PDF.
// @downloadURL https://raw.githubusercontent.com/williamseipp/job-application-autofill/main/autofill.user.js
// @match *://*/*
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
  const knownApplicationHost = /(^|\.)greenhouse\.io$|^apply\.workable\.com$|^jobs\.ashbyhq\.com$|^jobs\.lever\.co$|(^|\.)myworkdayjobs\.com$|(^|\.)smartrecruiters\.com$|(^|\.)icims\.com$|(^|\.)pinpointhq\.com$|^www\.tek4real\.com$|^rezifi\.com$|^jobs\.gem\.com$/i.test(location.hostname);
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
    if (/\blinkedin\b/.test(label) && !/\b(company|employer|reference|referee|manager|username|handle)\b/.test(label)) return 'linkedin';
    if (/\bgithub\b/.test(label) && !/\b(company|employer|reference|referee|manager|username|handle|repository|repo)\b/.test(label)) return 'github';
    return /^project (link|url)$/.test(label) ? 'project' : null;
  }

  function classify(input) {
    // Never guess when a field mentions somebody else or a different kind of name.
    const labels = [...input.labels || []].map(label => label.textContent);
    // Some forms render the caption outside the input's label association.
    if (!labels.length) {
      for (let node = input.parentElement; node && node !== document.body; node = node.parentElement) {
        if (node.querySelectorAll('input,select,textarea').length !== 1) break;
        const text = node.innerText.trim();
        if (text && text.length <= 200) {
          labels.push(text);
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
    if (knownApplicationHost) {
      fillAuthorization();
      fillSalary();
      try { agreedFields?.fill(); } catch { /* An unfamiliar widget stays manual. */ }
    }
    // Upload support is optional and must never interrupt ordinary field filling.
    if (knownApplicationHost) {
      try { resumeUpload?.fill(); } catch { /* Leave the upload manual. */ }
    }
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
  let agreedFields = null;
  fill();
  if (knownApplicationHost) try { agreedFields = setupAgreedFields(); agreedFields.fill(); }
  catch { /* Additional field support is isolated from the original filler. */ }
  if (knownApplicationHost) try { resumeUpload = setupResumeUpload(); resumeUpload.fill(); }
  catch { /* Missing APIs or damaged storage must not stop other fields. */ }

  function setupAgreedFields() {
    // Personal demographic defaults are supplied through private storage unless explicitly published.
    const demographicDefaults = {};
    let demographics = { ...demographicDefaults };
    try { Object.assign(demographics, GM_getValue('applicationProfile', {}).demographics || {}); } catch { /* Optional profile. */ }
    const btc = { school: 'Bellingham Technical College', degree: 'Associate of Applied Science', major: 'Computer Networking' };
    const mason = { school: 'George Mason University', degree: 'Some college, no degree', major: 'Computer Science' };
    const customTried = new WeakSet();
    let busy = false;
    let userRevision = 0;
    const nativeControl = element => element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement;
    const visible = element => !!element?.getClientRects().length && getComputedStyle(element).visibility !== 'hidden' &&
      !element.closest('[hidden],[inert],[aria-hidden="true"]');
    const clean = text => normalize(text).replace(/ (required|optional)$/, '');
    const texts = element => {
      const result = questionTexts(element);
      const legend = element.querySelector?.(':scope > legend, :scope > label.ashby-application-form-question-title');
      if (legend) result.push(clean(legend.textContent));
      return [...new Set(result.map(clean))];
    };
    const eventNames = ['input','change'];
    const changed = element => eventNames.forEach(type => element.dispatchEvent(new Event(type, { bubbles: true })));
    function write(element, value) {
      if (touched.has(element) || element.value || element.disabled || element.readOnly || element === document.activeElement) return;
      if (element.maxLength >= 0 && String(value).length > element.maxLength) return;
      const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(prototype, 'value').set.call(element, value);
      touched.add(element); changed(element);
    }
    const radioSelector = 'input[type="radio"],[role="radio"]';
    const checkboxSelector = 'input[type="checkbox"],[role="checkbox"]';
    function optionText(element) {
      if (element instanceof HTMLOptionElement) return element.textContent;
      if (element instanceof HTMLInputElement) return [...element.labels || []].map(label => label.textContent).join(' ') || element.value;
      return element.getAttribute('aria-label') || element.textContent;
    }
    function classifyText(text) {
      if (/^(school|school name|college|university|college university|school university|institution|institution name|educational institution)$/.test(text)) return 'school';
      if (/^(degree|degree type|highest degree|highest degree earned|highest level of education|highest education level|education level|what is your highest level of education)$/.test(text)) return 'degree';
      if (/^(major|field of study|discipline|area of study|degree subject)$/.test(text)) return 'major';
      if (/^(please state your university and major|university and major|school and field of study)$/.test(text)) return 'educationSummary';
      if (/^(how many years of |years of )?(professional|paid|commercial) (full stack |software |software engineering |software development |full stack software development |full stack development )experience( do you have)?$/.test(text)) return 'experience';
      if (/^(are you (legally )?(authorized|eligible) to work in (the )?(united states( of america)?|u s|usa))$/.test(text)) return 'authorized';
      if (/^are you a u s (citizen$|person defined as a u s citizen\b)/.test(text)) return 'authorized';
      if (/^(will|do) you (now or in the future |now or at any time in the future )?(require|need) (visa |employment visa |immigration )?sponsorship( (for employment|to work|for employment visa status)( in (the )?(united states|u s|usa))?)?$/.test(text)) return 'sponsorship';
      if (/^(notice period|what is your notice period|how much notice do you need to give|notice period in days)$/.test(text)) return 'notice';
      if (/^(availability|earliest start date|available start date|what is your earliest start date|when can you start|when are you available to start|how soon can you start|when would you be available to start)$/.test(text)) return 'availability';
      if (/^(are you (willing|open|willing and able) to relocate( to (seattle|seattle wa|seattle washington|the seattle area))?|relocation|willing to relocate)$/.test(text)) return 'relocation';
      if (/^(are you (willing|able|willing and able) to travel( as required| for (work|this role|this position)| of the time( as required for this position)?)?|travel willingness|willingness to travel|travel availability|percentage of travel|how much are you willing to travel)$/.test(text)) return 'travel';
      if (/^(how (did|do) you (hear|learn|find out) about (us|this (job|role|position|opportunity))|how did you find (us|this (job|role|position|opportunity))|source|referral source|how did you hear about this job opening)$/.test(text)) return 'source';
      if (/^(gender|gender identity|sex|what is your gender|please (select|indicate) your gender)$/.test(text)) return 'gender';
      if (/^(race|race ethnicity|ethnicity race|race and ethnicity|racial ethnic background|please (select|indicate) your race|what is your race)$/.test(text)) return 'race';
      if (/^(veteran status|protected veteran status|are you a (protected )?veteran|please (select|indicate) your veteran status)$/.test(text)) return 'veteran';
      if (/^(disability|disability status|do you have a disability|please (select|indicate) your disability status|self identification of disability)$/.test(text)) return 'disability';
      if (/^(do you (currently )?(hold|have|possess) (an? )?(active |current )?(security )?clearance|current (security )?clearance( level)?|security clearance level)$/.test(text)) return 'clearance';
      return null;
    }
    function keyFor(element) {
      const keys = [...new Set(texts(element).map(classifyText).filter(Boolean))];
      return keys.length === 1 ? keys[0] : null;
    }
    function education(element) {
      for (let parent = element.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
        const schools = [...parent.querySelectorAll('input,select,[role="combobox"]')].filter(e => keyFor(e) === 'school');
        if (schools.length === 1) {
          const value = [schools[0].value || '', parent.querySelector('.select__single-value')?.textContent || ''].join(' ');
          if (/george mason/i.test(value)) return mason;
          if (value.trim() && !/bellingham/i.test(value)) return null;
          const all = [...document.querySelectorAll('input,select,[role="combobox"]')].filter(e => keyFor(e) === 'school');
          const index=all.indexOf(schools[0]);
          return index > 1 ? null : index === 1 ? mason : btc;
        }
        if (schools.length > 1) break;
      }
      return btc;
    }
    function onsite() {
      const body = document.body.innerText;
      return /\b(?:(?:on[- ]site|in[- ]office|office.based|hybrid) (?:role|position|work|schedule|job)|(?:work|working) (?:on[- ]site|in[- ]office)|(?:location|workplace|work arrangement)\s*:?\s*(?:on[- ]site|hybrid))\b/i.test(body) && /\bseattle\b/i.test(body.slice(0,1200));
    }
    function seattleRole(element) {
      return texts(element).some(text => /\bseattle\b/.test(text)) || /\bseattle\b/i.test((document.querySelector('main')?.innerText || document.body.innerText).slice(0,1200));
    }
    function answer(key, element) {
      if (['school','degree','major'].includes(key)) return education(element)?.[key];
      if (key === 'educationSummary') {const record=education(element);return record?record.school+' — '+record.major:null;}
      if (key === 'experience') return '0';
      if (key === 'authorized') return 'Yes';
      if (key === 'sponsorship') return 'No';
      if (key === 'notice') return element.type === 'number' ? '0' : 'None';
      if (key === 'availability') return onsite() ? 'Available after arranging relocation, with timing to be discussed.' : 'Immediately / earliest mutually agreed start date';
      if (key === 'relocation') return seattleRole(element) ? 'Yes' : null;
      if (key === 'travel') return element.type==='number'?'100':texts(element).some(text=>text==='percentage of travel')?'100%':'Yes, willing to travel as required';
      if (key === 'source') return 'Web search';
      if (key === 'clearance') return 'No';
      return demographics[key] || null;
    }
    function choices(key, value, labels, multiple) {
      const normalized = labels.map(clean);
      const matching = regex => normalized.map((text,i) => regex.test(text) ? i : -1).filter(i => i >= 0);
      const exact = target => normalized.map((text,i) => text === clean(target) ? i : -1).filter(i => i >= 0);
      const one = indexes => indexes.length === 1 ? indexes : [];
      if (key === 'race' && (Array.isArray(value) || typeof value === 'string')) {
        const races=Array.isArray(value)?value:value.split('-');
        if(races.length>1) {
          const mixed = one(matching(/^(two or more races|two or more races not hispanic or latino|multiracial|mixed race)$/));
          if (mixed.length) return mixed;
        }
        const selected=races.map(race=>one(matching(new RegExp('^'+clean(race)+'( not hispanic( or)? latino)?$'))));
        return multiple&&selected.every(indexes=>indexes.length) ? selected.flat() : selected[0]||[];
      }
      if (key === 'gender') return one(exact(value));
      if (key === 'veteran' && value === 'none') return one(matching(/^(no|not a veteran|i am not a veteran|i am not a protected veteran|i am not a veteran or protected veteran|i am not a disabled veteran recently separated veteran active duty wartime or campaign badge veteran or armed forces service medal veteran)$/));
      if (key === 'disability' && value === 'no') return one(matching(/^(no|no i don t have a disability|no i do not have a disability|no i do not have a disability and have not had one in the past|no i don t have a disability or a history record of having a disability)$/));
      if (['authorized','sponsorship','relocation','clearance'].includes(key)) {
        const direct = one(exact(value));
        if (direct.length) return direct;
        if (key === 'clearance') return one(matching(/^(none|no clearance|not cleared|no active clearance)$/));
        return [];
      }
      if (key === 'experience') return one(matching(/^zero years$|^no (professional )?experience$|^less than (one|a) year$/));
      if (key === 'source') return one(matching(/^(web search|internet search|online search|search engine|search engine google bing etc)$/));
      if (key === 'notice') return one(matching(/^(none|no notice period|immediate|immediately|available immediately)$/));
      if (key === 'availability' && !onsite()) return one(matching(/^(immediate|immediately|available immediately|as soon as possible|asap)$/));
      if (key === 'travel') {
        const yes = one(matching(/^(yes|as required|as much as required|willing to travel as required|yes willing to travel as required)$/));
        if (yes.length) return yes;
        return [];
      }
      if (key === 'degree') {
        if (value === mason.degree) return one(matching(/^some college no degree$|^some college$/));
        const aas = one(matching(/^associate of applied science( aas)?$|^associate in applied science( aas)?$|^aas$/));
        return aas.length ? aas : one(matching(/^associate s?( degree)?$|^associates?( degree)?$/));
      }
      return one(exact(value));
    }
    function choose(key, value, options, multiple) {
      if(key==='notice') {
        const zeros=options.map((option,i)=>/^\s*0(?:\s*(days?|weeks?))?\s*$/i.test(optionText(option))?i:-1).filter(i=>i>=0);
        if(zeros.length===1)return zeros.map(i=>options[i]);
      }
      if (key === 'experience') {
        const labels = options.map(optionText);
        // Preserve digits for numeric answers and experience buckets.
        const direct = labels.map((label,i)=>/^\s*0(?:\s*years?)?\s*$/i.test(label) ? i : -1).filter(i=>i>=0);
        if (direct.length === 1) return direct.map(i=>options[i]);
        const bucket = labels.map((label,i)=>/^\s*(?:0\s*[-–]\s*[12](?:\s*years?)?|less than 1 year|<\s*1\s*year)\s*$/i.test(label)?i:-1).filter(i=>i>=0);
        if(bucket.length===1)return bucket.map(i=>options[i]);
      }
      if (key === 'travel') {
        const indexes=options.map((option,i)=>/^\s*(?:up to\s*)?100\s*%\s*$/i.test(optionText(option))?i:-1).filter(i=>i>=0);
        if(indexes.length===1)return indexes.map(i=>options[i]);
      }
      return choices(key,value,options.map(optionText),multiple).map(i=>options[i]);
    }
    function hasValue(element) {
      if (element instanceof HTMLSelectElement) return [...element.selectedOptions].some(o=>o.value && !o.disabled && !/^(select|please select|choose)(\b|$)/i.test(o.textContent.trim()));
      if (nativeControl(element) && element.value) return true;
      const wrapper=element.closest('.select__control,.select__container,[data-select]');
      return !!wrapper?.querySelector('.select__single-value,.select__multi-value,[data-selected="true"]') || !!element.getAttribute('data-value');
    }
    function applyNative(element,key,value) {
      if (element instanceof HTMLSelectElement) {
        const targets=choose(key,value,[...element.options].filter(o=>!o.disabled && o.value),element.multiple);
        if(!targets.length)return;
        const selected=new Set(targets);
        for(const option of element.options)option.selected=selected.has(option);
        touched.add(element);changed(element);
      } else if (element.type === 'date') {
        if(key==='availability'&&!onsite()) {
          const today=new Date();today.setMinutes(today.getMinutes()-today.getTimezoneOffset());
          const value=today.toISOString().slice(0,10);
          if((!element.min||value>=element.min)&&(!element.max||value<=element.max))write(element,value);
        }
      } else if (['text','number',''].includes(element.type)||element instanceof HTMLTextAreaElement) {
        if(element.type==='number'&&!['experience','notice','travel'].includes(key))return;
        if(element.pattern || ['numeric','decimal'].includes(element.inputMode))if(!['experience','notice','travel'].includes(key))return;
        write(element,value);
      }
    }
    function groupQuestion(group) {
      const key=keyFor(group);if(key)return key;
      if(group.matches('.ashby-application-form-input-yesno')) {
        const label=group.closest('.ashby-application-form-field-entry')?.querySelector(':scope > .ashby-application-form-question-title');
        return label?classifyText(clean(label.textContent)):null;
      }
      return null;
    }
    function fillGroups() {
      for(const group of document.querySelectorAll('fieldset,[role="radiogroup"],[role="group"]')) {
        try {
          if(touched.has(group)||!visible(group))continue;
          const key=groupQuestion(group);if(!key)continue;
          const value=answer(key,group);if(!value)continue;
          const buttons=[...group.querySelectorAll('button[type="button"][aria-pressed]')];
          let options=buttons.length?buttons:[...group.querySelectorAll(radioSelector+','+checkboxSelector)];
          // Workable wraps native radio inputs in elements with role=radio.
          options=options.filter(e=>!e.querySelector('input[type="radio"],input[type="checkbox"]'));
          if(!options.length||options.some(e=>e.checked||e.getAttribute('aria-checked')==='true'||e.getAttribute('aria-pressed')==='true'||touched.has(e)))continue;
          const multiple=options.every(e=>e.type==='checkbox'||e.getAttribute('role')==='checkbox');
          const targets=choose(key,value,options.filter(e=>!e.disabled&&e.getAttribute('aria-disabled')!=='true'),multiple);
          if(!targets.length)continue;
          touched.add(group);
          for(const target of targets) { touched.add(target); target.click(); }
        } catch { /* Other groups still fill. */ }
      }
    }
    function listFor(element) {
      for(const id of (element.getAttribute('aria-controls')||element.getAttribute('aria-owns')||'').split(/\s+/)) {
        const list=document.getElementById(id);if(list&&visible(list))return list;
      }
      const local=element.closest('.select__container,[data-select]')?.querySelector('[role="listbox"]');
      return local&&visible(local)?local:null;
    }
    async function fillCustom(element,key,value) {
      customTried.add(element);
      const revision=userRevision, previous=document.activeElement;
      const isInput=element instanceof HTMLInputElement;
      try {
        if(revision!==userRevision||hasValue(element)||touched.has(element))return;
        element.dispatchEvent(new MouseEvent('mousedown',{button:0,bubbles:true,cancelable:true}));
        element.focus();
        await new Promise(resolve=>setTimeout(resolve,50));
        if(revision!==userRevision)return;
        element.dispatchEvent(new MouseEvent('mouseup',{button:0,bubbles:true,cancelable:true}));
        element.click();
        if(element.getAttribute('aria-expanded')!=='true')for(const type of ['keydown','keyup'])element.dispatchEvent(new KeyboardEvent(type,{key:'ArrowDown',code:'ArrowDown',bubbles:true}));
        let list;
        for(let i=0;i<8;i++) {
          if(revision!==userRevision||!element.isConnected)return;
          list=listFor(element);if(list?.querySelector('[role="option"]'))break;
          await new Promise(resolve=>setTimeout(resolve,100));
        }
        let options=[...list?.querySelectorAll('[role="option"]')||[]].filter(e=>visible(e)&&e.getAttribute('aria-disabled')!=='true');
        let targets=choose(key,value,options,list?.getAttribute('aria-multiselectable')==='true');
        if(!targets.length&&isInput&&['school','major'].includes(key)) {
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(element,value);
          changed(element);
          element.dispatchEvent(new KeyboardEvent('keyup',{key:'Unidentified',code:'KeyF',bubbles:true}));
          for(let i=0;i<15;i++) {
            await new Promise(resolve=>setTimeout(resolve,100));if(revision!==userRevision)return;
            list=listFor(element);
            options=[...list?.querySelectorAll('[role="option"]')||[]].filter(e=>visible(e)&&e.getAttribute('aria-disabled')!=='true');
            targets=choose(key,value,options,list?.getAttribute('aria-multiselectable')==='true');
            if(targets.length)break;
          }
        }
        if(!list||revision!==userRevision)return;
        if(options.some(e=>e.getAttribute('aria-selected')==='true'))return;
        if(!targets.length)return;
        touched.add(element);
        const targetLabels=targets.map(option=>clean(optionText(option)));
        for(const label of targetLabels) {
          if(revision!==userRevision)return;
          let current=listFor(element);
          if(!current) {
            element.dispatchEvent(new MouseEvent('mouseup',{button:0,bubbles:true,cancelable:true}));
            element.click();for(const type of ['keydown','keyup'])element.dispatchEvent(new KeyboardEvent(type,{key:'ArrowDown',code:'ArrowDown',bubbles:true}));
            for(let i=0;i<8;i++){await new Promise(resolve=>setTimeout(resolve,100));if(revision!==userRevision)return;current=listFor(element);if(current)break;}
          }
          const matches=[...current?.querySelectorAll('[role="option"]')||[]].filter(option=>clean(optionText(option))===label&&option.getAttribute('aria-disabled')!=='true');
          if(matches.length!==1)return;
          matches[0].dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true}));
          matches[0].click();
        }
      } catch { /* Unsupported custom widget stays manual. */ }
      finally {
        if(revision===userRevision&&element.isConnected) {
          if(isInput&& !touched.has(element)&&element.value===value) {Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(element,'');changed(element);}
          for(const type of ['keydown','keyup'])element.dispatchEvent(new KeyboardEvent(type,{key:'Escape',code:'Escape',bubbles:true}));
          element.blur();
          if(previous&&previous!==document.body&&previous.isConnected)previous.focus({preventScroll:true});
        }
      }
    }
    async function run() {
      if(busy)return;busy=true;
      try {
        fillGroups();
        for(const element of document.querySelectorAll('input,select,textarea,[role="combobox"],button[aria-haspopup="listbox"]')) {
          try {
            if(!visible(element)||element.closest('[data-jobfill-profile]')||element.disabled||element.readOnly||touched.has(element)||hasValue(element)||element===document.activeElement)continue;
            const key=keyFor(element);if(!key)continue;
            const value=answer(key,element);if(value==null)continue;
            const custom=element.getAttribute('role')==='combobox'||element.getAttribute('aria-haspopup')==='listbox';
            if(custom) {if(!customTried.has(element))await fillCustom(element,key,value);}
            else if(nativeControl(element))applyNative(element,key,value);
          } catch { /* One field cannot stop the next field. */ }
        }
      } finally {busy=false;}
    }
    for(const type of ['pointerdown','keydown','input','change'])document.addEventListener(type,event=>{
      if(!event.isTrusted)return;userRevision++;
      const control=event.target.closest?.('input,select,textarea,[role="combobox"],[role="radio"],[role="checkbox"]');
      if(control) {touched.add(control);const group=control.closest('fieldset,[role="radiogroup"],[role="group"]');if(group)touched.add(group);}
    },true);
    GM_registerMenuCommand('Import private application profile',()=>{
      const panel=document.createElement('section');panel.dataset.jobfillProfile='true';
      panel.style.cssText='position:fixed;bottom:12px;left:3%;width:94%;z-index:2147483647;background:white;color:#111;padding:16px;box-sizing:border-box;border:2px solid #333;font:16px system-ui';
      const caption=document.createElement('p');caption.textContent='Choose your private application profile JSON once. It stays in Violentmonkey and supplies demographic answers.';
      const picker=document.createElement('input');picker.type='file';picker.accept='.json,application/json';
      const status=document.createElement('p');status.setAttribute('role','status');
      const close=document.createElement('button');close.type='button';close.textContent='Close';close.onclick=()=>panel.remove();
      picker.onchange=async()=>{
        try {
          const file=picker.files?.[0];if(!file||file.size>16384)throw new Error();
          const data=JSON.parse(await file.text()), d=data.demographics;
          const allowed=new Set(['gender','race','veteran','disability']);
          const validText=value=>typeof value==='string'&&value.length>0&&value.length<=200;
          if(!d||Array.isArray(d)||Object.entries(d).some(([key,value])=>!allowed.has(key)||
            (key==='race'&&Array.isArray(value)?!value.length||value.length>8||!value.every(validText):!validText(value))))throw new Error();
          await GM_setValue('applicationProfile',{demographics:d});demographics={...demographicDefaults,...d};
          status.textContent='Private answers saved. Reload this application to fill them.';
        }catch{status.textContent='Could not import this profile. Other fields still fill.';}
      };
      panel.append(caption,picker,status,close);document.body.append(panel);
    });
    GM_registerMenuCommand('Forget private application profile',async()=>{
      try {await GM_setValue('applicationProfile',{});demographics={...demographicDefaults};}catch{/* Preserve ordinary filling. */}
    });
    return { fill:()=>{run().catch(()=>{});} };
  }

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
