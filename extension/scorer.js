// PhishGuard scorer
//
// scoreUrl() reads a link and returns a score plus plain-language reasons.
// It does not open the website, and this version does not use machine learning.
// The content script, the popup, and the Node tests all call this function.
//
// Students: edit BLOCKLIST and BRANDS below. Change the SCORE numbers if your
// team wants a clue to count more or less. A link is flagged at RISKY_SCORE.

(function () {
  // Points for each clue. A link is flagged when the total reaches RISKY_SCORE.
  // HIGH_SCORE is the same idea, but the warning looks more serious.
  const SCORE = {
    blocklist: 60,
    ipHost: 50,
    atSign: 50,
    brandImpersonation: 50,
    punycode: 45,
    manySubdomains: 35,
    shortener: 30,
    someSubdomains: 20,
    longUrl: 15,
    noHttps: 10,
  };

  const RISKY_SCORE = 30;
  const HIGH_SCORE = 45;
  const LONG_URL_LENGTH = 100;
  const SOME_SUBDOMAINS = 3;
  const MANY_SUBDOMAINS = 4;

  // Editable blocklist.
  // Add a hostname in quotes. The host and any subdomain are flagged.
  // Use practice names (.example is reserved and should not be a real site).
  // Example: 'practice-phish.example',
  const BLOCKLIST = [
    'totally-phishing.example',
  ];

  // Hosts that shorten a link so the destination stays hidden.
  // Delete a line if your team decides that service causes too many cautions.
  const SHORTENERS = [
    'bit.ly',
    'tinyurl.com',
    't.co',
    'goo.gl',
    'ow.ly',
    'is.gd',
    'buff.ly',
    'rebrand.ly',
    'tiny.cc',
    'cutt.ly',
    'rb.gy',
    'shorturl.at',
    't.ly',
    'bl.ink',
    'youtu.be',
  ];

  // Brands people get tricked into trusting.
  // keywords: names to watch for, after lookalike letters are rewritten.
  // domains: real sites whose main name is NOT just the keyword
  // (login.microsoftonline.com, image CDNs, and so on).
  // Subdomains are included: paypal.com also trusts www.paypal.com.
  //
  // Exact names on common endings are trusted too, even when they are not
  // listed. paypal.de and login.paypal.com are treated as real. paypal.example
  // is not, because .example is not a common ending.
  //
  // Copy a block to add a brand. Skip short everyday words (mail, office, live).
  // Those real sites are listed under Microsoft instead.
  const BRANDS = [
    {
      name: 'PayPal',
      keywords: ['paypal'],
      domains: ['paypal.com', 'paypal.me'],
    },
    {
      name: 'Google',
      keywords: ['google', 'gmail'],
      domains: [
        'google.com',
        'gmail.com',
        'youtube.com',
        'youtu.be',
        'googleusercontent.com',
        'googleapis.com',
        'gstatic.com',
        'ggpht.com',
        'googleadservices.com',
        'googlesyndication.com',
        'googletagmanager.com',
        'google-analytics.com',
        'googlevideo.com',
        'googlemail.com',
        'blogspot.com',
      ],
    },
    {
      name: 'YouTube',
      keywords: ['youtube'],
      domains: ['youtube.com', 'youtu.be', 'ytimg.com'],
    },
    {
      name: 'Microsoft',
      keywords: ['microsoft', 'outlook', 'hotmail', 'onedrive', 'sharepoint'],
      domains: [
        'microsoft.com',
        'microsoftonline.com',
        'office.com',
        'office.net',
        'office365.com',
        'live.com',
        'outlook.com',
        'hotmail.com',
        'sharepoint.com',
        'onedrive.com',
        'azure.com',
        'azureedge.net',
        'msn.com',
        'bing.com',
        'windows.com',
        'skype.com',
      ],
    },
    {
      name: 'Apple',
      keywords: ['apple', 'icloud'],
      domains: ['apple.com', 'icloud.com', 'cdn-apple.com', 'mzstatic.com'],
    },
    {
      name: 'Amazon',
      keywords: ['amazon'],
      domains: [
        'amazon.com',
        'amazonaws.com',
        'media-amazon.com',
        'ssl-images-amazon.com',
        'images-amazon.com',
        'amazon-adsystem.com',
      ],
    },
    {
      name: 'Facebook',
      keywords: ['facebook'],
      domains: ['facebook.com', 'fb.com', 'facebook.net', 'fbcdn.net', 'messenger.com'],
    },
    {
      name: 'Instagram',
      keywords: ['instagram'],
      domains: ['instagram.com', 'cdninstagram.com'],
    },
    {
      name: 'WhatsApp',
      keywords: ['whatsapp'],
      domains: ['whatsapp.com', 'whatsapp.net'],
    },
    {
      name: 'Netflix',
      keywords: ['netflix'],
      domains: ['netflix.com', 'nflxvideo.net', 'nflximg.net'],
    },
    {
      name: 'Chase',
      keywords: ['chase'],
      domains: ['chase.com'],
    },
    {
      name: 'Bank of America',
      keywords: ['bankofamerica', 'bofa'],
      domains: ['bankofamerica.com', 'bofa.com'],
    },
    {
      name: 'Wells Fargo',
      keywords: ['wellsfargo'],
      domains: ['wellsfargo.com'],
    },
    {
      name: 'LinkedIn',
      keywords: ['linkedin'],
      domains: ['linkedin.com', 'licdn.com'],
    },
    {
      name: 'Dropbox',
      keywords: ['dropbox'],
      domains: ['dropbox.com', 'dropboxusercontent.com'],
    },
    {
      name: 'Adobe',
      keywords: ['adobe'],
      domains: ['adobe.com'],
    },
    {
      name: 'Spotify',
      keywords: ['spotify'],
      domains: ['spotify.com', 'scdn.co'],
    },
    {
      name: 'Yahoo',
      keywords: ['yahoo'],
      domains: ['yahoo.com', 'yimg.com'],
    },
  ];

  // These endings belong to the company, so names under them are trusted.
  // blog.google is Google. A stranger cannot register a .google site.
  const BRAND_TLDS = new Set([
    'google', 'youtube', 'gmail', 'android', 'chrome',
    'apple', 'amazon', 'aws', 'microsoft', 'xbox', 'skype', 'windows', 'office', 'bing',
  ]);

  // Common real endings. An exact brand name on one of these is treated as real
  // (google.de, paypal.co.uk). Strange endings such as .example, .invalid, and .tk
  // are not in this set.
  const COMMON_ENDINGS = new Set([
    'com', 'org', 'net', 'edu', 'gov', 'mil', 'int', 'info', 'biz', 'io', 'me', 'co', 'us',
    'uk', 'de', 'fr', 'es', 'it', 'nl', 'be', 'ch', 'at', 'se', 'no', 'dk', 'fi', 'pt',
    'pl', 'cz', 'ie', 'ru', 'cn', 'jp', 'kr', 'in', 'au', 'nz', 'ca', 'br', 'mx', 'za',
    'sg', 'hk', 'tw', 'ar', 'cl',
    'co.uk', 'org.uk', 'ac.uk', 'gov.uk',
    'com.au', 'net.au', 'org.au',
    'co.jp', 'ne.jp', 'or.jp',
    'com.br', 'com.mx', 'com.sg', 'com.hk', 'com.tw', 'com.ar', 'com.tr', 'com.co',
    'co.nz', 'co.in', 'co.za',
  ]);

  const MULTI_PART_SUFFIXES = new Set([
    'co.uk', 'org.uk', 'ac.uk', 'gov.uk',
    'com.au', 'net.au', 'org.au',
    'co.jp', 'ne.jp', 'or.jp',
    'com.br', 'com.mx', 'com.sg', 'com.hk', 'com.tw', 'com.ar', 'com.tr', 'com.co',
    'co.nz', 'co.in', 'co.za',
  ]);

  // Extra words phishers glue onto a brand: paypal-secure, loginpaypal, myapple.
  const BAIT_WORDS = [
    'login', 'signin', 'signon', 'secure', 'security', 'account', 'accounts',
    'verify', 'verification', 'update', 'support', 'service', 'services',
    'alert', 'billing', 'wallet', 'unlock', 'password', 'auth', 'authenticate',
    'confirm', 'confirmation', 'suspended', 'locked', 'recovery', 'center', 'centre',
    'bank', 'banking', 'webscr', 'session', 'customer', 'help', 'online', 'app', 'apps',
    'mail', 'email', 'pay', 'payment', 'invoice', 'my', 'the', 'get', 'free', 'best',
    'official', 'team', 'info', 'pro', 'global', 'intl', 'web', 'user', 'users',
    'admin', 'ssl', 'notice', 'notification', 'refund', 'delivery', 'parcel',
    'package', 'tracking', 'track', 'order', 'orders', 'shop', 'store', 'id',
    'validate', 'validation', 'limited', 'portal', 'video', 'videos',
  ];

  // Letters from other alphabets that look like English letters in many fonts.
  const LOOKALIKE_LETTERS = {
    '\u0430': 'a', // Cyrillic a
    '\u0435': 'e', // Cyrillic e
    '\u043e': 'o', // Cyrillic o
    '\u0440': 'p', // Cyrillic er
    '\u0441': 'c', // Cyrillic es
    '\u0443': 'y', // Cyrillic u
    '\u0445': 'x', // Cyrillic ha
    '\u0456': 'i', // Cyrillic i
    '\u0455': 's', // Cyrillic dze
    '\u0458': 'j', // Cyrillic je
    '\u04bb': 'h', // Cyrillic shha
    '\u0261': 'g', // Latin script g
    '\u03b1': 'a', // Greek alpha
    '\u03bf': 'o', // Greek omicron
    '\u03c1': 'p', // Greek rho
    '\u03b5': 'e', // Greek epsilon
    '\u03b9': 'i', // Greek iota
    '\u03ba': 'k', // Greek kappa
    '\u03c4': 't', // Greek tau
    '\u03c5': 'u', // Greek upsilon
    '\u03bd': 'v', // Greek nu
  };

  function reason(id, weight, title, detail) {
    return { id: id, weight: weight, title: title, detail: detail };
  }

  function cleanHost(hostname) {
    let host = String(hostname || '').trim().toLowerCase();
    if (host.endsWith('.')) host = host.slice(0, -1);
    if (host.startsWith('[') && host.endsWith(']')) host = host.slice(1, -1);
    return host;
  }

  function hostMatchesDomain(hostname, domain) {
    const host = cleanHost(hostname);
    const dom = cleanHost(domain);
    if (!host || !dom) return false;
    return host === dom || host.endsWith('.' + dom);
  }

  function isIpHost(hostname) {
    const host = cleanHost(hostname);
    if (!host) return false;
    if (host.includes(':')) return true;
    const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
    if (!match) return false;
    return match.slice(1).every(function (part) {
      return Number(part) <= 255;
    });
  }

  // The "main name" is the label just before the ending.
  // login.paypal.co.uk -> main name paypal, ending co.uk.
  function getRegistrable(hostname) {
    const host = cleanHost(hostname);
    const labels = host.split('.').filter(Boolean);
    if (labels.length < 2) {
      return { registrable: host, sld: host, tld: '' };
    }
    const lastTwo = labels.slice(-2).join('.');
    if (labels.length >= 3 && MULTI_PART_SUFFIXES.has(lastTwo)) {
      return {
        registrable: labels.slice(-3).join('.'),
        sld: labels[labels.length - 3],
        tld: lastTwo,
      };
    }
    return {
      registrable: lastTwo,
      sld: labels[labels.length - 2],
      tld: labels[labels.length - 1],
    };
  }

  function isListedDomain(hostname) {
    for (let i = 0; i < BRANDS.length; i++) {
      const domains = BRANDS[i].domains;
      for (let j = 0; j < domains.length; j++) {
        if (hostMatchesDomain(hostname, domains[j])) return true;
      }
    }
    return false;
  }

  function isBrandTld(hostname) {
    const labels = cleanHost(hostname).split('.').filter(Boolean);
    if (labels.length < 2) return false;
    return BRAND_TLDS.has(labels[labels.length - 1]);
  }

  function exactBrandOnCommonEnding(hostname) {
    const info = getRegistrable(hostname);
    if (!info.sld || !COMMON_ENDINGS.has(info.tld)) return false;
    return BRANDS.some(function (brand) {
      return brand.keywords.some(function (keyword) {
        return keyword.length >= 4 && keyword.toLowerCase() === info.sld;
      });
    });
  }

  function isOfficialHost(hostname) {
    if (isIpHost(hostname)) return false;
    return isListedDomain(hostname) || isBrandTld(hostname) || exactBrandOnCommonEnding(hostname);
  }

  function subdomainCount(hostname) {
    if (isIpHost(hostname)) return 0;
    let labels = cleanHost(hostname).split('.').filter(Boolean);
    if (labels[0] === 'www') labels = labels.slice(1);
    if (labels.length < 2) return 0;
    const info = getRegistrable(labels.join('.'));
    const endingParts = info.registrable ? info.registrable.split('.').filter(Boolean).length : 0;
    return Math.max(0, labels.length - endingParts);
  }

  function isBlocklisted(hostname) {
    const host = cleanHost(hostname);
    return BLOCKLIST.some(function (entry) {
      return hostMatchesDomain(host, entry);
    });
  }

  function isShortener(hostname) {
    const host = cleanHost(hostname);
    if (isIpHost(host)) return false;
    return SHORTENERS.some(function (entry) {
      return hostMatchesDomain(host, entry);
    });
  }

  function mentionsPunycode(hostname, raw, extra) {
    const labels = cleanHost(hostname).split('.');
    if (labels.some(function (label) { return label.startsWith('xn--'); })) return true;
    const blob = (String(raw || '') + ' ' + String(extra || '')).toLowerCase();
    return blob.includes('xn--');
  }

  // Rewrite trick letters so paypa1, micr0soft, and a Cyrillic "a" can match.
  function normalizeLabel(label) {
    let text = String(label || '').toLowerCase();
    if (!text) return '';
    let folded = '';
    for (const ch of text) folded += LOOKALIKE_LETTERS[ch] || ch;
    text = folded;
    text = text.replace(/rn/g, 'm').replace(/vv/g, 'w');
    text = text.replace(/0/g, 'o').replace(/1/g, 'l').replace(/3/g, 'e');
    text = text.replace(/4/g, 'a').replace(/5/g, 's').replace(/7/g, 't');
    // i, l, and 1 often look the same. 1 already became l above.
    text = text.replace(/i/g, 'l');
    text = text.replace(/[-_]/g, '');
    return text;
  }

  function isBaitExtra(extra) {
    if (!extra) return false;
    for (let i = 0; i < BAIT_WORDS.length; i++) {
      // Use the same letter rewriting as the hostname, or "login" (which
      // contains i) would not match a label that was already rewritten.
      const word = normalizeLabel(BAIT_WORDS[i]);
      if (!word) continue;
      if (extra === word) return true;
      // Longer bait words can have more text glued on (securelogin).
      // Short ones must match exactly so "id" does not match "idea".
      if (word.length >= 4 && extra.startsWith(word)) return true;
    }
    return false;
  }

  function isBaitWrap(normalizedLabel, normalizedKeyword) {
    if (!normalizedKeyword || normalizedLabel === normalizedKeyword) return false;
    if (normalizedLabel.startsWith(normalizedKeyword)) {
      return isBaitExtra(normalizedLabel.slice(normalizedKeyword.length));
    }
    if (normalizedLabel.endsWith(normalizedKeyword)) {
      return isBaitExtra(normalizedLabel.slice(0, -normalizedKeyword.length));
    }
    return false;
  }

  // Punycode stores special letters in an ASCII label that starts with xn--.
  // Browsers may hand us either form. Decode xn-- so the brand check can see
  // the real letters (a Cyrillic "a" inside "paypal", for example).
  function decodePunycode(input) {
    const base = 36;
    const tmin = 1;
    const tmax = 26;
    const skew = 38;
    const damp = 700;
    const initialBias = 72;
    const initialN = 128;
    const output = [];
    let basicEnd = input.lastIndexOf('-');
    if (basicEnd < 0) basicEnd = 0;
    for (let i = 0; i < basicEnd; i++) {
      if (input.charCodeAt(i) >= 128) return '';
      output.push(input.charAt(i));
    }
    let index = basicEnd > 0 ? basicEnd + 1 : 0;
    let n = initialN;
    let bias = initialBias;
    let i = 0;
    while (index < input.length) {
      const oldi = i;
      let w = 1;
      for (let k = base; ; k += base) {
        if (index >= input.length) return '';
        const code = input.charCodeAt(index++);
        let digit = base;
        if (code >= 48 && code <= 57) digit = code - 22;
        else if (code >= 65 && code <= 90) digit = code - 65;
        else if (code >= 97 && code <= 122) digit = code - 97;
        if (digit >= base) return '';
        if (digit > (Number.MAX_SAFE_INTEGER - i) / w) return '';
        i += digit * w;
        const t = k <= bias ? tmin : k >= bias + tmax ? tmax : k - bias;
        if (digit < t) break;
        if (w > Number.MAX_SAFE_INTEGER / (base - t)) return '';
        w *= base - t;
      }
      const outLen = output.length + 1;
      bias = adaptPunycode(i - oldi, outLen, oldi === 0, damp, skew, base, tmin);
      if (outLen > Number.MAX_SAFE_INTEGER) return '';
      n += Math.floor(i / outLen);
      i %= outLen;
      if (n > 0x10ffff) return '';
      output.splice(i, 0, String.fromCodePoint(n));
      i += 1;
    }
    return output.join('');
  }

  function adaptPunycode(delta, numPoints, firstTime, damp, skew, base, tmin) {
    let next = firstTime ? Math.floor(delta / damp) : delta >>> 1;
    next += Math.floor(next / numPoints);
    const limit = ((base - tmin) * 26) >>> 1;
    let k = 0;
    while (next > limit) {
      next = Math.floor(next / (base - tmin));
      k += base;
    }
    return k + Math.floor((base - tmin + 1) * next / (next + skew));
  }

  function hostnameForBrandCheck(hostname) {
    return cleanHost(hostname).split('.').map(function (label) {
      if (!label.startsWith('xn--')) return label;
      const decoded = decodePunycode(label.slice(4));
      return decoded || label;
    }).join('.');
  }

  function oneLetterOff(left, right) {
    if (!left || !right || left.length !== right.length || left === right) return false;
    let differences = 0;
    for (let i = 0; i < left.length; i++) {
      if (left[i] !== right[i]) differences += 1;
      if (differences > 1) return false;
    }
    return differences === 1;
  }

  function keywordEntries() {
    const entries = [];
    BRANDS.forEach(function (brand) {
      brand.keywords.forEach(function (keyword) {
        const normalized = normalizeLabel(keyword);
        if (normalized.length >= 4) {
          entries.push({ brand: brand, keyword: keyword, norm: normalized });
        }
      });
    });
    entries.sort(function (a, b) { return b.norm.length - a.norm.length; });
    return entries;
  }

  function findBrandImpersonation(hostname) {
    if (isIpHost(hostname) || isOfficialHost(hostname)) return null;
    const host = cleanHost(hostname);
    const info = getRegistrable(host);

    for (let i = 0; i < BRANDS.length; i++) {
      const brand = BRANDS[i];
      for (let j = 0; j < brand.keywords.length; j++) {
        const keyword = brand.keywords[j].toLowerCase();
        if (keyword.length >= 4 && keyword === info.sld) {
          return { brand: brand, keyword: keyword, how: 'unusual-ending' };
        }
      }
    }

    const labels = host.split('.').filter(function (label) {
      return label && label !== 'www';
    }).map(function (label) {
      return {
        raw: label,
        norm: normalizeLabel(label),
        tokens: label.split(/[-_]+/).filter(Boolean).map(normalizeLabel),
      };
    });

    const entries = keywordEntries();
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      for (let j = 0; j < labels.length; j++) {
        const item = labels[j];
        if (!item.norm) continue;
        if (item.norm === entry.norm || item.tokens.indexOf(entry.norm) !== -1) {
          return { brand: entry.brand, keyword: entry.keyword, how: 'lookalike' };
        }
        if (isBaitWrap(item.norm, entry.norm)) {
          return { brand: entry.brand, keyword: entry.keyword, how: 'lookalike' };
        }
        if (entry.norm.length >= 6 && oneLetterOff(item.norm, entry.norm)) {
          return { brand: entry.brand, keyword: entry.keyword, how: 'one-letter' };
        }
      }
    }
    return null;
  }

  function brandReason(hit) {
    const usual = hit.brand.domains[0] || (hit.keyword + '.com');
    if (hit.how === 'unusual-ending') {
      return reason(
        'brand-impersonation',
        SCORE.brandImpersonation,
        'The name "' + hit.keyword + '" is on an unusual ending',
        'The main name matches ' + hit.brand.name + ', but the ending is not a common one like .com or .de. The usual site is ' + usual + '. A strange ending can be a copy.'
      );
    }
    if (hit.how === 'one-letter') {
      return reason(
        'brand-impersonation',
        SCORE.brandImpersonation,
        'This name is one letter off from ' + hit.brand.name,
        'The site name is almost ' + hit.brand.name + ', but one letter is different. The usual site is ' + usual + '. Read it slowly, one letter at a time.'
      );
    }
    return reason(
      'brand-impersonation',
      SCORE.brandImpersonation,
      'This looks like a fake ' + hit.brand.name + ' site',
      'The name imitates ' + hit.brand.name + ', but it is not a ' + hit.brand.name + ' domain we trust (' + usual + '). Watch for an extra word, a swapped letter, rn that looks like m, or a number that looks like a letter (1 instead of l, 0 instead of o).'
    );
  }

  function emptyResult(input) {
    return {
      url: String(input == null ? '' : input),
      hostname: '',
      score: 0,
      level: 'safe',
      risky: false,
      reasons: [],
    };
  }

  // Score one URL. extraText is optional (the raw href attribute) so a punycode
  // link is still noticed if the browser rewrites the hostname.
  function scoreUrl(input, extraText) {
    if (input == null) return emptyResult(input);
    const raw = String(input).trim();
    if (!raw) return emptyResult(raw);

    let parsed;
    try {
      parsed = new URL(raw);
    } catch (err) {
      return emptyResult(raw);
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return emptyResult(raw);
    }

    const hostname = cleanHost(parsed.hostname);
    const reasons = [];

    if (isBlocklisted(hostname)) {
      reasons.push(reason(
        'blocklist',
        SCORE.blocklist,
        'This site is on the PhishGuard blocklist',
        'Your team added this hostname in extension/scorer.js. Open that file to add or remove practice names.'
      ));
    }

    if (isIpHost(hostname)) {
      reasons.push(reason(
        'ip-host',
        SCORE.ipHost,
        'The address is a raw number',
        'This link uses a number address instead of a name like paypal.com. Banks and email sites do not ask you to sign in at a raw number address.'
      ));
    }

    if (parsed.username || parsed.password) {
      reasons.push(reason(
        'at-sign',
        SCORE.atSign,
        'There is an @ in the link',
        'Everything before the @ can be a disguise. The browser really opens the site after the @. Read that site name before you continue.'
      ));
    }

    if (mentionsPunycode(hostname, raw, extraText)) {
      reasons.push(reason(
        'punycode',
        SCORE.punycode,
        'The site name uses punycode (xn--)',
        'xn-- is a code for special letters. It can make a fake site look like a real brand when those letters are shown in the address bar.'
      ));
    }

    const brandHit = findBrandImpersonation(hostnameForBrandCheck(hostname));
    if (brandHit) reasons.push(brandReason(brandHit));

    if (isShortener(hostname)) {
      reasons.push(reason(
        'shortener',
        SCORE.shortener,
        'This is a shortened link',
        'A short link hides the real destination until it is opened. People also use short links for real sites, so this is a caution, not proof. Ask where it goes before you trust it.'
      ));
    }

    const extraParts = subdomainCount(hostname);
    if (extraParts >= MANY_SUBDOMAINS) {
      reasons.push(reason(
        'subdomains',
        SCORE.manySubdomains,
        'This name has a lot of extra parts',
        'Lots of words and dots can hide the real website at the end of the name. Read the ending (like example.com), not only the first word.'
      ));
    } else if (extraParts >= SOME_SUBDOMAINS) {
      reasons.push(reason(
        'subdomains',
        SCORE.someSubdomains,
        'This name has several extra parts',
        'Several words before the real ending can hide where the link goes. Read the last part of the name, not only the beginning.'
      ));
    }

    if (parsed.href.length >= LONG_URL_LENGTH) {
      reasons.push(reason(
        'long-url',
        SCORE.longUrl,
        'This link is very long',
        'A very long link can hide the real destination in extra text. Length alone is only a small clue. PhishGuard looks for other clues too.'
      ));
    }

    if (parsed.protocol !== 'https:') {
      reasons.push(reason(
        'no-https',
        SCORE.noHttps,
        'The link does not use HTTPS',
        'HTTPS is the lock icon in the address bar. Sign-in pages for banks and email should use https://. A missing lock is a small clue, not proof by itself.'
      ));
    }

    const score = reasons.reduce(function (sum, item) { return sum + item.weight; }, 0);
    let level = 'safe';
    if (score >= HIGH_SCORE) level = 'high';
    else if (score >= RISKY_SCORE) level = 'caution';

    return {
      url: parsed.href,
      hostname: hostname,
      score: score,
      level: level,
      risky: score >= RISKY_SCORE,
      reasons: reasons,
    };
  }

  const api = {
    scoreUrl: scoreUrl,
    BLOCKLIST: BLOCKLIST,
    BRANDS: BRANDS,
    SHORTENERS: SHORTENERS,
    SCORE: SCORE,
    RISKY_SCORE: RISKY_SCORE,
    HIGH_SCORE: HIGH_SCORE,
    LONG_URL_LENGTH: LONG_URL_LENGTH,
  };

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  const root = typeof globalThis !== 'undefined' ? globalThis : window;
  root.PhishGuardScorer = api;
})();
