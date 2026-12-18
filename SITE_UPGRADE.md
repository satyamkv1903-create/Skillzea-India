# SkillZea course archive and promotional media

## Admin
* Courses: Archive hides a course from new students and closes new native registrations. Restore reopens its previous registration settings. Existing students, registrations, orders and certificates are retained. Existing payment orders can still be submitted and reviewed.
* Delete empty course: only a course with no linked registrations, orders, enrollments, certificates, lessons or assignments may be removed permanently. Database foreign keys enforce this even if a client bypasses the UI.
* Course poster: upload while publishing a course or choose Add/Edit 4:5 poster on an existing course. Recommend 1080 x 1350 pixels. Posters on live courses become public featured course previews.
* Homepage flyers: Add flyer, set title, descriptive alt text, optional HTTP(S) link, display order and Show on public homepage. The first six published flyers display; Hide or Remove to take a flyer down. Recommended 1600 x 800 landscape.
* JPG, PNG and WebP inputs up to 12 MB are browser-compressed to at most 1 MB, without cropping. The media-only bucket is separate from private CVs. Public promotional assets are publicly accessible by URL; do not upload private student data or confidential flyers.
* The homepage previews up to eight live courses with posters. No demo assets are publicly seeded.

## Deployment / checks
`combined_site_upgrade.sql` records the applied migration. `batch_archive_test.sql` and `site_media_test.sql` are rollback-only smoke tests for the database. Run `node --test site-upgrade.test.cjs` for local frontend tests. Existing payment regression tests must continue to pass. Archive does not automatically close a third-party form outside SkillZea.
