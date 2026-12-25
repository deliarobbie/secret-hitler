# Discord Activity setup

Use a new Discord application owned by your existing team. This project runs separately from Espionage. The included configuration uses a Cloudflare Worker with static assets and a SQLite-backed Durable Object per Discord Activity instance. There is no separate Pages site, database, tunnel or running bot process to maintain.

## 1. Create the Discord application

1. In the [Discord Developer Portal](https://discord.com/developers/applications), choose **New Application**. Choose your existing team as owner. Use a distinct name and icon for the playtest.
2. Under **General Information**, copy the Application ID. In [wrangler.jsonc](wrangler.jsonc), replace only `REPLACE_WITH_APPLICATION_ID` with the digits, keeping the quotes. The ID is public. Leave the Worker name as `secret-hitler-activity` unless that name is already used in your account.
3. In **Installation**, enable **User Install** and **Guild Install**. Use the Discord-provided install link and the `applications.commands` scope for the install contexts. Save. The in-game sign-in requests only `identify`.
4. Under **OAuth2 → Redirects**, add `https://127.0.0.1` and save. Discord's SDK handles the redirect inside the Activity.
5. Locate the **Client Secret** on the OAuth2 page and the **Token** on the Bot page of this same application. If Discord requires it, use Reset Token on the new app. Keep them private. Do not put either in chat, source code, the public folder, or wrangler.jsonc. The Worker uses the bot token to verify membership in the instance. No privileged intents or bot gateway process are needed.
6. For testing with fewer than five teammates, optionally set `TEST_PLAYERS` to the string `"true"` in wrangler.jsonc before deploying. This lets the host add simulated seats. Set it back to `"false"` and redeploy for real matches.

See [Discord's setup guide](https://docs.discord.com/developers/activities/building-an-activity) and [instance verification](https://docs.discord.com/developers/activities/development-guides/multiplayer-experience).

## 2. Deploy to Cloudflare

Sign in to [Cloudflare](https://dash.cloudflare.com/) or create an account. Choose the intended account under **Workers & Pages**. If prompted, register a workers.dev subdomain. Discord team membership and Cloudflare permissions are separate. Use an account that can deploy Workers and Durable Objects. You can start with the Workers Free plan. Check usage during tests, since each active client polls every two seconds.

Run in PowerShell from the project folder using Node 22 or newer. Dependencies are already installed on this machine. On a fresh checkout run `npm.cmd ci` first.

```powershell
npm.cmd test
npm.cmd run check
npx.cmd wrangler login
npx.cmd wrangler whoami
```

Confirm the account before deploying. If you have several accounts, select the intended one by setting `$env:CLOUDFLARE_ACCOUNT_ID = "YOUR_ACCOUNT_ID"` in this terminal. The next command publishes the Worker and creates its room binding. The Activity cannot sign in until both secrets are set.

```powershell
npm.cmd run deploy
npx.cmd wrangler secret put DISCORD_CLIENT_SECRET
npx.cmd wrangler secret put DISCORD_BOT_TOKEN
```

Enter the matching value at each hidden prompt. Copy the HTTPS workers.dev URL printed by the deployment. Check `https://YOUR-WORKER-HOST/api/config` in a browser. Look for `"ready":true`, the correct client_id and your testPlayers setting. Ready checks that the ID has the correct format and both secrets exist. Discord verifies their values on launch. Opening the site directly should show a Discord launch prompt.

See [Worker assets](https://developers.cloudflare.com/workers/static-assets/get-started/), [Durable Objects](https://developers.cloudflare.com/durable-objects/get-started/) and [Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/).

## 3. Point Discord to the deployed Worker

1. In your new Discord app, open **Activities → URL Mappings**. Add prefix `/` with the target hostname from deployment, for example `secret-hitler-activity.your-subdomain.workers.dev`. Omit https://, paths and trailing slash. Save. The one mapping covers the frontend, images and API.
2. In **Activities → Settings**, enable Activities and save. Keep the default **Launch** entry point. Enable the platforms you plan to test where offered.
3. Use the Installation page's install link to add the app to your test server with an account that can manage it. Have testers accept their Discord developer team invitations. Keep distribution off for this private test.
4. In Discord desktop, join a voice channel in your test server, open the App Launcher and search for the app. Launch it and authorize identity access. Have other team members join that same running Activity. Each separate instance has a separate lobby.
5. Check your Discord display name, chat and host controls. With five seats, start a deal, confirm each human player's private cards, then verify both boards. Rejoining from the same account replaces the old session. A session expires after four hours. An abandoned room is cleared after about two minutes of inactivity.

## Troubleshooting

- **App missing** — Verify team ownership, accepted invitations, installation, Activities enabled and the default Launch command. Restart Discord after saving.
- **Blank or blocked frame** — Check the root mapping and /api/config. The workers.dev host needs to be accessible through Discord's proxy without a Cloudflare Access login or browser challenge.
- **Authorization fails** — Verify the redirect and that both credentials and the Application ID come from the same new app. Re-enter a secret with its matching secret put command if needed.
- **Cannot verify participation** — Join the running instance again. Check the bot token and ensure you are using the Activity launcher.
- **Local development** — `npm.cmd start` opens the separate local mode at http://127.0.0.1:4173. `npm.cmd run dev` runs the Worker locally for configuration checks. After edits, run `npm.cmd run deploy` to publish changes. Normal redeploys keep secrets.
- **Gameplay** — Play through nomination, private ballots, legislation, powers and victory. Verify that only the acting seat sees private decisions. Reconnect during a hand and use Return to lobby after victory. Test seats play automatically when enabled. Keep the existing attribution and review the [game license](https://www.secrethitler.com/) before considering wider distribution.

## Public policy links

The build includes two standalone pages that work without launching Discord. After deploying, replace YOUR-WORKER-HOST with the deployed hostname in these General Information fields in the Discord Developer Portal.

- Terms of Service URL — `https://YOUR-WORKER-HOST/tos`
- Privacy Policy URL — `https://YOUR-WORKER-HOST/privacy`

Check both in a private browser window. Confirm the contact instructions on both pages reach the developer team, including for players outside the test server. Review the policy language, hosting settings and rights to distribute the adaptation before applying for public listing.
