import { Parser, type Node } from "commonmark";

/** The paragraph that introduces the block in the Quick start. */
const LABEL = "capital-cities/content.json";
const FILE = "content/quick-start.md";

/** The parts of the preview, each marked on the line of the source it comes from. */
export type Marker = "A" | "B" | "C";

export interface Example {
  /** `content.json`, exactly as the Quick start shows it. */
  source: string;
  /** The cited material's body, as inline HTML. */
  material: string;
  /** The text activity's prompt, as inline HTML. */
  prompt: string;
  /** Its accepted answers, which are plain strings, never Markdown. */
  answers: string[];
  /** 1-based line numbers of `source`. */
  markers: Map<number, Marker>;
}

function fail(reason: string): never {
  throw new Error(`${FILE}: the homepage example needs ${reason}`);
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isString = (value: unknown): value is string => typeof value === "string" && value !== "";

function findSource(markdown: string): string {
  const blocks: string[] = [];
  for (let node = new Parser().parse(markdown).firstChild; node; node = node.next) {
    const label = node.prev?.type === "paragraph" ? node.prev.firstChild : null;
    if (node.type !== "code_block" || node.info !== "json") continue;
    if (label?.type === "code" && label.literal === LABEL) blocks.push(node.literal ?? "");
  }
  if (blocks.length !== 1) fail(`one \`json\` block after a paragraph naming \`${LABEL}\``);
  return blocks[0]!.replace(/\n$/, "");
}

/**
 * The 1-based line of every object member's name in `source`, which must be
 * valid JSON, keyed by the member's path: `["activities",0,"prompt"]`.
 */
function memberLines(source: string): Map<string, number> {
  const lines = new Map<string, number>();
  // Per open container, the index or name being read; `null` before a name.
  const path: (number | string | null)[] = [];
  let line = 1;
  // Strings and punctuation suffice: numbers and literals change no path.
  for (const [token] of source.matchAll(/"(?:\\.|[^"\\])*"|[[\]{},\n]/g)) {
    const top = path.at(-1);
    if (token === "\n") line++;
    else if (token === "{") path.push(null);
    else if (token === "[") path.push(0);
    else if (token === "}" || token === "]") path.pop();
    else if (token === ",") path[path.length - 1] = typeof top === "number" ? top + 1 : null;
    else if (top === null) {
      path[path.length - 1] = JSON.parse(token) as string;
      lines.set(JSON.stringify(path), line);
    }
  }
  return lines;
}

const escapeHtml = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

// Only what the example may use. Anything else fails the build rather than
// rendering other than CommonMark would.
const tags: Partial<Record<Node["type"], string>> = { emph: "em", strong: "strong" };

function renderChildren(node: Node): string {
  let html = "";
  for (let child = node.firstChild; child; child = child.next) {
    const tag = tags[child.type];
    if (tag) html += `<${tag}>${renderChildren(child)}</${tag}>`;
    // Raw HTML is shown as text (TXT-6).
    else if (child.type === "text" || child.type === "html_inline")
      html += escapeHtml(child.literal ?? "");
    else if (child.type === "code") html += `<code>${escapeHtml(child.literal ?? "")}</code>`;
    else if (child.type === "softbreak") html += "\n";
    else if (child.type === "linebreak") html += "<br>";
    else fail(`Markdown without ${child.type} nodes`);
  }
  return html;
}

/** One paragraph of a text object's Markdown, as inline HTML. */
function renderText(value: unknown, name: string): string {
  const text = isObject(value) ? value["text"] : undefined;
  if (!isString(text)) fail(`a text object as ${name}`);
  const paragraph = new Parser().parse(text).firstChild;
  if (paragraph?.type !== "paragraph" || paragraph.next) fail(`one paragraph as ${name}`);
  return renderChildren(paragraph);
}

/**
 * Derives the homepage's worked example from the Quick start's Markdown, so that
 * the two cannot drift apart. Throws if the page stops providing what it needs.
 */
export function readExample(markdown: string): Example {
  const source = findSource(markdown);
  let content: unknown;
  try {
    content = JSON.parse(source);
  } catch (error) {
    fail(`valid JSON: ${String(error)}`);
  }

  const records = (name: string): unknown[] => {
    const array = isObject(content) ? content[name] : undefined;
    return Array.isArray(array) ? array : fail(`a "${name}" array`);
  };
  const activities = records("activities");
  const asked = activities.findIndex((record) => isObject(record) && record["type"] === "text");
  const activity = activities[asked];
  if (!isObject(activity)) fail("a text activity");

  const { id, answers, materials } = activity;
  if (!isString(id)) fail("an activity with an id");
  if (!Array.isArray(answers) || answers.length === 0 || !answers.every(isString))
    fail("accepted answers");

  const cited: unknown = Array.isArray(materials) ? materials[0] : undefined;
  const all = records("materials");
  const read = all.findIndex((record) => isObject(record) && record["id"] === cited);
  const material = all[read];
  if (!isString(cited) || !isObject(material))
    fail("an activity that cites a material of the package");

  const lines = memberLines(source);
  const mark = (marker: Marker, ...path: (number | string)[]): [number, Marker] => [
    lines.get(JSON.stringify(path))!,
    marker,
  ];
  const markers = new Map([
    mark("A", "materials", read, "body"),
    mark("B", "activities", asked, "prompt"),
    mark("C", "activities", asked, "answers"),
  ]);
  const example = {
    source,
    material: renderText(material["body"], "the material's body"),
    prompt: renderText(activity["prompt"], "the prompt"),
    answers,
    markers,
  };
  // A line holds one marker.
  if (markers.size < 3) fail("the body, prompt, and answers on separate lines");
  return example;
}
