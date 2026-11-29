---
title: Quick start
---

This page is non-normative. It builds a package with one note and one question.

## 1. Create two files

`capital-cities/manifest.json`:

```json
{
  "formatVersion": "0.1",
  "id": "5b2f6c1e-8a4d-4f0b-9c3e-2d7a1b6e4f90",
  "title": "Capital cities",
  "language": "en",
  "license": "CC0-1.0"
}
```

Generate your own `id`: a random UUID (version 4), in lowercase. `license` is optional: state one only if you want to grant it, and [add `attribution`](./manifest.md#license-and-attribution) for credits.

`capital-cities/content.json`:

```json
{
  "materials": [
    {
      "id": "italy",
      "body": { "text": "**Rome** is the capital of Italy." }
    }
  ],
  "activities": [
    {
      "id": "capital-of-italy",
      "type": "text",
      "prompt": { "text": "What is the capital of Italy?" },
      "answers": ["Rome"],
      "materials": ["italy"]
    }
  ]
}
```

A text answer is matched exactly: `rome` does not match. List every spelling you accept. See [activities](./activities.md) for the choice and number types.

## 2. Add media, if you need it

Put the file under `assets/`, for example `assets/colosseum.jpg`. Declare it in the manifest:

```json
{
  "assets": { "assets/colosseum.jpg": "image/jpeg" }
}
```

Then attach it to a material or an activity, with a description:

```json
{
  "attachments": [{ "asset": "assets/colosseum.jpg", "alt": "The Colosseum seen from the street." }]
}
```

Both snippets show only the member to add. See [media](./media.md).

## 3. Archive it

The directory is already a package, as long as it holds no other files: a `.DS_Store` or an editor backup makes it invalid. To keep such files in your working folder, copy the package's own files to a clean staging directory, and zip that. With Info-ZIP:

```bash
staging=$(mktemp -d)
cp capital-cities/manifest.json capital-cities/content.json "$staging"
# With media, also: cp -R capital-cities/assets "$staging"
rm -f capital-cities.braivo
(cd "$staging" && zip -X -D -r "$OLDPWD/capital-cities.braivo" . -x '*.DS_Store')
```

Remove an old archive first, as `zip` otherwise updates it and keeps files you have since deleted. `-X` omits extra file attributes and `-D` omits directory entries. Zip the contents of the directory, not the directory itself. Some archiving tools add files of their own; see the [ZIP profile](./archive.md).

## 4. Check it

Run the [validator](./validator.md) on the directory or the archive, from a clone of the [specification repository](https://github.com/braivo/spec):

```bash
bun install
bun validator/cli.ts path/to/capital-cities.braivo
```

It prints `valid`, or the requirements the package violates. While you edit, the [JSON Schemas](./schemas.md) catch mistakes in the structure of both files, though not [every requirement](./schemas.md#what-the-schemas-do-not-check).
