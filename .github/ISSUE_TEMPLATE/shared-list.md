---
name: Shared list suggestion
about: Ask maintainers to add a hostname to the shared phishing list or the shared safe list
title: "Shared list: "
labels: list-suggestion
---

## Suggestion

- Hostname:
- List: phishing or safe
- Why I think this is right:

(Write one or two sentences. Do not paste a classmate's private mail.)

## For maintainers

Review this before editing files. PhishGuard does not add the hostname by itself.

If you agree, add it to `data/phishing.json` or `data/safe.json`, and to the matching file in `extension/data/`. Keep the two copies the same. The unit test checks that they match.

Use a practice or reserved name such as `.example` unless a teacher has agreed the real hostname belongs on the list. Do not merge a joke report about a real person's site.
