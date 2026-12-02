// Small tests for the public pages: what a visitor and a directory reviewer must find there.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CONTACT_EMAIL,
  EXAMPLE_PROMPTS,
  homePage,
  PAGE_HEADERS,
  privacyPage,
  REPOSITORY_URL,
} from "./site.ts";

const HOME = homePage("https://emojio.example");
const PRIVACY = privacyPage();

test("the home page gives the connector address, the source and a support contact", () => {
  assert.match(HOME, /<code class="address">https:\/\/emojio\.example\/mcp<\/code>/);
  assert.ok(HOME.includes(`href="${REPOSITORY_URL}"`));
  assert.ok(HOME.includes(`href="mailto:${CONTACT_EMAIL}"`));
  assert.ok(HOME.includes('href="/privacy"'));
});

test("the home page offers at least three example prompts", () => {
  assert.ok(EXAMPLE_PROMPTS.length >= 3);
  EXAMPLE_PROMPTS.forEach((prompt) => assert.ok(HOME.includes(prompt), prompt));
});

test("the privacy policy says what is relayed, what is logged, and whom to contact", () => {
  assert.match(PRIVACY, /stores nothing/);
  assert.match(PRIVACY, /random game id/);
  assert.match(PRIVACY, /speech bubble/);
  assert.match(PRIVACY, /Cloudflare/);
  assert.ok(PRIVACY.includes(`href="mailto:${CONTACT_EMAIL}"`));
});

test("both pages are complete documents that run no script and load nothing from outside", () => {
  [HOME, PRIVACY].forEach((html) => {
    assert.match(html, /^<!doctype html>\n<html lang="en">/);
    assert.equal((html.match(/<h1>/g) ?? []).length, 1);
    assert.doesNotMatch(html, /<script/);
    assert.doesNotMatch(html, /<(link|img)[^>]+(src|href)=["']https?:/);
  });
  assert.match(PAGE_HEADERS["content-security-policy"] ?? "", /default-src 'none'/);
});
