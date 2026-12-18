const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=f=>fs.readFileSync(f,'utf8');
const fakeEsc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mediaVM=extra=>{const context=vm.createContext({URL,Number,Date,esc:fakeEsc,console,...extra});vm.runInContext(source('site-media.js')+'\nresult={validateMediaDimensions,mediaLink,imageTag,loadPublicMedia}',context);return context.result;};
test('poster dimensions enforce 4:5, visual banners are landscape, invalid images rejected',()=>{
 const {validateMediaDimensions}=mediaVM({});
 for(const [w,h] of [[1080,1350],[800,1000],[400,500]])assert.doesNotThrow(()=>validateMediaDimensions(w,h,'posters'));
 assert.throws(()=>validateMediaDimensions(1080,1080,'posters'),/4:5/);
 assert.throws(()=>validateMediaDimensions(100,125,'posters'),/400 pixels/);
 assert.throws(()=>validateMediaDimensions(10000,12500,'posters'),/megapixels/);
 assert.doesNotThrow(()=>validateMediaDimensions(1600,800,'flyers'));
 assert.throws(()=>validateMediaDimensions(1080,1350,'flyers'),/landscape/);
});
test('promotional links avoid script schemes, image paths restricted; escaped alt and lazy loading',()=>{
 const {mediaLink,imageTag}=mediaVM({sb:{storage:{from:()=>({getPublicUrl:path=>({data:{publicUrl:'https://images.example.test/'+path}})})}}});
 assert.equal(mediaLink('javascript:alert(1)'),'');
 assert.equal(mediaLink('data:text/html,evil'),'');
 assert.equal(mediaLink('https://skillzea.in/'),'https://skillzea.in/');
 assert.equal(imageTag('../secret.pdf','test'),'');
 assert.match(imageTag('posters/abcdef-123.webp','<script>'),/&lt;script&gt;/);
 assert.match(imageTag('posters/abcdef-123.webp','test'),/loading="lazy"/);
});
test('archived courses excluded from browse; existing order/registration only visible to relevant student',()=>{
 const app=source('app.js'),snippet=app.slice(app.indexOf('const upcomingBatches'),app.indexOf('const batchCard'));
 const ctx=vm.createContext({});vm.runInContext(snippet+'\nresult={upcomingBatches,archivedRegistrationBatches}',ctx);
 const {upcomingBatches,archivedRegistrationBatches}=ctx.result;
 const rows=[{id:'a',archived_at:null},{id:'b',archived_at:'2026-12-18'},{id:'c',archived_at:'2026-12-18'},{id:'d',archived_at:'2026-12-18'}];
 assert.equal(upcomingBatches(rows).map(b=>b.id).join(','),'a');
 assert.equal(archivedRegistrationBatches({batches:rows,paymentOrders:new Set(['b','c']),registrations:new Set(['d']),enr:[{batch_id:'c'}]}).map(b=>b.id).join(','),'b,d');
});
test('public featured sections show returned data only and retain safe markup',async()=>{
 const lists=[{innerHTML:''},{innerHTML:''}], sections=lists.map(list=>({hidden:true,querySelector:()=>list}));
 const items=[{id:'a',title:'Banner <unsafe>',alt_text:'Flyer',image_path:'flyers/abcdef.webp',link_url:'javascript:alert(1)'}];
 const chain={select(){return this},eq(){return this},order(){return this},limit:async()=>({data:items,error:null})};
 const {loadPublicMedia}=mediaVM({sb:{from:()=>chain,rpc:async()=>({data:[{id:'b',course_name:'Example course',poster_path:'posters/abcdef.webp',poster_alt:'Poster',registration_fee:0}],error:null}),storage:{from:()=>({getPublicUrl:path=>({data:{publicUrl:'https://images.example.test/'+path}})})}},money:n=>String(n),document:{querySelector:s=>s==='#featured-flyers'?sections[0]:sections[1]}});
 await loadPublicMedia();
 assert.equal(sections[0].hidden,false);assert.equal(sections[1].hidden,false);
 assert.match(lists[0].innerHTML,/Banner &lt;unsafe&gt;/);assert.doesNotMatch(lists[0].innerHTML,/javascript:/);
 assert.match(lists[1].innerHTML,/Example course/);assert.match(lists[1].innerHTML,/Free/);
});
test('SEO canonical guide targets match sitemap URLs and media scripts load before boot',()=>{
 const html=source('index.html'),sitemap=source('sitemap.xml');
 for(const slug of ['internships-for-college-students-india','cv-for-students-with-no-experience','skills-to-learn-in-college','how-to-get-your-first-internship']){
  assert.ok(sitemap.includes('https://skillzea.in/'+slug+'</loc>'));
  assert.ok(source(slug+'.html').includes('rel="canonical" href="https://skillzea.in/'+slug+'"'));
 }
 assert.ok(html.indexOf('/site-media.js')<html.indexOf('/student-dashboard.js'));
 assert.ok(html.includes('skillzea-logo.png'));
});
