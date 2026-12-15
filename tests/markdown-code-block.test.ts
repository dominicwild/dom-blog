import assert from "node:assert/strict";
import { describe, it } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Markdown from "@/app/_components/Markdown";

describe("Markdown unlabelled fenced code blocks", () => {
  it("preserves line breaks and indentation with whitespace-pre-wrap on multi-line code blocks", () => {
    const markdown = [
      "```",
      "Line one.",
      "",
      "  Indented line two.",
      "```",
    ].join("\n");

    const html = renderToStaticMarkup(React.createElement(Markdown, { children: markdown }));
    const codeMatch = html.match(/<code class="([^"]+)">/);

    assert.ok(codeMatch, `Expected a <code> element in rendered HTML: ${html}`);
    const classes = codeMatch[1].split(/\s+/);
    assert.ok(
      classes.includes("whitespace-pre-wrap") || classes.includes("whitespace-pre"),
      `Expected whitespace-pre-wrap or whitespace-pre in classes, got: ${codeMatch[1]}`
    );
    assert.ok(html.includes("Line one.\n\n  Indented line two."));
  });

  it("keeps inline code styled as inline without block whitespace classes", () => {
    const html = renderToStaticMarkup(
      React.createElement(Markdown, { children: "Use `grill-me` carefully." })
    );
    const codeMatch = html.match(/<code class="([^"]+)">grill-me<\/code>/);

    assert.ok(codeMatch, `Expected inline <code> element in rendered HTML: ${html}`);
    const classes = codeMatch[1].split(/\s+/);
    assert.ok(!classes.includes("block"));
    assert.ok(!classes.includes("whitespace-pre-wrap"));
  });
});
