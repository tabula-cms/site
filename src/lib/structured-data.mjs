// Structured data (schema.org JSON-LD) of the product pages, and the texts of robots.txt and llms.txt: pure functions,
// tested in test/structured-data.test.mjs. Every number comes from src/config/offer.mjs; nothing here is typed by hand
// that a page also says. The brand is «Табула» (the mark's own spelling) with «Tabula» as the other name, so a search for
// either finds the same organisation.

export const BRAND = Object.freeze({ name: 'Табула', alternateName: 'Tabula' });

/** A page's <title>: its own search title, or «{H1} — Табула»; the brand is not added twice. */
export function pageTitle(title, seoTitle) {
	if (seoTitle) return seoTitle;
	return /Табул|Tabula/.test(title) ? title : `${title} — ${BRAND.name}`;
}

/** The site's root URL with a trailing slash, e.g. `https://tabula.org.ua/`. */
export function rootUrl(site, base = '/') {
	const b = base.endsWith('/') ? base : `${base}/`;
	return new URL(b, site).href;
}

/** The `@id`s the graph nodes refer to each other by. */
export function ids(root) {
	return {
		organization: `${root}#organization`,
		website: `${root}#website`,
		service: `${root}#service`,
	};
}

/** The organisation that provides the service. */
export function organizationNode(root, { supportEmail }) {
	return {
		'@type': 'Organization',
		'@id': ids(root).organization,
		name: BRAND.name,
		alternateName: BRAND.alternateName,
		url: root,
		logo: {
			'@type': 'ImageObject',
			url: `${root}apple-touch-icon.png`,
			width: 180,
			height: 180,
		},
		email: supportEmail,
		areaServed: { '@type': 'Country', name: 'Україна' },
		contactPoint: {
			'@type': 'ContactPoint',
			contactType: 'customer support',
			email: supportEmail,
			availableLanguage: 'uk',
		},
	};
}

/** The site itself. */
export function websiteNode(root) {
	return {
		'@type': 'WebSite',
		'@id': ids(root).website,
		name: BRAND.name,
		alternateName: BRAND.alternateName,
		url: root,
		inLanguage: 'uk',
		publisher: { '@id': ids(root).organization },
	};
}

/** One description of the service, the same on every page that names it (one `@id`, one description). */
export const SERVICE_DESCRIPTION =
	'Готовий сайт закладу освіти разом із сервером, адресою й підтримкою: розділи за статтею 30 Закону «Про освіту», меню харчування з телефона, документи з КЕП.';

/**
 * The service and its two offers: free until `freeUntil` (the pilot), then `priceYearUah` a year from `paidFrom`, without
 * VAT, as the price card says («без ПДВ»). `pricePage` is the absolute URL of «Ціна й оплата»; `kinds` is offer.heroKinds.
 */
export function serviceNode(root, { priceYearUah, pricePage, kinds, freeUntil, paidFrom }) {
	const common = {
		url: pricePage,
		priceCurrency: 'UAH',
		seller: { '@id': ids(root).organization },
	};
	return {
		'@type': 'Service',
		'@id': ids(root).service,
		name: 'Сайт закладу освіти на Табулі',
		serviceType: 'Сайт закладу освіти разом із сервером, адресою й підтримкою',
		description: SERVICE_DESCRIPTION,
		provider: { '@id': ids(root).organization },
		areaServed: { '@type': 'Country', name: 'Україна' },
		audience: {
			'@type': 'EducationalAudience',
			educationalRole: 'заклад освіти',
			audienceType: kinds.join(', '),
		},
		inLanguage: 'uk',
		offers: [
			{
				'@type': 'Offer',
				...common,
				name: 'Безкоштовний період',
				price: 0,
				validThrough: freeUntil,
			},
			{
				'@type': 'Offer',
				...common,
				name: 'Рік обслуговування',
				price: priceYearUah,
				validFrom: paidFrom,
				priceSpecification: {
					'@type': 'UnitPriceSpecification',
					price: priceYearUah,
					priceCurrency: 'UAH',
					valueAddedTaxIncluded: false,
					unitText: 'рік',
					referenceQuantity: {
						'@type': 'QuantitativeValue',
						value: 1,
						unitCode: 'ANN',
					},
				},
			},
		],
	};
}

/** Questions and answers as they show on the page: `[{ question, answer }]`, both plain text. */
export function faqNode(items) {
	return {
		'@type': 'FAQPage',
		mainEntity: items.map(({ question, answer }) => ({
			'@type': 'Question',
			name: question,
			acceptedAnswer: { '@type': 'Answer', text: answer },
		})),
	};
}

/**
 * A calendar day as the start of that day in Kyiv with its offset (+02:00 in winter, +03:00 in summer): Google reads a bare
 * `YYYY-MM-DD` in `dateModified` as a date without a time zone and flags it.
 */
export function kyivDayStart(day) {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return day;
	// The offset Kyiv has at noon UTC of that day (no switch of the clocks happens near noon).
	const name = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Kyiv', timeZoneName: 'longOffset' })
		.formatToParts(new Date(`${day}T12:00:00Z`))
		.find((p) => p.type === 'timeZoneName').value;
	const offset = name === 'GMT' ? '+00:00' : name.replace('GMT', '');
	return `${day}T00:00:00${offset}`;
}

/** A page that is an article (the law page): its title, description, address and the date its text was checked. */
export function articleNode(root, { url, headline, description, dateModified, image }) {
	return {
		'@type': 'Article',
		headline,
		description,
		url,
		mainEntityOfPage: url,
		inLanguage: 'uk',
		dateModified: kyivDayStart(dateModified),
		...(image ? { image } : {}),
		author: { '@id': ids(root).organization },
		publisher: { '@id': ids(root).organization },
	};
}

/** One JSON-LD document of the given nodes, safe inside <script> (`<` escaped, so no `</script>` can close it). */
export function jsonLd(nodes) {
	return JSON.stringify({
		'@context': 'https://schema.org',
		'@graph': nodes,
	}).replace(/</g, '\\u003c');
}

const ENTITIES = {
	amp: '&',
	lt: '<',
	gt: '>',
	quot: '"',
	'#39': "'",
	nbsp: ' ',
	'#160': ' ',
};

/** Plain text of a small HTML fragment: tags dropped, a few entities decoded, white space folded (no-break spaces kept). */
export function htmlToText(html) {
	return html
		.replace(/<[^>]*>/g, '')
		.replace(/&(amp|lt|gt|quot|#39|nbsp|#160);/g, (_, e) => ENTITIES[e])
		.replace(/[ \t\r\n]+/g, ' ')
		.trim();
}

/**
 * robots.txt: every crawler may read the whole site, AI crawlers named so that nobody reads a silence as a «no».
 * The request form's result pages are `noindex` already and need no rule here.
 */
export const AI_CRAWLERS = Object.freeze([
	'GPTBot',
	'OAI-SearchBot',
	'ChatGPT-User',
	'ClaudeBot',
	'Claude-SearchBot',
	'Claude-User',
	'PerplexityBot',
	'Perplexity-User',
	'Google-Extended',
	'Applebot-Extended',
	'meta-externalagent',
	'Amazonbot',
	'DuckAssistBot',
	'MistralAI-User',
	'CCBot',
]);

export function robotsTxt(root) {
	const groups = ['User-agent: *', ...AI_CRAWLERS.map((bot) => `User-agent: ${bot}`)];
	return `${groups.join('\n')}\nAllow: /\n\nSitemap: ${root}sitemap-index.xml\n`;
}

/**
 * llms.txt (llmstxt.org): what the service is, its main facts and the pages to read, in the site's language.
 * `facts` are finished sentences; `sections` are `[{ title, links: [{ title, url, description }] }]`.
 */
export function llmsTxt({ summary, facts, sections }) {
	const out = [`# ${BRAND.name} (${BRAND.alternateName})`, '', `> ${summary}`, '', ...facts.map((f) => `- ${f}`)];
	for (const { title, links } of sections) {
		out.push('', `## ${title}`, '');
		for (const l of links) out.push(`- [${l.title}](${l.url})${l.description ? `: ${l.description}` : ''}`);
	}
	return `${out.join('\n')}\n`;
}
