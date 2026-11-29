import { describe, expect, test } from "bun:test";

import { matchesText } from "./answer";
import { readExample } from "./example";

const content = {
  materials: [{ id: "m", body: { text: "**Bold** *and* `code` <b>raw</b> & more" } }],
  activities: [
    { id: "n", type: "number", prompt: { text: "?" } },
    {
      id: "t",
      type: "text",
      prompt: { text: "Why?" },
      answers: ["Because"],
      materials: ["m"],
    },
  ],
};

const page = (json: string, label = "`capital-cities/content.json`:") =>
  `Intro.\n\n\`\`\`json\n{}\n\`\`\`\n\n${label}\n\n\`\`\`json\n${json}\n\`\`\`\n`;

const read = (change: (copy: any) => void = () => {}) => {
  const copy = structuredClone(content);
  change(copy);
  return readExample(page(JSON.stringify(copy, null, 2)));
};

describe("readExample", () => {
  test("reads the Quick start", async () => {
    const markdown = await Bun.file("content/quick-start.md").text();
    const { source, markers, ...preview } = readExample(markdown);
    expect(markdown).toContain(`\`\`\`json\n${source}\n\`\`\``);
    expect(preview).toEqual({
      material: "<strong>Rome</strong> is the capital of Italy.",
      prompt: "What is the capital of Italy?",
      answers: ["Rome"],
    });
    const lines = source.split("\n");
    expect([...markers].map(([line, key]) => `${key} ${lines[line - 1]!.trim()}`)).toEqual([
      'A "body": { "text": "**Rome** is the capital of Italy." }',
      'B "prompt": { "text": "What is the capital of Italy?" },',
      'C "answers": ["Rome"],',
    ]);
  });

  test("renders emphasis and code, and shows raw HTML as text", () => {
    expect(read().material).toBe(
      "<strong>Bold</strong> <em>and</em> <code>code</code> &lt;b&gt;raw&lt;/b&gt; &amp; more",
    );
  });

  test("marks the lines of the first text activity and of the material it cites", () => {
    const { source, markers } = read();
    const lines = source.split("\n");
    expect([...markers].map(([line, key]) => [key, lines[line - 1]!.trim()])).toEqual([
      ["A", '"body": {'],
      ["B", '"prompt": {'],
      ["C", '"answers": ['],
    ]);
    // Not the number activity's prompt, which comes first.
    expect([...markers.keys()][1]).toBeGreaterThan(lines.findIndex((l) => l.includes('"t"')));
  });

  // Valid edits of the Quick start that name the activity's id elsewhere or otherwise.
  test.each<[string, (markdown: string) => string]>([
    [
      "an earlier option with the activity's id",
      (md) =>
        md.replace(
          `"activities": [\n`,
          `$&    {
      "id": "first",
      "type": "choice",
      "prompt": { "text": "?" },
      "options": [{ "id": "capital-of-italy", "label": { "text": "?" } }],
      "answer": "capital-of-italy"
    },\n`,
        ),
    ],
    [
      "an escaped id",
      (md) => md.replace(`"id": "capital-of-italy"`, `"id": "capital\\u002dof-italy"`),
    ],
  ])("marks the right lines after %s", async (_, edit) => {
    const markdown = await Bun.file("content/quick-start.md").text();
    const edited = edit(markdown);
    expect(edited).not.toBe(markdown);
    const { source, markers } = readExample(edited);
    const lines = source.split("\n");
    expect([...markers].map(([line, key]) => `${key} ${lines[line - 1]!.trim()}`)).toEqual([
      'A "body": { "text": "**Rome** is the capital of Italy." }',
      'B "prompt": { "text": "What is the capital of Italy?" },',
      'C "answers": ["Rome"],',
    ]);
  });

  test("finds members in any order, past nested names and braces in strings", () => {
    const json = `{
  "activities": [
    {
      "x": { "prompt": 1, "answers": [2, { "type": "}]," }] },
      "answers": ["a, \\"b\\" {"],
      "materials": ["m"],
      "prompt": { "text": "?" },
      "type": "text", "id": "t"
    }
  ],
  "materials": [
    {
      "body": { "text": "!" },
      "id": "m"
    }
  ]
}`;
    expect([...readExample(page(json)).markers]).toEqual([
      [13, "A"],
      [7, "B"],
      [5, "C"],
    ]);
  });

  test("fails when two marked members share a line", () => {
    expect(() => readExample(page(JSON.stringify(content)))).toThrow("separate lines");
  });

  test.each<[string, (copy: any) => void]>([
    ["a text activity", (c) => c.activities.pop()],
    ['a "materials" array', (c) => delete c.materials],
    ["an activity with an id", (c) => delete c.activities[1].id],
    ["an activity with an id", (c) => (c.activities[1].id = "")],
    ["accepted answers", (c) => (c.activities[1].answers = [])],
    ["cites a material", (c) => (c.activities[1].materials = ["missing"])],
    ["a text object as the prompt", (c) => (c.activities[1].prompt = "Why?")],
    ["without link nodes", (c) => (c.materials[0].body.text = "[a](https://example.org)")],
    ["without image nodes", (c) => (c.materials[0].body.text = "![a](a.png)")],
    ["one paragraph", (c) => (c.materials[0].body.text = "One.\n\nTwo.")],
    ["one paragraph", (c) => (c.materials[0].body.text = "<div>block</div>")],
  ])("fails without %s", (reason, change) => {
    expect(() => read(change)).toThrow(reason);
  });

  test("fails on a missing, repeated, or malformed block", () => {
    expect(() => readExample(page("{}", "`other.json`:"))).toThrow("one `json` block");
    expect(() => readExample(page("{}") + page("{}"))).toThrow("one `json` block");
    expect(() => readExample(page("{"))).toThrow("valid JSON");
  });
});

describe("matchesText", () => {
  test("compares whole strings after NFC", () => {
    const composed = "perch\u00e9";
    const decomposed = "perche\u0301";
    expect(matchesText(decomposed, [composed])).toBeTrue();
    expect(matchesText(composed, ["no", decomposed])).toBeTrue();
  });

  test.each(["rome", "Rome ", " Rome", "Rom", "Rome.", ""])("rejects %p", (response) => {
    expect(matchesText(response, ["Rome"])).toBeFalse();
  });
});
