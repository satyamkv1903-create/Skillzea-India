/* Public promotional media: explicit admin uploads, no private CV data. */
const MEDIA_BUCKET='skillzea-media';
const MEDIA_LIMIT=1024*1024;
const MEDIA_PATH=/^(flyers|posters)\/[a-f0-9-]+\.(webp|jpg|png)$/;
const mediaUrl=path=>MEDIA_PATH.test(path||'')?sb.storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl:'';
function mediaLink(value){
 if(!value)return '';
 try{const url=new URL(value);return ['https:','http:'].includes(url.protocol)?url.href:'';}catch{return '';}
}
function imageTag(path,alt,kind='poster'){
 const url=mediaUrl(path);
 if(!url)return '';
 return `<img class="site-media-${kind}" src="${esc(url)}" alt="${esc(alt)}" loading="lazy" decoding="async" ${kind==='poster'?'width="1080" height="1350"':'width="1600" height="800"'}>`;
}
function validateMediaDimensions(width,height,kind){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<400||height<240||width*height>24000000)throw new Error('Use a clear image at least 400 pixels wide, under 24 megapixels.');
 const ratio=width/height;
 if(kind==='posters'&&Math.abs(ratio-0.8)>0.02)throw new Error('Upload a 4:5 portrait poster, for example 1080 × 1350 pixels. Nothing will be cropped.');
 if(kind==='flyers'&&(ratio<1.25||ratio>4))throw new Error('Use a landscape banner, ideally 1600 × 800 pixels.');
}
async function compressPromoImage(file,kind){
 if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12*MEDIA_LIMIT)throw new Error('Choose a JPG, PNG or WebP image under 12 MB.');
 const url=URL.createObjectURL(file),img=new Image();
 try{
  img.src=url;await img.decode();
  validateMediaDimensions(img.naturalWidth,img.naturalHeight,kind);
  const scale=Math.min(1,(kind==='posters'?1080:1600)/img.naturalWidth,(kind==='posters'?1350:1280)/img.naturalHeight);
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
  const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Your browser could not optimize the image.');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
  for(const quality of [0.82,0.68,0.52,0.38]){
   let blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',quality));
   if(!blob||blob.type!=='image/webp')blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
   if(blob&&['image/jpeg','image/webp'].includes(blob.type)&&blob.size<=MEDIA_LIMIT)return blob;
  }
  throw new Error('This image cannot be compressed below 1 MB. Try a smaller file.');
 }finally{URL.revokeObjectURL(url);}
}
async function uploadPromoImage(file,kind){
 if(me?.role!=='admin'||!['flyers','posters'].includes(kind))throw new Error('Admin access required.');
 const blob=await compressPromoImage(file,kind);
 const path=kind+'/'+crypto.randomUUID()+'.'+(blob.type==='image/webp'?'webp':'jpg');
 const {error}=await sb.storage.from(MEDIA_BUCKET).upload(path,blob,{contentType:blob.type,cacheControl:'31536000',upsert:false});
 if(error)throw error;
 return path;
}
async function cleanupPromoImage(path){
 if(!MEDIA_PATH.test(path||''))return;
 try{await sb.storage.from(MEDIA_BUCKET).remove([path]);}catch{/* Unreferenced files can be cleaned by admin later. */}
}
let publicMediaLoading=false;
async function loadPublicMedia(){
 if(publicMediaLoading)return;publicMediaLoading=true;
 try{
  const [flyers,courses]=await Promise.all([
   sb.from('site_flyers').select('id,title,alt_text,image_path,link_url').eq('published',true).order('sort_order').order('created_at',{ascending:false}).limit(6),
   sb.rpc('public_course_previews')
  ]);
  const f=document.querySelector('#featured-flyers'),c=document.querySelector('#featured-courses');
  if(f&&!flyers.error){
   const rows=(flyers.data||[]).filter(row=>mediaUrl(row.image_path));
   f.querySelector('.featured-flyer-grid').innerHTML=rows.map(row=>{
    const tag=imageTag(row.image_path,row.alt_text,'flyer'),link=mediaLink(row.link_url);
    return `<article class="flyer-card">${link?`<a href="${esc(link)}" aria-label="${esc(row.title)}">${tag}</a>`:tag}<p>${esc(row.title)}</p></article>`;
   }).join('');
   f.hidden=!rows.length;
  }
  if(c&&!courses.error){
   const rows=(courses.data||[]).filter(row=>mediaUrl(row.poster_path));
   c.querySelector('.featured-course-grid').innerHTML=rows.map(row=>`<article class="featured-course-card">${imageTag(row.poster_path,row.poster_alt)}
    <div><h3>${esc(row.course_name)}</h3><p>${esc([row.duration,row.start_date?'Starts '+row.start_date:''].filter(Boolean).join(' · '))}</p>
    <p class="featured-fee">${row.registration_fee!=null?(Number(row.registration_fee)===0?'Free':esc(money(row.registration_fee))):esc(row.price||'')}</p>
    <a class="btn" href="/dashboard/upcoming/">Explore course</a></div></article>`).join('');
   c.hidden=!rows.length;
  }
 }catch{/* Public landing remains fully usable if the media request fails. */}
 finally{publicMediaLoading=false;}
}
async function renderFlyers(container){
 container.innerHTML='<section class="sec"><p role="status">Loading flyers…</p></section>';
 const {data,error}=await sb.from('site_flyers').select('*').order('sort_order').order('created_at',{ascending:false}).limit(100);
 if(!container.isConnected)return;
 if(error){container.innerHTML='<section class="sec"><p>Flyers are temporarily unavailable.</p></section>';return;}
 const rows=data||[];
 container.innerHTML=`<section class="sec"><h3>Homepage flyers</h3><p class="mut">Upload a landscape JPG, PNG or WebP (1600 × 800 recommended). Images are compressed automatically. The first six published flyers appear on the public homepage in display order.</p><button class="btn" type="button" data-new-flyer>Add flyer</button></section>
 <section class="sec"><h3>Manage flyers</h3><div class="cards">${rows.map(row=>`<article class="bcard">${imageTag(row.image_path,row.alt_text,'flyer')}<h3>${esc(row.title)}</h3><p class="mut">Order ${row.sort_order} · ${row.published?'Published':'Hidden'}</p><div class="action-row"><button class="btn sm" data-edit-flyer="${row.id}">Edit</button><button class="btn sm" data-toggle-flyer="${row.id}">${row.published?'Hide':'Publish'}</button><button class="text-button" data-delete-flyer="${row.id}">Remove</button></div></article>`).join('')||'<p class="mut">No flyers yet. Upload your first banner.</p>'}</div></section>`;
 container.querySelector('[data-new-flyer]').onclick=()=>flyerDialog(null);
 container.querySelectorAll('[data-edit-flyer]').forEach(button=>button.onclick=()=>flyerDialog(rows.find(row=>row.id===button.dataset.editFlyer)));
 container.querySelectorAll('[data-toggle-flyer]').forEach(button=>button.onclick=async()=>{
  const row=rows.find(row=>row.id===button.dataset.toggleFlyer);if(!row)return;button.disabled=true;
  try{const {error}=await sb.from('site_flyers').update({published:!row.published}).eq('id',row.id).select('id').single();
   if(error)throw error;toast(row.published?'Flyer hidden':'Flyer published');if(container.isConnected)await renderFlyers(container);
  }catch(e){toast(e.message||'Could not update flyer.');}finally{button.disabled=false;}
 });
 container.querySelectorAll('[data-delete-flyer]').forEach(button=>button.onclick=async()=>{
  const row=rows.find(row=>row.id===button.dataset.deleteFlyer);
  if(!row||!confirm('Remove this flyer from SkillZea?'))return;button.disabled=true;
  try{const {error}=await sb.from('site_flyers').delete().eq('id',row.id).select('id').single();if(error)throw error;
   await cleanupPromoImage(row.image_path);toast('Flyer removed');if(container.isConnected)await renderFlyers(container);
  }catch(e){toast(e.message||'Could not remove flyer.');}finally{button.disabled=false;}
 });
}
function flyerDialog(row){
 const dialog=registrationDialog(row?'Edit flyer':'Add homepage flyer',`<form class="workspace-form media-form">
 ${row?imageTag(row.image_path,row.alt_text,'flyer'):''}
 <label>Banner image <input name="file" type="file" accept="image/jpeg,image/png,image/webp" ${row?'':'required'}></label>
 <label>Title<input name="title" maxlength="120" required value="${esc(row?.title)}"></label>
 <label>Image description for accessibility<input name="alt" maxlength="240" required value="${esc(row?.alt_text)}" placeholder="Describe the flyer and important wording"></label>
 <label>Optional destination URL<input type="url" name="link" value="${esc(row?.link_url)}" maxlength="1000"></label>
 <label>Display order<input type="number" name="order" min="0" max="9999" step="1" value="${row?.sort_order||0}" required></label>
 <label><input type="checkbox" name="published" ${row?.published?'checked':''}> Show on public homepage</label>
 <button type="submit" class="btn">Save flyer</button><p role="status" class="form-feedback"></p></form>`);
 const form=dialog.querySelector('form.media-form');
 form.onsubmit=async event=>{
  event.preventDefault();const button=event.submitter, feedback=form.querySelector('.form-feedback');
  if(button.disabled)return;button.disabled=true;let uploaded='';
  try{
   const vals=new FormData(form),file=form.elements.file.files[0],link=String(vals.get('link')||'').trim();
   if(link&&!mediaLink(link))throw new Error('Enter a valid HTTP or HTTPS link.');
   if(!String(vals.get('title')).trim()||!String(vals.get('alt')).trim())throw new Error('Enter a title and image description.');
   feedback.textContent='Optimizing and saving…';if(file)uploaded=await uploadPromoImage(file,'flyers');
   const image_path=uploaded||row?.image_path;if(!image_path)throw new Error('Choose a banner image.');
   const fields={title:String(vals.get('title')).trim(),alt_text:String(vals.get('alt')).trim(),image_path,link_url:link||null,sort_order:Number(vals.get('order')),published:vals.has('published')};
   const result=row?await sb.from('site_flyers').update(fields).eq('id',row.id).select('id').single():await sb.from('site_flyers').insert(fields).select('id').single();
   if(result.error)throw result.error;
   if(uploaded&&row?.image_path)await cleanupPromoImage(row.image_path);uploaded='';
   if(dialog.open)dialog.close();toast('Flyer saved');await adminView('flyers');
  }catch(e){if(uploaded)await cleanupPromoImage(uploaded);feedback.textContent=e.message||'Could not save flyer.';}finally{button.disabled=false;}
 };
}
function manageCoursePoster(id){
 const batch=A.b.find(b=>b.id===id);if(!batch)return;
 const dialog=registrationDialog('Course poster',`<p>${esc(batch.course_name)}</p>${imageTag(batch.poster_path,batch.poster_alt)}
 <form class="workspace-form media-form"><p class="mut">Upload a 4:5 portrait poster (1080 × 1350 pixels recommended). Adding a poster to a live course also displays it in the public featured courses section.</p>
 <label>Poster image<input type="file" name="file" accept="image/jpeg,image/png,image/webp" ${batch.poster_path?'':'required'}></label>
 <label>Image description<input name="alt" required maxlength="240" value="${esc(batch.poster_alt||batch.course_name)}"></label>
 <button type="submit" class="btn">Save poster</button>
 ${batch.poster_path?'<button type="button" class="text-button" data-remove-poster>Remove poster</button>':''}
 <p class="form-feedback" role="status"></p></form>`);
 const form=dialog.querySelector('.media-form'),feedback=form.querySelector('.form-feedback');
 form.onsubmit=async event=>{
  event.preventDefault();const button=event.submitter;if(button.disabled)return;button.disabled=true;let uploaded='';
  try{
   const alt=form.elements.alt.value.trim();if(!alt)throw new Error('Enter an image description.');
   const file=form.elements.file.files[0];feedback.textContent='Optimizing and saving…';
   if(file)uploaded=await uploadPromoImage(file,'posters');
   const path=uploaded||batch.poster_path;if(!path)throw new Error('Choose a poster.');
   const {error}=await sb.from('batches').update({poster_path:path,poster_alt:alt}).eq('id',id).select('id').single();
   if(error)throw error;if(uploaded&&batch.poster_path)await cleanupPromoImage(batch.poster_path);uploaded='';
   if(dialog.open)dialog.close();toast('Poster saved');await adminView('batches');
  }catch(e){if(uploaded)await cleanupPromoImage(uploaded);feedback.textContent=e.message||'Could not save poster.';}finally{button.disabled=false;}
 };
 const remove=form.querySelector('[data-remove-poster]');
 if(remove)remove.onclick=async()=>{
  if(!confirm('Remove the course poster from the website? The course itself is unchanged.'))return;remove.disabled=true;
  try{const {error}=await sb.from('batches').update({poster_path:null,poster_alt:null}).eq('id',id).select('id').single();if(error)throw error;
   await cleanupPromoImage(batch.poster_path);dialog.close();toast('Poster removed');await adminView('batches');
  }catch(e){feedback.textContent=e.message||'Could not remove poster.';}finally{remove.disabled=false;}
 };
}
