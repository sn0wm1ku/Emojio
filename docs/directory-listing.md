# Connector directory listing

Material for submitting Emojio to Anthropic's connector directory at
<https://claude.ai/directory/manage> ("Submit new", then "MCP connector"). Requirements are from
the pages listed under [Sources](#sources), read on 2 December 2026. Check them again before
submitting.

## How review and verification work

- Anyone on a paid Claude plan (Pro, Max, Ultra, Team or Enterprise) can submit. On a personal
  plan the listing belongs to that account.
- A submission is scanned automatically and listed with the **Community** label.
- The **Verified** label has no application form. Anthropic may escalate a listing to a Verified
  review, in which a reviewer runs a functional test of every tool. The same criteria apply to
  both labels.
- Separately, an organisation can ask for Verified status: on the portal's Submissions page,
  "Help and appeals", then "Request verified". It needs a paid plan and a proven domain, and a
  person at Anthropic decides. The docs do not say how a domain is proven; the portal does.
- Questions and escalations: <mcp-review@anthropic.com>. MCP Apps feedback:
  <mcp-apps@anthropic.com>.

## Listing fields

| Field          | Limit       | Value                                                                       |
| -------------- | ----------- | --------------------------------------------------------------------------- |
| Name           | 100 chars   | Emojio                                                                      |
| URL slug       | permanent   | `emojio`                                                                    |
| Server URL     | HTTPS       | `https://emojio.yukihime.cc/mcp`                                            |
| Authentication |             | No authentication (authless server)                                         |
| One-liner      | 200 chars   | An emoji platform game that shows a game and Claude reacting to each other. |
| Categories     | one to five | Games or entertainment, and developer demos, whichever the portal offers    |
| Documentation  |             | <https://github.com/sn0wm1ku/Emojio>                                        |
| Privacy policy |             | <https://emojio.yukihime.cc/privacy>                                        |
| Support        |             | <sn0wm1ku@yukihime.cc>                                                      |
| Icon URL       | optional    | `https://emojio.yukihime.cc/logo.svg`                                       |

**Description** (2,000 characters at most; this is about 650)

Emojio is a small two-stage platform game drawn entirely with emoji, played inside the chat.
The game screen has no words of its own: Claude is its host. Claude welcomes the player and
explains the controls in the player's language, in a speech bubble inside the game. When the
player runs out of lives, the game tells Claude, and Claude answers with encouragement and a tip
for that stage. When both stages are cleared, Claude congratulates the player and closes the
game. Emojio is an open-source demonstration of two-way interaction between an MCP App and a
model. It needs no sign-in and stores nothing.

## The other portal steps

| Step          | Question                              | Answer                                                                                                                         |
| ------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Use cases     | Primary use cases                     | Play a short game in the chat with Claude as its host; see a working example of an MCP App and a model reacting to each other. |
| Use cases     | What users need before connecting     | Nothing: no account, no sign-in, no set-up.                                                                                    |
| Use cases     | Reads, writes, or both                | Both. It writes only its own temporary game state (the bubble text and the game's outcome), and nothing of the user's.         |
| Company       | Company name and website              | sn0wm1ku (an individual), <https://emojio.yukihime.cc>                                                                         |
| Company       | Primary contact for review updates    | <sn0wm1ku@yukihime.cc>                                                                                                         |
| Data handling | Own, proxied or third-party API       | Own. The server calls no other API and makes no outbound requests.                                                             |
| Data handling | Personal health data                  | No.                                                                                                                            |
| Data handling | Sponsored content                     | No.                                                                                                                            |
| Compliance    | Directory guidelines                  | Yes.                                                                                                                           |
| Compliance    | First-party API usage                 | Yes: the server and the domain are the author's own.                                                                           |
| Compliance    | Financial transactions                | None.                                                                                                                          |
| Compliance    | AI media generation                   | None: the game draws emoji on a canvas and plays no sound.                                                                     |
| Compliance    | Prompt injection                      | Tool descriptions carry no instructions to the model (a test enforces it).                                                     |
| Compliance    | Conversation data collection          | None: the server receives only its tools' arguments.                                                                           |
| Compliance    | Public documentation                  | The repository's README.                                                                                                       |
| Test & launch | Every tool run in Inspector or Claude | Yes: see [Checks run](#checks-run).                                                                                            |
| Test & launch | Test account                          | None needed: the server has no sign-in and no stored data.                                                                     |

## Notes for a reviewer testing each tool

There is no sign-in, so every tool can be called at once. Three of them need a game id.

1. `play-emojio` with `{}` or `{"stage": 2}`. The result's first line is `GAME ID: <uuid>`.
2. `await-emojio-event` with `{"game": "<uuid>", "say": "Hello"}`. This call **waits up to 50
   seconds** for the game to end, then returns `NO EVENT YET`. That is its normal answer when
   nobody is playing, and it is a successful result, not a timeout.
3. `end-emojio` with `{"game": "<uuid>"}`. With no game window open it answers `NOT CONFIRMED`,
   also a successful result.
4. `report-emojio-event` and `next-emojio-speech` are called by the game view (they are marked
   `visibility: ["app"]`). They accept a direct call:
   `{"game": "<uuid>", "event": {"kind": "game_over", "stage": 1, "total": 0, "lives": 0}}` and
   `{"game": "<uuid>", "seen": ""}`. The second waits up to 30 seconds.

A value that is not a UUID in `game` is rejected with a schema error naming the field.

## Example prompts

1. "Let's play Emojio."
2. "Open Emojio on stage 2, and explain the controls in Japanese."
3. "I want to try Emojio again. Cheer me on if I lose."

## Screenshots

The rules: three to five PNG images, at least 1000 px wide, cropped to the app's response with
no prompt in the image, each paired with its prompt. No video or GIF. These four are PNG,
1370 × 896.

| Image                         | Prompt                                               |
| ----------------------------- | ---------------------------------------------------- |
| `images/01-welcome.png`       | "Let's play Emojio."                                 |
| `images/02-sunny-meadow.png`  | "Let's play Emojio." (during stage 1)                |
| `images/03-lava-cave.png`     | "Open Emojio on stage 2."                            |
| `images/04-game-over-tip.png` | "I want to try Emojio again. Cheer me on if I lose." |

**How these were made.** They are captures of the real game page in Chrome, not of Claude. The
game states were set up with the game's own code, and the speech-bubble text was typed in as a
sample of what the model writes. For a submission, captures taken inside Claude during a real
play-through are the safer choice; retake them there if the reviewer asks for the app as it
appears in the host.

## How Emojio meets the criteria

| Criterion                                                     | Where it is met                                                                    |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Remote, HTTPS, Streamable HTTP                                | The Cloudflare Worker at `/mcp`.                                                   |
| Tool names of 64 characters or fewer                          | The longest is 19.                                                                 |
| Every tool has a title and its annotations                    | `app.ts`; enforced by a test in `server.test.ts`.                                  |
| Descriptions say what the tool does and carry no instruction  | `app.ts`; the same test. The coaching is in tool results.                          |
| Valid calls succeed; errors are specific                      | Strict zod schemas; the end-to-end test in `http.test.ts`.                         |
| No conversation data beyond the tools' arguments              | The privacy policy, section "What passes through while you play".                  |
| Privacy policy: collection, use, sharing, retention, contact  | `site.ts`, served at `/privacy` and linked from the home page.                     |
| Support channel and documentation                             | The contact address and the README.                                                |
| A way to report security vulnerabilities                      | `SECURITY.md`.                                                                     |
| At least three example prompts                                | Above.                                                                             |
| The view loads nothing from other origins                     | One self-contained HTML file; it declares no `_meta.ui.csp` because it needs none. |
| Light and dark themes, from the host's style tokens           | `mcp-app.html` and `adopt` in `view/main.ts`; a test in `page.test.ts`.            |
| Tap targets of 44 pt or more                                  | The buttons are at least 3 rem (48 px) tall.                                       |
| A view's call to its server answers within 45 seconds         | The view's long-poll is 30 seconds.                                                |
| No payments, AI-generated media, advertising or adult content | None of these exist in the project.                                                |

Known shortfalls a reviewer may raise:

- **Screen readers.** The guidelines ask for an app "usable by everyone". The game's state is
  announced as text, but the action is not playable without sight (risk R5, README deviation 4).
- **A scrolling bubble.** A long speech bubble scrolls inside the game (`.game__bubble`, 11 rem
  at most). The guidelines discourage nested scrolling in an inline view.

## Checks run

On 2 December 2026, against `https://emojio.yukihime.cc/mcp`:

- `npx @modelcontextprotocol/inspector --cli https://emojio.yukihime.cc/mcp --transport http
--method tools/list` listed the five tools, each with a title and annotations.
- `EMOJIO_HTTP_URL=https://emojio.yukihime.cc/mcp pnpm --filter emojio exec node --test
src/server/http.test.ts` passed: two clients met in one game's room and every tool answered.
- The home page and `/privacy` answered 200.

Run both commands again after each deployment.

## Before submitting

- [ ] Deploy the current code (`pnpm run deploy`), so the live view takes the host's theme.
- [ ] Play a full game in Claude with the deployed server, once in the light theme and once in
      the dark, and confirm the model still hosts well.
- [ ] Retake the screenshots inside Claude during that play-through.
- [ ] Set the Icon URL to `/logo.svg` on the deployed site (see [Review feedback](#review-feedback)).
- [ ] After deploying, reconnect the connector in the form's Source step. Its Content step
      reads the tools live and asked for `annotations.title` on each, which the code now sends.
- [ ] Confirm `sn0wm1ku@yukihime.cc` receives mail: review updates and security reports go there.
- [ ] Stop Cloudflare adding its script to the pages. The live `/privacy` page ends with a
      Cloudflare bot-detection script (`/cdn-cgi/challenge-platform/scripts/jsd/main.js`) that
      the zone adds. The page's content security policy blocks it, but the policy page is meant
      to carry no script, and bot rules on the zone can turn away calls from Anthropic's servers
      (they arrive from `160.79.104.0/21`). Switch off Bot Fight Mode or JavaScript Detections
      for `emojio.yukihime.cc`.
- [ ] Decide on a rate limit (risk R8). Do not key it on the caller's IP address: every Claude
      user's calls arrive from the same small range above, so one busy player would lock out
      the rest.
- [ ] Re-read the sources below for changes.

After publication, tell Anthropic of material changes to the tools, their descriptions, the data
practices or the server address (Software Directory Policy, 3H). The URL slug cannot change.

## Review feedback

**17 December 2026, automatic, changes requested.** Two reasons:

1. The game page could not be read, or has payment code or card fields. The page was 252 KB,
   far under the 2 MB limit, and has no payment code, so two causes are likely: it was minified
   to one 144 KB line, and the bundled Zod library carries the words "credit card number" in its
   error messages. The page is now built unminified and without those words, and a test keeps it
   so. The review does not say which cause it was. One part stays shortened: the MCP Apps SDK
   (about 34 KB) is published only in minified form.
2. No logo. The icon was an emoji in a `data:` address. It is now a file, `/logo.svg`. Set the
   Icon URL field above; the favicon route reads the main domain (`yukihime.cc`), which is a
   different site.

After deploying: read the tools again in the portal, set the Icon URL, and resubmit. Editing the
listing gives up the one appeal against that decision.

## Sources

- <https://claude.com/docs/connectors/building/submission>
- <https://claude.com/docs/connectors/building/review-criteria>
- <https://claude.com/docs/connectors/building/testing>
- <https://claude.com/docs/connectors/building/authentication>
- <https://claude.com/docs/connectors/building/mcp-apps/design-guidelines>
- <https://claude.com/docs/connectors/building/mcp-apps/app-tools>
- <https://claude.com/docs/connectors/verification>
- <https://claude.com/docs/directory/publish>
- <https://claude.com/docs/directory/submission-status>
- <https://support.claude.com/en/articles/13145358-anthropic-software-directory-policy>
- <https://support.claude.com/en/articles/13145338-anthropic-software-directory-terms>
