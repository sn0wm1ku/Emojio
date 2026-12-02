// Facts the public pages share: where the source is, whom to contact, what to say to the
// model. No dependencies, so both the Worker and the browser page can import it.

export const REPOSITORY_URL = "https://github.com/sn0wm1ku/Emojio";
export const CONTACT_EMAIL = "sn0wm1ku@yukihime.cc";

// Prompts a person can paste into a chat with the connector switched on.
export const EXAMPLE_PROMPTS: readonly string[] = [
  "Let's play Emojio.",
  "Open Emojio on stage 2, and explain the controls in Japanese.",
  "I want to try Emojio again. Cheer me on if I lose.",
];
