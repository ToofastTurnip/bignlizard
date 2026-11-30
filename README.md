# Big n Lizard (bignlizard.com)

Static marketing site for Big n Lizard, an indie fantasy board game company. Plain HTML/CSS/JS, no build step, no framework, no dependencies to install.

## Structure

```
index.html       All page markup (hero, upcoming games, news/events, about, footer)
404.html         "Ye Wandered Off the Map" page, served for any missing URL (wrangler.toml)
card.html        Landing page for the business-card QR code (bignlizard.com/card)
napkin-games.html Napkin Games: one-page RPGs (bignlizard.com/napkin-games)
css/styles.css   All styling (design tokens at the top of the file)
js/main.js       Mobile nav toggle, scroll-reveal, footer year, header scroll shadow, newsletter form
assets/          favicon, hero stone-wall background texture
worker/index.js  Cloudflare Worker: handles /api/subscribe (newsletter signup -> MailerLite)
.assetsignore    Files in this folder that are NOT published (git metadata, worker source, notes)
CNAME            Custom domain for GitHub Pages (bignlizard.com)
```

## Editing content

Everything is placeholder copy for the client to swap in real content:

- **Upcoming Games** (`index.html`, `#games` section): 3 sample `game-card` entries. Swap in real titles, blurbs, player counts, and status badges (`status-dev` / `status-playtest` / `status-soon`).
- **Company News & Events** (`index.html`, `#news` section): 4 sample `news-item` entries. Swap in real convention dates/locations and announcements.
- **Napkin Games** (`napkin-games.html`): one `<li>` per game in `.napkin-list` (placeholders for now). The comment above the list explains the fields. The games themselves are sold and hosted on itch.io (bignlizard.itch.io); the site only links out.
- **Contact email**: currently `hello@bignlizard.com`. Update the two `mailto:` links in `index.html`.
- **Social links**: footer icons currently point to `#`. Add real Instagram / BoardGameGeek / Discord URLs.
- **Logo/crest**: the circular emblem is a placeholder built in SVG (a stylized lizard curled in a badge). Swap the inline `<svg class="brand-crest">` / `<svg class="hero-crest">` markup for real artwork whenever the client has a finished logo.

## Newsletter signup

The `#newsletter` form on the home page posts to `/api/subscribe`, which runs `worker/index.js` (every other path is plain static files). The Worker adds the address to a MailerLite group; a MailerLite automation triggered by joining that group sends the welcome email. Settings:

- `MAILERLITE_API_KEY`: a **secret**, set in the Cloudflare dashboard (Workers > bignlizard > Settings > Variables and Secrets). Never commit it.
- `MAILERLITE_GROUP_ID`: in `wrangler.toml` under `[vars]`.

Until both are set, the form answers "The newsletter isn't open quite yet." The form needs the Worker, so the `python3 -m http.server` preview below can show it but not submit it. Don't run `npx wrangler dev` from this folder either: wrangler writes its `.wrangler/` state inside the published directory, sees the change, and reloads forever. To run the Worker locally, copy `wrangler.toml` somewhere outside the repo, point its `main` and `[assets] directory` at this folder with absolute paths, and run `npx wrangler dev --var MAILERLITE_API_KEY:<key> --var MAILERLITE_GROUP_ID:<id>` from there.

## Preview locally

No install needed, but you do need to serve the folder rather than double-clicking `index.html` — `js/hero-fx.js` (the hero's WebGL banners/torch flames) is loaded as an ES module so it can `import` three.js, and browsers block ES module imports from `file://` URLs:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

## Deploy to GitHub Pages

1. Create a new GitHub repo and push this folder to it (`main` branch).
2. In the repo, go to **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to `Deploy from a branch`, branch `main`, folder `/ (root)`.
4. Save. GitHub will publish at `https://<username>.github.io/<repo>/`.
5. To use the custom domain (`bignlizard.com`), the `CNAME` file is already in place. Just add the DNS records GitHub's Pages docs specify (A records to GitHub's IPs, or a CNAME record if using a `www` subdomain), then enter the domain in **Settings → Pages → Custom domain**.

If you don't want the custom domain yet, delete the `CNAME` file and the site will work fine at the default `github.io` URL.
