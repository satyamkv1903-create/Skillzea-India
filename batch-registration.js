const inr = new Intl.NumberFormat('en-IN', {style:'currency', currency:'INR'});
const money = amount => inr.format(Number(amount));

function mentorView(batches) {
 $('#app').classList.remove('student-workspace');
 $('#app').innerHTML = `<aside class="workspace-nav">${LOGO}
  <button type="button" aria-current="page">${ic('book')}My teaching batches</button>
  <button type="button" onclick="studentView()">Student dashboard</button>
  <button type="button" onclick="logout()">${ic('out')}Log out</button></aside>
  <main class="workspace-main"><header class="workspace-heading"><p>Mentor dashboard</p>
  <h1>Welcome, ${esc((me.name || 'mentor').split(' ')[0])}</h1></header>
  <section class="sec"><h3>My teaching batches</h3><div class="cards">
  ${batches.map(batch=>batchCard(batch,`<button class="btn" onclick="classroom.open('${batch.id}')">Manage classroom</button>`)).join('') ||
    '<p class="mut">Your assigned batches will appear here.</p>'}</div></section></main>`;
}

function registrationSettings(fee, upi) {
 if (!/^\d{1,8}(\.\d{1,2})?$/.test(fee)) return null;
 if (Number(fee)>0 && !/^[A-Za-z0-9._-]{2,100}@[A-Za-z0-9.-]{2,60}$/.test(upi)) return null;
 return {registration_fee:Number(fee), merchant_upi:Number(fee)>0 ? upi : null};
}

function registrationDialog(title, content) {
 const dialog = document.createElement('dialog');
 dialog.className = 'registration-dialog';
 dialog.setAttribute('aria-labelledby','registration-dialog-title');
 dialog.innerHTML = `<header><h2 id="registration-dialog-title">${esc(title)}</h2>
   <form method="dialog"><button class="text-button">Close</button></form></header>${content}`;
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 document.body.append(dialog);
 dialog.showModal();
 return dialog;
}

async function openRegistration(id) {
 const batch = D.batches.find(item=>item.id===id);
 if (!batch || batch.registration_fee==null) return;
 const {data:existing,error} = await sb.from('batch_registrations').select('status')
   .eq('batch_id',id).eq('user_id',me.id).maybeSingle();
 if (error) return toast('Registration is temporarily unavailable.');
 if (document.querySelector('.registration-dialog[open]')) return;
 if (existing) {
  const messages = {
   pending:'Your registration is awaiting review.',
   approved:'Your registration is approved. Open My Batches to join.',
   declined:'This registration was declined. Contact skillzeaindia@zohomail.com for help.'
  };
  registrationDialog(batch.course_name,`<p>${messages[existing.status]}</p>`);
  return;
 }

 const amount = Number(batch.registration_fee);
 const payment = new URLSearchParams({pa:batch.merchant_upi||'',pn:'SkillZea India',am:amount.toFixed(2),cu:'INR'});
 const dialog = registrationDialog(batch.course_name,`<p>Registering as <strong>${esc(me.name || me.email)}</strong></p>
  <p>Batch fee <strong>${amount ? money(amount) : 'Free'}</strong></p>
  <form class="registration-form">
   ${amount ? `<div class="payment-box">
    <a class="btn" href="upi://pay?${esc(payment.toString())}">Pay by any UPI app</a>
    <p>On desktop, open your UPI app and pay <strong>${esc(batch.merchant_upi)}</strong>.</p>
    <p>Enter the transaction reference after payment. SkillZea will verify receipt before enrolling you.</p>
    <label>UPI transaction reference<input name="reference" required minlength="6" maxlength="40" pattern="[A-Za-z0-9]{6,40}" autocomplete="off"></label>
    </div>` : ''}
   <button class="btn dk" type="submit">Submit registration</button>
   <p role="status" class="form-feedback"></p>
  </form>`);
 dialog.querySelector('.registration-form').addEventListener('submit',async event=>{
  event.preventDefault();
  const form = event.currentTarget, button = event.submitter;
  const feedback = form.querySelector('.form-feedback');
  button.disabled = true;
  const reference = new FormData(form).get('reference');
  try {
   const {error:submitError} = await sb.from('batch_registrations').insert({
    batch_id:id, amount, payment_reference:reference ? reference.toUpperCase() : null
   });
   if (submitError) {
    feedback.textContent = submitError.code==='23505'
     ? 'You may already have registered, or this payment reference is already in use. Reopen this form to check your status.'
     : 'Could not submit. Refresh to check the current batch fee and availability before retrying.';
    return;
   }
   form.outerHTML = '<p role="status">Registration received. Your request is awaiting review.</p>';
  } finally { button.disabled = false; }
 });
}

function configureRegistration(id) {
 const batch = A.b.find(item=>item.id===id);
 if (!batch) return;
 const dialog = registrationDialog('Registration settings',`<p>${esc(batch.course_name)}</p>
  <form class="registration-form">
   <label>Registration method<select name="mode">
    <option value="native" ${batch.registration_fee!=null ? 'selected' : ''}>SkillZea registration</option>
    <option value="external" ${batch.registration_fee==null && batch.form_link ? 'selected' : ''}>Existing external form</option>
    <option value="closed" ${batch.registration_fee==null && !batch.form_link ? 'selected' : ''}>Closed</option>
   </select></label>
   <div data-settings="native">
    <label>Fee in ₹<input name="fee" type="number" min="0" max="99999999.99" step="0.01" value="${esc(batch.registration_fee ?? (/^\d+(\.\d{1,2})?$/.test(batch.price) ? batch.price : ''))}"></label>
    <label>Merchant UPI ID for paid courses<input name="upi" value="${esc(batch.merchant_upi)}" autocomplete="off"></label>
   </div>
   <label data-settings="external">External form URL<input name="external" type="url" value="${esc(batch.form_link)}"></label>
   <button class="btn" type="submit">Save registration settings</button><p class="form-feedback" role="status"></p>
  </form>`);
 const form = dialog.querySelector('.registration-form');
 const showFields = () => {
  const mode = form.elements.mode.value;
  form.querySelectorAll('[data-settings]').forEach(section=>{
   section.hidden = section.dataset.settings!==mode;
   section.querySelectorAll('input').forEach(input=>{input.disabled=section.hidden;});
  });
 };
 form.elements.mode.addEventListener('change',showFields);
 showFields();
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  const button = event.submitter, feedback = form.querySelector('.form-feedback');
  const values = new FormData(form), mode = values.get('mode');
  const fee = values.get('fee'), upi = values.get('upi')?.trim();
  const settings = mode==='native' ? registrationSettings(fee,upi) : {registration_fee:null,merchant_upi:null};
  const external = values.get('external')?.trim();
  if (!settings || (mode==='external' && !webUrl(external))) {
   feedback.textContent = 'Enter a valid fee and merchant UPI ID for paid batches, or a valid external form URL.';
   return;
  }
  button.disabled = true;
  try {
   const {error} = await sb.from('batches').update({
    ...settings, ...(mode==='native' ? {price:fee} : {form_link:mode==='external' ? external : ''})
   }).eq('id',id);
   if (error) { feedback.textContent=error.message; return; }
   dialog.close();
   toast('Registration settings saved');
   await adminView('batches');
  } finally { button.disabled=false; }
 });
}

async function renderRegistrations(container) {
 container.innerHTML = '<div class="sec"><p role="status">Loading registrations…</p></div>';
 const {data,error} = await sb.from('batch_registrations').select('*').order('created_at',{ascending:false});
 if (error) {
  container.innerHTML = '<div class="sec"><p role="status">Could not load registrations.</p></div>';
  return;
 }
 if (!data.length) {
  container.innerHTML = '<div class="sec"><p>No registrations yet. Enable SkillZea registration in a course’s settings.</p></div>';
  return;
 }
 container.innerHTML = `<div class="sec"><p class="mut">Verify paid transactions in your bank account before approving. Approval enrolls the student.</p>
 <div class="table-scroll"><table><thead><tr><th>Student</th><th>Batch</th><th>Fee</th><th>UPI reference</th><th>Status</th></tr></thead><tbody>
 ${data.map(row=>`<tr><td><strong>${esc(U(row.user_id).name)}</strong><br>${esc(U(row.user_id).email)}</td>
  <td>${esc(A.b.find(batch=>batch.id===row.batch_id)?.course_name)}</td><td>${money(row.amount)}</td>
  <td>${esc(row.payment_reference || '–')}</td><td>${esc(row.status)}
  ${row.status==='pending' ? `<div class="action-row"><button class="btn sm" data-approve="true" data-id="${row.id}">Approve</button>
   <button class="text-button" data-approve="false" data-id="${row.id}">Decline</button></div>` : ''}</td></tr>`).join('')}
 </tbody></table></div></div>`;
 container.querySelectorAll('[data-approve]').forEach(button=>button.addEventListener('click',async ()=>{
  const approve = button.dataset.approve==='true';
  const row = data.find(item=>item.id===button.dataset.id);
  if (!confirm(approve ? (Number(row.amount)>0 ? 'Confirm receipt of this payment and enroll the student?' : 'Approve and enroll the student?') : 'Decline this registration?')) return;
  button.disabled=true;
  try {
   const {error:reviewError}=await sb.rpc('review_batch_registration',{registration_id:row.id,approve});
   if (reviewError) { toast(reviewError.message); return; }
   toast(approve ? 'Registration approved' : 'Registration declined');
   await renderRegistrations(container);
  } finally { button.disabled=false; }
 }));
}

