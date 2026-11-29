import { MEDIA_TYPES, type MediaType } from "./media";
import { pathFaults } from "./paths";
import { quote } from "./report";
import { spdxLicenses } from "./spdx";
import { isObject, member, pointerSegment, type Document, type JsonObject } from "./values";

/**
 * The declared assets, by path as the manifest spells it. The type is absent
 * when the declaration does not name a media type that matches the path.
 */
export type Assets = Map<string, MediaType | undefined>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const EXTENSION = /^https:\/\/[a-z0-9]([a-z0-9.-]*[a-z0-9])?(\/[A-Za-z0-9._~-]+)*\/[1-9][0-9]*$/;

const MEMBERS = [
  "formatVersion",
  "id",
  "title",
  "description",
  "language",
  "license",
  "attribution",
  "assets",
  "extensions",
];

/** Checks the members of a manifest of a supported version. */
export function checkManifest(manifest: JsonObject, document: Document): Assets {
  document.closed(manifest, "", MEMBERS);
  const value = (name: string) => member(manifest, name);

  const id = value("id");
  if (typeof id !== "string" || !UUID.test(id)) {
    document.fail("MAN-2", "/id", "must be a version 4 UUID in lowercase, hyphenated form");
  }
  document.line(value("title"), "MAN-3", "/title", 1, 200);
  if (value("description") !== undefined) {
    document.plain(value("description"), "MAN-4", "/description", 1, 2000);
  }
  document.language(value("language"), "MAN-5", "/language");

  const license = value("license");
  if (license !== undefined && !(typeof license === "string" && spdxLicenses.has(license))) {
    document.fail(
      "MAN-6",
      "/license",
      `${typeof license === "string" ? quote(license) : "the value"} is not one current identifier of SPDX License List 3.29.0`,
    );
  }
  if (value("attribution") !== undefined) {
    document.plain(value("attribution"), "MAN-11", "/attribution", 1, 20_000);
  }
  checkExtensions(value("extensions"), document);
  return checkAssets(value("assets"), document);
}

function checkAssets(value: unknown, document: Document): Assets {
  const assets: Assets = new Map();
  if (value === undefined) return assets;
  if (!isObject(value)) {
    document.fail("MAN-7", "/assets", "must be an object");
    return assets;
  }
  for (const [path, type] of Object.entries(value)) {
    const pointer = `/assets/${pointerSegment(path)}`;
    if (!path.startsWith("assets/")) {
      document.fail("MAN-7", pointer, "an asset path must start with assets/");
    }
    // Rules count bytes; a character outside ASCII breaks them in either form.
    for (const fault of pathFaults(Buffer.from(path).toString("latin1"))) {
      document.fail("MAN-7", pointer, `${fault.message} (${fault.id})`);
    }

    assets.set(path, undefined);
    if (typeof type !== "string") {
      document.fail("MAN-7", pointer, "must name a media type");
    } else if (
      !Object.hasOwn(MEDIA_TYPES, type) ||
      !path.endsWith(MEDIA_TYPES[type as MediaType])
    ) {
      document.fail("MED-1", pointer, `${quote(type)} is not an allowed media type for this path`);
      // The content is still checked against an allowed type that is declared.
      if (Object.hasOwn(MEDIA_TYPES, type)) assets.set(path, type as MediaType);
    } else {
      assets.set(path, type as MediaType);
    }
  }
  return assets;
}

function checkExtensions(value: unknown, document: Document): void {
  if (value === undefined) return;
  if (!isObject(value)) return document.fail("MAN-8", "/extensions", "must be an object");
  for (const [name, data] of Object.entries(value)) {
    const pointer = `/extensions/${pointerSegment(name)}`;
    if (name.length > 200 || !EXTENSION.test(name)) {
      document.fail(
        "EXT-1",
        pointer,
        "an extension name must be an https URI that ends in a version",
      );
    }
    if (!isObject(data)) document.fail("EXT-2", pointer, "an extension must be an object");
  }
}
