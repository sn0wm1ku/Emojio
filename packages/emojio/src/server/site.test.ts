// Small tests for the privacy policy and the facts the public pages share.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CONTACT_EMAIL, EXAMPLE_PROMPTS, REPOSITORY_URL } from "../site-content.ts";
import { PAGE_HEADERS, privacyPage } from "./site.ts";

const PRIVACY = privacyPage();

test("there are at least three example prompts, a source link and a contact address", () => {
  assert.ok(EXAMPLE_PROMPTS.length >= 3);
  assert.match(REPOSITORY_URL, /^https:\/\/github\.com\//);
  assert.match(CONTACT_EMAIL, /^[^@\s]+@[^@\s]+$/);
});

test("the privacy policy says what is relayed, what is logged, and whom to contact", () => {
  assert.match(PRIVACY, /stores nothing/);
  assert.match(PRIVACY, /random game id/);
  assert.match(PRIVACY, /speech bubble/);
  assert.match(PRIVACY, /Cloudflare/);
  assert.ok(PRIVACY.includes(`href="mailto:${CONTACT_EMAIL}"`));
  assert.ok(PRIVACY.includes(`href="${REPOSITORY_URL}"`));
  assert.ok(PRIVACY.includes('href="/"'));
});

test("the policy is a complete document that runs no script and loads nothing from outside", () => {
  assert.match(PRIVACY, /^<!doctype html>\n<html lang="en">/);
  assert.equal((PRIVACY.match(/<h1>/g) ?? []).length, 1);
  assert.doesNotMatch(PRIVACY, /<script/);
  assert.doesNotMatch(PRIVACY, /<(link|img)[^>]+(src|href)=["']https?:/);
  assert.match(PAGE_HEADERS["content-security-policy"] ?? "", /default-src 'none'/);
});
