# SkillZea UPI checkout and capacity
## Payment flow
1. Students open a paid or free batch registration. The authenticated Supabase RPC `prepare_batch_payment` creates an immutable order using the batch's configured fee and UPI ID. Returning to the batch retrieves the same order.
2. Paid orders show the merchant UPI ID, exact amount and unique order reference. The UPI deep link includes the reference. Students can copy the UPI ID and make a transfer manually if their device cannot open the link.
3. The student returns to SkillZea and submits the reference/UTR from their actual payment receipt. A lost browser tab or reload can recover the same order. Retrying submission is idempotent and a reference cannot be attached to another registration.
4. The SkillZea administrator opens **Registrations** and matches the credit, intended payee, amount and reference to the actual bank transaction. Approving triggers the existing enrollment RPC. A reference alone, app return, or browser message must never be considered payment confirmation.
5. Free batches use the same registration route but do not require a UPI reference.

No PSP credentials or paid gateway are needed for this direct transfer + manual reconciliation approach. This is not a regulated payment processor: automatic bank settlement confirmation requires an authorized merchant PSP/bank API. Actual UPI app acceptance depends on the merchant VPA, app/device and bank. Do not ask students to pay twice. Pending orders preserve the quoted payee and amount even if the batch settings change; to stop new orders, close registration rather than deleting a batch with existing orders. Resolve paid orders before removing data.

## Changes protecting free-tier capacity
- CV scoring and text extraction are performed in the user's browser; the old unused public Gemini proxy returns HTTP 410 to avoid consuming function/API quota.
- Existing 5 MB PDF-only restriction is enforced on both frontend and private Supabase `cvs` storage bucket (dashboard setting). PDF parsing has page/text complexity limits. A user's tab prevents overlapping CV reviews/uploads.
- Uploads go directly to private storage, use unique object paths, and only refresh the saved-CV UI after success.
- Student queries are account scoped; admin tabs request only needed data; overview uses count-only queries and five recent rows, registration pages query 50 rows at a time, student rows render in pages, and user-to-CV/application grouping avoids repeated full-array scans.
- Scripts are deferred and the application JS is independently cacheable at Netlify's CDN. Database indexes cover CV/application paging and classroom foreign keys.
- Free-tier limits remain in effect. This is not a guarantee of unlimited throughput or storage.

## Tests
- `node --test frontend.test.cjs`
- `supabase/sql/upi_payment_orders_test.sql`: transaction-only integration test for a project with the migration and at least two active student accounts and one active administrator; it rolls back all synthetic test data. Never execute outside a transaction.
