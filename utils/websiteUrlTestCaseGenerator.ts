const WebsiteUrlValidation = require('./websiteUrlValidation');

const RUN_ID = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function uniqueSlug(sequence) {
  return `gplurl-${RUN_ID}-${String(sequence).padStart(3, '0')}`;
}

function uniqueDomain(sequence, tld = 'com') {
  return `${uniqueSlug(sequence)}.${tld}`;
}

function pushCase(collection, caseDef) {
  collection.push({
    id: caseDef.id,
    label: caseDef.label,
    url: caseDef.url,
    rule: caseDef.rule,
    type: caseDef.type,
    expectedWebsiteContains: caseDef.expectedWebsiteContains,
    reason: caseDef.reason
  });
}

function buildPositiveCases() {
  const cases = [];
  let sequence = 1;

  const add = ({ label, url, rule, expectedWebsiteContains }: any) => {
    pushCase(cases, {
      id: `POS_${String(cases.length + 1).padStart(3, '0')}`,
      label,
      url,
      rule,
      type: 'positive',
      expectedWebsiteContains:
        expectedWebsiteContains ||
        WebsiteUrlValidation.stripProtocol(url).split('/')[0]
    });
  };

  for (let index = 0; index < 10; index += 1) {
    const domain = uniqueDomain(sequence++);
    add({ label: 'bare domain', url: domain, rule: 'bare-domain' });
  }

  for (let index = 0; index < 5; index += 1) {
    const domain = uniqueDomain(sequence++, 'co.uk');
    add({ label: 'multi-part TLD', url: domain, rule: 'multi-part-tld' });
  }

  for (let index = 0; index < 5; index += 1) {
    const slug = uniqueSlug(sequence++);
    add({
      label: 'hyphenated domain',
      url: `my-${slug}.com`,
      rule: 'hyphenated-domain'
    });
  }

  for (let index = 0; index < 8; index += 1) {
    const domain = uniqueDomain(sequence++);
    add({
      label: 'single path segment',
      url: `${domain}/blog`,
      rule: 'single-path'
    });
  }

  for (let index = 0; index < 10; index += 1) {
    const domain = uniqueDomain(sequence++);
    add({
      label: 'deep path segments',
      url: `${domain}/guides/topic/article-${index + 1}`,
      rule: 'deep-path'
    });
  }

  for (let index = 0; index < 7; index += 1) {
    const domain = uniqueDomain(sequence++);
    add({
      label: 'https protocol on publisher URL',
      url: `https://${domain}`,
      rule: 'https-protocol'
    });
  }

  for (let index = 0; index < 5; index += 1) {
    const domain = uniqueDomain(sequence++);
    add({
      label: 'subdomain prefix',
      url: `sub.${domain}`,
      rule: 'subdomain'
    });
  }

  return cases;
}

const NEGATIVE_TEMPLATES = [
  { count: 3, rule: 'special-char-at', label: 'special character @ in path', reason: 'special character @', build: (domain, variant) => `${domain}/test@site${variant}` },
  { count: 3, rule: 'space-in-path', label: 'space in path', reason: 'space', build: (domain, variant) => `${domain}/a\u00a0b${variant}` },
  { count: 2, rule: 'query-string', label: 'query string', reason: 'query string ?', build: (domain, variant) => `${domain}?ref=${variant}` },
  { count: 2, rule: 'hash-fragment', label: 'hash fragment', reason: 'hash #', build: (domain, variant) => `${domain}#section${variant}` },
  { count: 2, rule: 'space-in-domain', label: 'space in domain', reason: 'space in domain', build: (domain) => domain.replace('.', ' .') },
  { count: 3, rule: 'script-php', label: 'script extension in path', reason: 'dot inside path / script file', build: (domain, variant) => `${domain}/page${variant}.php` },
  { count: 3, rule: 'dot-in-path', label: 'dot inside path segment', reason: 'dot inside path', build: (domain, variant) => `${domain}/a.b${variant}` },
  { count: 3, rule: 'underscore-dots-path', label: 'underscore and dots in path', reason: 'underscore and dots in path', build: (domain, variant) => `${domain}/php/php_in.dsdfdfd${variant}.gggg` },
  { count: 3, rule: 'ip-address', label: 'IP address', reason: 'IP address', build: (_domain, variant) => `10.0.${variant}.1` },
  { count: 3, rule: 'ip-like-domain', label: 'IP-like domain', reason: 'IP-like domain', build: (_domain, variant) => `192.168.${variant}.com` },
  { count: 2, rule: 'trailing-dot-domain', label: 'trailing dot on domain', reason: 'trailing dot', build: (domain) => `${domain}.` },
  { count: 2, rule: 'trailing-dot-path', label: 'trailing dot on path', reason: 'trailing dot on path', build: (domain, variant) => `${domain}/php/phpintro${variant}.` },
  { count: 3, rule: 'dot-digits-path-end', label: 'dot and digits at path end', reason: 'dot + digits at end', build: (domain, variant) => `${domain}/php/phpintro.${1000 + variant}` },
  { count: 2, rule: 'dot-digits-suffix', label: 'dot digits path suffix', reason: 'dot + digits at end', build: (domain, variant) => `${domain}/page.${90 + variant}` },
  { count: 2, rule: 'index-html', label: 'index html file', reason: 'script / index file', build: (domain, variant) => `${domain}/index${variant}.html` },
  { count: 2, rule: 'asp-script', label: 'asp script file', reason: 'script file', build: (domain, variant) => `${domain}/default${variant}.asp` },
  { count: 2, rule: 'cgi-script', label: 'cgi script path', reason: 'hosting / script page', build: (domain, variant) => `${domain}/cgi-bin/test${variant}.cgi` },
  { count: 2, rule: 'hosting-placeholder', label: 'hosting placeholder page', reason: 'hosting placeholder page', build: (domain) => `${domain}/defaultwebpage` },
  { count: 3, rule: 'underscore-path', label: 'underscore in path', reason: 'underscore in path', build: (domain, variant) => `${domain}/hello_world${variant}` },
  { count: 3, rule: 'disallowed-percent', label: 'percent-encoded character', reason: 'disallowed character %', build: (domain, variant) => `${domain}/test%2F${variant}` }
];

function buildNegativeCases(startSequence = 51) {
  const cases = [];
  let sequence = startSequence;

  for (const template of NEGATIVE_TEMPLATES) {
    for (let variant = 1; variant <= template.count; variant += 1) {
      const domain = uniqueDomain(sequence++);
      const url = template.build(domain, variant);

      pushCase(cases, {
        id: `NEG_${String(cases.length + 1).padStart(3, '0')}`,
        label: template.label,
        url,
        rule: template.rule,
        type: 'negative',
        reason: template.reason
      });
    }
  }

  return cases;
}

function validateGeneratedCases(cases) {
  const errors = [];

  for (const testCase of cases) {
    const isValid = WebsiteUrlValidation.isValidPublisherWebsiteUrl(testCase.url);

    if (testCase.type === 'positive' && !isValid) {
      errors.push(`${testCase.id} expected valid but rules marked invalid: ${testCase.url}`);
    }

    if (testCase.type === 'negative' && isValid) {
      errors.push(`${testCase.id} expected invalid but rules marked valid: ${testCase.url}`);
    }
  }

  if (errors.length) {
    throw new Error(`Generated website URL cases failed validation:\n${errors.join('\n')}`);
  }
}

function generateWebsiteUrlTestCases(positiveCount = 50, negativeCount = 50) {
  const positiveCases = buildPositiveCases();
  const negativeCases = buildNegativeCases(positiveCases.length + 1);

  if (positiveCases.length !== positiveCount || negativeCases.length !== negativeCount) {
    throw new Error(
      `Expected ${positiveCount} positive and ${negativeCount} negative cases, got ${positiveCases.length} and ${negativeCases.length}`
    )}

  const cases = [...positiveCases, ...negativeCases];
  validateGeneratedCases(cases);

  return {
    runId: RUN_ID,
    generatedAt: new Date().toISOString(),
    total: cases.length,
    positiveCount: positiveCases.length,
    negativeCount: negativeCases.length,
    positiveCases,
    negativeCases,
    cases
  };
}

function generateUniqueValidPublisherUrl(strategy = 'deep-path', sequence = 9999) {
  const domain = uniqueDomain(sequence);
  const urlsByStrategy = {
    'bare-domain': domain,
    'multi-part-tld': uniqueDomain(sequence, 'co.uk'),
    'hyphenated-domain': `my-${uniqueSlug(sequence)}.com`,
    'single-path': `${domain}/blog`,
    'deep-path': `${domain}/guides/e2e/final-check`,
    'https-protocol': `https://${domain}`,
    subdomain: `sub.${domain}`
  };

  const websiteUrl = urlsByStrategy[strategy] || urlsByStrategy['deep-path'];

  return {
    runId: RUN_ID,
    websiteUrl,
    expectedWebsite: WebsiteUrlValidation.stripProtocol(websiteUrl).split('/')[0]
  };
}

module.exports = {
  generateWebsiteUrlTestCases,
  generateUniqueValidPublisherUrl,
  RUN_ID
};
