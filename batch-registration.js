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

// UPI apps are external. A return to the browser is never evidence of payment.
function paymentOrderReference(order) {
 return String(order.id).replaceAll('-','').toUpperCase();
}
function upiPaymentUri(order) {
 const amount=Number(order.amount), ref=paymentOrderReference(order);
 if (!(amount>0) || !/^[A-Za-z0-9._-]{2,100}@[A-Za-z0-9.-]{2,60}$/.test(order.merchant_upi||'') || !/^[A-F0-9]{32}$/.test(ref))
  throw new Error('Payment setup is unavailable.');
 const params=new URLSearchParams({pa:order.merchant_upi,pn:'SkillZea India',tr:ref,tn:'SkillZea '+ref,am:amount.toFixed(2),cu:'INR'});
 return 'upi://pay?'+params.toString().replaceAll('+','%20');
}
function registrationStatus(status,paid) {
 return ({pending:paid?'Payment reference received. Your payment is awaiting bank verification. Do not pay again.':'Registration received. Awaiting review.',
 approved:'Your registration is approved. Open My Batches to join.',
 declined:'This registration was declined. Contact skillzeaindia@zohomail.com for help.'})[status] || 'Check with SkillZea support.';
}
let registrationOpening=false;
async function openRegistration(id) {
 if(registrationOpening || document.querySelector('.registration-dialog[open]'))return;
 const batch = D.batches.find(item=>item.id===id);
 if (!batch || !me) return;
 const userId=me.id;
 registrationOpening=true;
 let dialog;
 try {
  dialog=registrationDialog(batch.course_name,'<p role="status">Opening your secure registration…</p>');
  dialog.addEventListener('close',()=>{
   const clean=new URL(location.href);
   if(clean.searchParams.get('registration')===id){clean.searchParams.delete('registration');history.replaceState(null,'',clean);}
  },{once:true});
  const {data:existing,error}=await sb.from('batch_registrations').select('status,amount').eq('batch_id',id).eq('user_id',userId).maybeSingle();
  if(error)throw error;
  if(me?.id!==userId||!dialog.open)return;
  const body=document.createElement('div');
  dialog.append(body);
  dialog.querySelector(':scope > p').remove();
  if(existing){body.textContent=registrationStatus(existing.status,Number(existing.amount)>0);return;}
  const {data:order,error:orderError}=await sb.rpc('prepare_batch_payment',{p_batch_id:id}).single();
  if(orderError||!order)throw orderError||new Error('Order unavailable');
  if(me?.id!==userId||!dialog.open)return;
  D.paymentOrders?.add(id);
  const amount=Number(order.amount), ref=paymentOrderReference(order), paid=amount>0;
  // Preserve the order's server-stored amount and merchant, never a client quote.
  body.innerHTML=`<p>Registering as <strong>${esc(me.name || me.email)}</strong></p>
   <p>Batch fee: <strong>${paid?money(amount):'Free'}</strong></p>
   <form class="registration-form">
    ${paid?`<div class="payment-box">
     <p><strong>Order reference</strong><br><small style="overflow-wrap:anywhere">${esc(ref)}</small></p>
     <p>Pay exactly <strong>${money(amount)}</strong> to <strong style="overflow-wrap:anywhere">${esc(order.merchant_upi)}</strong>.</p>
     <a class="btn" href="${esc(upiPaymentUri(order))}" data-open-upi>Open UPI app</a>
     <button type="button" class="btn sm" data-copy-upi>Copy UPI ID</button>
     <p>On a computer or if the app cannot open, pay the same amount to this UPI ID in your banking app. Add the order reference in the payment note if supported.</p>
     <p><strong>Already paid?</strong> Return here and enter the UPI transaction reference shown on your successful payment receipt. Do not pay again.</p>
     <label>UPI transaction reference (UTR)<input name="reference" required minlength="6" maxlength="40" pattern="[A-Za-z0-9]{6,40}" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>
     <p class="mut">Your registration will be approved only after SkillZea checks the actual bank receipt.</p>
     </div>`:''}
    <button class="btn dk" type="submit">${paid?'Submit payment reference':'Submit registration'}</button>
    <p role="status" class="form-feedback"></p>
   </form>`;
  const form=body.querySelector('form'),feedback=form.querySelector('.form-feedback');
  if(paid){
   const url=new URL(location.href);
   url.searchParams.set('registration',id);
   history.replaceState(null,'',url);
   form.querySelector('[data-open-upi]').addEventListener('click',()=>{feedback.textContent='After payment, return to this page. Your order is saved. If the app does not open, use the UPI ID above.';});
   form.querySelector('[data-copy-upi]').addEventListener('click',async()=>{
    try{await navigator.clipboard.writeText(order.merchant_upi);feedback.textContent='UPI ID copied.';}
    catch{feedback.textContent='Copy the UPI ID displayed above manually.';}
   });
  }
  form.addEventListener('submit',async event=>{
   event.preventDefault();
   const button=event.submitter;
   if(button.disabled)return;
   button.disabled=true;
   try {
    const reference=(new FormData(form).get('reference')||'').trim().toUpperCase()||null;
    const {data:result,error:submitError}=await sb.rpc('submit_batch_payment',{p_order_id:order.id,p_reference:reference}).single();
    if(submitError) {
     // In particular, a reused UTR never creates another registration.
     feedback.textContent=submitError.code==='23505'?'This transaction reference is already in use. Verify your reference or contact SkillZea. Do not pay again.':'Could not submit. Your order is saved; retry or reopen the batch to check its status.';
     return;
    }
    form.outerHTML=`<p role="status">${esc(registrationStatus(result.status,paid))}</p>`;
   }catch{feedback.textContent='Connection interrupted. Your order is saved. Reopen the batch and check its status before retrying.';}
   finally{button.disabled=false;}
  });
 }catch(error){
  if(dialog?.open){dialog.querySelector(':scope > div')?.remove();const message=dialog.querySelector(':scope > p')||dialog.appendChild(document.createElement('p'));message.setAttribute('role','status');message.textContent='Registration is temporarily unavailable. Reopen the batch to retry. If you already paid, do not pay again; contact SkillZea.';}
 }finally{registrationOpening=false;}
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

async function renderRegistrations(container,page=0) {
 const size=50;
 container.innerHTML='<div class="sec"><p role="status">Loading registrations…</p></div>';
 const {data,error}=await sb.from('batch_registrations')
  .select('id,user_id,batch_id,amount,payment_reference,status,created_at,profiles(name,email),batches(course_name),batch_payment_orders(id,merchant_upi,created_at)')
  .order('created_at',{ascending:false}).order('id',{ascending:false}).range(page*size,page*size+size);
 if(error){container.innerHTML='<div class="sec"><p role="status">Could not load registrations.</p></div>';return;}
 const more=data.length>size, rows=data.slice(0,size);
 container.innerHTML=`<div class="sec"><p class="mut">Check the bank statement for the actual credit, amount, payee and UPI reference before approving. A submitted reference alone is not proof of payment.</p>
 <div class="table-scroll"><table><thead><tr><th>Student</th><th>Batch</th><th>Fee</th><th>Payment details</th><th>Status</th></tr></thead><tbody>
 ${rows.map(row=>`<tr><td><strong>${esc(row.profiles?.name)}</strong><br>${esc(row.profiles?.email)}</td>
  <td>${esc(row.batches?.course_name)}</td><td>${money(row.amount)}</td>
  <td>${esc(row.payment_reference||'–')}${row.batch_payment_orders&&Number(row.amount)>0?`<br><small>Payee: ${esc(row.batch_payment_orders.merchant_upi)}<br>Order: ${esc(paymentOrderReference(row.batch_payment_orders))}</small>`:''}</td>
  <td>${esc(row.status)}${row.status==='pending'?`<div class="action-row"><button class="btn sm" data-approve="true" data-id="${row.id}">Approve</button>
   <button class="text-button" data-approve="false" data-id="${row.id}">Decline</button></div>`:''}</td></tr>`).join('')||'<tr><td colspan="5">No registrations on this page.</td></tr>'}
 </tbody></table></div><div class="action-row"><button class="btn sm" data-prev ${page===0?'disabled':''}>Previous</button><span>Page ${page+1}</span><button class="btn sm" data-next ${!more?'disabled':''}>Next</button></div></div>`;
 container.querySelector('[data-prev]').onclick=()=>renderRegistrations(container,page-1);
 container.querySelector('[data-next]').onclick=()=>renderRegistrations(container,page+1);
 container.querySelectorAll('[data-approve]').forEach(button=>button.addEventListener('click',async()=>{
  const approve=button.dataset.approve==='true',row=rows.find(item=>item.id===button.dataset.id);
  if(!row||!confirm(approve?(Number(row.amount)>0?'Have you verified the actual credit in your bank statement, including amount and UPI reference? Approving enrolls the student.':'Approve and enroll the student?'):'Decline this registration?'))return;
  const controls=button.parentNode.querySelectorAll('button');controls.forEach(b=>b.disabled=true);
  try{
   const {error:reviewError}=await sb.rpc('review_batch_registration',{registration_id:row.id,approve});
   if(reviewError){toast(reviewError.message);return;}
   toast(approve?'Registration approved':'Registration declined');
   await renderRegistrations(container,page);
  }finally{controls.forEach(b=>b.disabled=false);}
 }));
}
