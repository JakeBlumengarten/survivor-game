/* ============================================================
   Shark Mindset — cloud sync settings
   ============================================================

   Fill these two in to turn on accounts and cross-device sync.
   Leave them empty and the app works exactly as before, saving
   only in the browser on that one computer.

   Where to get them:
     1. Make a free account at https://supabase.com
     2. Create a project (any name, any region near you)
     3. Project Settings -> API
     4. Copy "Project URL" into url
        Copy the PUBLISHABLE key into anonKey
          - newer projects: starts with  sb_publishable_
          - older projects: labelled "anon / public"
        Either one goes in the same slot.

   Then run supabase-setup.sql once, in the project's SQL Editor.
   Full walkthrough is in SUPABASE_SETUP.md.

   Is it safe to commit these to a public GitHub repo?
   Yes. The publishable key is designed to be public — it is in the
   page source of every Supabase app. What actually protects the data
   is the row-level security policy in supabase-setup.sql, which lets
   each signed-in teacher touch only their own row.

   NEVER put the secret key here (it starts with sb_secret_, or is
   labelled "service_role"). That one bypasses all security and would
   let anyone read or delete every teacher's data.
   ============================================================ */

window.SUPABASE_CONFIG = {
  url: 'https://imkungnegnipeanydasr.supabase.co',
  anonKey: 'sb_publishable_HO61pxSEoW9OmKH0s6GSZA_n9FMM-sP'
};
