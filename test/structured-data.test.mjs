// node --test: src/lib/structured-data.mjs and the structured-data rules of scripts/check-built.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	BRAND,
	articleNode,
	kyivDayStart,
	faqNode,
	htmlToText,
	jsonLd,
	llmsTxt,
	organizationNode,
	robotsTxt,
	rootUrl,
	serviceNode,
	websiteNode,
} from '../src/lib/structured-data.mjs';
import { checkLlms, checkProductScripts, checkRobots, checkStructuredData, structuredDataOf } from '../scripts/check-built.mjs';
import { offer, formatDateLongYear, formatGrn, checkedOnFor, heroKinds, nextDay } from '../src/config/offer.mjs';

const svc = (price = offer.priceYearUah) =>
	serviceNode(root, { priceYearUah: price, pricePage: root, kinds: heroKinds, freeUntil: offer.pilotUntil, paidFrom: nextDay(offer.pilotUntil) });

const root = 'https://tabula.org.ua/';
const ld = (nodes) => `<script type="application/ld+json">${jsonLd(nodes)}</script>`;
const faqSection = (qs) => `<section id="faq">${qs.map((q) => `<details><summary>${q}<span>+</span></summary><p>a</p></details>`).join('')}</section>`;

test('rootUrl keeps one trailing slash under any base', () => {
	assert.equal(rootUrl('https://tabula.org.ua', '/'), root);
	assert.equal(rootUrl('https://tabula-cms.github.io', '/site'), 'https://tabula-cms.github.io/site/');
	assert.equal(rootUrl('https://tabula-cms.github.io', '/site/'), 'https://tabula-cms.github.io/site/');
});

test('the brand has both spellings', () => {
	const org = organizationNode(root, offer);
	assert.equal(org.name, BRAND.name);
	assert.equal(org.alternateName, 'Tabula');
	assert.equal(org.email, offer.supportEmail);
	assert.equal(websiteNode(root).publisher['@id'], org['@id']);
});

test('the service: free until the pilot ends, then the price of offer.mjs without VAT', () => {
	const [free, paid] = svc().offers;
	assert.equal(free.price, 0);
	assert.equal(free.validThrough, offer.pilotUntil);
	assert.equal(paid.price, offer.priceYearUah);
	assert.equal(paid.validFrom, nextDay(offer.pilotUntil));
	assert.equal(paid.priceCurrency, 'UAH');
	assert.equal(paid.priceSpecification.valueAddedTaxIncluded, false);
	assert.equal(svc().audience.audienceType, heroKinds.join(', '));
});

test('jsonLd cannot close its <script>', () => {
	const out = jsonLd([faqNode([{ question: 'q</script><b>', answer: 'a' }])]);
	assert.ok(!out.includes('<'));
	assert.equal(JSON.parse(out)['@graph'][0].mainEntity[0].name, 'q</script><b>');
});

test('htmlToText drops tags and decodes the entities we write', () => {
	assert.equal(htmlToText('До 14&#160;днів. <a href="x">Помічник</a> &amp; дані'), 'До 14 днів. Помічник & дані');
});

test('robots.txt reads everything and names the sitemap', () => {
	const txt = robotsTxt(root);
	assert.match(txt, /^User-agent: \*$/m);
	assert.match(txt, /^User-agent: GPTBot$/m);
	assert.match(txt, /^Allow: \/$/m);
	assert.deepEqual(checkRobots(txt, `${root}sitemap-index.xml`), []);
	assert.equal(checkRobots(null, 'x').length, 1);
	assert.ok(checkRobots('User-agent: *\nDisallow: /\n', 'x').some((p) => /whole site/.test(p)));
});

test('llms.txt: the brand, the facts, the links', () => {
	const txt = llmsTxt({
		summary: 's',
		facts: [`Ціна: ${formatGrn(offer.priceYearUah)}.`, `До ${formatDateLongYear(offer.pilotUntil)}.`],
		sections: [{ title: 'Основне', links: [{ title: 'Ціна', url: `${root}khostynh-i-tsina/`, description: 'd' }] }],
	});
	assert.ok(txt.startsWith('# Табула (Tabula)\n\n> s\n'));
	assert.match(txt, /- \[Ціна\]\(https:\/\/tabula\.org\.ua\/khostynh-i-tsina\/\): d/);
	assert.deepEqual(checkLlms(txt), []);
	assert.ok(checkLlms('# Табула (Tabula)\n').length >= 2);
});

test('checkStructuredData: the home', () => {
	const qs = ['Чи доведеться батькам платити?', 'Хто допоможе?'];
	const nodes = [
		organizationNode(root, offer),
		websiteNode(root),
		svc(),
		faqNode(qs.map((q) => ({ question: q, answer: 'Ні.' }))),
	];
	assert.deepEqual(checkStructuredData(ld(nodes) + faqSection(qs), { page: 'home' }), []);
	// A question on the page that the FAQPage does not have.
	assert.ok(checkStructuredData(ld(nodes) + faqSection([...qs, 'Ще?']), { page: 'home' }).some((p) => /differ/.test(p)));
	// A wrong price.
	const cheap = [...nodes.slice(0, 2), svc(1), nodes[3]];
	assert.ok(checkStructuredData(ld(cheap) + faqSection(qs), { page: 'home' }).some((p) => /no Service offer at/.test(p)));
	// An answer that ends with a bare link label.
	const cut = [...nodes.slice(0, 3), faqNode(qs.map((q) => ({ question: q, answer: 'Ні. Для бухгалтерії' })))];
	assert.ok(checkStructuredData(ld(cut) + faqSection(qs), { page: 'home' }).some((p) => /full sentence/.test(p)));
	// Nothing at all.
	assert.ok(checkStructuredData('<p></p>', { page: 'home' }).length >= 3);
	// A block that does not parse.
	assert.ok(structuredDataOf('<script type="application/ld+json">{</script>')[0].error);
});

test('checkStructuredData: the law page is dated by its check', () => {
	const date = checkedOnFor('zakon-i-sait-shkoly');
	const a = articleNode(root, { url: root, headline: 'h', description: 'd', dateModified: date });
	assert.deepEqual(checkStructuredData(ld([a]), { page: 'zakon-i-sait-shkoly' }), []);
	const old = articleNode(root, { url: root, headline: 'h', description: 'd', dateModified: '2020-01-01' });
	assert.equal(checkStructuredData(ld([old]), { page: 'zakon-i-sait-shkoly' }).length, 1);
	// A bare day has no time zone: Google flags it.
	assert.equal(checkStructuredData(ld([{ ...a, dateModified: date }]), { page: 'zakon-i-sait-shkoly' }).length, 1);
});

test('kyivDayStart: the start of the day in Kyiv with its offset', () => {
	assert.equal(kyivDayStart('2026-11-10'), '2026-11-10T00:00:00+02:00');
	assert.equal(kyivDayStart('2026-07-01'), '2026-07-01T00:00:00+03:00');
	assert.equal(kyivDayStart('2026-07-01T10:00:00+03:00'), '2026-07-01T10:00:00+03:00');
});

test('JSON-LD is not counted as a script of the page', () => {
	assert.deepEqual(checkProductScripts(ld([websiteNode(root)])), []);
});
