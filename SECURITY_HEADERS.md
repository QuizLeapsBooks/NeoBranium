# HTTP Security Headers

## Rollout status

Firebase Hosting keeps the tightened policy in `Content-Security-Policy-Report-Only`. It is not an enforced production policy. The existing policy had no `report-uri` or `report-to` collector, so there are no persistent CSP reports to inspect. A production browser session did emit Report-Only console violations for the Google Ad Traffic Quality frame at `https://ep2.adtrafficquality.google`; the candidate now includes that exact origin. The same session observed its related script, frame, XHR, and image requests, plus Google Analytics and ads endpoints, which are also represented with exact origins.

The page inventory contains many inline script blocks. Because the candidate deliberately omits `unsafe-inline` and `unsafe-eval`, those blocks and any inline styles/event handlers may produce Report-Only console violations. This does not block them while the policy remains Report-Only. Before enforcement, test a staging deployment and migrate required inline code to external files or narrowly scoped hashes. Static Hosting cannot supply per-response nonces. Do not switch the header to enforced CSP until staging browser checks show no required violations and all major features pass.

The Render Express service applies Helmet's enforcing CSP to API/redirect responses; it is separate from the Firebase-hosted document policy. Its CSP no longer permits inline scripts/styles or arbitrary `ws:`/`wss:` connections. Firebase's existing HSTS, `X-Content-Type-Options`, `X-Frame-Options`, and `Referrer-Policy` remain configured. COEP, COOP, and CORP were not added because the app uses cross-origin Firebase, Google Ads/Auth, and CDN resources and no isolation requirement was established.

## Firebase CSP origin rationale

The following external origins are exact hosts (no wildcard hosts or generic WebSocket schemes). The allowlist combines repository evidence with the production homepage's observed resource requests; some dynamic Firebase and advertising flows still need staging validation.

| Directive | Allowed origin | Reason |
|---|---|---|
| `script-src` | `https://www.gstatic.com` | Firebase client SDK modules and Google-hosted SDK resources. |
| `script-src`, `style-src`, `font-src` | `https://cdn.jsdelivr.net` | Versioned KaTeX, Bootstrap, Typed.js, D3 and other shipped CDN dependencies, including their styles/fonts. |
| `script-src`, `style-src`, `font-src` | `https://cdnjs.cloudflare.com` | html2pdf.js and Font Awesome assets. |
| `script-src` | `https://cdn.tailwindcss.com` | Existing pages load Tailwind's browser CDN script. |
| `script-src` | `https://esm.run` | Import-map modules used by the bot and doubt pages. |
| `script-src`, `frame-src` | `https://ep2.adtrafficquality.google` | Google Ads traffic-quality script and iframe observed in production. |
| `script-src`, `connect-src`, `img-src`, `frame-src` | `https://pagead2.googlesyndication.com` | Google AdSense scripts, requests, images, and ad frames. |
| `script-src`, `connect-src`, `img-src`, `frame-src` | `https://googleads.g.doubleclick.net` | Google Ads scripts, requests, images, and ad frames. |
| `script-src` | `https://www.googletagmanager.com` | The site's Google Tag Manager script. |
| `script-src` | `https://apis.google.com` | Google API / sign-in client resources. |
| `style-src` | `https://fonts.googleapis.com` | Google Fonts stylesheets. |
| `font-src` | `https://fonts.gstatic.com` | Font files referenced by Google Fonts stylesheets. |
| `img-src` | `https://firebasestorage.googleapis.com` | Firebase Storage images and uploaded content. |
| `img-src` | `https://res.cloudinary.com` | Cloudinary-hosted user/media content. |
| `img-src` | `https://lh3.googleusercontent.com` | Google-hosted profile images. |
| `img-src` | `https://ep1.adtrafficquality.google` | Google Ads traffic-quality image requests observed in production. |
| `img-src` | `https://www.google.co.in` | Google Ads audience image request observed in production. |
| `img-src` | `https://tpc.googlesyndication.com` | Google advertising image/content resources. |
| `img-src` | `https://images.unsplash.com` | Homepage imagery observed in production. |
| `connect-src` | `https://neobranium.onrender.com`, `wss://neobranium.onrender.com` | Frontend API and live-AI WebSocket proxy. |
| `connect-src` | `https://identitytoolkit.googleapis.com`, `https://securetoken.googleapis.com` | Firebase Authentication and token refresh. |
| `connect-src` | `https://firestore.googleapis.com`, `https://firebasestorage.googleapis.com` | Firestore and Firebase Storage operations. |
| `connect-src` | `https://neobranium-default-rtdb.firebaseio.com`, `wss://neobranium-default-rtdb.firebaseio.com` | Firebase Realtime Database HTTP and WebSocket traffic. |
| `connect-src` | `https://generativelanguage.googleapis.com`, `wss://generativelanguage.googleapis.com` | Gemini API and the code-supported optional Gemini Live direct WebSocket path. |
| `connect-src` | `https://analytics.google.com`, `https://www.google-analytics.com`, `https://stats.g.doubleclick.net` | Analytics collection; the first and last were observed in production, and the existing tag integration uses Google Analytics. |
| `connect-src` | `https://ep1.adtrafficquality.google` | Google Ads traffic-quality XHR observed in production. |
| `media-src` | `https://res.cloudinary.com` | Cloudinary-hosted audio/media. |
| `frame-src` | `https://neobranium.firebaseapp.com`, `https://accounts.google.com` | Firebase/Google sign-in helper frames. |
| `frame-src` | `https://www.google.com` | Google reCAPTCHA frame observed in production. |

The Firebase-hosted page is already covered by `'self'` in `frame-src` and `frame-ancestors`; a duplicate `https://neobranium.web.app` entry is unnecessary. Generic `ws:` and `wss:` were removed. `https://api.groq.com` was removed from the Hosting policy because the inspected Groq calls are server-side, not browser requests. `https://www.youtube.com` was removed because the repository evidence was a user-entered video URL, not a loaded iframe. `https://via.placeholder.com` was removed because no shipped-page use was established.

## SRI status

SHA-384 hashes were calculated from the exact pinned CDN response bytes and paired with `crossorigin="anonymous"` for cross-origin SRI. SRI now covers pinned Bootstrap 5.3.0 scripts/stylesheets, KaTeX 0.16.9 scripts/stylesheets, Typed.js 2.0.12, html2pdf.js 0.10.1, and the dynamically inserted D3 7.9.0 script. The Font Awesome stylesheet on the sign-in page already had SRI and remains unchanged.

SRI is not applied to vendor-managed Google Tag Manager/AdSense code, versionless CDN aliases such as `marked/marked.min.js`, or Firebase JavaScript module imports: those are dynamically managed, not version-pinned, or are module imports without a corresponding static script tag. Pin versionless CDN dependencies before adding integrity metadata. Inline/self-hosted code does not need external-resource SRI.

## Staging and deployment checklist

1. Deploy this branch to a staging Firebase Hosting site and a staging backend; do not enable enforcing CSP on production from this configuration.
2. Open browser developer tools and inspect CSP Report-Only console violations while exercising home/dashboard, Google sign-in, Firebase database/storage, NeoLens upload and AI, NeoExam generation/checking, quizzes, NeoLearn, external media/fonts, and Gemini Live/WebSocket flows on desktop and mobile.
3. Confirm every required origin is justified and exact. Resolve required inline script/style violations by externalizing code or applying narrowly scoped hashes; do not add `unsafe-inline`, `unsafe-eval`, or scheme-wide WebSocket sources as a workaround.
4. Configure a trusted CSP report collector before relying on persistent reports. No collector is configured by this change.
5. Only after staging compatibility passes, separately approve and deploy an enforcing CSP. This change does not deploy or enforce the Firebase policy.

