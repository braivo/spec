---
title: Design principles and scope
---

This page is non-normative.

## Design principles

- **Content, not behavior.** The format records what is to be learned and which answers are correct. How it is taught, displayed, graded, or scheduled belongs to applications.
- **A small core.** A feature enters the core only when a concrete use case needs it and independent implementations must agree on it.
- **Established standards first.** JSON, ZIP, CommonMark, BCP 47, SPDX identifiers, and registered media types are used instead of new conventions.
- **Predictable.** Two implementations reach the same verdict on the same package. Unknown core members are errors, not silently dropped content.
- **Safe to open.** A package is inert data: self-contained, bounded in size, with nothing to execute.
- **Readable.** The sources are text files that make sense in an editor and in a diff.

## In scope

- Reading material in Markdown, with images and audio.
- Choice, text, and number activities, each with an answer key and an optional explanation.
- Flat tags, and links from an activity to the material it draws on.
- Package metadata: identity, title, language, license, and attribution.
- Directory and ZIP forms of the same package.

## Non-goals

- Learner data: progress, responses, results, accounts.
- Scoring, partial credit, feedback timing, spaced repetition, adaptive sequencing.
- Layout, themes, and interaction widgets.
- Scripts, plug-ins, remote embeds, or any other active content.
- Course structure, prerequisites, curricula, and learning management integration.
- Subject-specific data models, such as lexical or grammatical records.
- Content distribution: registries, updates, synchronization, access control, and digital rights management. Anyone who can read a package can read its answer keys.

## Deferred

These may be added when a use case needs them: activities with several correct options, other activity types, required extensions, several content files, translations of one package, topic hierarchies, math typesetting, custom licenses and license expressions, per-asset licenses and credits, animation, and other media types.
