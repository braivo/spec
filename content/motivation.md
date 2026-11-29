---
title: Motivation
---

Learning content tends to live inside the application that created it. Moving a set of vocabulary notes and questions elsewhere usually means converting it, and often losing pictures, explanations, or the knowledge of which answers are correct.

Braivo aims at one narrow job: a package of reading material and questions that

- a person or an AI agent can write in a text editor;
- a developer can import without an educational runtime, a database engine, or running code from the package;
- states which answers are correct, and leaves teaching, scoring, and scheduling to the application;
- keeps its meaning when it is zipped, unzipped, versioned in Git, or imported by another application.

## Existing formats

Several established formats cover parts of this ground, and some cover far more of it than Braivo ever will. If one of them fits your need, use it. The descriptions below summarize each format's own documentation.

| Format | What its documentation describes |
| --- | --- |
| [QTI 3.0](https://www.imsglobal.org/spec/qti/v3p0/oview/) (1EdTech) | Exchange and storage of assessment content: questions, tests, and results reports, including scoring and response processing, with an XML binding. |
| SCORM 2004 (ADL) | Course packages described by an [`imsmanifest.xml` manifest](https://github.com/adlnet/SCORM-2004-4ed-Test-Suite/blob/master/software_development/TestSuite/CTS_Readme/manifestIntro.html), whose content talks to a learning management system through a [JavaScript API](https://github.com/adlnet/SCORM-to-xAPI-Wrapper). |
| [H5P](https://h5p.org/documentation/developers/h5p-specification) | Interactive content in a ZIP file that can carry the code libraries needed to run it. |
| [EPUB 3.3](https://www.w3.org/TR/epub-33/) (W3C) | Distribution and interchange of digital publications and documents. |
| [Anki packages](https://docs.ankiweb.net/exporting.html) | Cards, notes, note types, and media, optionally with scheduling data. Cards are laid out by [HTML templates](https://docs.ankiweb.net/templates/intro.html). |
| [Moodle GIFT](https://docs.moodle.org/en/GIFT_format) | A plain text format for importing questions of several types, including multiple choice, true/false, short answer, matching, numerical, and essay. |

Compared with QTI in particular, Braivo does much less: three activity types, no scoring, no tests, and no results. What it offers in exchange is a small JSON model in which reading material and questions sit side by side, with closed rules for what a package may contain. Whether that trade is worth a new format is what draft 0.1 is meant to find out.

This version defines no conversion to or from any of these formats.
