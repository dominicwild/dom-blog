import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { getArticleCardData } from "@/articles/getArticles";

describe("getArticleCardData", () => {
  it("excludes show:false articles and omits raw markdown content", async () => {
    const cards = await getArticleCardData();

    assert.ok(cards.length > 0);
    assert.ok(cards.every((card) => card.show === true));
    assert.ok(!cards.some((card) => ["article1", "article2", "article3", "article4"].includes(card.folder)));

    for (const card of cards) {
      assert.equal("content" in card, false);
      assert.ok(typeof card.timeToReadMinutes === "number" && card.timeToReadMinutes >= 1);
    }
  });

  it("does not expose articles/getArticles.ts as Server Actions", () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), "articles/getArticles.ts"),
      "utf8"
    );
    assert.ok(!/^\s*["']use server["']/m.test(source));
  });
});
