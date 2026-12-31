# My Life, on the iPhone

The phone app for My Life: Expo (React Native) in TypeScript with `expo-router`. It talks to the same Supabase project as your website, under the same row-level security, and keeps the session in the iPhone keychain. Every /life section has a native screen: Today, The One Thing, Travel, Food, and the rest under More.

iPhone first. The code builds for Android too, but it has only been tested on iPhone.

## What you need

- Your My Life website deployed and working (the main README).
- An Apple Developer account ($99 a year) to put the app on your own phone through TestFlight.
- A free Expo account (https://expo.dev).

## One-time setup

1. **Your details in `app.config.ts`.** Set `BUNDLE_ID` to something unique to you (e.g. `com.yourname.mylife`) and `EXPO_OWNER` to your Expo account name. In `mobile/`, run `npm ci`, then `npx eas-cli@latest init`, and paste the project id it prints into `EAS_PROJECT_ID`.
2. **Your project in `eas.json`.** Under `build.base.env`, set `EXPO_PUBLIC_SITE_URL` to your website (e.g. `https://life.yourname.com`), and set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to the same values as your website's `.env.local`. The publishable key is safe in an app: row-level security guards every row. Never put the secret key here.
3. **App Store Connect.** Create an app record with your bundle id. Put its Apple ID in `submit.production.ios.ascAppId` and your team id in `appleTeamId`.
4. **Apple signing.** Run `npx eas-cli@latest credentials --platform ios` once and let EAS create the certificate and profile.
5. **GitHub secret.** At expo.dev, create a robot access token with the Developer role. Add it to your repository as the Actions secret `EXPO_TOKEN`.

## Builds and updates

Both run from GitHub > Actions:

- **"iPhone app: build"**: platform `ios`, profile `production`, tick **submit**. EAS builds it in the cloud and sends it to TestFlight. Install it from the TestFlight app.
- **"iPhone app: update"**: sends a JavaScript-only change to installed builds of the same version, with no new build or review.

An update reaches only builds with the same `version` in `app.config.ts`. If you add or upgrade a native package, raise `version` and run a build, not an update. Otherwise an update can crash the installed app on launch.

## Notifications

The app asks once to send notifications. They are used only for the Investments warning (`docs/investments.md`). EAS adds the push capability and key when you run a build; if it asks, say yes. In App Store Connect terms this is the Push Notifications capability on your bundle id.

## How it shares code with the website

`src/lib/life/shared/` (at the repo root) holds pure modules the website and the app both use. The app imports them as `@shared/*`. Keep them free of `server-only`, Next and Node imports; `npm run typecheck` here fails if one creeps in.

`vercel.json`'s `ignoreCommand` skips the website build when a change touches only `mobile/` or the mobile workflows.
