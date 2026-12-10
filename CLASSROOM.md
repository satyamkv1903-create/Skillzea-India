# SkillZea classroom with a Hehllo waiting room

## Pilot setup

Use the separate **SkillZea Classroom Test** Supabase project. Run these scripts from `supabase/sql/` in the SQL Editor in this order.

1. `skillzea_supabase_updated.sql` if this is a new database.
2. `classroom.sql` if the previous package's classroom schema has never been applied.
3. `waiting_room.sql` once.

The waiting-room version does not need an Edge Function, API token, Cloudflare activation or billing card. For the pilot, serve a local copy of `index.html` and `classroom.js` together after changing the Supabase URL and public key in that local copy to the test project's values. Keep the deployment branch's project configuration pointed at production. Run `npx --yes http-server . -p 5500 -c-1` from the local copy and open [the local site](http://localhost:5500). Configure Supabase Auth to use this URL for the test if using email verification. Use the admin promotion statement at the end of the original schema to establish the test admin, then create separate mentor and student test users.

## Run a class

1. In SkillZea, an admin creates a course, assigns an active mentor account, and enrolls learners. The mentor schedules a lesson.
2. The mentor signs into Hehllo and schedules a meeting using its waiting room. Copy the **guest** link into the SkillZea lesson. Use a new meeting link for each lesson. Keep the host login and host link with the mentor.
3. Open the scheduled meeting in Hehllo and verify its waiting room. In SkillZea, select **Open SkillZea access**. An active, enrolled student can request an individual join code. The joined user opens Hehllo and enters their first name plus that code as their display name. This avoids requiring students to enter their full profile name into the display-name field.
4. In SkillZea, the mentor opens **View admission list**. For each person waiting in Hehllo, match the code to the roster, mark it used in SkillZea, and admit the matching guest in Hehllo. Refresh the admission list as requests come in. A student who needs to rejoin can request a fresh code if their last code was used.
5. End the meeting for everyone in Hehllo and close access in SkillZea. SkillZea stops issuing links and codes after three hours, even if the host forgets to close access. The host ends the actual call in Hehllo.
6. Use Hehllo's local recording feature where available, with permission. During the pilot, check whether guest accounts have access to that feature and can save a playable file. If needed, the mentor can record locally and share the finished file privately. Assignments and the mentor/admin certificate workflow stay in SkillZea.

## Privacy and pilot pass criteria

The room link and codes are held in Supabase tables with no direct frontend access. Server-side functions check the student's active enrollment, the mentor's assignment, and the session's expiry. An unenrolled SkillZea user cannot retrieve either. Hehllo handles the video and the waiting room. Admission remains manual. A guest who obtains both a valid student code and the link could impersonate that student if admitted first. Never use **Admit all**. Ask students to keep their codes private.

Test with one host, one enrolled student and one unenrolled guest. The enrolled student should get a link and a code. The unenrolled user should have no room access through SkillZea. Forward the guest link alone to the tester and verify that they remain in the Hehllo waiting room. Admit the verified student only. Mark that code used, then confirm it disappears from the admission list. Test audio, screen sharing, guest-side recording and closing the room. Keep this branch out of your Netlify production branch until the pilot succeeds. Before any branch push, confirm whether Netlify deploys arbitrary branches. Run the migrations on production before merging the classroom code.

[Hehllo scheduler](https://www.hehllo.com/meeting-scheduler/) · [Hehllo recording FAQ](https://www.hehllo.com/faqs/)
