# PhishGuard

PhishGuard is a Chrome extension for a the Creekside Highschool cybersecurity academy innovation project (2026-27). The members of the project are as such: Zichen Xu, Sohan lolla, Shyam Shiva, Srihan Taduri, Rushil Rajagopal, Nathan Tran. It reads links on a page, flags ones that *look* like phishing, and explains the clues in plain language. The checks run on your computer. This starter does not upload links anywhere.

It is a teaching tool, not a promise. A flagged link can still be safe. A quiet link can still be a scam. When you are unsure, go back and ask a trusted person.

There is no build step. The files in `extension/` are the extension.

## Updates

The version in `extension/manifest.json` is the one Chrome shows on the extension card. After you pull new code, reload PhishGuard on `chrome://extensions`, then refresh the page.

### Version 0.2.0 — Check selected text

Highlight words on a page, right-click, and choose **Check with PhishGuard**. The extension looks for web addresses in what you selected, including a bare name like `paypa1.example` that does not start with `http://`. A card on the page lists each address, the risk level, and the reasons in plain language. If the selection has no address, the card says **No URL found**.

Risky addresses written as plain text (not a blue link) also get a light dotted underline.

**Try it.** On the practice page, find **Check selected text**. Select that sentence, right-click, and choose **Check with PhishGuard**. You should see three results: the PayPal lookalike, the real PayPal link, and the short link. The lookalike in the next paragraph should already have a dotted underline.

### Version 0.3.0 — Personal report and safe buttons

Right-click a link and choose **Report as phishing** or **Mark as safe**. The popup has the same buttons. This version also tried a shared class list and a GitHub suggestion. Version 0.5.0 removed both. Use the 0.5.0 steps below.

### Version 0.5.0 — Lists are personal only

Each person keeps their own safe list and report list in their own browser. There is no class-wide list and no GitHub button. Nothing is uploaded.

- **Mark as safe** always allows that site, even when the automatic clues look bad.
- **Report as phishing** always flags that site, even when the automatic clues look fine.
- If you do both for the same site, the latest click is the one that is saved.
- The lists are stored with `chrome.storage.local` on this computer. Another browser does not see them until you move a backup file.

Open **Your lists** from the popup, or right-click the PhishGuard icon and choose **Options**. You can type a site name, remove one, export a JSON backup, or import that file on another browser.

**Try it.** On the practice page, under **Your lists**:

- `amazom.example` starts flagged because it is one letter off Amazon. Right-click it and choose **Mark as safe**. The outline should go away.
- `club-news.example` starts plain. Right-click it and choose **Report as phishing**, or type `club-news.example` on the options page and add it to the report list. An outline should appear.
- Open **Your lists** and confirm the names are there. Export the file if you want a backup.

Reload the extension if a right-click item is missing. Remove practice marks on the options page when you are done, or this browser will remember them.

### Version 0.4.0 — Practice inbox

When an email is open on mail.google.com, PhishGuard reads the links already on the screen. It does not sign in and it does not use Gmail’s API. If the visible words look like one site but the link opens another, that is an extra warning. If the sender’s address looks like a fake brand, the banner says so. A banner at the top of the open message sums this up. If Gmail’s layout changes and the banner cannot find the message, the normal link outlines still work.

We cannot log in to a real Gmail account from this project. Use the practice inbox instead.

**Try it.** With `npm run test-page` running, open [http://localhost:8765/test/mock-gmail.html](http://localhost:8765/test/mock-gmail.html).

- The first message is from `security@paypa1.example`. The banner should say the sender looks risky.
- The PayPal-looking link opens `paypa1.example`. The Microsoft-looking link opens `example.com`. Both should be flagged because the words and the real site do not match.
- “Your Amazon order” and the real Google link should stay plain.
- Click **Open a calm message**. The banner should say nothing risky showed up.

## Install it in Chrome

1. Install [Google Chrome](https://www.google.com/chrome/) (or another Chromium browser that supports Manifest V3, such as Edge).
2. Open `chrome://extensions`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked**.
5. Select the **`extension`** folder inside this project. Do not select the whole project folder. If Chrome says the manifest is missing, you picked the wrong folder.
6. Pin PhishGuard so you can see the badge: click the puzzle-piece icon in the toolbar, then the pin next to PhishGuard.

After you change the code, come back to `chrome://extensions` and click the reload icon on the PhishGuard card. Then refresh the web page.

## Try the practice page

The practice page mixes real, ordinary links with **fake** risky links. The fake ones use reserved names such as `.example` and documentation IP addresses like `192.0.2.55`. They are not real phishing sites. Do not replace them with real scam links.

### Easy way (recommended)

In the project folder, run:

```bash
npm run test-page
```

Leave that window open. In Chrome, go to:

[http://localhost:8765/test/test-page.html](http://localhost:8765/test/test-page.html)

`npm` just starts a tiny local web server. You need Node.js 18 or newer for the tests. The page itself is plain HTML.

What you should see:

- Real links (PayPal, Google, Apple, Amazon, Wikipedia, and an `http://example.com` link) stay plain.
- Fake links get a **red** outline (high risk) or an **orange** outline (caution).
- Hover a flagged link for a short tooltip. Click it and PhishGuard asks you to confirm. Choose **Go back**.
- The toolbar badge shows how many flagged links are on the tab. Click the icon for the full reasons.
- Click **Add a new link**. A fake Chase link should light up, and the real Chase link should not, without a refresh. That is the same idea as Gmail adding links when you open a message.

The short `bit.ly` link is a real shortening service, not a practice domain. It is there so you can see the caution. Choose **Go back**. Do not open it.

### If you open the file directly

You can also double-click `test/test-page.html`. The address will start with `file://`. Chrome blocks extensions on those pages until you allow it:

1. Open `chrome://extensions`.
2. Click **Details** on PhishGuard.
3. Turn on **Allow access to file URLs**.
4. Refresh the practice page.

The local server above does not need that switch.

## Run the unit tests

```bash
npm test
```

That runs the Node test files in `test/` with Node’s built-in test runner. No extra packages. The labeled URLs live in `test/samples.js`. Selected text is tested in `test/extract.test.js`, lists in `test/lists.test.js`, and email mismatches in `test/gmail.test.js`. Add a test when you add a clue, then run `npm test` again.

## Project structure

```
phishguard/
├── README.md                 this guide
├── package.json              npm test and npm run test-page
├── extension/                load THIS folder in Chrome
│   ├── manifest.json         Manifest V3: name, permissions, files
│   ├── scorer.js             the points and the blocklist (edit this)
│   ├── extract.js            finds addresses in selected text
│   ├── lists.js              personal safe and report lists
│   ├── gmail.js              link-text mismatches and sender checks
│   ├── options.html          add, view, remove, export, import your lists
│   ├── content.js            highlights links, tooltip, confirm click
│   ├── content.css           the red and orange outlines
│   ├── background.js         per-tab badge count
│   ├── popup.html            the toolbar popup
│   ├── popup.js
│   ├── popup.css
│   └── icons/
└── test/
    ├── samples.js            labeled practice URLs
    ├── scorer.test.js        unit tests for the scorer
    ├── extract.test.js       unit tests for selected text
    ├── lists.test.js         unit tests for list overrides
    ├── gmail.test.js         unit tests for email mismatches
    ├── test-page.html        the practice page
    └── mock-gmail.html       a fake inbox, not real Gmail
```

## How scoring works

`scoreUrl()` in `extension/scorer.js` looks at the address only. It does not open the site. Each clue adds points. **30 or more** flags the link. **45 or more** is high risk (red). Under 45 but at least 30 is a caution (orange).

| Clue | Points | By itself |
| --- | ---: | --- |
| Hostname is on the blocklist | 60 | High risk |
| Raw IP address (`192.0.2.55`) | 50 | High risk |
| `@` in the site part of the link | 50 | High risk |
| Pretending to be a known brand | 50 | High risk |
| Punycode (`xn--`) | 45 | High risk |
| 4 or more extra name parts | 35 | Caution |
| Known short link (`bit.ly`, `t.co`, …) | 30 | Caution |
| 3 extra name parts | 20 | No |
| Very long link (100+ characters) | 15 | No |
| No HTTPS | 10 | No |

Small clues can stack. `http://a.b.c.example.com/page` is only “several extra parts” (20) plus “no HTTPS” (10), which is exactly 30, so it is a caution. `http://example.com/welcome` is only 10, so it is not flagged.

Your personal lists are checked before those clues. A site you marked safe is always allowed. A site you reported is always flagged. The lists live in this browser (`chrome.storage.local`). They are not a class list.

### Brand names, without the false alarms

Phishers copy names like PayPal and Microsoft. A careless check also flags the real sites. PhishGuard treats a host as real when any of these is true:

1. The host is in that brand’s `domains` list, or it is a subdomain of one. `login.paypal.com` is covered by `paypal.com`. So is `evil.paypal.com`. This starter trusts subdomains of a real brand instead of flagging them.
2. The last label is a brand ending the company controls, such as `.google` (`blog.google`).
3. The **main name** is exactly the keyword and the ending is a common one. The main name is the piece just before the ending: in `login.paypal.co.uk` the main name is `paypal` and the ending is `co.uk`. That is why `paypal.de` and `google.co.uk` stay quiet.

It flags a brand lookalike when the host is not real and a piece of the name:

- matches the brand after trick letters are rewritten (`paypa1` → paypal, `micr0soft` → microsoft, `arnazon` → amazon, a Cyrillic “a” that looks like an English “a”), or
- is the brand between hyphens (`paypal-secure-login`), or
- is the brand glued to a bait word (`securepaypal`, `mypaypal`), or
- is one letter off a brand of 6+ letters (`amazom`).

An exact brand on a strange ending is also flagged (`paypal.example`). Endings such as `.example`, `.invalid`, and `.tk` are not in the common list. `.zip` is left out on purpose, because those links are easy to confuse with file names.

The path and the query string are not checked for brand names. `https://www.google.com/search?q=paypal` is a real Google link.

### Edit the blocklist or the brands

1. Open `extension/scorer.js`.
2. The **blocklist** is the `BLOCKLIST` array near the top. Add a hostname in quotes, with a comma. Subdomains count too.
3. To trust a real site that got flagged, add the domain to that brand’s `domains` list. To watch a new brand, copy a whole brand block.
4. Save, reload the extension, refresh the page.

Use practice names you control, or reserved names like `.example`. Do not add a real person’s site as a joke.

Very short or everyday words (`office`, `live`, `mail`, `irs`) are not keywords, because they show up in harmless names. The real `office.com` and `live.com` hosts are still listed under Microsoft so those sites stay quiet. A fake `office-login` site is a gap you can close later by adding a keyword.

### Known rough edges

- Any `xn--` name is flagged, including a real site that uses letters outside basic English (a city name like München). If that is too noisy, lower `SCORE.punycode`.
- Short links hide the destination, so they are a caution even when people use them for real sites. Delete a host from `SHORTENERS` if the caution gets in the way.
- A shop named `apple-farm.example` can be flagged because `apple` is a keyword. Write those down and add the real domain if you need to.

## Team roles

Four people, one project. Trade jobs if you want, but someone should own each of these.

1. **Research lead.** Learns how real phishing links are built, using news and official explainers (FTC, CISA), not by attacking anyone. Keeps the brand list, the bait words, and the plain-language reasons honest. Decides which clues are worth points.
2. **Lists lead.** The team chose rules and personal lists instead of a machine-learning model. This person explains how “mark as safe” and “report as phishing” work, and reminds the class that each browser keeps its own lists. Does not collect classmates’ mail.
3. **Developer.** Owns `extension/`: the scorer, the content script, the badge, and the popup. Keeps it plain JavaScript so the rest of the team can read it. No build step unless the whole team agrees.
4. **Testing and outreach lead.** Runs `npm test` and the practice page. Tries the extension with students and older adults. Writes down false alarms (real sites that were flagged) and misses (fakes that were quiet). Outreach means teaching people how to spot scams. It does not mean sending phishing mail.

## Roadmap

### Phase 1 — rules in the browser

Heuristic checks, a practice page, and unit tests. Version 0.2.0 adds “Check with PhishGuard” for selected text. The team is not training a machine-learning model. New warnings stay rule-based, with lists a person can read.

### Still ahead

- **Personal lists.** Done in version 0.5.0. Each browser keeps its own safe list and report list. There is no shared list.
- **Gmail-style scanning.** Done in version 0.4.0 for the open message on screen. It still does not sign in to Gmail.

### After that

A Firefox build, a classroom slide that shows one clue at a time, or a way for the testing lead to export “this real site was flagged” without copying the whole browsing history.

## Privacy

PhishGuard scores links inside the browser. It does not send the address to a server, does not read your email password, and does not track other sites in the background. Your safe list and report list stay in `chrome.storage.local` on this computer. The Gmail check only reads the message already open on the screen. The badge and the popup only know what the content script reported for that tab.

## What this version does not do

- It does not stop you from opening a link. It asks first. You can still choose **Open it anyway**.
- It does not see links drawn inside pictures, or links inside a closed shadow tree on the page.
- It does not run on `chrome://` pages or the Chrome Web Store. Chrome blocks extensions there.
- It does not prove a page is safe.
