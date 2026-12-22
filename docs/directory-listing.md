# Connector directory listing

Material for submitting Emojio to Anthropic's connector directory at
<https://claude.ai/directory/manage> ("Submit new", then "MCP connector"). Requirements are from
<https://claude.com/docs/connectors/building/submission> and the Software Directory Policy, read
on 2 December 2026. Check them again before submitting.

## Listing fields

| Field          | Value                                                                       |
| -------------- | --------------------------------------------------------------------------- |
| Name           | Emojio                                                                      |
| Server URL     | `https://emojio.yukihime.cc/mcp`                                            |
| Authentication | No sign in                                                                  |
| One-liner      | An emoji platform game that shows a game and Claude reacting to each other. |
| Website        | <https://emojio.yukihime.cc>                                                |
| Privacy policy | <https://emojio.yukihime.cc/privacy>                                        |
| Documentation  | <https://github.com/sn0wm1ku/Emojio>                                        |
| Support        | <sn0wm1ku@yukihime.cc>                                                      |
| Icon URL       | `https://emojio.yukihime.cc/logo.svg`                                       |

**Description**

Emojio is a small two-stage platform game drawn entirely with emoji, played inside the chat.
The game screen has no words of its own: Claude is its host. Claude welcomes the player and
explains the controls in the player's language, in a speech bubble inside the game. When the
player runs out of lives, the game tells Claude, and Claude answers with encouragement and a tip
for that stage. When both stages are cleared, Claude congratulates the player and closes the
game. Emojio is an open-source demonstration of two-way interaction between an MCP App and a
model. It needs no sign-in and stores nothing.

## Example prompts

1. "Let's play Emojio."
2. "Open Emojio on stage 2, and explain the controls in Japanese."
3. "I want to try Emojio again. Cheer me on if I lose."

## Screenshots

PNG, 1370 × 896, showing the app's response only. Each is paired with the prompt that leads to
it.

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

## Before submitting

- [ ] Play a full game in Claude with the deployed server and confirm the model still hosts
      well now that the guidance lives in tool results, not descriptions.
- [ ] Confirm `sn0wm1ku@yukihime.cc` receives mail.
- [ ] Add a rate limit (risk R8 in `risk-register.md`).
- [ ] Re-read the submission guide and policy for changes.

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
