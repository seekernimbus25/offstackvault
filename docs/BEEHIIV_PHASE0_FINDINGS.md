# Beehiiv Phase 0 — discovery gate (reader route)

**Status:** Gate complete. **Proceed with Beehiiv v1 as public-only reader support.** Paid/subscriber parity is **not confirmed** and must not be promised until validated with a real subscriber session.

Spike script: [`scripts/beehiiv-phase0-spike.mjs`](../scripts/beehiiv-phase0-spike.mjs)

---

## Paid subscriber spike — Growth Unhinged (2026-06-22)

**Publication:** `https://www.growthunhinged.com` (custom domain, Cloudflare)

### Step 5 answer: `publication_id` **was found** (not as `pub_…` in page source)

It lives inside the **`token` cookie JWT payload** (decode the middle segment):

```json
{
  "subscriber_id": "3f548731-3096-40b3-9d53-bada0921b899",
  "publication_id": "92855c78-bedb-495e-8250-a39d9e2b2c4f",
  "access_type": "write",
  "iss": "https://app.beehiiv.com"
}
```

Same ID appears in `POST /current_subscription` → `premium_tiers[].premium_offer.publication_id`.

Beehiiv reader tokens use a **UUID** `publication_id`, not the publisher API’s `pub_…` prefix.

### Session material (subscriber)

| Item | Value |
|------|--------|
| Cookie name | `token` on `www.growthunhinged.com` |
| Format | JWT (`eyJ…`) issued by `https://app.beehiiv.com` |
| Also send | `cf_clearance` (Cloudflare), `visit_token`, PerimeterX cookies for some fetches |
| Paste into app | Raw JWT **or** `token=<jwt>` |

### Paid content contract (confirmed — server `fetch`, no Playwright)

**Not** `app.beehiiv.com/api/v2/posts/{slug}` (returns 401 for reader JWT).

**Use same-origin:**

```
POST https://{publication-origin}/post_meta_information
Content-Type: application/json
Cookie: token={jwt}; cf_clearance=…; visit_token=…

{
  "slug": "{post-slug}",
  "draft": false,
  "jwt_token": "{same jwt as token cookie}"
}
```

Response (paid subscriber):

- `paywall_shown: false`
- `contains_subscriber_break: true`
- `post_tiptap_state` — TipTap JSON document (~90k chars for test post; 132 nodes)

Validated on slug `how-to-build-a-modern-abm-engine`: **4544 words** via Playwright DOM; **full TipTap JSON** via `post_meta_information` fetch.

### What does **not** work for paid body

| Method | Result |
|--------|--------|
| `GET /p/{slug}` HTML + cookies | `#content-blocks` ≈ **26 words** (teaser SSR) |
| `GET app.beehiiv.com/api/v2/posts/{slug}` + Bearer | **401** Please sign in |

### Session validation (paid-aware)

```
POST https://{origin}/current_subscription
Cookie: token={jwt}; …
```

Returns `tier: "premium"`, `status: "active"`, `subscriber_id`, `premium_tiers[]` — use to confirm **paid_confirmed**, not just token saved.

### Bulk list (Growth Unhinged) — confirmed reader API

**Not sitemap-only.** Remix loader endpoint (works with `token` cookie via server `fetch`):

```
GET https://{origin}/posts?page={page}&per_page=25&_data=routes%2F__loaders%2Fposts
Cookie: token={jwt}; cf_clearance=…; …
```

Response:

```json
{
  "posts": [
    {
      "id": "59758f00-6fa2-4992-ba72-608eb207398c",
      "slug": "what-ai-native-gtm-looks-like-at-public-company-scale",
      "web_title": "...",
      "web_subtitle": "...",
      "is_premium": false,
      "audience": "both",
      "override_scheduled_at": "2026-02-04T11:50:15.554Z"
    }
  ],
  "pagination": { "page": 1, "per_page": 25, "total": 219, "total_pages": 9 }
}
```

- Paginate `page=1..total_pages` → **219 posts** (matches sitemap + archive DOM).
- Includes **premium** posts in list (`is_premium: true`) with metadata; body still via `post_meta_information` per slug.
- Archive UI uses “Load More” which triggers these `/posts?page=N` requests (no separate POST).

HAR export note: user-provided `www.growthunhinged.com.har` contained only **5 image requests** (incomplete export). Archive contract confirmed via `scripts/beehiiv-archive-spike.mjs` instead.

---

### Implementation implications

1. Beehiiv adapter: `token` JWT + `post_meta_information` → TipTap → Markdown
2. TipTap-to-Markdown converter required (new code)
3. Browser capture: fallback when `post_meta_information` fails or CF blocks fetch
4. Connect UI: instruct user to copy **`token`** cookie from publication origin after login

Note: the paid test post is **not** in `/sitemap.xml` or `GET /posts?page=…` (219 items). Single-URL export works; bulk list may omit hidden/non-feed posts unless another endpoint exists.

### Canonical test URLs (Growth Unhinged)

| Type | URL |
|------|-----|
| Free | `https://www.growthunhinged.com/p/what-ai-native-gtm-looks-like-at-public-company-scale` |
| Paid | `https://www.growthunhinged.com/p/how-to-build-your-early-gtm-strategy` |

Validated `post_meta_information` (subscriber `token`): free ~1,856 words (`contains_subscriber_break: false`); paid ~1,656 words (`contains_subscriber_break: true`).

### Security

User cookie export contains live JWT — **rotate** (log out/in) after testing; never commit `beehiiv-cookies.txt`.

---

## Gate outcomes

| Capability | Verdict | Evidence |
|------------|---------|----------|
| **Public single-article export** | **GO** | `https://www.therundown.ai/p/...` returns HTTP 200 HTML with `#content-blocks` (~60k chars HTML) via server `fetch` with browser User-Agent. Playwright also works when CF blocks plain fetch. |
| **Public bulk list via sitemap** | **GO (fallback)** | Sitemap matches API total (219 posts) but lacks titles/dates. |
| **Subscriber bulk list** | **GO** | `GET /posts?page&per_page&_data=routes/__loaders/posts` with `token` cookie. |
| **Paid / subscriber content** | **GO** | `POST /post_meta_information` + `jwt_token` returns full `post_tiptap_state`. |
| **Hosted (Vercel) browser capture** | **NO-GO for CF-heavy domains** | Server `fetch` intermittently gets CF challenge; Playwright works locally only. Production cannot rely on capture without a local/self-hosted runner. |
| **Custom-domain auto-detect** | **NO-GO without manual picker** | `howtheygrow.co` sitemap contains `beehiiv` string but post HTML is **Substack** (`substack` markers, no `#content-blocks`). Hostname/sitemap probes are unreliable. |

---

## Confirmed contracts (public reader)

### Post URL shape

- `https://{custom-domain}/p/{slug}`
- `https://{name}.beehiiv.com/p/{slug}` (often CF-blocked on server fetch)

### Article body (public)

- Primary selector: `#content-blocks` (HTML inside element)
- Metadata: page `<title>`, JSON-LD `application/ld+json` where present
- **No confirmed reader JSON API** on initial page load for public posts (content appears SSR in HTML)

### Bulk list (public)

- `GET {origin}/sitemap.xml` → parse `<loc>` URLs matching `/p/{slug}`
- Returns slug + URL; title/date often **not** in sitemap (filename may be slug-only unless enriched)

### Server fetch vs Playwright

| Method | therundown.ai post | Notes |
|--------|-------------------|--------|
| `fetch` + Chrome UA | 200, `#content-blocks` present | Works in spike (CF intermittent) |
| `fetch` (earlier probe) | 403 CF challenge | Same URL, no UA / different timing |
| Playwright headless | Full article, ~9k words text | Reliable locally |

---

## Unconfirmed / do not implement without subscriber validation

1. **`GET https://app.beehiiv.com/api/v2/posts/{slug}?publication_id=pub_…`**
   - Referenced in third-party paywall research (2024), **not observed** in our public-post network trace.
   - Using it for paywall bypass requires product/legal review and live subscriber DevTools capture.
   - **Not part of v1.**

2. **Session cookie / JWT names for paid access**
   - Public visit cookies observed: `visit_token`, `language`, analytics cookies.
   - No subscriber JWT on logged-out public reads.
   - Subscriber material must be captured from a **logged-in** browser per publication.

3. **Session validation**
   - A 200 homepage response does **not** prove paid access.
   - UI must distinguish `token_saved` vs `paid_access_confirmed` (only after exporting a known paid post or explicit probe).

---

## Review findings — responses

### 1. Phase 0 as hard gate

**Accepted.** This document is the gate artifact. v1 scope = public-only GO; paid = stop until subscriber spike.

### 2. Speculative reader API

**Accepted.** v1 uses HTML `#content-blocks` + sitemap only. No `app.beehiiv.com` reader API in v1.

### 3. Custom-domain probe SSRF risk

**Accepted for implementation.** Before probing arbitrary hosts:

- Rename to `assertSafeTargetUrl` and add: max redirects (3), fetch timeout (10s), max response bytes (2MB), reject `Content-Type` that isn’t HTML/XML for probes.
- **Do not** probe custom domains for platform detection in v1 — require `*.beehiiv.com` auto-detect OR **manual platform picker** for custom domains.

### 4. Adapter too Substack-shaped

**Accepted.** Neutral bulk identity:

```ts
{ postId, canonicalUrl, slug?, title?, post_date? }
```

Routes/UI: `selectedPostIds` or `canonicalUrl`, not `selectedSlugs` only.

### 5. UI/session model understated

**Accepted.** Store `{ platform, token, accessLevel: 'unknown' | 'public_ok' | 'paid_confirmed' }` in sessionStorage. Send `platform` on every API call. Separate connect flows per platform.

### 6. Sitemap not sufficient alone

**Accepted.** Sitemap is **best-effort** for Beehiiv bulk:

- May omit paywalled-only posts
- Discoverability can be disabled (beehiiv Help: “Discoverable on the web” toggle)
- No titles/dates in sitemap
- UI must warn: “Bulk list may be incomplete; sitemap only includes indexable public posts.”
- Fallback: archive scrape via Playwright (local only) in a later phase.

### 7. ZIP/folder routes need provider-aware metadata

**Accepted.** `convert-all` and folder export must use neutral manifest names (`downloader-export-manifest.json`) and `platform` field in report. Keep reading old manifest filename for resume.

### 8. Frontmatter aliases vs folder resume

**Accepted.** Resume uses **filename patterns** (`{date}-{slug}.md`), not frontmatter. Beehiiv filenames must stay stable on `slug` or `postId`.

### 9. Browser capture vs hosted deploy

**Accepted.** Document clearly:

- Beehiiv on CF domains: **local dev** may need Playwright; **hosted** = public HTML fetch only, with honest failure message.
- Do not claim capture parity on Vercel.

### 10. Session validation false positives

**Accepted.** Beehiiv connect returns `{ connected: true, access: 'token_saved' }` not “paid confirmed”. Optional `access: 'paid_confirmed'` only after user tests a paid post.

### 11. Test edge cases

**Accepted for implementation phase.** Fixtures needed: CF HTML, empty sitemap, Substack-on-custom-domain (howtheygrow), missing `#content-blocks`, redirect chain, `sid` backward compat.

---

## Recommended v1 scope (post-gate)

**Ship:**

- Platform picker: Substack | Beehiiv (auto for `*.substack.com` / `*.beehiiv.com`)
- Beehiiv single article: `fetch` HTML → `#content-blocks` → Markdown/DOCX/PDF
- Beehiiv bulk: sitemap → select → export (slug-based filenames)
- Rebrand copy: “Substack and Beehiiv Downloader”
- SSRF-hardened URL validation
- Neutral post identity in bulk APIs

**Defer:**

- Paid Beehiiv posts / reader API
- Beehiiv browser capture (unless self-hosted)
- Custom-domain auto-detection probe
- Archive “Load More” scrape

**Stop / needs user input:**

- Paid subscriber parity — requires subscriber DevTools session capture on a Beehiiv publication you pay for

---

## Next step before coding Beehiiv adapter

User confirms v1 = **public-only Beehiiv** is acceptable, or provides a Beehiiv subscriber session to run a **paid spike** (30 min) before expanding scope.
