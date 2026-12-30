# Event videos

Short clips (or images) that play full screen when a TV Event button is pressed.

1. Add the file to this folder.
2. Open `assets/media.js` and fill in the path, for example:

       tribal: 'assets/video/tribal-council.mp4',

3. Commit. It now works on every computer.

To preview one, open the app's *Logos & Media* tab and press **Test** on that row.

Notes:
- Use `.mp4` (H.264) for the widest compatibility; `.webm` also works.
- Keep clips short (5-15 seconds) and under ~20 MB. GitHub rejects files over 100 MB.
- Sound plays when the button is pressed directly. In the separate TV window the
  browser may force it to start muted — that is a browser rule, not a bug.
- Videos cannot be uploaded through the app; they are far too large to store in a
  browser. They must be a file here, or a URL.
- A missing or unplayable file falls back to the event emoji rather than a blank screen.
