# LinkedIn internships on SkillZea

Admin → Opportunities → Import from LinkedIn. Paste the original job URL, fetch,
review editable fields, then publish. URLs are normalized to a LinkedIn job ID
and unique in the database. Existing imported listings can be edited from Live opportunities. Imported opportunities show a logo (or initials),
company, role, verified available facts and full JD. Students view the JD before
opening the original LinkedIn listing; they do not submit a CV to SkillZea and
no application status is fabricated.

## Configure live import

LinkedIn restricts automated data extraction and the Job Posting API is not a
public job-reading API. Use a job-data service that has the necessary authorization
to deliver the listing and its content for this use. Do not circumvent login,
CAPTCHA, rate limits, access restrictions, or duplicate full listings without
appropriate permission.

Set these server-side Netlify Functions environment variables:
- `SUPABASE_ANON_KEY` (or `SUPABASE_PUBLISHABLE_KEY`): the existing project's public
  client API key. `SUPABASE_URL` uses the current project if not set.
- `LINKEDIN_JOB_DATA_URL`: a fixed HTTPS endpoint of your authorized provider/adapter.
- `LINKEDIN_JOB_DATA_TOKEN`: that provider's server-side API credential.

The adapter receives POST JSON `{"url":"https://www.linkedin.com/jobs/view/4493491457/","linkedin_job_id":"4493491457"}`
with a bearer token. It should return a JSON object with these exact fields:
`linkedin_job_id`, `title`, `company`, `job_description` (plain text), and optional
`logo_url`, `location`, `duration`, `pay_type` (Paid/Stipend/Unpaid), `work_mode`
(Remote/Hybrid/On-site), `stipend`, `posted_at` (ISO date). Missing optional fields
are left unknown, never inferred. Return 404/410 for unavailable/expired jobs.
Provider credentials are never sent to the browser.

Without the authorized source or if a fetch fails, the admin can use **Smart
Paste**: enter the LinkedIn URL, open the original listing, paste the job facts
and description they may share (or an original summary), then click Autofill
details. The parser runs locally in the admin's browser. It recognizes common
job headers, explicit metadata labels and JD headings. A descriptive share URL
can suggest the role and company, but a numeric URL alone contains no such data.
Review all suggestions and fill any omissions before publishing. A logo is
prefilled only when a safe HTTPS logo URL or clearly company-matched logo image
is present in the pasted content; otherwise the card uses company initials.
The original provider and manual options remain available. No automatic listing
is published until reviewed.

## Rollout
1. Apply the additive migration in `supabase/migrations/20261221170200_linkedin_opportunities.sql`
   to the SkillZea database, verify existing listings and RLS, then deploy the branch.
2. Set the server variables and test using an actual approved provider.
3. Do not publish a real job as a test unless authorized; first verify the
   preview and external link, then publish/remove a test fixture as appropriate.
4. `node --test linkedin-import.test.cjs` tests canonical URL validation,
   provider data normalization, authorization, failure handling, duplicate
   protection contract, external JD flow and frontend integration.
