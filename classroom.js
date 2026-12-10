const classroom = (() => {
  const dialog = $('#classroom');
  const body = $('#classroom-content');
  const files = 'classroom-files';
  const certificates = 'classroom-certificates';
  let batch, staff, mentor, lessons, assignments, submissions, reviews, roster, issued;
  let waitingRooms;
  const notice = $('#classroom-error');
  let pending = false;
  const read = ({ data, error }) => {
    if (error) throw new Error(error.message);
    return data;
  };
  const scoped = table => sb.from(table).select('*').eq('batch_id', batch.id);
  const button = (label, action, id = '') =>
    `<button type=button class="btn sm" data-action="${action}" data-id="${id}">${label}</button>`;
  const form = (action, content, label, id = '') =>
    `<form data-action="${action}" data-id="${id}">${content}<button class="btn sm">${label}</button></form>`;
  const fileField = (label, pdf = false) => `<label>${label}<input type=file name=file accept="${pdf ? 'application/pdf' : 'application/pdf,image/jpeg,image/png,image/webp'}" ${pdf ? 'required' : ''}></label>`;
  const date = value => new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

  async function run(work) {
    if (pending) return;
    pending = true;
    dialog.setAttribute('aria-busy', 'true');
    notice.hidden = true;
    try { await work(); }
    catch (error) {
      const message = error.message || 'Something went wrong';
      if (dialog.open) { notice.textContent = message; notice.hidden = false; }
      else toast(message);
    }
    finally { pending = false; dialog.removeAttribute('aria-busy'); }
  }

  async function open(id) {
    await run(async () => {
      batch = read(await sb.from('batches').select('*').eq('id', id).single());
      mentor = batch.classroom_mentor === me.id;
      staff = mentor || me.role === 'admin';
      await render();
      if (!dialog.open) dialog.showModal();
    });
  }

  async function render() {
    const [l, a, s, r, p, c, w] = await Promise.all([
      scoped('classroom_lessons').order('starts_at'), scoped('classroom_assignments'),
      scoped('classroom_submissions'), staff ? scoped('classroom_reviews') : { data: [] },
      staff ? sb.rpc('classroom_roster', { batch: batch.id }) : { data: [] },
      me.role === 'admin' ? scoped('certificates') : { data: [] },
      staff ? sb.rpc('classroom_waiting_room_staff', { batch: batch.id }) : { data: [] },
    ]);
    [lessons, assignments, submissions, reviews, roster, issued, waitingRooms] = [l, a, s, r, p, c, w].map(read);
    $('#classroom-title').textContent = batch.course_name || 'Classroom';
    const setup = me.role === 'admin' ? form('setup',
      `<label>Course outline<textarea name=outline>${esc(batch.classroom_outline)}</textarea></label>
       <label>Mentor account<select name=mentor><option value="">Assign a mentor</option>
       ${(A.p || []).filter(p => p.status === 'active').map(p => `<option value="${p.id}" ${p.id === batch.classroom_mentor ? 'selected' : ''}>${esc(p.name)} · ${esc(p.email)}</option>`).join('')}</select></label>`, 'Save course setup') : '';
    body.innerHTML = `${setup}
      ${!setup && batch.classroom_outline ? `<p class=classroom-copy>${esc(batch.classroom_outline)}</p>` : ''}
      <section><h3>Live lessons</h3>
      ${staff ? form('schedule', '<label>Lesson title<input name=title required maxlength=200></label><label>Start time (your time zone)<input type=datetime-local name=start required></label>', 'Schedule lesson') : ''}
      ${lessons.map(lessonCard).join('') || '<p class=mut>No lessons scheduled.</p>'}</section>
      <section><h3>Assignments</h3>
      ${staff ? form('assignment', '<label>Assignment title<input name=title required maxlength=200></label><label>Instructions<textarea name=instructions required></textarea></label>' + fileField('Optional PDF or image'), 'Post assignment') : ''}
      ${assignments.map(assignmentCard).join('') || '<p class=mut>No assignments posted.</p>'}</section>
      ${staff ? `<section><h3>Certificate evaluation</h3>${roster.map(reviewCard).join('') || '<p class=mut>Enroll students from the admin dashboard.</p>'}</section>` : ''}`;
  }

  function lessonCard(lesson) {
    const room = waitingRooms.find(item => item.lesson_id === lesson.id);
    const expired = room?.closes_at && Date.parse(room.closes_at) <= Date.now();
    const scheduled = lesson.state === 'scheduled';
    const open = lesson.state === 'live' && !expired;
    return `<article><b>${esc(lesson.title)}</b><p class=mut>${date(lesson.starts_at)} · ${expired ? 'ended' : esc(lesson.state)}</p>
      ${staff && scheduled ? form('waiting-link',
        `<label>Scheduled Hehllo guest link<input name=guest type=url required value="${esc(room?.guest_url)}"></label>`,
        'Save guest link', lesson.id) : ''}
      ${staff && scheduled && room ? button('Open SkillZea access', 'open', lesson.id) : ''}
      ${staff && open ? button('View admission list', 'admissions', lesson.id) : ''}
      ${staff && lesson.state === 'live' ? button('Close SkillZea access', 'end', lesson.id) : ''}
      ${!staff && open ? button('Get my join code', 'join', lesson.id) : ''}
      <div data-lesson-panel="${lesson.id}"></div>
    </article>`;
  }

  function assignmentCard(a) {
    const work = submissions.filter(s => s.assignment_id === a.id);
    const own = work.find(s => s.student_id === me.id);
    const handIn = s => s.drive_url
      ? `<a href="${esc(s.drive_url)}" target="_blank" rel="noopener noreferrer">Open Drive submission</a>`
      : button('Download submission', 'submission', s.assignment_id + ':' + s.student_id);
    return `<article><b>${esc(a.title)}</b><p class=classroom-copy>${esc(a.instructions)}</p>
      ${a.attachment_path ? button('Download assignment', 'attachment', a.id) : ''}
      ${staff ? work.map(s => `<p>${esc(roster.find(p => p.student_id === s.student_id)?.name || s.student_id)} · ${handIn(s)}</p>`).join('') || '<p class=mut>No submissions yet.</p>'
        : `${own ? `<p>Submitted ${date(own.submitted_at)} · ${handIn(own)}</p>` : ''}
        ${form('submit', '<label>Google Drive link<input name=drive type=url placeholder="https://drive.google.com/…"></label>' + fileField('Or upload a PDF, JPG, PNG or WebP (max 10 MB)'), own ? 'Replace submission' : 'Submit work', a.id)}`}
    </article>`;
  }

  function reviewCard(p) {
    const r = reviews.find(x => x.student_id === p.student_id);
    const approved = r?.approved && r.mentor_id === batch.classroom_mentor;
    const c = issued.find(x => x.user_id === p.student_id);
    return `<article><b>${esc(p.name || p.student_id)}</b>
      <p class=mut>${approved ? 'Approved by assigned mentor' : r ? 'Reviewed · approval required' : 'Awaiting mentor review'}</p>
      ${r ? `<p class=classroom-copy>${esc(r.feedback)}</p>` : ''}
      ${mentor ? form('review', `<label>Evaluation notes<textarea name=feedback required>${esc(r?.feedback)}</textarea></label>
        <label>Decision<select name=approved><option value=no>Needs more work</option><option value=yes ${approved ? 'selected' : ''}>Approve for certificate</option></select></label>`, 'Save mentor decision', p.student_id) : ''}
      ${me.role === 'admin' && (approved || c) ? form('certificate', fileField('Final personalised certificate PDF', true), c?.pdf_path ? 'Replace certificate PDF' : c ? 'Attach PDF to existing certificate' : 'Issue certificate', p.student_id) : ''}
      ${c?.pdf_path ? '<p class=mut>Certificate issued.</p>' : ''}
    </article>`;
  }

  async function upload(bucket, prefix, file) {
    const extensions = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
    const extension = extensions[file?.type];
    if (!file?.size || file.size > 10 * 1024 * 1024 || !extension || (bucket === certificates && extension !== 'pdf'))
      throw new Error('Choose a supported file up to 10 MB');
    const path = prefix + '/' + crypto.randomUUID() + '.' + extension;
    read(await sb.storage.from(bucket).upload(path, file));
    return path;
  }

  async function saveWithFile(bucket, prefix, file, oldPath, save) {
    const path = file?.size ? await upload(bucket, prefix, file) : null;
    try { read(await save(path)); }
    catch (error) {
      if (path) await sb.storage.from(bucket).remove([path]);
      throw error;
    }
    if (oldPath) {
      const { error } = await sb.storage.from(bucket).remove([oldPath]);
      if (error) toast('Saved. The previous file could not be removed.');
    }
  }

  async function download(bucket, path, name) {
    if (!path) throw new Error('The PDF has not been attached yet');
    const { signedUrl } = read(await sb.storage.from(bucket).createSignedUrl(path, 60, { download: name || true }));
    const link = document.createElement('a');
    link.href = signedUrl;
    link.click();
  }

  body.addEventListener('submit', event => {
    event.preventDefault();
    const { action, id } = event.target.dataset;
    const values = new FormData(event.target);
    run(async () => {
      const title = values.get('title')?.trim();
      const file = values.get('file');
      if (action === 'setup') {
        batch = read(await sb.from('batches').update({
          classroom_outline: values.get('outline').trim(), classroom_mentor: values.get('mentor') || null,
        }).eq('id', batch.id).select().single());
        mentor = batch.classroom_mentor === me.id;
      }
      if (action === 'schedule') read(await sb.from('classroom_lessons').insert({
        batch_id: batch.id, title, starts_at: new Date(values.get('start')).toISOString(),
      }));
      if (action === 'waiting-link') {
        const guest = values.get('guest').trim();
        checkGuestUrl(guest);
        read(await sb.rpc('classroom_waiting_room_set', { lesson: id, guest, operation: 'save' }));
      }
      if (action === 'assignment') {
        const assignmentId = crypto.randomUUID();
        await saveWithFile(files, batch.id + '/' + assignmentId, file, null, path =>
          sb.from('classroom_assignments').insert({
            id: assignmentId, batch_id: batch.id, title, instructions: values.get('instructions').trim(), attachment_path: path,
          }));
      }
      if (action === 'submit') {
        const drive = values.get('drive').trim();
        if (Boolean(drive) === Boolean(file?.size)) throw new Error('Provide one Drive link or one file');
        if (drive && !/^https:\/\/(drive|docs)\.google\.com\/[^\s]+$/.test(drive))
          throw new Error('Enter a valid Google Drive or Google Docs link');
        const old = submissions.find(s => s.assignment_id === id && s.student_id === me.id);
        await saveWithFile(files, batch.id + '/' + id + '/' + me.id, file, old?.file_path, path =>
          sb.from('classroom_submissions').upsert({
            assignment_id: id, batch_id: batch.id, student_id: me.id, drive_url: drive || null,
            file_path: path, submitted_at: new Date().toISOString(),
          }));
      }
      if (action === 'review') read(await sb.from('classroom_reviews').upsert({
        batch_id: batch.id, student_id: id, mentor_id: me.id, approved: values.get('approved') === 'yes',
        feedback: values.get('feedback').trim(),
      }));
      if (action === 'certificate') {
        if (!file?.size) throw new Error('Choose the final PDF');
        const c = issued.find(x => x.user_id === id);
        await saveWithFile(certificates, batch.id + '/' + id, file, c?.pdf_path, path => c
          ? sb.from('certificates').update({ pdf_path: path }).eq('id', c.id)
          : sb.from('certificates').insert({ batch_id: batch.id, user_id: id, title: batch.course_name, pdf_path: path }));
      }
      await render();
      toast('Saved');
    });
  });

  function checkGuestUrl(guest) {
    const url = new URL(guest);
    if (url.protocol !== 'https:' || url.port || url.username || url.password ||
        (url.hostname !== 'hehllo.com' && !url.hostname.endsWith('.hehllo.com')) ||
        (url.pathname === '/' && !url.search)) throw new Error('Use the Hehllo guest link for a scheduled meeting');
    return url.href;
  }

  body.addEventListener('click', event => {
    const control = event.target.closest('button[data-action]');
    if (!control) return;
    const { action, id } = control.dataset;
    run(async () => {
      if (action === 'open') {
        if (!confirm('Is your scheduled Hehllo room open with the waiting room active?')) return;
        read(await sb.rpc('classroom_waiting_room_set', { lesson: id, operation: 'open' }));
        return render();
      }
      if (action === 'end') {
        if (!confirm('End the meeting in Hehllo too. Close SkillZea access now?')) return;
        read(await sb.rpc('classroom_waiting_room_set', { lesson: id, operation: 'end' }));
        return render();
      }
      if (action === 'join') {
        const [entry] = read(await sb.rpc('classroom_waiting_room_join', { lesson: id }));
        const panel = body.querySelector(`[data-lesson-panel="${id}"]`);
        const guest = checkGuestUrl(entry.guest_url);
        panel.innerHTML = `<p>In Hehllo, enter your first name followed by this code as your display name.</p>
          <p><strong>${esc(entry.admission_code)}</strong></p>
          <a class="btn sm" href="${esc(guest)}" rel="noopener noreferrer" target="_blank">Open Hehllo waiting room</a>`;
      }
      if (action === 'admissions' || action === 'check-in') {
        const lessonId = action === 'check-in' ? id.split(':')[0] : id;
        if (action === 'check-in') {
          read(await sb.rpc('classroom_waiting_room_check_in', { lesson: lessonId, entry_code: id.split(':')[1] }));
        }
        const entries = read(await sb.rpc('classroom_waiting_room_roster', { lesson: lessonId }));
        const panel = body.querySelector(`[data-lesson-panel="${lessonId}"]`);
        panel.innerHTML = '<p>Match the waiting guest’s code, mark it used, then admit them in Hehllo.</p>'
          + (action === 'check-in' ? '<p role=status>Code marked used. Admit the matching guest in Hehllo.</p>' : '')
          + (entries.map(entry => `<p>${esc(entry.name)} · <strong>${esc(entry.admission_code)}</strong>
              ${button('Mark code used', 'check-in', lessonId + ':' + esc(entry.admission_code))}</p>`).join('')
            || '<p class=mut>No unused student codes. Select View admission list to refresh.</p>');
      }
      if (action === 'attachment') return download(files, assignments.find(a => a.id === id)?.attachment_path);
      if (action === 'submission') {
        const [assignment, student] = id.split(':');
        return download(files, submissions.find(s => s.assignment_id === assignment && s.student_id === student)?.file_path);
      }
    });
  });

  $('#classroom-close').addEventListener('click', () => { if (!pending) dialog.close(); });
  $('#classroom-refresh').addEventListener('click', () => run(render));
  return {
    open,
    certificate: id => run(() => download(certificates, D.certs.find(c => c.id === id)?.pdf_path, 'SkillZea-certificate.pdf')),
  };
})();
