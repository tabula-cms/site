import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	offer,
	includes,
	includesShort,
	freeStart,
	startWays,
	withinWorkingDays,
	formatDateLongYear,
	formatUah,
	formatGrn,
	yearOf,
	footerLine,
	authorsLine,
	decisions,
	monthGenitive,
	monthYearNominative,
	firstPaidYearUah,
	firstPaidYearSum,
	decided,
	documents,
	priceIncludes,
	exitSteps,
	exitText,
	parseIsoDate,
	formatDate,
	formatDateLong,
	formatNumber,
	nextDay,
	privacyEmail,
	complaintEmail,
	demoHref,
	exampleIsSeparate,
	requestFormOpen,
	requestHref,
	demoPageState,
} from '../src/config/offer.mjs';

test('offer: the fields exist with the right types', () => {
	assert.ok(Object.isFrozen(offer));
	for (const key of ['pilotUntil', 'asOf']) assert.ok(parseIsoDate(offer[key]), `${key} is a real date`);
	for (const key of ['priceYearUah', 'priceQuarterUah', 'requestReplyDays', 'supportReplyDays']) {
		assert.ok(Number.isInteger(offer[key]) && offer[key] > 0, `${key} is a positive integer`);
	}
	assert.ok(offer.pilotValueUah === null || Number.isInteger(offer.pilotValueUah));
	assert.ok(offer.contactPhone === null || typeof offer.contactPhone === 'string');
	assert.ok(offer.operatorEmail === null || /^[^@\s]+@[^@\s]+\.[a-z]+$/.test(offer.operatorEmail));
});

test('offer: pilotValueUah is the monthly value, priceYearUah / 12', () => {
	if (offer.pilotValueUah !== null) assert.equal(offer.pilotValueUah * 12, offer.priceYearUah);
	assert.equal(typeof offer.cpUrl, 'string');
	assert.equal(typeof offer.turnstileSiteKey, 'string');
	assert.equal(typeof offer.requestsOpen, 'boolean');
	assert.ok(offer.copiesWhere.length > 0);
});

test('offer: the quarter price is a quarter of the year price', () => {
	assert.equal(offer.priceQuarterUah * 4, offer.priceYearUah);
});

test('offer: the checked date is not after the end of the pilot', () => {
	assert.ok(offer.asOf <= offer.pilotUntil);
});

test('offer: no ASCII or right-quote apostrophe between Cyrillic letters in the shared texts', () => {
	const bad = /[А-ЯҐЄІЇа-яґєії]['’][А-ЯҐЄІЇа-яґєії]/;
	for (const text of [footerLine, exitText, offer.copiesWhere, ...includes.flatMap((i) => [i.title, i.text])]) {
		assert.doesNotMatch(text, bad, text);
	}
});

test('footerLine: who made Tabula, verbatim from the spec, no operator details', () => {
	assert.equal(
		footerLine,
		'Tabula зробили вчителі, які вміють програмувати. Ми хотіли, щоб сайт закладу вели його власні працівники, а не найнятий програміст.',
	);
	assert.ok(footerLine.startsWith(authorsLine));
	assert.doesNotMatch(footerLine, /ФОП|підприєм|ПДВ/);
});

test('exit (owner decision K1): no text promises that every copy is deleted; the locked copies go within copiesGoneDays', () => {
	assert.equal(offer.copiesGoneDays, 370);
	assert.ok(exitSteps[3].includes('на нашому сервері'));
	assert.ok(exitSteps[4].includes('не може видалити ніхто, навіть ми'));
	assert.ok(exitSteps[4].includes(`не пізніше ніж через ${offer.copiesGoneDays} днів після видалення`));
	assert.ok(exitText.includes(`не пізніше ніж через ${offer.copiesGoneDays} днів після видалення`));
	for (const text of [exitText, ...exitSteps]) assert.doesNotMatch(text, /усі (його )?резервні копії|сайт і його резервні копії|разом із копіями\./, text);
});

test('exit: copies on Hetzner for 30 days; the exit text takes its number from offer', () => {
	assert.equal(offer.copiesWhere, 'Hetzner, ЄС');
	assert.equal(offer.backupRetentionDays, 30);
	assert.ok(exitText.includes(`через ${offer.exitClosedDays} днів видаляємо разом із копіями на нашому сервері`));
	assert.doesNotMatch(exitText, /Backblaze|відкрит|власн\S* сервер/);
});

test('cpBackupDays: the control plane keeps 30 nightly copies off-site (cloud OFFSITE_KEEP)', () => {
	assert.equal(offer.cpBackupDays, 30);
});

test('includes: nothing about open code or an own server', () => {
	for (const item of includes) assert.doesNotMatch(`${item.title} ${item.text}`, /[Вв]ідкритий код|власний сервер/);
});

test('includes: eleven items with a title, a text and an icon', () => {
	assert.equal(includes.length, 11);
	for (const item of includes) {
		assert.ok(item.title && item.text && item.icon);
	}
});

test('formatDate / formatDateLong / nextDay', () => {
	assert.equal(formatDate('2026-12-31'), '31.12.2026');
	assert.equal(formatDate('2026-03-05'), '05.03.2026');
	assert.equal(formatDateLong('2027-01-01'), '1 січня 2027');
	assert.equal(nextDay('2026-12-31'), '2027-01-01');
	assert.equal(nextDay('2028-02-28'), '2028-02-29');
	assert.throws(() => formatDate('2026-02-30'));
	assert.throws(() => formatDate('31.12.2026'));
});

test('formatNumber: a narrow no-break space between thousands', () => {
	assert.equal(formatNumber(4800), '4 800');
	assert.equal(formatNumber(1200), '1 200');
	assert.equal(formatNumber(52800), '52 800');
	assert.equal(formatNumber(950), '950');
	assert.throws(() => formatNumber(1.5));
});

test('privacyEmail: operatorEmail when set, else supportEmail', () => {
	assert.equal(privacyEmail(), offer.operatorEmail || offer.supportEmail);
});

test('complaintEmail: the owner’s address when set, else privacyEmail()', () => {
	assert.ok(offer.complaintEmail === null || /^[^@\s]+@[^@\s]+\.[a-z]+$/.test(offer.complaintEmail));
	assert.equal(complaintEmail(null), privacyEmail());
	assert.equal(complaintEmail('abuse@example.org'), 'abuse@example.org');
	assert.equal(complaintEmail(), offer.complaintEmail || privacyEmail());
});

test('offer: story 80 fields — assistantStatus, demoSiteUrl, supportEmail', () => {
	assert.ok(['testing', 'on'].includes(offer.assistantStatus));
	assert.ok(offer.demoSiteUrl === null || /^https:\/\//.test(offer.demoSiteUrl));
	assert.match(offer.supportEmail, /^[^@\s]+@[^@\s]+\.[a-z]+$/);
});

test('includesShort: five lines, each covered by valid, non-empty indexes of includes', () => {
	assert.equal(includesShort.length, 5);
	for (const item of includesShort) {
		assert.ok(item.text.length > 0);
		assert.ok(Array.isArray(item.coveredBy) && item.coveredBy.length > 0, item.text);
		for (const index of item.coveredBy) {
			assert.ok(Number.isInteger(index) && index >= 0 && index < includes.length, `${item.text}: index ${index}`);
		}
	}
});

test('includesShort: exactly the assistant line is flagged and covers the assistant item of includes', () => {
	const flagged = includesShort.filter((item) => item.assistant);
	assert.equal(flagged.length, 1);
	assert.match(flagged[0].text, /^ШІ-помічник/);
	assert.ok(priceIncludes.find((item) => item.assistant), 'priceIncludes flags the same line');
	for (const item of includesShort.filter((i) => !i.assistant)) assert.doesNotMatch(item.text, /ШІ/);
});

test('includesShort: the reply time line says «зазвичай» and takes its number from offer', () => {
	const line = includesShort.find((item) => item.text.startsWith('Відповідь на листи'));
	assert.equal(line.text, `Відповідь на листи — зазвичай ${withinWorkingDays(offer.supportReplyDays)}`);
});

test('withinWorkingDays: the number in words, genitive', () => {
	assert.equal(withinWorkingDays(1), 'протягом одного робочого дня');
	assert.equal(withinWorkingDays(2), 'протягом двох робочих днів');
	assert.equal(withinWorkingDays(5), 'протягом пʼяти робочих днів');
	assert.throws(() => withinWorkingDays(0));
	assert.throws(() => withinWorkingDays(11));
});

test('formatDateLongYear, yearOf, formatUah: no-break spaces where the copy rules want them', () => {
	assert.equal(formatDateLongYear('2026-12-31'), '31\u00a0грудня\u00a02026\u00a0року');
	assert.equal(yearOf(nextDay('2026-12-31')), 2027);
	assert.equal(formatUah(4800), '4\u00a0800\u00a0₴');
	assert.equal(formatUah(0), '0\u00a0₴');
	assert.equal(formatUah(offer.priceQuarterUah), '1\u00a0200\u00a0₴');
});

test('includesShort: no apostrophe but ʼ between Cyrillic letters', () => {
	const bad = /[А-ЯҐЄІЇа-яґєії]['’][А-ЯҐЄІЇа-яґєії]/;
	for (const item of includesShort) assert.doesNotMatch(item.text, bad, item.text);
});

test('formatGrn: no-break spaces inside the sum and before «грн»', () => {
	assert.equal(formatGrn(4800), '4\u00a0800\u00a0грн');
	assert.equal(formatGrn(400), '400\u00a0грн');
});

test('demoHref: the page «Демо-сайт» while demoSiteUrl is null, the demo site itself once it is set', () => {
	assert.equal(offer.demoSiteUrl, null);
	// the demo «Спробувати» not public: the page «Демо-сайт»; public: that demo itself
	assert.equal(demoHref('/site/', null, false), '/site/demo/');
	assert.equal(demoHref('/', null, false), '/demo/');
	assert.equal(demoHref('/site/', null, true), '/site/sprobuvaty/');
	assert.equal(demoHref('/', null, true), '/sprobuvaty/');
	assert.equal(demoHref('/site/'), offer.demoOpen ? '/site/sprobuvaty/' : '/site/demo/');
	assert.equal(demoHref('/site/', 'https://demo.example.org/', true), 'https://demo.example.org/');
	// an example link of its own only for a demo site, or while the demo is not public
	assert.equal(exampleIsSeparate(null, false), true);
	assert.equal(exampleIsSeparate(null, true), false);
	assert.equal(exampleIsSeparate('https://demo.example.org/', true), true);
	assert.equal(demoHref('/site/', 'https://demo.example.org/'), 'https://demo.example.org/');
	assert.equal(demoHref('/', 'https://demo.example.org/'), 'https://demo.example.org/');
});

test('demoPageState: the chip while demoSiteUrl is null, the button (and no chip) once it is set', () => {
	assert.deepEqual(demoPageState(null, false), { chip: true, buttonHref: null, tryDemo: false });
	assert.deepEqual(demoPageState(null, true), { chip: false, buttonHref: null, tryDemo: true });
	assert.deepEqual(demoPageState('https://demo.example.org/', true), { chip: false, buttonHref: 'https://demo.example.org/', tryDemo: false });
	assert.deepEqual(demoPageState('https://demo.example.org/', false), { chip: false, buttonHref: 'https://demo.example.org/', tryDemo: false });
});

test('offer: story 82 demo fields', async () => {
	const { DEMO_KINDS, DEMO_ROLES, demoHeading } = await import('../src/config/offer.mjs');
	assert.equal(typeof offer.demoOpen, 'boolean');
	assert.ok(offer.demoKinds.length >= 1 && offer.demoKinds.every((k) => k in DEMO_KINDS));
	assert.match(offer.demoUrl, /^https:\/\/[a-z0-9.-]+$/);
	assert.equal(typeof offer.demoTurnstileSiteKey, 'string');
	assert.match(offer.cpUrl, /^https?:\/\/[^/]+$/);
	assert.deepEqual(DEMO_ROLES, ['Учитель', 'Директор', 'Заступник директора', 'Інше']);
	assert.equal(demoHeading(['school']), 'Спробуйте Tabula на прикладі ліцею');
	assert.equal(demoHeading(['school', 'zdo']), 'Спробуйте Tabula');
});

test('spec 83: every decision waits for the owner — decided() shows nothing until it is confirmed', () => {
	for (const [key, d] of Object.entries(decisions)) {
		assert.equal(typeof d.confirmed, 'boolean', key);
		assert.ok(d.text === null || typeof d.text === 'string', key);
		if (!d.confirmed) assert.equal(decided(key), null, key);
		if (d.text) assert.doesNotMatch(d.text, /\{|\[уточн/, key);
	}
	assert.equal(decided('x', { x: { confirmed: true, text: 'Так.' } }), 'Так.');
	assert.equal(decided('x', { x: { confirmed: true, text: null } }), null);
	assert.throws(() => decided('nope'));
});

test('spec 83: the decisions take their numbers from offer', () => {
	assert.equal(decisions.terminationNotice.text, null); // spec 84: open, no wording in the public repo
	assert.equal(decisions.twoAdmins.text, null);
	assert.ok(decisions.latePayment.text.includes(`${offer.graceDays} календарних днів`));
	assert.ok(decisions.januaryGrace.text.includes(`${offer.graceDays} календарних днів`));
	assert.ok(decisions.pilotActValue.text.includes(formatGrn(offer.pilotValueUah)));
	assert.ok(decisions.contract2027.text.includes('продовжується автоматично'));
});

test('spec 83: the operator and the lyceum are empty until the owner fills them in', () => {
	for (const key of ['name', 'rnokpp', 'address', 'iban', 'bank', 'kved']) assert.equal(offer.operator[key], null, key);
	for (const key of ['name', 'city', 'url']) assert.equal(offer.lyceum[key], null, key);
	assert.ok(parseIsoDate(offer.checkedOn));
	assert.ok(offer.asOf <= offer.checkedOn);
});

test('spec 83: documents, price lines and the exit steps', () => {
	for (const doc of documents) assert.ok(['ready', 'preparing', 'onRequest', 'off'].includes(doc.status), doc.name);
	assert.equal(priceIncludes.length, 10);
	assert.equal(priceIncludes.filter((i) => i.assistant).length, 1);
	assert.equal(exitSteps.length, 6);
	assert.ok(exitSteps[2].includes(`${offer.exitClosedDays} днів`));
	assert.ok(exitSteps[5].includes(`${offer.addressHoldMonths} місяців`));
	const bad = /[А-ЯҐЄІЇа-яґєії]['’][А-ЯҐЄІЇа-яґєії]/;
	for (const text of [...exitSteps, ...priceIncludes.map((i) => i.text), ...documents.flatMap((d) => [d.name, d.why])]) {
		assert.doesNotMatch(text, bad, text);
		assert.doesNotMatch(text, /"/, text);
	}
});

test('offer: story 82 phase 2 — the demo copy, the share look and the request cookie', () => {
	assert.equal(offer.demoKeepDays, 14);
	assert.ok(Number.isInteger(offer.demoReminderDays) && offer.demoReminderDays > 0 && offer.demoReminderDays < offer.demoKeepDays);
	assert.equal(offer.demoViewMinutes, 30);
	assert.equal(offer.demoRefHours, 24);
});

test('requestFormOpen: requests open AND the Turnstile site key set', () => {
	assert.equal(requestFormOpen({ requestsOpen: true, turnstileSiteKey: 'key' }), true);
	assert.equal(requestFormOpen({ requestsOpen: true, turnstileSiteKey: '' }), false);
	assert.equal(requestFormOpen({ requestsOpen: false, turnstileSiteKey: 'key' }), false);
	assert.equal(typeof requestFormOpen(), 'boolean');
});

test('requestHref: the form page when open, else the home\'s #request', () => {
	assert.equal(requestHref('/site/', false, true), '/site/zaiavka/');
	assert.equal(requestHref('/site/', true, true), '/site/zaiavka/');
	assert.equal(requestHref('/site/', true, false), '#request');
	assert.equal(requestHref('/site/', false, false), '/site/#request');
	assert.equal(requestHref('/', false, false), '/#request');
});

test('documents: every download of the table is a PDF in public/, and every generated form is in the table', async () => {
	const { DOCUMENTS } = await import('../scripts/lib/document-templates.mjs');
	const linked = documents.filter((d) => d.pdf).map((d) => d.pdf);
	for (const pdf of linked) {
		const file = new URL(`../public/${pdf}`, import.meta.url);
		assert.ok(existsSync(file), `${pdf} is missing: run "npm run documents"`);
		assert.equal(readFileSync(file).subarray(0, 5).toString('latin1'), '%PDF-', pdf);
	}
	for (const doc of DOCUMENTS) assert.ok(linked.includes(`dokumenty/${doc.file}`), doc.file);
	assert.ok(linked.includes('dokumenty/dohovir.pdf'));
	for (const d of documents) if (!d.pdf) assert.notEqual(d.status, 'ready', d.name);
	assert.match(offer.contractEdition, /^\d{4}-\d{2}-\d{2}$/);
});

test('documents: the edition that lets another person pay names it in the contract and has the consent to download', () => {
	const contract = readFileSync(new URL('../src/content/pages/dohovir.mdx', import.meta.url), 'utf8');
	assert.ok(contract.includes('4.9. Рахунок Виконавця може оплатити інша особа за письмовою згодою Замовника (стаття 528 Цивільного кодексу України).'));
	// п. 4.9 came with the edition of 2026-11-17: the edition date cannot be older than the clause.
	assert.ok(offer.contractEdition >= '2026-11-17', offer.contractEdition);
	// The review of 2026-11-16: an overpayment goes back to the account it came from; no blanket «no refund»; п. 4.6 says
	// when the term of payment runs without funds and what the mark in the panel is.
	assert.ok(contract.includes('Виконавець повертає на рахунок, з якого їх отримано') && !contract.includes('Повертати кошти цій особі'));
	assert.ok(contract.includes('строк оплати за пунктом 4.5 відраховується з дня їх надходження'));
	assert.ok(contract.includes('є відповіддю в розумінні пункту 8.4'));
	const consent = documents.find((d) => d.pdf === 'dokumenty/zghoda-oplata-inshoiu-osoboiu.pdf');
	assert.ok(consent && consent.status === 'ready' && consent.name === 'Згода Замовника на оплату рахунку іншою особою');
});

test('documents: every earlier edition of the contract is kept, frozen, with its own PDF (п. 10.3)', () => {
	assert.ok(offer.contractArchive.length >= 1);
	for (const { edition, pdf } of offer.contractArchive) {
		assert.ok(edition < offer.contractEdition, edition);
		const text = readFileSync(new URL(`../src/content/editions/dohovir-${edition}.mdx`, import.meta.url), 'utf8');
		// Frozen: its own numbers and date, nothing read from offer.mjs but the formatters.
		assert.ok(!/import \{[^}]*\boffer\b/.test(text), edition);
		assert.ok(text.includes(`"contractEdition":"${edition}"`), edition);
		assert.ok(text.includes(`../../${pdf}`), edition);
		const file = new URL(`../public/${pdf}`, import.meta.url);
		assert.ok(existsSync(file) && readFileSync(file).subarray(0, 5).toString('latin1') === '%PDF-', pdf);
	}
	const first = readFileSync(new URL('../src/content/editions/dohovir-2026-11-14.mdx', import.meta.url), 'utf8');
	assert.ok(!first.includes('4.9.') && first.includes('4.8. Попередня оплата'));
});

test('freeStart and startWays: covered by includes, plain texts, the free ways marked', () => {
	assert.equal(freeStart.length, 3);
	for (const item of freeStart) {
		for (const index of item.coveredBy) assert.ok(Number.isInteger(index) && index >= 0 && index < includes.length, item.text);
	}
	assert.deepEqual(startWays.map((w) => w.id), ['razom', 'perenesemo', 'sami']);
	for (const way of startWays) {
		assert.ok(way.title && way.note && way.text.length > 0, way.id);
		for (const text of [way.title, way.note, ...way.text]) {
			assert.doesNotMatch(text, /[А-ЯҐЄІЇа-яґєії]['’][А-ЯҐЄІЇа-яґєії]/, text);
			assert.doesNotMatch(text, /самостійн/i, text);
		}
	}
	assert.deepEqual(startWays.map((w) => w.free), [true, true, false]);
	// The home links this word of `short` to the guide (Ways.astro): it stands there exactly once.
	const own = startWays.find((w) => w.id === 'sami');
	assert.equal(own.short.split(own.guideWord).length, 2);
});

test('issue #85: the first paid year by п. 4.7 — 3 600 for 1 April 2027, pro rata for a start inside a quarter', () => {
	assert.equal(offer.pilotUntil, '2027-03-31');
	assert.equal(firstPaidYearUah, 3600);
	assert.equal(firstPaidYearUah, offer.priceQuarterUah * 3);
	// the old date: the whole year
	assert.equal(firstPaidYearSum('2026-12-31', 1200), 4800);
	// from 15 May: 47 of the second quarter's 91 days, then two whole quarters
	assert.equal(firstPaidYearSum('2027-05-14', 1200), 3019.78);
	// from 15 August: 47 of the third quarter's 92 days, then one whole quarter
	assert.equal(firstPaidYearSum('2027-08-14', 1200), 1813.04);
	// from 1 October: one whole quarter
	assert.equal(firstPaidYearSum('2027-09-30', 1200), 1200);
	// the grace period ends graceDays after the paid period starts
	assert.equal(offer.graceUntil, '2027-05-15');
});

test('issue #85: the decisions on the acts and the grace period say what the contract says', () => {
	assert.ok(decisions.pilotActs.text.includes('31 грудня'));
	assert.ok(!/щомісяц/i.test(decisions.pilotActs.text));
	assert.ok(decisions.januaryGrace.text.includes(formatDateLongYear('2027-05-15')));
	assert.ok(decisions.januaryGrace.text.includes('Сайт ми через це не вимикаємо'));
	assert.ok(!decisions.januaryGrace.text.includes('в січні'));
});

test('issue #85: the month helpers follow pilotUntil', () => {
	assert.equal(monthGenitive(nextDay(offer.pilotUntil)), 'квітня');
	assert.equal(monthYearNominative(offer.pilotUntil), 'березень 2027 року');
});
