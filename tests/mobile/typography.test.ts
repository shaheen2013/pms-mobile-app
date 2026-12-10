import { describe, expect, test } from "@jest/globals";
import fs from "node:fs";
import path from "node:path";
import { cn } from "@/lib/utils";

const ROOT = path.resolve(__dirname, "../..");

function listSourceFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  return entries.flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return listSourceFiles(full);
    if (/\.(ts|tsx)$/.test(entry.name)) return [full];
    return [];
  });
}

describe("global typography system", () => {
  test("cn merges custom global.css font-size tokens cleanly without dropping colors", () => {
    expect(cn("font-sans text-foreground text-base", "text-micro text-primary")).toBe(
      "font-sans text-micro text-primary",
    );
    expect(cn("font-sans text-foreground text-base", "text-caption text-muted-foreground")).toBe(
      "font-sans text-caption text-muted-foreground",
    );
    expect(cn("font-sans text-foreground text-base", "text-subhead font-semibold text-white")).toBe(
      "font-sans text-subhead font-semibold text-white",
    );
  });

  test("global.css defines the complete scaled typography scale", () => {
    const css = fs.readFileSync(path.join(ROOT, "global.css"), "utf8");
    for (const token of [
      "--text-micro",
      "--text-caption",
      "--text-xs",
      "--text-sm",
      "--text-subhead",
      "--text-base",
      "--text-lg",
      "--text-xl",
      "--text-2xl",
      "--text-3xl",
      "--text-4xl",
    ]) {
      expect(css).toContain(`${token}:`);
      const lhMatch = new RegExp(`${token}--line-height:\\s*([^;]+);`).exec(css);
      expect(lhMatch?.[1]).toBeTruthy();
      expect(lhMatch?.[1]).not.toMatch(/rem|px/);
    }
  });

  test("no hardcoded numeric font sizes remain in src", () => {
    const files = listSourceFiles(path.join(ROOT, "src"));
    const offenders: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      if (/text-\[\d|\bfontSize\s*:/.test(content)) {
        offenders.push(path.relative(ROOT, file));
      }
    }
    expect(offenders).toEqual([]);
  });
});
