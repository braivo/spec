import { compareDecimals, isDecimal } from "./decimal";
import type { Assets } from "./manifest";
import { quote } from "./report";
import { isObject, member, type Document, type JsonObject } from "./values";

const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const MAX_RECORDS = 10_000;

const MATERIAL = ["id", "body", "attachments", "tags"];
const ACTIVITY = ["id", "type", "prompt", "explanation", "materials", "attachments", "tags"];
const TYPES: Record<string, { members: string[]; check: Check }> = {
  choice: { members: ["options", "answer"], check: choice },
  text: { members: ["answers", "answerLanguage"], check: textAnswer },
  number: { members: ["answer"], check: number },
};

type Check = (activity: JsonObject, pointer: string, context: Context) => void;

interface Context {
  document: Document;
  assets: Assets;
  /** Collects the assets that records attach. */
  attached: Set<string>;
  /** The identifiers of all materials, which citations must name. */
  materials: ReadonlySet<string>;
}

/**
 * Checks a content document against the assets the manifest declares, and
 * returns the assets its records attach.
 */
export function checkContent(content: JsonObject, document: Document, assets: Assets): Set<string> {
  document.closed(content, "", ["materials", "activities"]);
  const records = (name: string): unknown[] | undefined => {
    const value = member(content, name);
    if (Array.isArray(value)) return value;
    document.fail("CNT-1", `/${name}`, "must be an array");
  };
  const materials = records("materials");
  const activities = records("activities");

  const count = (materials?.length ?? 0) + (activities?.length ?? 0);
  if (materials && activities && count === 0) {
    document.fail("CNT-2", "", "the package has no record");
  }
  if (count > MAX_RECORDS) {
    document.fail("CNT-3", "", `${count} records are more than ${MAX_RECORDS}`);
  }

  const context: Context = {
    document,
    assets,
    attached: new Set(),
    materials: new Set(
      materials?.flatMap((material) => {
        const id = isObject(material) ? member(material, "id") : undefined;
        return typeof id === "string" ? [id] : [];
      }),
    ),
  };

  const ids = new Set<string>();
  const each = (list: unknown[] | undefined, name: string, check: Check) => {
    for (const [index, record] of (list ?? []).entries()) {
      const pointer = `/${name}/${index}`;
      if (!isObject(record)) {
        document.fail("CNT-1", pointer, "must be an object");
        continue;
      }
      const id = member(record, "id");
      if (typeof id === "string") {
        if (ids.has(id)) {
          document.fail("CNT-7", `${pointer}/id`, `${quote(id)} identifies another record too`);
        }
        ids.add(id);
      }
      check(record, pointer, context);
    }
  };
  each(materials, "materials", material);
  each(activities, "activities", activity);
  return context.attached;
}

const material: Check = (record, pointer, context) => {
  const { document } = context;
  document.closed(record, pointer, MATERIAL);
  identifier(member(record, "id"), "CNT-4", `${pointer}/id`, document);
  document.text(member(record, "body"), "CNT-4", `${pointer}/body`);
  attachments(record, pointer, context);
  tags(record, pointer, context);
};

const activity: Check = (record, pointer, context) => {
  const { document } = context;
  identifier(member(record, "id"), "CNT-5", `${pointer}/id`, document);
  document.text(member(record, "prompt"), "CNT-5", `${pointer}/prompt`);
  const explanation = member(record, "explanation");
  if (explanation !== undefined) {
    document.text(explanation, "CNT-5", `${pointer}/explanation`);
  }
  citations(record, pointer, context);
  attachments(record, pointer, context);
  tags(record, pointer, context);

  const type = member(record, "type");
  if (typeof type !== "string") {
    document.fail("CNT-5", `${pointer}/type`, "must be a string");
    // Without a type, only the common members are defined.
    return document.closed(record, pointer, ACTIVITY);
  }
  // The other members of an unknown type have no defined meaning: ACT-1 alone applies.
  if (!Object.hasOwn(TYPES, type)) {
    return document.fail("ACT-1", `${pointer}/type`, `unknown activity type ${quote(type)}`);
  }
  const { members, check } = TYPES[type]!;
  document.closed(record, pointer, [...ACTIVITY, ...members]);
  check(record, pointer, context);
};

/** An identifier (CNT-6); `id` is violated if there is no string. */
function identifier(value: unknown, id: string, pointer: string, document: Document): void {
  if (typeof value !== "string") document.fail(id, pointer, "must be an identifier");
  else if (!ID.test(value)) {
    document.fail("CNT-6", pointer, `${quote(value)} is not an identifier`);
  }
}

function citations(record: JsonObject, pointer: string, { document, materials }: Context) {
  const value = member(record, "materials");
  if (value === undefined) return;
  const at = `${pointer}/materials`;
  if (!Array.isArray(value)) return document.fail("CNT-9", at, "must be an array");
  const seen = new Set<unknown>();
  for (const [index, id] of value.entries()) {
    if (typeof id !== "string" || !materials.has(id)) {
      document.fail(
        "CNT-9",
        `${at}/${index}`,
        "must be the identifier of a material in the package",
      );
    } else if (seen.has(id)) {
      document.fail("CNT-9", `${at}/${index}`, `${quote(id)} is cited twice`);
    }
    seen.add(id);
  }
}

function tags(record: JsonObject, pointer: string, { document }: Context) {
  const value = member(record, "tags");
  if (value === undefined) return;
  const at = `${pointer}/tags`;
  if (!Array.isArray(value)) return document.fail("CNT-10", at, "must be an array");
  const seen = new Set<unknown>();
  for (const [index, tag] of value.entries()) {
    document.line(tag, "CNT-10", `${at}/${index}`, 1, 64);
    if (seen.has(tag)) document.fail("CNT-10", `${at}/${index}`, "the tag is repeated");
    seen.add(tag);
  }
}

function attachments(record: JsonObject, pointer: string, context: Context) {
  const { document, assets, attached } = context;
  const value = member(record, "attachments");
  if (value === undefined) return;
  const at = `${pointer}/attachments`;
  if (!Array.isArray(value)) return document.fail("MED-6", at, "must be an array");

  const seen = new Set<string>();
  for (const [index, attachment] of value.entries()) {
    const here = `${at}/${index}`;
    if (!isObject(attachment)) {
      document.fail("MED-6", here, "must be an object");
      continue;
    }
    document.closed(attachment, here, ["asset", "alt", "transcript", "language"]);
    const alt = member(attachment, "alt");
    if (alt !== undefined) document.plain(alt, "MED-6", `${here}/alt`, 0, 1000);
    const transcript = member(attachment, "transcript");
    if (transcript !== undefined) {
      document.plain(transcript, "MED-6", `${here}/transcript`, 1, 20_000);
    }
    const language = member(attachment, "language");
    if (language !== undefined) document.language(language, "MED-6", `${here}/language`);

    const asset = member(attachment, "asset");
    if (typeof asset !== "string") {
      document.fail("MED-6", `${here}/asset`, "must be the path of an asset");
      continue;
    }
    if (seen.has(asset)) {
      document.fail("MED-8", `${here}/asset`, `${quote(asset)} is attached twice`);
    }
    seen.add(asset);
    if (!assets.has(asset)) {
      document.fail("MED-7", `${here}/asset`, `${quote(asset)} is not a declared asset`);
      continue;
    }
    attached.add(asset);
    const type = assets.get(asset);
    if (type?.startsWith("image/") && (alt === undefined || transcript !== undefined)) {
      document.fail("MED-9", here, "an image attachment has alt, and no transcript");
    }
    if (type?.startsWith("audio/") && (transcript === undefined || alt !== undefined)) {
      document.fail("MED-10", here, "an audio attachment has transcript, and no alt");
    }
  }
}

function choice(record: JsonObject, pointer: string, { document }: Context) {
  const options = member(record, "options");
  const answer = member(record, "answer");
  if (answer === undefined) {
    document.fail("ACT-5", `${pointer}/answer`, "is required");
  }
  if (!Array.isArray(options)) {
    return document.fail("ACT-3", `${pointer}/options`, "must be an array");
  }
  if (options.length < 2) {
    document.fail("ACT-3", `${pointer}/options`, "must have at least 2 options");
  }
  const ids = new Set<string>();
  for (const [index, option] of options.entries()) {
    const at = `${pointer}/options/${index}`;
    if (!isObject(option)) {
      document.fail("ACT-3", at, "must be an object");
      continue;
    }
    document.closed(option, at, ["id", "label"]);
    const id = member(option, "id");
    identifier(id, "ACT-3", `${at}/id`, document);
    document.text(member(option, "label"), "ACT-3", `${at}/label`);
    if (typeof id !== "string") continue;
    if (ids.has(id)) {
      document.fail("ACT-4", `${at}/id`, `${quote(id)} identifies another option too`);
    }
    ids.add(id);
  }
  if (answer !== undefined && !(typeof answer === "string" && ids.has(answer))) {
    document.fail("ACT-5", `${pointer}/answer`, "must be the identifier of an option");
  }
}

function textAnswer(record: JsonObject, pointer: string, { document }: Context) {
  const language = member(record, "answerLanguage");
  if (language !== undefined) {
    document.language(language, "ACT-9", `${pointer}/answerLanguage`);
  }
  const answers = member(record, "answers");
  const at = `${pointer}/answers`;
  if (!Array.isArray(answers) || answers.length === 0) {
    return document.fail("ACT-7", at, "must be a non-empty array");
  }
  const seen = new Set<string>();
  for (const [index, answer] of answers.entries()) {
    // An over-long answer is not normalized: that bounds the work.
    if (!document.line(answer, "ACT-7", `${at}/${index}`, 1, 500)) continue;
    const normalized = (answer as string).normalize("NFC");
    if (seen.has(normalized)) {
      document.fail("ACT-8", `${at}/${index}`, "equals an earlier answer in NFC");
    }
    seen.add(normalized);
  }
}

function number(record: JsonObject, pointer: string, { document }: Context) {
  const answer = member(record, "answer");
  const at = `${pointer}/answer`;
  if (!isObject(answer)) {
    return document.fail("ACT-10", at, "must be an object with min and max");
  }
  document.closed(answer, at, ["min", "max"]);
  const [min, max] = ["min", "max"].map((name) => {
    const value = member(answer, name);
    if (typeof value !== "string") {
      document.fail("ACT-10", `${at}/${name}`, "must be a decimal string");
    } else if (!isDecimal(value)) {
      document.fail("ACT-11", `${at}/${name}`, `${quote(value)} is not a decimal string`);
    } else {
      return value;
    }
  });
  if (min !== undefined && max !== undefined && compareDecimals(min, max) > 0) {
    document.fail("ACT-12", at, "min is greater than max");
  }
}
