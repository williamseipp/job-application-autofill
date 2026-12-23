(async () => {
  const results=[];
  const check=(name,value)=>results.push([name,!!value]);
  const wait=(ms=350)=>new Promise(resolve=>setTimeout(resolve,ms));
  const source=await (await fetch('/autofill.user.js')).text();
  const preferences={gender:'male',race:['Asian','White'],veteran:'none',disability:'no'};
  function fixture(html, {privateProfile=true, storageError=false, custom}={}) {
    const frame=document.createElement('iframe');document.body.append(frame);
    const w=frame.contentWindow, doc=w.document;
    doc.body.innerHTML=html;
    const menus={};let saved;
    w.GM_getValue=(key,fallback)=>{
      if(key==='applicationProfile') {if(storageError)throw new Error('unavailable');return privateProfile?{demographics:preferences}:{};}
      return fallback;
    };
    w.GM_setValue=(key,value)=>saved={key,value};
    w.GM_registerMenuCommand=(name,callback)=>menus[name]=callback;
    if(custom)custom(w,doc);
    w.eval(source);
    return {w,doc,frame,menus,saved:()=>saved};
  }
  const select=(label,options,attrs='')=>'<label>'+label+'<select '+attrs+'><option value="">Select...</option>'+options.map((text,i)=>'<option value="v'+i+'">'+text+'</option>').join('')+'</select></label>';
  const selected=element=>[...element.selectedOptions].map(o=>o.textContent).join('|');
  const input=(label,attrs='')=>'<label>'+label+'<input '+attrs+'></label>';
  try {
    const basic=fixture([
      input('How many years of professional full-stack software development experience do you have?','type=number'),
      input('Years of professional software engineering experience'),
      input('Notice Period'),
      input('Notice period in days','type=number'),
      input('When can you start?'),
      input('Willing to relocate'),
      input('Are you willing and able to travel 50-80% of the time as required for this position?'),
      input('Percentage of travel','type=number'),
      input('How did you hear about us?'),
      input('Do you currently hold an active security clearance?'),
      input('How many years of Python experience do you have?'),
      input('Can you obtain a security clearance?'),
      input('What is your earliest start date?','type=date'),
      input('Email','type=email'),input('Phone','type=tel'),
    ].join(''));
    await wait();
    const values=[...basic.doc.querySelectorAll('input')].map(e=>e.value);
    const now=new Date();now.setMinutes(now.getMinutes()-now.getTimezoneOffset());
    const expected=['0','0','None','0','Immediately / earliest mutually agreed start date','','Yes, willing to travel as required','100','Web search','No','','',now.toISOString().slice(0,10),'',''];
    expected.forEach((value,i)=>check('text and numeric answer '+i,values[i]===value));
    basic.doc.querySelector('input').value='';basic.doc.body.append(basic.doc.createElement('div'));await wait();
    check('cleared experience not restored',basic.doc.querySelector('input').value==='');basic.frame.remove();

    const edu=fixture('<section>'+input('School')+select('Degree',['High School','Associate of Applied Science','Bachelor’s degree'])+input('Field of study')+input('Graduation year','type=number')+'</section><section>'+input('School')+select('Degree',['Some college, no degree','Associate of Applied Science','Bachelor’s degree'])+input('Major')+'</section>');
    await wait();
    const rows=[...edu.doc.querySelectorAll('section')];
    check('BTC school',rows[0].querySelector('input').value==='Bellingham Technical College');
    check('BTC degree',selected(rows[0].querySelector('select'))==='Associate of Applied Science');
    check('BTC major',rows[0].querySelectorAll('input')[1].value==='Computer Networking');
    check('unconfirmed graduation date untouched',rows[0].querySelectorAll('input')[2].value==='');
    check('Mason school',rows[1].querySelector('input').value==='George Mason University');
    check('Mason no degree',selected(rows[1].querySelector('select'))==='Some college, no degree');
    check('Mason major',rows[1].querySelectorAll('input')[1].value==='Computer Science');edu.frame.remove();
    const historical=fixture(input('Start date','type=date')+input('End date','type=date'));await wait();check('ambiguous education and employment dates untouched',[...historical.doc.querySelectorAll('input')].every(e=>!e.value));historical.frame.remove();
    const existing=fixture('<section>'+input('School','value="George Mason University"')+input('Degree')+input('Major')+'</section>');await wait();
    check('existing Mason row chooses correct degree',existing.doc.querySelectorAll('input')[1].value==='Some college, no degree');existing.frame.remove();

    const choices=fixture([
      select('Highest level of education',['Some college, no degree','Associate’s degree','Bachelor’s degree']),
      select('Years of professional software development experience',['0','1','2']),
      select('Years of paid software development experience',['0–2 years','3–5 years']),
      select('Availability',['Immediately','Within 2 weeks','Within 1 month']),
      select('Notice period',['None','Two weeks']),
      select('How did you hear about this position?',['LinkedIn','Indeed','Web search']),
      select('How did you hear about us?',['LinkedIn','Indeed','Other']),
      select('Are you willing to travel?',['Yes','No']),
      select('Race / Ethnicity',['Asian','White','Two or more races (Not Hispanic or Latino)']),
      select('Gender',['Female','Male','Decline to answer']),
      select('Veteran status',['I am not a protected veteran','I identify as a protected veteran','Decline to answer']),
      select('Disability status',['Yes, I have a disability','No, I do not have a disability and have not had one in the past','Decline to answer']),
      select('Race',['Asian','White']),
      select('Race',['Asian','White'],'multiple'),
      select('Are you eligible to work in the U.S.?',['Yes','No']),
      select('Do you need employment visa sponsorship?',['Yes','No']),
    ].join(''));
    await wait();
    const selects=[...choices.doc.querySelectorAll('select')];
    const expects=['Associate’s degree','0','0–2 years','Immediately','None','Web search','Select...','Yes','Two or more races (Not Hispanic or Latino)','Male','I am not a protected veteran','No, I do not have a disability and have not had one in the past','Asian','Asian|White','Yes','No'];
    expects.forEach((value,i)=>check('native option '+i,selected(selects[i])===value));choices.frame.remove();

    const radio=(question,options,type='radio',ashby=false)=>'<fieldset '+(ashby?'class=ashby-application-form-input-radio-group':'')+'>'+(ashby?'<label class="ashby-application-form-question-title">'+question+'</label>':'<legend>'+question+'</legend>')+options.map((text,i)=>'<label>'+text+'<input type='+type+' name="'+question.replace(/\W/g,'')+'" value='+i+'></label>').join('')+'</fieldset>';
    const groups=fixture([
      radio('Will you now or in the future require visa sponsorship?',['Yes','No']),
      radio('Are you legally authorized to work in the United States?',['Yes','No']),
      radio('Gender',['Male','Female'], 'radio',true),
      radio('Race',['Asian','White','Two or more races']),
      radio('Race',['Asian','White'],'checkbox'),
      radio('Veteran status',['I am not a protected veteran','I identify as a protected veteran']),
      radio('Disability status',['Yes','No']),
      radio('Are you authorized to work in Canada?',['Yes','No']),
      radio('Can you obtain a security clearance?',['Yes','No']),
    ].join(''));
    await wait();
    const fields=[...groups.doc.querySelectorAll('fieldset')];
    const checked=group=>[...group.querySelectorAll(':checked')].map(e=>e.parentElement.textContent).join('|');
    const groupExpected=['No','Yes','Male','Two or more races','Asian|White','I am not a protected veteran','No','',''];
    groupExpected.forEach((value,i)=>check('radio/checkbox group '+i,checked(fields[i])===value));groups.frame.remove();
    const ashby=fixture('<div class=ashby-application-form-field-entry><label class=ashby-application-form-question-title>Are you legally authorized to work in the United States?</label><div class=ashby-application-form-input-yesno role=group><button type=button aria-pressed=false>Yes</button><button type=button aria-pressed=false>No</button><input type=checkbox hidden></div></div>',{custom:(w,doc)=>{doc.querySelectorAll('button').forEach(button=>button.onclick=()=>button.setAttribute('aria-pressed','true'));}});
    await wait();check('Ashby Yes/No button group',ashby.doc.querySelector('button').getAttribute('aria-pressed')==='true');ashby.frame.remove();

    const onsite=fixture('<h1>Software Engineer, Seattle</h1><p>On-site role</p>'+input('Availability')+input('Are you open to relocate?'));
    await wait();check('onsite start accounts for relocation',onsite.doc.querySelector('input').value.includes('relocation'));check('Seattle relocation yes',onsite.doc.querySelectorAll('input')[1].value==='Yes');onsite.frame.remove();
    const elsewhere=fixture('<h1>Software Engineer, San Francisco</h1>'+input('Are you willing to relocate?'));
    await wait();check('relocation elsewhere not assumed',elsewhere.doc.querySelector('input').value==='');elsewhere.frame.remove();
    const privateAbsent=fixture(select('Gender',['Male','Female']),{privateProfile:false});await wait();
    check('no private data means demographic unanswered',selected(privateAbsent.doc.querySelector('select'))==='Select...');privateAbsent.frame.remove();
    const failedStorage=fixture(input('Notice period'),{storageError:true});await wait();check('private storage failure does not stop answers',failedStorage.doc.querySelector('input').value==='None');failedStorage.frame.remove();

    const combobox=(question,options,initial='',greenhouse=false,multiple=false)=>fixture('<label for="combo">'+question+'</label><div class=select__container><div class=select__control><input id=combo role=combobox aria-expanded=false '+(initial?'data-value="'+initial+'"':'')+'></div></div>',{custom:(w,doc)=>{
      const combo=doc.getElementById('combo');
      const open=()=>{
        if(doc.getElementById('options'))return;
        const list=doc.createElement('div');list.id='options';list.setAttribute('role','listbox');if(multiple)list.setAttribute('aria-multiselectable','true');
        options.forEach(text=>{const option=doc.createElement('div');option.setAttribute('role','option');option.textContent=text;option.onmousedown=()=>{combo.dataset.value=multiple&&combo.dataset.value?combo.dataset.value+'|'+text:text;combo.setAttribute('aria-expanded','false');list.remove();};list.append(option);});
        doc.body.append(list);combo.setAttribute('aria-controls','options');combo.setAttribute('aria-expanded','true');
      };
      if(greenhouse) {
        combo.parentElement.onmouseup=open;
        combo.parentElement.onkeyup=e=>{if(e.code==='ArrowDown')open();if(e.code==='Escape')doc.getElementById('options')?.remove();};
      }else {combo.onclick=open;combo.onkeydown=e=>{if(e.key==='ArrowDown')open();if(e.key==='Escape')doc.getElementById('options')?.remove();};}
    }});
    for(const [question,options,expected] of [
      ['Will you now or in the future require visa sponsorship?',['Yes','No'],'No'],
      ['Are you authorized to work in the United States?',['Yes','No'],'Yes'],
      ['Gender',['Male','Female'],'Male'],
      ['Highest degree earned',['Some college, no degree','Associate of Applied Science'],'Associate of Applied Science'],
      ['How did you hear about us?',['Indeed','Web search'],'Web search'],
      ['Race',['Asian','White','Two or more races'],'Two or more races'],
      ['Are you authorized to work in Canada?',['Yes','No'],undefined],
    ]) {
      const custom=combobox(question,options);await wait(900);
      check('custom dropdown '+question,custom.doc.getElementById('combo').dataset.value===expected);custom.frame.remove();
    }
    const preselected=combobox('Gender',['Male','Female'],'Female');await wait();check('custom existing choice preserved',preselected.doc.getElementById('combo').dataset.value==='Female');preselected.frame.remove();
    const greenhouse=combobox('Will you now or in the future require visa sponsorship?',['Yes','No'],'',true);await wait(900);check('Greenhouse mouseup and keyup controlled dropdown',greenhouse.doc.getElementById('combo').dataset.value==='No');greenhouse.frame.remove();
    const multi=combobox('Race',['Asian','White'],'',false,true);await wait(1100);check('custom multiselect race fallback',multi.doc.getElementById('combo').dataset.value==='Asian|White');multi.frame.remove();
    const searching=fixture('<label for=school>School</label><div data-select><input id=school role=combobox aria-controls=school-options><div id=school-options role=listbox><div role=option>Another University</div></div></div>',{custom:(w,doc)=>{
      const input=doc.getElementById('school'),list=doc.getElementById('school-options');
      input.oninput=()=>setTimeout(()=>{list.innerHTML='<div role=option>Bellingham Technical College</div>';list.firstElementChild.onmousedown=()=>{input.dataset.value='Bellingham Technical College';};},150);
    }});
    await wait(1500);check('school dropdown searches when initial options do not match',searching.doc.getElementById('school').dataset.value==='Bellingham Technical College');searching.frame.remove();
    const unsupported=fixture(input('Notice period')+'<label for=broken>Will you require visa sponsorship?</label><input id=broken role=combobox>');await wait(1100);
    check('unsupported widget does not stop ordinary answers',unsupported.doc.querySelector('input').value==='None');unsupported.frame.remove();
    const delayed=fixture('');delayed.doc.body.insertAdjacentHTML('beforeend',input('Notice period'));await wait();check('delayed agreed field fills',delayed.doc.querySelector('input').value==='None');delayed.frame.remove();
    const importing=fixture('',{privateProfile:false});importing.menus['Import private application profile']();
    const picker=importing.doc.querySelector('input[type=file]');const transfer=new importing.w.DataTransfer();
    transfer.items.add(new importing.w.File([JSON.stringify({demographics:preferences})],'application-profile.json',{type:'application/json'}));
    picker.files=transfer.files;picker.dispatchEvent(new importing.w.Event('change'));await wait();
    check('private profile import saved',importing.saved()?.key==='applicationProfile'&&importing.saved()?.value.demographics.race.join('|')==='Asian|White');
    importing.menus['Forget private application profile']();await wait();check('private profile deletion',Object.keys(importing.saved()?.value||{}).length===0);importing.frame.remove();
  }catch(error){check('harness '+error.message,false);}
  document.body.innerHTML='<pre>'+results.map(([name,ok])=>name+': '+(ok?'PASS':'FAIL')).join('\n')+'</pre>';
  await fetch('/results',{method:'POST',body:JSON.stringify(results)});
})();
