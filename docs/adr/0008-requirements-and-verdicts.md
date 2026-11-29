# 0008: Requirement IDs, staged checking, and explicit outcomes

Status: accepted (2026-11-29)

## Context

Conformance fixtures and independent validators need to agree on what failed, not only that something did.

## Decision

- Requirements carry permanent IDs, written in the text. Schemas express a subset; the text governs.
- Checking runs in four stages (container records without file data, manifest, version, the rest), so a package with several faults gets the same verdict everywhere.
- Validators answer valid, invalid, or unsupported; readers answer complete, partial, or rejected.
- A local limit or exhausted resources yield unsupported, unless a violation in the current stage is already established.
- A partial import has at least one imported and one skipped record, and names the skipped ones.

## Alternatives rejected

- Requiring every violation to be reported: depends on parser recovery. Naming one is enough.
- Unordered checks: an unsupported package could be reported as invalid by one tool and unsupported by another.
- Warnings that affect validity: gives authors no single acceptance target.
