import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const globalStyles = await readFile(new URL("../../src/app/globals.css", import.meta.url), "utf8");

function colorToken(name) {
  const match = globalStyles.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6});`));
  assert.ok(match, `Expected --${name} to be a six-digit color token.`);
  return match[1];
}

function luminance(hexColor) {
  const channels = hexColor.slice(1).match(/.{2}/g).map((channel) => Number.parseInt(channel, 16) / 255);
  const linear = channels.map((channel) => channel <= 0.04045
    ? channel / 12.92
    : ((channel + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(foreground, background) {
  const first = luminance(foreground);
  const second = luminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

test("semantic text colors meet WCAG 2.2 AA on their assigned pink surfaces", () => {
  const white = colorToken("surface");
  const bgMain = colorToken("bg-main");
  const surfaceBlush = colorToken("surface-blush");
  const heroPink = colorToken("hero-pink");
  const brand = colorToken("brand");
  const brandHover = colorToken("brand-hover");
  const brandActive = colorToken("brand-active");
  const ink = colorToken("ink");
  const inkMuted = colorToken("ink-muted");

  const pairs = [
    [ink, bgMain],
    [ink, white],
    [ink, surfaceBlush],
    [ink, heroPink],
    [inkMuted, bgMain],
    [inkMuted, white],
    [inkMuted, surfaceBlush],
    [brand, bgMain],
    [brand, white],
    [brand, surfaceBlush],
    [white, brand],
    [white, brandHover],
    [white, brandActive],
    [colorToken("status-available-ink"), colorToken("status-available-bg")],
    [colorToken("status-consult-ink"), colorToken("status-consult-bg")],
    [colorToken("status-muted-ink"), colorToken("status-muted-bg")],
    [colorToken("status-error-ink"), colorToken("status-error-bg")],
  ];

  for (const [foreground, background] of pairs) {
    assert.ok(
      contrastRatio(foreground, background) >= 4.5,
      `${foreground} on ${background} must reach 4.5:1 for normal text.`,
    );
  }
});

test("the focus ring remains distinguishable on light pink and white surfaces", () => {
  const focusColor = colorToken("brand");

  for (const background of [colorToken("bg-main"), colorToken("surface"), colorToken("surface-blush"), colorToken("hero-pink")]) {
    assert.ok(
      contrastRatio(focusColor, background) >= 3,
      `${focusColor} on ${background} must reach 3:1 for a non-text focus indicator.`,
    );
  }
});
