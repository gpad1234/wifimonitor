# Deploying the SignalBench mobile web app

The mobile version is an installable web app (PWA) hosted on GitHub Pages.

- **Live app:** https://gpad1234.github.io/wifimonitor/
- **Branch:** `mobile`
- **Data:** simulated only. Browsers cannot scan Wi-Fi; real scanning needs the desktop (Electron) app or a native mobile app.
- **Access:** public. Anyone with the link can open it.

## Deploy a change

Every push to `mobile` builds and publishes the app.

```sh
git switch mobile
git merge main          # if main has changes you want
npm run build           # check the build before pushing
git push origin mobile
```

Watch the run named **Deploy web app to GitHub Pages** in the [Actions tab](https://github.com/gpad1234/wifimonitor/actions). GitHub can serve the previous version for about 10 minutes afterwards.

To try the production build on your computer first:

```sh
npm run build
npm run preview
```

## Install on a phone

- **iPhone:** open the link in Safari, tap Share, then **Add to Home Screen**.
- **Android:** open the link in Chrome, open the menu, then **Install app** or **Add to Home screen**.

## One-time setup

Needed again only if you recreate the repository or set up a new computer.

1. **Pages source:** [Settings → Pages](https://github.com/gpad1234/wifimonitor/settings/pages) → Source → **GitHub Actions**.
2. **Allowed branch:** [Settings → Environments](https://github.com/gpad1234/wifimonitor/settings/environments) → `github-pages` → allow `mobile`.
3. **Git sign-in:** GitHub does not accept account passwords for pushes. Use a [personal access token](https://github.com/settings/tokens) that can write to the repository. Changing workflow files also needs the `workflow` scope (classic token) or **Workflows: read and write** (fine-grained token).

## How it works

| File | Purpose |
|---|---|
| `.github/workflows/pages.yml` | Builds the app and publishes `dist/` |
| `public/manifest.webmanifest` | App name, icons and install behaviour |
| `public/sw.js` | Offline support and notifications |
| `public/icons/` | Home screen icons |
| `vite.config.ts` | Adds the list of built files to `sw.js` |
| `src/main.tsx` | Registers the service worker in production builds |

`vite.config.ts` uses `base: './'`, so the app works under the `/wifimonitor/` path.

## Troubleshooting

| Problem | Cause and fix |
|---|---|
| Blank page; page source shows `/src/main.tsx` | Pages is publishing the unbuilt branch. Set the source to **GitHub Actions**, then re-run the latest deploy from the Actions tab. |
| `npm ci` fails with a peer dependency conflict | The project pins `esbuild` 0.25 and Vite 8 expects 0.27 or newer. The workflow uses `npm ci --legacy-peer-deps`; keep that flag until `esbuild` is upgraded. |
| Push rejected: `without workflow scope` | The token lacks workflow permission. See **Git sign-in** above. |
| Push fails: `Invalid username or token` | The saved sign-in is old. Remove it with the command below, then push again and enter a token. |
| Phone shows an old version | Wait about 10 minutes, then close and reopen the app while online. |

Remove a saved GitHub sign-in on macOS:

```sh
printf "protocol=https\nhost=github.com\n\n" | git credential-osxkeychain erase
```
