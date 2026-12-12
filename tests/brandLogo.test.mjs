// Official CIEL PK logos: the circle mark (every square spot, favicon and app icons, as PNG/WebP
// renders of public/ciel-pk-logo.svg) and the horizontal logo (mark + name + tagline) where the
// logo sits as a wide lockup on a light background.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(path.join(root, p), "utf8");

test("both official SVG logos ship as plain artwork (no script, links or embedded objects)", () => {
    for (const file of ["public/ciel-pk-logo.svg", "public/ciel-pk-logo-horizontal.svg"]) {
        const svg = read(file);
        assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/, file);
        assert.match(svg, /<title>CIEL PK<\/title>/, file);
        assert.doesNotMatch(svg, /<script|<foreignObject|\son[a-z]+=|javascript:|href=/i, file);
        // White behind the IEL disc keeps the letters readable on dark sidebars.
        assert.match(svg, /<circle [^>]*fill="#fff"\/>/, file);
    }
    assert.match(read("public/ciel-pk-logo-horizontal.svg"), /viewBox="0 0 3188 900"/);
    assert.match(read("public/ciel-pk-logo.svg"), /viewBox="0 0 1024 1024"/);
});

test("circle mark files every page already uses are still there", () => {
    for (const file of [
        "public/iel-pk-logo.png",
        "public/iel-pk-logo-192.webp",
        "public/certificate-iel-pk-logo.png",
        "public/icons/ciel-32.png",
        "public/icons/ciel-192.png",
        "public/icons/ciel-512.png",
        "src/app/icon.png",
        "src/app/apple-icon.png",
        "src/app/favicon.ico",
    ]) {
        assert.ok(existsSync(path.join(root, file)), file);
    }
});

test("the horizontal logo is used where the logo is a wide lockup", () => {
    const navbar = read("src/components/Navbar.tsx");
    assert.match(navbar, /src="\/ciel-pk-logo-horizontal\.svg"/);
    assert.doesNotMatch(navbar, /iel-pk-logo-192\.webp/);
    const sheet = read("src/components/ciel/community-service/CiiFinalOnePageSheet.tsx");
    assert.match(sheet, /export const CII_FINAL_LOGO_SRC = "\/ciel-pk-logo-horizontal\.svg";/);
    assert.match(sheet, /export const CII_FINAL_MARK_SRC = "\/ciel-pk-logo\.svg";/);
    // The analyser's square identity spot (next to the CIEL PK wordmark) keeps the circle mark.
    assert.match(read("src/components/ciel/community-service/CommunityCiiAnalyser.tsx"), /const LOGO_SRC = CII_FINAL_MARK_SRC;/);
});
