// The site's Worker. Almost everything on bignlizard.com is a static file
// served straight from the assets (wrangler.toml), and those requests never
// reach this code: only paths under /api/ run it (run_worker_first). Its one
// job is the newsletter signup form on the home page (#newsletter), which it
// passes on to MailerLite so the API key stays here on the server and no
// MailerLite script ever loads in a visitor's browser.
//
// Configuration (Cloudflare dashboard > Workers > bignlizard > Settings >
// Variables and Secrets, or wrangler.toml for the non-secret one):
//   MAILERLITE_API_KEY   secret  MailerLite > Integrations > API
//   MAILERLITE_GROUP_ID  var     the group new sign-ups join; the welcome
//                                email automation triggers on joining it
//   SIGNUP_LIMITER       binding per-visitor rate limit (wrangler.toml)

const MAILERLITE_SUBSCRIBERS = "https://connect.mailerlite.com/api/subscribers";

// Deliberately loose: the browser's type="email" check already ran, and
// MailerLite does the real validation (a 422 below). This just stops junk
// before it costs an API call.
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/subscribe") {
      return subscribe(request, env, url);
    }
    // Any other /api/ path: hand back to the assets, which serve the 404 page.
    return env.ASSETS.fetch(request);
  },
};

async function subscribe(request, env, url) {
  if (request.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405, headers: { Allow: "POST" } });
  }

  // Browsers always send Origin on a POST; only accept our own pages, so
  // other sites can't use this endpoint to sign people up.
  const origin = request.headers.get("Origin");
  if (origin && origin !== url.origin) {
    return reply(request, 403, false, "Sign up from bignlizard.com, please.");
  }

  if (env.SIGNUP_LIMITER) {
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const { success } = await env.SIGNUP_LIMITER.limit({ key: ip });
    if (!success) {
      return reply(request, 429, false, "Whoa, that's a lot of signing. Give it a minute and try again.");
    }
  }

  let form;
  try {
    form = await request.formData();
  } catch {
    return reply(request, 400, false, "That didn't come through right. Try again?");
  }

  // Honeypot: a field hidden from people (see index.html). Bots fill in every
  // field they find; pretend it worked so they don't learn to skip it.
  if (String(form.get("company") || "").trim() !== "") {
    return reply(request, 200, true, "You're on the list!");
  }

  const email = String(form.get("email") || "").trim();
  if (email.length > 254 || !EMAIL_SHAPE.test(email)) {
    return reply(request, 400, false, "That email address doesn't look quite right.");
  }

  if (!env.MAILERLITE_API_KEY || !env.MAILERLITE_GROUP_ID) {
    console.error("Newsletter signup is missing MAILERLITE_API_KEY or MAILERLITE_GROUP_ID");
    return reply(request, 503, false, "The newsletter isn't open quite yet. Check back soon!");
  }

  let res;
  try {
    res = await fetch(MAILERLITE_SUBSCRIBERS, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.MAILERLITE_API_KEY}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        email,
        groups: [env.MAILERLITE_GROUP_ID],
        // Someone who unsubscribed earlier and fills in the form again is
        // asking back in; without this MailerLite refuses them (422).
        resubscribe: true,
      }),
    });
  } catch (err) {
    console.error("MailerLite request failed:", err);
    return reply(request, 502, false, "Our raven got lost on the way. Try again in a bit.");
  }

  // 201: new subscriber. 200: already on the list (upserted, nothing lost).
  if (res.status === 200 || res.status === 201) {
    const body = await res.json().catch(() => ({}));
    // With double opt-in turned on in MailerLite, new subscribers start
    // unconfirmed until they click the link in MailerLite's confirmation email.
    if (body?.data?.status === "unconfirmed") {
      return reply(request, 200, true, "Almost there! Check your inbox to confirm.");
    }
    return reply(request, 200, true, "You're on the list! Keep an eye on your inbox.");
  }

  if (res.status === 422) {
    return reply(request, 400, false, "That email address doesn't look quite right.");
  }

  console.error("MailerLite error", res.status, await res.text().catch(() => ""));
  return reply(request, 502, false, "Our raven got lost on the way. Try again in a bit.");
}

// The page's script asks for JSON and shows the message under the field.
// Without JavaScript the form posts normally, so answer with a bare page
// carrying the same message and a way back. (Messages are fixed strings
// from this file, never visitor input, so they're safe to drop into HTML.)
function reply(request, status, ok, message) {
  const headers = { "Cache-Control": "no-store" };
  if ((request.headers.get("Accept") || "").includes("application/json")) {
    return Response.json({ ok, message }, { status, headers });
  }
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex">
<title>Newsletter | Big N Lizard</title>
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/css/fonts.css">
<link rel="stylesheet" href="/css/styles.css">
</head>
<body>
<main class="section about-section">
  <div class="container about-inner">
    <p class="eyebrow">The Tavern Ledger</p>
    <h1 class="section-title">${ok ? "Signed and sealed" : "Hmm, a smudge"}</h1>
    <p class="section-lede">${message}</p>
    <a class="btn btn-primary" href="/#newsletter">Back to the Tavern</a>
  </div>
</main>
</body>
</html>`;
  return new Response(html, { status, headers: { ...headers, "Content-Type": "text/html; charset=utf-8" } });
}
