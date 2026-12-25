# Secret Hitler lobby

Run `npm start` with Node 22 and visit http://127.0.0.1:4173. No packages, accounts, remote services or build step are needed. Stop with Ctrl+C. Run `npm test` to check the local room.

Each tab automatically joins the same temporary room. The first tab controls settings and simulated seats. Use the pencil to rename yourself. Start Game deals private roles to 5–10 players. Open your envelope, read the card and confirm. Test seats confirm automatically. The board opens after everyone confirms. Refresh the same tab to keep your seat during a deal. If someone leaves permanently, the host can end the deal. An inactive deal expires after 90 seconds. Elections, policy play and timers are not implemented yet.

Based on [Secret Hitler](https://www.secrethitler.com/) by Mike Boxleiter, Tommy Maranges and Mac Schubert. Adapted the supplied reference lettering, board motifs and illustrated symbols into SVG and a local lobby interface under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/).

## Artwork

The browser loads PNG and SVG artwork directly from `public/images`. The six folders are `branding`, `boards`, `roles`, `membership`, `policies` and `ballots`. Use letters, numbers, hyphens and underscores in filenames. Refresh the page after changing artwork. Restart the server after editing server code.

Select a board to enlarge it. The draw pile, discard pile and election marker show the opening setup. Ballots and policy faces appear under Ballots and policies in the lobby guide. Role and membership cards appear together during the private reveal and review.

## Discord Activity

See [Discord and Cloudflare setup](DISCORD-SETUP.md) for team configuration, deployment and playtests.
