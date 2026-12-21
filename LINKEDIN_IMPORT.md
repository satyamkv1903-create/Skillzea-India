# LinkedIn internships on SkillZea

Admin → Opportunities → Import from LinkedIn. Paste the original job URL, fetch,
review editable fields, then publish. URLs are normalized to a LinkedIn job ID
and unique in the database. Existing imported listings can be edited from Live opportunities. Imported opportunities show a logo (or initials),
company, role, verified available facts and full JD. Students view the JD before
opening the original LinkedIn listing; they do not submit a CV to SkillZea and
no application status is fabricated.

## Optional JobsPipe connection (one-time credits, not a recurring free tier)

JobsPipe documents a source-ID lookup and use in job boards that send applicants
to the original posting. Review the current free-plan terms, quotas and any
underlying employer content rights before enabling it for production. A free
account must be connected and the exact example tested; no API key is bundled.

Set server-side Netlify Functions environment variable `JOBSPIPE_API_KEY` to
the account's key. Do not enable auto-recharge, add a payment method, or create
extra free accounts. The current SkillZea project's public anon key is also the server fallback; configure it explicitly if the project changes.
If a JobsPipe key is configured it takes precedence over the generic adapter.
The function requests just the supplied LinkedIn ID with a source filter and
matches back to the exact LinkedIn URL. It rejects closed, missing, mismatched
or incomplete records rather than guessing. Original JD text is retained within
the existing 20,000-character database limit; longer records fail explicitly.
The provider's logo may be missing or expire; no unrelated logo is substituted.
Only company/job fields are stored, not hiring-team metadata. When a valid URL
is pasted, a lookup starts automatically; the admin reviews the draft and
publishes. Typing a URL manually still supports Fetch details.

Docs: https://docs.jobspipe.dev/api-reference/filters
Terms: https://jobspipe.dev/terms
Acceptable-use policy: https://jobspipe.dev/acceptable-use

## Configure a generic authorized data source

LinkedIn restricts automated data extraction and the Job Posting API is not a
public job-reading API. Use a job-data service that has the necessary authorization
to deliver the listing and its content for this use. Do not circumvent login,
CAPTCHA, rate limits, access restrictions, or duplicate full listings without
appropriate permission.

Set these server-side Netlify Functions environment variables:
- `SUPABASE_ANON_KEY` (or `SUPABASE_PUBLISHABLE_KEY`): the existing project's public
  client API key. Optional for the current project (public key from app.js is the fallback). Required when replacing the Supabase project.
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

## SkillZea-owned employer importer (no third-party subscription)

Paste a public Greenhouse job URL (boards.greenhouse.io or job-boards.greenhouse.io)
or SmartRecruiters job URL (jobs.smartrecruiters.com or careers.smartrecruiters.com).
The admin-only Netlify function uses documented fixed public posting APIs with
exact posting ID checks, request timeouts, size limits and no credential
forwarding. Company name, title, available location/date and full readable JD
are fetched; logo is included only if the provider gives an explicit company
logo URL. Unknown pay/duration/branding is left blank. No claim that API
availability grants redistribution rights: review employer permissions before
publishing.

For a LinkedIn application destination, paste the LinkedIn URL first, then the
matching employer posting URL. Confirm that the roles match and that SkillZea
may publish the content. Students will see the employer-sourced description
and the original LinkedIn application link. A numeric-only LinkedIn URL cannot
be resolved from an employer API without a verified source mapping/authorized
LinkedIn index. Direct employer URLs use Apply on employer site.

Before releasing the UI, apply supabase/migrations/20261221175224_career_source_external_opportunities.sql (record the migration
in Supabase history), then verify the existing opportunities and application
policies. Test preview using real public postings without publishing test jobs.
Unit checks: node --test *.test.cjs.

Docs: https://docs.greenhouse.io/job-board.html
https://developers.smartrecruiters.com/docs/endpoints
