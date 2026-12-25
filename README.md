# Secret Hitler

Run `npm start` with Node 22 and visit http://127.0.0.1:4173. No packages, accounts, remote services or build step are needed. Stop with Ctrl+C. Run `npm test` to check the local room.

Each tab automatically joins the same temporary room. The first tab controls settings and simulated seats. Use the pencil to rename yourself. Start Game deals private roles to 5–10 players. Open your envelope, read the card and confirm. Test seats confirm and play automatically. The board opens after everyone confirms. Refresh the same tab to keep your seat during a deal. If someone leaves permanently, the host can end the deal. An inactive deal expires after 90 seconds. After victory, the host can return everyone to the lobby and deal again.

## Playing a match

Choose a highlighted seat to nominate a Chancellor. Living players vote privately. The 1–3 minute discussion timer starts at nomination and is advisory. A majority elects the government. Three failed governments enact the top policy without powers and lift term limits.

The President discards one of three policies. The Chancellor enacts one of two. Both officials must stay silent during legislation. Follow the prompts for private investigations, policy peeks, special elections and executions. After five Fascist policies, an approved veto discards both policies and advances the tracker.

Liberals win with five policies or by executing Hitler. Fascists win with six policies or by electing Hitler Chancellor after at least three Fascist policies. Eliminated players can watch but must stay silent. Game history includes public votes and actions. Private hands and discarded cards stay hidden.

The shared match engine advances bot decisions on room sync. Bots use simple role-based choices and do not participate in conversation. If a human disconnects, their seat waits for reconnection. The host can end a stalled match.

Run `node --test match.test.mjs worker.test.cjs` for rules and simulated Worker coverage. The full `npm test` suite also launches temporary local HTTP servers.

Based on [Secret Hitler](https://www.secrethitler.com/) by Mike Boxleiter, Tommy Maranges and Mac Schubert. Adapted the supplied reference lettering, board motifs and illustrated symbols into SVG and a local lobby interface under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/).

## Artwork

The browser loads PNG and SVG artwork directly from `public/images`. The six folders are `branding`, `boards`, `roles`, `membership`, `policies` and `ballots`. Use letters, numbers, hyphens and underscores in filenames. Refresh the page after changing artwork. Restart the server after editing server code.

Select a board to enlarge it. The draw pile, discard pile and election marker show the opening setup. Ballots and policy faces appear under Ballots and policies in the lobby guide. Role and membership cards appear together during the private reveal and review.

## Discord Activity

See [Discord and Cloudflare setup](DISCORD-SETUP.md) for team configuration, deployment and playtests.
