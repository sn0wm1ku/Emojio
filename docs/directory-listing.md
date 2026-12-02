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
