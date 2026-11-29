# Conformance suite, draft 0.1

Packages with the verdict a conforming validator reaches on each. Nothing here depends on the validator in this repository: [`cases.json`](./cases.json) is the interface.

```text
cases.json   the expectations
packages/    directory packages, written by hand
generated/   binary files and archives, written by the generator and committed
on-demand/   cases too large to commit, or that Git or some file systems cannot hold
```

## Running another validator

Write the on-demand cases, which needs [Bun](https://bun.com), a file system with symbolic links and named pipes (not Windows), and `mkfifo`:

```bash
bun conformance/generate.ts --on-demand    # writes conformance/on-demand/
```

Then validate the `path` of each case, relative to this directory, and compare. A path that ends in `.braivo` or `.zip` is an archive; any other is a directory package.

Every `packages/` and `generated/` directory case is also expected to keep its verdict when archived, with an entry per file.

A checkout must keep every byte: do not convert line endings. Stray files, such as `.DS_Store`, make a directory case invalid.

## `cases.json`

```json
{
  "formatVersion": "0.1",
  "cases": [
    { "path": "packages/valid-minimal", "verdict": "valid", "about": "…" },
    { "path": "packages/man-2-no-id", "verdict": "invalid", "requirements": ["MAN-2"], "about": "…" },
    { "path": "packages/unsupported-version-1-0", "verdict": "unsupported", "reason": "version", "about": "…" }
  ],
  "untested": [{ "requirement": "CNF-8", "reason": "…" }]
}
```

| Member | Meaning |
| --- | --- |
| `verdict` | `valid`, `invalid`, or `unsupported`, as [CNF-3](../content/conformance.md#validators) defines them. |
| `requirements` | For `invalid`: the requirements the package violates in the stage that fails. A validator conforms if it names any one of them. Most cases have one; several are listed where the fault necessarily violates each. |
| `reason` | For `unsupported`: `version`. |
| `about` | What the case shows. Informative. |
| `untested` | The requirements that no `invalid` case cites, why, and cases that exercise them anyway. |

A validator with limits of its own below the format's may report a case as unsupported for that reason ([CNF-8](../content/conformance.md#limits-and-resources)). Warnings are not part of the expectations.

## Changing the suite

A change to a requirement changes its cases in the same commit. Each invalid case should isolate one defect where practical, and list every requirement the defect violates in the failing stage. Edit `packages/` by hand; edit [`cases/`](./cases) and run `bun conformance/generate.ts` for the rest, then list new cases in `cases.json`. `bun test` fails if a committed file differs from the generator's output, if a case and its entry do not match, or if a requirement is neither cited nor listed as untested.
