/* ============================================================
   Shark Mindset — logo & video settings
   ============================================================

   This is the ONE file to edit when you add pictures or videos
   to the project on GitHub. Whatever you set here shows up on
   every computer that opens the app — no typing anything into
   the app itself, and it applies to every class period at once.

   How to add a logo:
     1. Put the image in  assets/logos/
     2. Fill in the path below, between the quote marks.
     3. Save / commit. Done.

   Leave something as ''  (empty) to keep the shark emoji.

   Tribe names below must match the tribe names in the app.
   Capital letters don't matter. Renamed a tribe? Rename it here too.
   ============================================================ */

window.SHARK_MEDIA = {

  /* Logo in the top-left corner, e.g. 'assets/logos/shark-mindset.png' */
  appLogo: 'assets/logos/app-logo.png',

  /* One logo per tribe, e.g. 'assets/logos/great-whites.png' */
  tribes: {
    'Great Whites': 'assets/logos/great-whites.svg',
    'Hammerheads':  'assets/logos/hammerheads.svg',
    'Makos':        'assets/logos/makos.svg',
    'Tiger Sharks': 'assets/logos/tiger-sharks.svg',
    'Bull Sharks':  'assets/logos/bull-sharks.svg',
    'Blacktips':    'assets/logos/blacktips.svg'
  },

  /* Full-screen video or image for each TV Event button.
     Videos go in assets/video/ , e.g. 'assets/video/tribal-council.mp4'  */
  events: {
    buffs:    'assets/events/buffs.jpg',
    tribal:   '',
    immunity: '',
    idol:     '',
    merge:    ''
  }
};
