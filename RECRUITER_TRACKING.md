# SkillZea recruiter tracking and follow-up

## Database
In an existing environment, apply `supabase/sql/recruiter_application_tracking.sql` after `opportunity_applications.sql` and `recruiter_portal.sql`. Existing applications are not deleted. Native applications start at Submitted; external handoffs explicitly have no company decision tracking.

`company-login` is a Supabase Edge Function deployed with JWT verification enabled. It looks up an enabled assignment server-side before sending an OTP; the same response is shown for assigned and unassigned addresses. The assigned company email must be verified by the OTP/magic-link session. All applicant CV storage access and status mutations are reauthorized at the database, so disabling an assignment stops further reads/writes. Previously issued signed CV links expire after two minutes.

## Netlify reminder configuration
The GitHub-connected production deploy includes a Netlify Scheduled Function running every two hours. The database enforces the selected 2- or 3-day cadence per opportunity, only after a native application has been pending for that interval. It skips disabled assignments, paused reminders and final statuses. It records successful sends and uses a one-hour claim lease and Resend idempotency key for retries.

Email delivery requires **server-side** Netlify environment variables (Functions scope / production):
- `SUPABASE_SERVICE_ROLE_KEY`: the service credential for this project's Supabase backend. Never put this value in client JS or GitHub.
- `RESEND_API_KEY`: an authorized Resend transactional email credential.
- `RECRUITER_REMINDER_FROM`: verified Resend sender, e.g. `SkillZea <updates@your-verified-domain>`.
- `SUPABASE_URL`: optional; defaults to the existing project's URL.

Do not use a public/publishable Supabase key for the worker. Verify sender ownership and mail settings; no email provider credential is committed. Until all required env vars are configured, the function explicitly returns a configuration error and does not send mail. Re-deploy after installing environment variables. Configure a sender and verify actual delivery to a consenting test company; do not test by contacting arbitrary applicants.

Admin dashboard → Review Reminders: enable/pause all and choose 2 or 3 days. Opportunities → Recruiter access: assign, enable, disable or pause reminders for a particular listing. The student dashboard displays the submission timestamp and recorded company status (IST).

CVs are stored once and reused by references, with the existing 5 MB per-file limit; applications/status records have no arbitrary per-student count limit. Keyset pagination avoids the default API cap. Storage quotas still depend on the Supabase plan.

## Verification
The migration was checked using rollback-only SQL fixtures for assigned, unassigned, revoked, and password-only sessions; private submitted-vs-unrelated CV access; status changes; claim and completion of due reminders. No test records were retained or emails sent.
