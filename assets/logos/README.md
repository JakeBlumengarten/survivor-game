# Logos

Put tribe logos and the app logo in this folder.

1. Add the image file here (drag it into GitHub, or `git add` it).
2. Open `assets/media.js` and fill in the path, for example:

       'Great Whites': 'assets/logos/great-whites.png',

3. Commit. That's it — the logo now shows on **every** computer that opens the
   app, in **every** class period. Nothing needs to be typed into the app.

Notes:
- Square images look best; they are shown in a circle on the leaderboard.
- PNG, JPG, SVG, GIF and WebP all work.
- Lowercase filenames with dashes avoid case-sensitivity problems on GitHub Pages.
- Tribe names in `media.js` must match the tribe names in the app (capitals don't
  matter). If a tribe gets renamed in the app, rename it in `media.js` too.
- A wrong or missing path never breaks anything — it falls back to the shark emoji.

There is also an **Upload…** button on the app's *Logos & Media* tab. That stores the
picture inside one browser on one computer, and overrides `media.js` there. It is handy
for a quick one-off; `media.js` is the one that travels with the project.
