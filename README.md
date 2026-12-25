# LibreCoding

[![License](https://img.shields.io/badge/license-Apache%202.0-blue.svg)](LICENSE)
[![Status](https://img.shields.io/badge/status-early%20development-orange.svg)](#status)

**LibreCoding** is a platform and social network where people aged 9 and older, with no upper age limit,
learn and study programming at their own pace.

Built and maintained by **Atdev Dev**, a one-person organization.

- Repository: <https://github.com/Reaccionador2Jeje/LibreCoding>
- Maintainer: <https://github.com/Reaccionador2Jeje>

---

## Overview

LibreCoding brings *learning* and *community* into a single place. Instead of
juggling a course site, an editor and a chat app, learners get one platform where
they can study a language, practice it, show what they build and meet other
people who are learning the same thing.

The goal is simple: make learning to program free, accessible and social for
learners aged nine and older, regardless of background or experience.

## Vision

These are the pillars the project is being built around:

- **Learn** — structured lessons and exercises for any programming language, from
  first steps to more advanced topics.
- **Practice** — write and run code in the browser, no local setup required.
- **Share** — a social feed to publish projects, snippets and progress, and to get
  feedback from the community.
- **Connect** — profiles, follows and conversations with other learners and with
  people who already know the language you are studying.
- **Track** — progress, streaks and achievements that keep learners motivated.
- **Free and open** — the source code is public and licensed under Apache 2.0, so
  anyone can read it, learn from it, self-host it or improve it.

## Status

LibreCoding is in **early development**. The current repository contains a
static-site application with a central-account integration:

- Open `index.html` in a browser. The lessons, local IDE and community demo
  work without a build step. Optional browser runtimes download their pinned engines after confirmation.
- Learning progress, editor drafts and demo community posts still have a local-browser mode.
- The account client now integrates with **AtDev Accounts** using OpenID Connect Authorization Code + PKCE. The public client is `librecoding`; credentials are entered only on the AtDev Accounts origin.
- The shared community API and cross-device synchronization are still **not implemented**. Local demo posts must not be mistaken for a shared feed.

## Learning and the web IDE

The catalog contains **1,000 learning units in 27 courses**: 204 original, 336 from the second
edition and 460 new units across 115 topic modules. All previous IDs remain.
The new units teach concepts, prediction, debugging and project building.
New content includes explanations, code or pseudocode examples, a challenge and
a hint; 20 exercises additionally have automatic JavaScript tests. Courses
include Git, algorithms, game development, AI fundamentals, backend APIs,
defensive security and software projects. Age is not used as a content gate.

Open [the IDE](editor.html) or use a lesson's IDE link. Features include:

- Multiple local projects, nested file paths, open tabs, syntax highlighting,
  line numbers, search/replace, resizable panels and keyboard shortcuts.
- Create, rename, remove and import text files, export standard ZIP archives
  and back up/restore project metadata as JSON.
- JavaScript console programs run in a worker inside a sandboxed iframe with
  a timeout; HTML/CSS/classic scripts preview in a separate sandbox. Python
  uses an optional pinned Pyodide CDN runtime after explicit confirmation.
- SQLite, TypeScript transpilation, local ES modules and statement-level JS
  debugging through optional pinned runtimes. Lexical completion, visual blocks
  with drawing, single step and export to JavaScript/HTML.
- Optional Memer Core tutor via a user-configured chat endpoint with explicit
  permission to send a question or code.
- Project console commands (`help`, `ls`, `pwd`, `cat`, `open`, `run`, `check`, `clear`).
  This is not an OS terminal. The optional loopback-only Docker runner provides
  C/C++ and a registry for Rust, Go, Java, Ruby, PHP, Bash, Swift, C#, Kotlin
  and Assembly. It requires installed Docker images; not a public service.
  Start it with `python3 tools/runner/server.py` after preparing an image.
- Explicitly run an exercise's checks to mark completion in the existing local
  progress system. No age information or new account is collected.

The previous editor remains at [playground.html](playground.html), including its
legacy snippet route and local draft format. The new IDE redirects old
`editor.html?snippet=...` links to the classic editor and migrates existing
local playground drafts on first launch. No server or account behavior is
changed by this expansion.

Run the automated tests with `node --test tests/education-ide.test.cjs`.
For browser tests, start `python -m http.server 8765`, install Playwright Chromium,
and run `python tests/ide-browser.py` and `python tests/ide-runtimes.py`.
Test the local compiler with `python3 tests/native-runner-test.py`.
See [installation, privacy and IDE limitations](docs/education-ide.md).

## Accounts and shared services

The account interface lives in `cuenta.html`; `assets/js/accounts.js` connects it
to the AtDev Accounts OIDC issuer. The browser client uses PKCE (`S256`), checks
OAuth `state`, keeps tokens in the current tab's `sessionStorage`, and never
handles or stores account passwords. The callback is
`/LibreCoding/oauth/callback` and the public client ID is `librecoding`.

The AtDev Accounts deployment must allow the GitHub Pages origin
`https://reaccionador2jeje.github.io` in `ALLOWED_ORIGINS`. Its Render blueprint
contains that origin and the existing public OIDC client registration. A
blueprint/environment sync and a successful live login test are still required
before calling the integration production-verified.

Authentication does not magically create a community backend: posts and editor
drafts remain local until a separately deployed API with ownership checks,
moderation and persistent storage is implemented.

## Safety and privacy

LibreCoding is meant to be used by minors, so safety and privacy are treated as
requirements, not features:

- Accounts for underage learners are expected to work without exposing personal
  data publicly.
- Community features are meant to be moderated.
- A written privacy and safety policy will be published before the platform is
  opened to the public.

To report a security problem, read [`SECURITY.md`](SECURITY.md). Please report it
privately, never in a public issue.

## Contributing

Contributions, bug reports and ideas are welcome — especially from young
learners, since they are the people this platform is for.

Read [`CONTRIBUTING.md`](CONTRIBUTING.md) for the workflow, and
[`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) for the community rules.

In short:

1. Open an issue to discuss what you want to change.
2. Fork the repository and create a branch for your work.
3. Keep changes focused and describe them clearly in the pull request.

By submitting a contribution you agree that it is licensed under the Apache
License 2.0, as described in section 5 of the license.

## License

Copyright 2026 Atdev Dev

Licensed under the **Apache License, Version 2.0**. You may obtain a copy of the
License at:

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software distributed
under the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR
CONDITIONS OF ANY KIND, either express or implied. See the [`LICENSE`](LICENSE)
file for the full text and the [`NOTICE`](NOTICE) file for attribution notices.

## Trademarks

The Apache 2.0 license covers the code, but it does not grant permission to use
the **LibreCoding** name or logo (see section 6 of the license). If you fork the
project, please use a different name for your distribution.

---

Made with care by **Atdev Dev**.

## Walletie compatibility

Learning, lessons, practice, and essential community access remain free. Walletie may support optional achievement rewards, but credits must never gate learning.

Walletie V1 currently accepts AtDev Cloud HS256 tokens only; other identity systems need the documented SSO bridge first. See the [Walletie integration matrix](https://github.com/Reaccionador2Jeje/Walletie/blob/main/docs/INTEGRATION_MATRIX.md).
