// The one source of the offer's numbers and dates for this site (story 78, decision 9 and 24).
//
// No page types a price, a date of the offer, a reply time or a contact by hand: every page that
// shows one is an `.mdx` page that imports this module. The control plane keeps its own copies
// (`plans.year_uah` <-> priceYearUah, `pilot.defaultUntil` <-> pilotUntil, `requests.replyDays`
// <-> requestReplyDays); the coordinator checks they agree in each PR that touches either side.
//
// The operator: decision 5 of story 78 kept the operator unnamed; spec 83 (owner's decision «Реквізити», 2026-11-09)
// publishes the details openly on «Для бухгалтерії». They live only in `offer.operator` below, filled in by the owner;
// an empty field is not shown. No real details are ever typed anywhere else.

import { formatDateLong, formatDateLongYear, formatGrn, formatNumber, nextDay, yearOf } from '../../scripts/lib/documents/format.mjs';

export const offer = Object.freeze({
	// Decision 2: the last day of the free pilot (ISO date). The paid period starts the next day.
	// Owner's decision, 2026-12-06 (issue #85): the end of the first quarter of 2027, so the first paid year is 1 April - 31 December.
	pilotUntil: '2027-03-31',
	// Decision 3: the public price per site, without VAT, in hryvnias.
	priceYearUah: 4800,
	// Owner's decision, 2026-11-14: every new institution gets this many free calendar days from the day it joins, so
	// the head can start the site while the papers are being arranged. An institution that joins before `pilotUntil`
	// keeps the longer of the two (the pilot's promise «безкоштовно до …» stays true).
	trialDays: 30,
	// Decision 3: the quarterly instalment; must equal priceYearUah / 4 (test/offer.test.mjs).
	priceQuarterUah: 1200,
	// Decision 24: the value of the pilot's free services for the institution's books, per MONTH
	// of the pilot: priceYearUah / 12 = 4 800 / 12 = 400 (test/offer.test.mjs holds this). Spec 83 uses it only
	// in the unconfirmed decision `pilotActValue` («400 грн за повний місяць, за неповний — пропорційно дням»).
	pilotValueUah: 400,
	// Decision 8: the date the law and procurement texts were last checked against their sources.
	asOf: '2026-11-08',
	// Decision 24: the usual reply time to a request, in working days. The home writes «зазвичай протягом N…»;
	// the spec-83 pages use the spec's own wording («Ми відповімо протягом N робочих днів»).
	requestReplyDays: 2,
	// Decision 24: the usual reply time to a support e-mail, in working days.
	supportReplyDays: 2,
	// Decision 24 and story 80, decision 13: the public address for requests and support, the one every
	// product page shows.
	supportEmail: 'support@tabula.org.ua',
	// Cloudflare Web Analytics (owner, 2026-12-17): the public site token of tabula.org.ua (it stands in every page's source).
	// No cookies, no local storage; what it sees is `personalni-dani.mdx` `#statystyka`. Built only into the live site: see webAnalyticsOn().
	webAnalyticsToken: '5dbf7ad4995f48f384812682784dd857',
	// Story 80, decision 13: 'testing' while the assistant is not on for schools (every place that
	// shows it carries the «Випробовуємо» chip); 'on' drops the chips and the FAQ entry
	// «Коли запрацює ШІ-помічник?».
	assistantStatus: 'testing',
	// The assistant, as tabula's editor guide states it (docs/editor/pomichnyk-i-dani.md): a change it made can be
	// undone for this many days, and its proposal stays in the site's database at most this many days.
	assistantUndoDays: 30,
	assistantProposalDays: 14,
	// Story 80, decision 12: the public demo site; null until one exists. The home's «Подивитися
	// приклад сайту» and «Відкрити приклад сайту» go there when set, else to the page «Демо-сайт»
	// (demoHref below), which then shows the «У розробці» chip; once set, that page shows a button instead.
	demoSiteUrl: null,
	// Decision 24: an optional public phone number; pages show it only when set.
	contactPhone: null,
	// Decision 5 and 24: the role mailbox for the controller's details and data-subject requests
	// (set by the owner in PR #21). privacyEmail() falls back to supportEmail if it is ever null.
	operatorEmail: 'privacy@tabula.org.ua',
	// Story 82, slice S1a: the address the privacy section «Демо» gives for complaints about the demo (someone typed
	// another person's address, the demo infringes a person's rights). The owner sets it; while it is null,
	// complaintEmail() falls back to privacyEmail().
	complaintEmail: null,
	// Decision 24: the control plane's address; TABULA_CP_URL overrides it at build time for a
	// manual check against a local control plane.
	cpUrl: process.env.TABULA_CP_URL || 'https://cp.tabula.org.ua',
	// Decision 24: Cloudflare Turnstile's public site key; TABULA_TURNSTILE_SITEKEY overrides it.
	turnstileSiteKey: process.env.TABULA_TURNSTILE_SITEKEY || '0x4AAAAAAGBJ8YojUNSgpj32',
	// Decision 24: true since 2026-11-14, when the control plane began to accept requests (its `CP_SITE_URL`,
	// `CP_TURNSTILE_SECRET` and «Заявки з сайту» are set; an empty POST answers `…/pomylka/invalid/`, not `closed`).
	// TABULA_REQUESTS_OPEN=0 closes the form at build time (the e-mail text instead), e.g. to check that state or to
	// take the form down quickly. The form is shown only when the Turnstile site key is set too: see requestFormOpen().
	requestsOpen: process.env.TABULA_REQUESTS_OPEN !== '0',
	// Story 82, decision 24: the public demo's button. While false (phase 1, a closed test by invitation) the page
	// «Спробувати» (/sprobuvaty/) exists but nothing links to it, it is `noindex` and out of the sitemap; the owner hands
	// out its address. True (after phase 2) adds it to the footer, the header, the hero, the sitemap and the search engines.
	// Open since 2026-11-15 (owner: the demo works and is public; the control plane's `/v1/demo/signin` answers, the demo's
	// own Turnstile key is set below). TABULA_DEMO_OPEN=0 closes it at build time, so the closed state can still be built
	// and checked, and the button can be taken down quickly.
	demoOpen: process.env.TABULA_DEMO_OPEN !== '0',
	// Story 82, decision 30: the kinds whose golden copy exists, as tabula's `--seed` names (DEMO_KINDS below). With one
	// kind the form's field is hidden and the page says «на прикладі ліцею». Must match the CP's `demo.kinds`.
	demoKinds: Object.freeze(['school']),
	// Story 82, decision 1: the demo's origin (https, no path). The page posts the pass to `{demoUrl}/__demo/start`.
	// TABULA_DEMO_URL overrides it at build time.
	demoUrl: process.env.TABULA_DEMO_URL || 'https://demo.tabula.org.ua',
	// Story 82: the site key of the demo's own Turnstile widget (action `demo-signin`; the CP holds its secret,
	// CP_DEMO_TURNSTILE_SECRET). The owner fills it in; TABULA_DEMO_TURNSTILE_SITEKEY overrides it. While it is empty
	// the page «Спробувати» shows «Демо тимчасово закрите».
	demoTurnstileSiteKey: process.env.TABULA_DEMO_TURNSTILE_SITEKEY || '0x4AAAAAAGA27M0_jaDKvo5G',
	// Story 82, phase 2 (decisions 3, 49): a demo copy is kept this many days from its last save (CP's
	// `snapshot_saved_at`); the reminder goes this many days before the end. Consent 1 and the privacy section «Демо»
	// quote them.
	demoKeepDays: 14,
	demoReminderDays: 2,
	// Decision 38: a colleague's look through the share link lasts this many minutes, and their changes are never saved.
	demoViewMinutes: 30,
	// Decisions 23 and 34: the `demo_ref` cookie on the CP origin that links a request to the demo lives this long.
	demoRefHours: 24,
	// Decision 19: where the encrypted copies of the schools' sites are kept today.
	// Footer-and-audience-pages spec (2026-11-09), answer 7: the copies are on Hetzner, not Backblaze.
	copiesWhere: 'Hetzner, ЄС',
	// The same spec, answer 7: how long the encrypted copies of a school's site are kept, in days.
	backupRetentionDays: 30,
	// The control plane's database (requests, demo leads): one copy a night, the newest this many kept on the
	// Hetzner Storage Box (cloud `OFFSITE_KEEP`, `control/src/offsite.js`; the server itself keeps 14,
	// `BACKUP_KEEP`). No Storage Box snapshots (owner, 2026-11-13). Erased data stays in those copies at most
	// this many days; keep it equal to `OFFSITE_KEEP`.
	cpBackupDays: 30,
	// The same spec, «Механізм виходу»: after the paid period the site stays closed this many days, then it
	// is deleted with its data and the backups on our server.
	exitClosedDays: 30,
	// Owner decision K1 (2026-11-12): the site's encrypted copies in the off-site copy storage are
	// compliance-locked (nightly 35 days, monthly 366) under one platform key, so nobody can delete them early;
	// they are gone from the storage no later than this many days after the deletion. The control plane's
	// letters say the same (cloud `MIRROR_GONE_DAYS`, `control/src/leavingDays.js`); keep the two equal.
	copiesGoneDays: 370,
	// The contract's documents (applications, acts, invoices) are kept, encrypted, for the life of the contract and this many
	// years after the year it ended; then the files are erased and the numbers, dates and sums remain.
	documentsKeepYears: 3,

	// ---- Spec 83 (audience pages, 2026-11-09) ------------------------------------------------------------
	// The date the four pages «Для директора», «Для того, хто веде сайт», «Для бухгалтерії» and «Ціна й оплата»
	// were checked: they say «Перевірено {formatDateLongYear(checkedOn)}» (not «станом на», which keeps `asOf`).
	checkedOn: '2026-11-09',
	// Spec 84 §4: the dates «Перевірено …» of the page groups. `service` is the one date of the group «Про сервіс»
	// (Як це працює, Ціна й оплата, Безпека й дані, Закон і сайт школи): change it whenever a norm on «Закон і сайт
	// школи» changes. `roles` is spec 83's checkedOn. See `checkedOnFor()`.
	checkedAt: Object.freeze({ roles: '2026-11-09', service: '2026-11-10' }),
	// Spec 84 §5: the site is created within this many working days after the pilot contract is signed.
	siteCreateDays: 3,
	// Spec 84 §6: «Безпека» is handled like «Терміново» (a reply the same working day).
	securitySubject: 'Безпека',
	// Owner's decision «Термінова допомога»: mail only; the subject «Терміново» gets a reply the same working day.
	urgentSubject: 'Терміново',
	// The subject of «Запросити документи» on «Для бухгалтерії».
	documentsSubject: 'Документи для бухгалтерії',
	// Owner's decision «Час на сайт»: the first week takes about this many hours, then about weeklyMinutes a week.
	firstWeekHours: '3–4',
	weeklyMinutes: 30,
	// «Ви нічого не зламаєте»: deleted items stay in the bin this many days.
	trashDays: 30,
	// The exit: the address on tabula.org.ua is not given to another institution for at least this many months.
	addressHoldMonths: 12,
	// Spec 83, decisions 3 and 4 (not confirmed yet, see `decisions`): the numbers their texts use.
	contractUntil: '2027-12-31',
	paymentBankDays: 20,
	// The date of the contract's edition at /dohovir/ (ISO). The applications name it, so a change of the contract's
	// text is a new edition with a new date here, and `npm run documents` again. 2026-12-06 (the edition that moved the
	// free period to 31 March 2027, issue #85) is a placeholder date until the owner confirms the edition on merge.
	contractEdition: '2026-12-06',
	// The earlier editions (п. 10.3: every edition stays on the site): each is frozen at /dohovir/<edition>/
	// (src/content/editions/dohovir-<edition>.mdx, rendered by src/pages/dohovir/[edition].astro) with its own PDF;
	// /dohovir/<contractEdition>/ redirects to /dohovir/ (astro.config.mjs), the address the forms cite.
	contractArchive: Object.freeze([
		Object.freeze({ edition: '2026-11-17', pdf: 'dokumenty/dohovir-2026-11-17.pdf' }),
		Object.freeze({ edition: '2026-11-14', pdf: 'dokumenty/dohovir-2026-11-14.pdf' }),
	]),
	graceDays: 45,
	// Spec 84, decision 15: after the trial the site goes on (the same contract; no monthly acts; the site is never switched
	// off for this, п. 8.4) while the first yearly application is awaited, up to this day — graceDays calendar days from the
	// day after pilotUntil (test/offer.test.mjs); then the head is written to.
	graceUntil: '2027-05-15',
	noticeDays: 60,
	// The law's numbers the pages repeat (checked on checkedOn; the sources are listed on «Для бухгалтерії»).
	law: Object.freeze({
		// A report in Prozorro for a contract made without the e-system: from this sum a year (one subject).
		reportLimitUah: 50000,
		// The rule above holds until this day; then law № 4888-IX takes full effect.
		reportRuleUntil: '2027-03-24',
		// Open tenders for services: from this sum a year.
		tenderLimitUah: 200000,
		// From reportRuleUntil: a report from this sum in euro a year.
		newReportLimitEur: 2000,
		// Working days: the annual plan published in Prozorro; a commitment filed with the Treasury; the report.
		planPublishDays: 5,
		commitmentDays: 7,
		reportDays: 10,
		// Working days: what the institution publishes on its site under article 30 (charity, budget, documents) and
		// the qualification plan (resolution № 800).
		art30Days: 10,
		qualificationPlanDays: 2,
		// Months: the most a budget institution may pay in advance for services (resolution № 1070).
		prepayMonths: 3,
	}),
	// The codes of the purchase.
	// Owner's decision, 2026-11-14: 72260000-5, the code schools use most for a site with hosting and support, not
	// 72410000-7 «Послуги провайдерів» (accountants read it as an internet provider, who cannot be on the single tax).
	dk021: '72260000-5',
	dk021Name: 'Послуги, повʼязані з програмним забезпеченням',
	dk021Class: '7226',
	kekv: '2240',
	kekvName: 'Оплата послуг (крім комунальних)',

	// {дані: …} of spec 83: the operator's details, published openly on «Для бухгалтерії» (owner's decision
	// «Реквізити»). The owner fills them in; a field that is null is not shown (Requisites.astro), and a sentence that
	// needs it is left out. Never put real details anywhere but here.
	operator: Object.freeze({
		// ПІБ of the фізична особа — підприємець.
		name: null,
		// РНОКПП.
		rnokpp: null,
		address: null,
		iban: null,
		bank: null,
		// КВЕДи exactly as the ЄДР extract lists them, the main one first. 63.11 («Оброблення даних, розміщення
		// інформації на веб-вузлах…») is the code whose note names web hosting, so a school accountant looks for it;
		// 63.12 «Веб-портали» is search and media portals. No 61.x (telecoms) code: the single tax forbids those.
		kved: null,
		// From the spec's text: the 3rd group of the single tax at 5 %, not a VAT payer.
		taxGroup: 3,
		taxRatePercent: 5,
		vatPayer: false,
	}),
	// {дані: назва ліцею, місто} of «Хто ми»: the lyceum where Tabula started. Owner's decision «Хто ми»: a name, a
	// city and a link to its live site, where Tabula has worked since `since`. Shown only when filled in.
	lyceum: Object.freeze({
		name: null,
		city: null,
		url: null,
		since: 2026,
	}),
});

// The authors line (owner's decision «Хто ми», spec 83 §9): the first sentence opens «Хто ми» on «Для директора»
// and the note under its buttons; the whole line is the footer's line under the columns.
export const authorsLine = 'Tabula зробили вчителі, які вміють програмувати.';

// The footer's line under the columns (spec 83 §9, verbatim; it replaced the line of the footer-and-audience-pages
// spec): who made Tabula and why. check-built holds it on every page of the site (product pages and the documentation).
export const footerLine = `${authorsLine} Ми хотіли, щоб сайт закладу вели його власні працівники, а не найнятий програміст.`;

// «Механізм виходу» of the same spec: the exit text of the home FAQ, verbatim but for the numbers (exitClosedDays,
// copiesGoneDays) and the copies sentence, which owner decision K1 (2026-11-12) changed.
export const exitText = `Документи, фото й новини заберете архівом. Він відкривається в будь-якому браузері, а вміст можна перенести на будь-який сайт. Сайт працює до кінця оплаченого періоду, потім ми його закриваємо й через ${offer.exitClosedDays} днів видаляємо разом із копіями на нашому сервері. Зашифровані копії в нашому сховищі копій зникнуть самі — не пізніше ніж через ${offer.copiesGoneDays} днів після видалення. Адреса на tabula.org.ua зникає разом із сайтом, а власний домен лишається вашим.`;

// Decision 17: what the institution gets, said once and the same everywhere (the home page and
// «Ціна й оплата» render this list). The titles repeat the control plane's `plans.includes`
// (C2's migration); the lines are short explanations that add no promise of their own.
export const includes = Object.freeze([
	{
		icon: 'laptop',
		title: 'Сайт на назва.tabula.org.ua або на власному домені',
		text: 'Адресу узгоджуємо під час розмови.',
	},
	{
		icon: 'document',
		title: 'Шаблони й готові розділи за статтею 30',
		text: 'Розділи вже є. Ви наповнюєте їх змістом.',
	},
	{
		icon: 'desktop',
		title: 'Панель українською',
		text: 'Уся робота із сайтом — у браузері.',
	},
	{
		icon: 'database',
		title: 'Щоденні резервні копії',
		text: 'Копії зашифровані й лежать окремо від сайту.',
	},
	{
		icon: 'setting',
		title: 'Оновлення й захищене зʼєднання (https)',
		text: 'Систему й сертифікат оновлюємо ми.',
	},
	{
		icon: 'email',
		title: 'Допомога електронною поштою',
		text: `Зазвичай відповідаємо протягом ${offer.supportReplyDays} робочих днів.`,
	},
	{
		icon: 'comment',
		title: 'Помічник у панелі в межах тарифу',
		text: 'Помічник необовʼязковий: сайт працює і без нього.',
	},
	{
		icon: 'approve-check',
		title: 'Без реклами',
		text: 'Унизу сторінки лише рядок «Сайт створено на Tabula».',
	},
	{
		icon: 'open-book',
		title: 'Архів документів, фото й новин, якщо вирішите піти',
		text: 'Архів відкривається в будь-якому браузері, а вміст можна перенести на будь-який сайт.',
	},
	// Owner, 2026-11-28: the server and the start of the site are part of the price, said in so many words. Not yet in
	// the control plane's `plans.includes`: add them there too when that list is next changed.
	{
		icon: 'database',
		title: 'Сервер, на якому працює сайт',
		text: 'Окремо за хостинг платити не треба: сервер наш, і стежимо за ним ми.',
	},
	{
		icon: 'comment',
		title: 'Налаштування або перенесення сайту без доплат',
		text: 'Налаштуємо сайт разом із вами під час онлайн-розмови або перенесемо весь старий сайт.',
	},
]);

// The pure formatters live with the forms (they are copied into an edition); the pages keep importing them from here.
export {
	parseIsoDate,
	formatDate,
	formatDateLong,
	nextDay,
	formatNumber,
	formatDateLongYear,
	yearOf,
	formatGrn,
} from '../../scripts/lib/documents/format.mjs';

/** The mailbox the privacy page names for the controller's full details (decision 5).
 * `operatorEmail` is empty until the owner sets a role mailbox; until then the sentence
 * «…на запит на {operatorEmail}» uses `supportEmail`, so it always names an address that works. */
export function privacyEmail() {
	return offer.operatorEmail || offer.supportEmail;
}

/** Story 82, S1a: where the privacy section «Демо» sends complaints — `complaintEmail` when the owner has set it,
 * else privacyEmail(). `email` is a parameter so both states are testable. */
export function complaintEmail(email = offer.complaintEmail) {
	return email || privacyEmail();
}

// «протягом N робочих днів» with N in words (genitive), for the sentences that give a usual reply
// time (decision 24): 1 -> «протягом одного робочого дня», 2 -> «протягом двох робочих днів».
const DAYS_IN_WORDS = {
	1: 'одного робочого дня',
	2: 'двох робочих днів',
	3: 'трьох робочих днів',
	4: 'чотирьох робочих днів',
	5: 'пʼяти робочих днів',
	6: 'шести робочих днів',
	7: 'семи робочих днів',
	8: 'восьми робочих днів',
	9: 'девʼяти робочих днів',
	10: 'десяти робочих днів',
};

export function withinWorkingDays(n) {
	const words = DAYS_IN_WORDS[n];
	if (!words) throw new Error(`offer: no words for ${String(n)} working days (1..10)`);
	return `протягом ${words}`;
}

/** `4800` -> `'4 800 ₴'`: no-break spaces (U+00A0) between the thousands and before ₴ (the narrow U+202F
 * of `formatNumber` is too tight at display sizes). */
export function formatUah(n) {
	return `${formatNumber(n).replaceAll('\u202f', '\u00a0')}\u00a0₴`;
}

// Story 80: the short list on the price card of the home page. Each line says in fewer words what
// `includes` says in full; `coveredBy` lists the indexes into `includes` it summarises, so a line
// cannot promise something the full list (rendered on «Ціна й оплата») does not
// (test/offer.test.mjs checks every index is valid and the list is not empty). `assistant: true` marks the line about
// the assistant: the component shows its status («Випробовуємо») while `assistantStatus` is not 'on', so the line
// cannot promise today what is not on yet (the same flag as on `priceIncludes`).
// Owner, 2026-11-28: the card starts with the server and ends with the help, so the reader sees that the server,
// the address, the site and the help are one price; no price of a server elsewhere is quoted (owner's choice).
export const includesShort = Object.freeze([
	{ text: 'Сервер у ЄС, оновлення й щоденні копії', coveredBy: [9, 4, 3] },
	{ text: 'Адреса на tabula.org.ua або ваш домен', coveredBy: [0] },
	{ text: 'Сайт, панель і всі девʼять шаблонів', coveredBy: [1, 2] },
	{ text: 'ШІ-помічник у межах ліміту', coveredBy: [6], assistant: true },
	{ text: `Відповідь на листи — зазвичай ${withinWorkingDays(offer.supportReplyDays)}`, coveredBy: [5] },
]);

// Owner, 2026-11-28, after the research of the same day: «Знайомо?» under the hero's laptop — six situations in the
// words a head or the site keeper would use, each with what Tabula does, as a link to its section of the home. Only pains
// with evidence (ДСЯО's 2020 check of Article 30 information, the ombudsman on teachers' extra duties, Держпродспоживслужба
// telling parents to compare the meal with the menu, the heads' survey on paperwork) and only answers the guide confirms
// (tabula docs/editor: dokumenty.md «Пункт закону», prozorist.md, README.md «Панель на телефоні», kharchuvannia-foto.md,
// kharchuvannia-stravy.md, pidpys-kep.md). Never: fines, «закон вимагає меню на сайті», «без доплати» for the keeper (a
// 10 % supplement is due), uCoz (allowed only on two pages), a law word without its link (check-built).
export const heroSituations = Object.freeze([
	{
		situation: 'Батьки звіряють із меню, що їла дитина',
		answer: 'Фото порції з кухні, калорійність, Б/Ж/В і алергени — на сайті за хвилину.',
		anchor: 'meals',
	},
	{
		situation: 'Сайт веде вчитель на додачу до уроків',
		answer: 'Новини, меню й фото публікуєте з телефона, навіть на перерві.',
		anchor: 'panel',
	},
	{
		situation: 'Старий сайт — архів із фото пʼятирічної давнини',
		answer: 'Перенесемо з нього все без доплат.',
		anchor: 'yak-pochaty',
	},
	{
		situation: 'На сайті бракує половини переліку за статтею 30',
		answer: 'Розділи вже створені, а панель показує, чого бракує.',
		anchor: 'law',
	},
	{
		situation: 'Документ треба оприлюднити з підписом',
		answer: 'Відвідувач бачить, хто підписав документ і коли.',
		anchor: 'docs',
	},
	{
		situation: 'За сайт однаково відповідаю я',
		answer: 'За зміст — так. Сервер, оновлення й копії — наша робота.',
		anchor: 'perevirte',
	},
]);

// Owner, 2026-11-28: «Для кого» under the strengths — the four kinds the panel knows (`DEMO_KINDS`, the first setup's
// «Вид закладу»), in the words of the site.
export const heroKinds = Object.freeze(['Школи, гімназії й ліцеї', 'Садочки', 'Фахові коледжі', 'Заклади професійної освіти']);

// Owner, 2026-11-28: the block «Без доплат» of the home's price card, each line with `formatUah(0)` on the right: what
// people expect to pay for on top and do not. `coveredBy` as in includesShort.
export const freeStart = Object.freeze([
	{ text: 'Створення сайту', coveredBy: [0, 1] },
	{ text: 'Налаштування разом із вами', coveredBy: [10] },
	{ text: 'Перенесення старого сайту', coveredBy: [10] },
]);

// Owner, 2026-11-28: who sets the site up. `short` is the one line the home shows (the owner: less text on the home);
// «Як це працює» shows `text`. The home's «Хто налаштує сайт» (`Ways.astro`, `#yak-pochaty`) and «Як це працює»
// (`#yak-pochaty`) render this list. The first two cost nothing extra; the migration takes the whole old site, from any
// system, children's photos only with the parents' consent. Written plainly on purpose (the owner does not want the
// site to read as generated): no slogans, and the three items are not built to one pattern. «самостійн…» is a
// closed-service word (check-built), so the third item says «самі».
export const startWays = Object.freeze([
	{
		id: 'razom',
		short: 'Під час онлайн-розмови налаштуємо сайт під ваш заклад. Наприкінці розмови він уже працює.',
		title: 'Налаштуємо разом із вами',
		note: 'Без доплат',
		free: true,
		text: [
			'Домовляємося про онлайн-розмову. Ви розповідаєте про заклад: що має бути на сайті, хто його вестиме, які логотип і кольори. Ми одразу все налаштовуємо, і ви це бачите.',
			'Наприкінці розмови сайт уже працює. Лишається додати новини й документи.',
		],
	},
	{
		id: 'perenesemo',
		short: 'Від вас потрібна лише адреса старого сайту. Фото дітей переносимо тільки зі згодою батьків.',
		title: 'Перенесемо старий сайт',
		note: 'Без доплат',
		free: true,
		text: [
			'Від вас потрібна лише адреса старого сайту. Сторінки, документи, новини й фото переносимо ми. На чому зроблений старий сайт, не має значення.',
			'Поки триває перенесення, старий сайт працює як завжди. Фото дітей переносимо лише тоді, коли на них є згода батьків.',
		],
	},
	{
		id: 'sami',
		short: 'Після першого входу панель сама запитає назву, логотип і вигляд. Допоможе посібник.',
		// The word of `short` that Ways.astro links to the guide's landing.
		guideWord: 'посібник',
		title: 'Налаштуєте самі',
		note: 'Близько 10 хвилин',
		free: false,
		text: [
			'Після першого входу панель сама запитає вид закладу, назву, логотип і вигляд сайту. Далі можна одразу додавати зміст.',
			`Якщо щось не вийде, допоможе посібник, а на листи ми зазвичай відповідаємо ${withinWorkingDays(offer.supportReplyDays)}.`,
		],
	},
]);

// Story 82, decision 30: the kinds of institution the demo knows (tabula's `--seed` names) and the form's labels.
export const DEMO_KINDS = Object.freeze({
	school: 'Школа, ліцей, гімназія',
	zdo: 'Садочок',
	'fakhovyi-koledzh': 'Фаховий коледж',
	'profesiinyi-koledzh': 'Професійний коледж',
});

// Story 82, «Texts»: the form's «Хто ви» choices. The CP stores the chosen text as the lead's role.
export const DEMO_ROLES = Object.freeze(['Учитель', 'Директор', 'Заступник директора', 'Інше']);

/** Story 82, decision 30: the heading of «Спробувати» — «на прикладі ліцею» while the school is the one kind. */
export function demoHeading(kinds = offer.demoKinds) {
	return kinds.length === 1 && kinds[0] === 'school' ? 'Спробуйте Tabula на прикладі ліцею' : 'Спробуйте Tabula';
}

// Cloudflare's beacon, the one third-party script every page of the live site loads.
export const WEB_ANALYTICS_SRC = 'https://static.cloudflareinsights.com/beacon.min.js';
export const WEB_ANALYTICS_HOST = 'tabula.org.ua';

/**
 * Whether a build carries the analytics beacon: only the live site (`site` on tabula.org.ua), so previews and the
 * GitHub Pages project address do not count; `TABULA_WEB_ANALYTICS=0` switches it off.
 */
export function webAnalyticsOn(site, env = process.env) {
	if (env.TABULA_WEB_ANALYTICS === '0' || !site) return false;
	return new URL(String(site)).host === WEB_ANALYTICS_HOST;
}

// The request form (story 78, W2) is on the page only when requests are open AND the Turnstile site key is set:
// the control plane refuses a request without a token, so a form without the widget could never be sent.
export function requestFormOpen(o = offer) {
	return Boolean(o.requestsOpen && o.turnstileSiteKey);
}

// Where every «Подати заявку» button leads. `root` is the site's base with a trailing slash. With the form open:
// the page «Подати заявку» itself (one click to the form). Without it: the home's section #request, which shows
// the address to write to (`#request` on the home, `{root}#request` elsewhere).
export function requestHref(root, home = false, open = requestFormOpen()) {
	if (open) return `${root}zaiavka/`;
	return home ? '#request' : `${root}#request`;
}

// Story 80, round 3: where the home's «Подивитися приклад сайту» / «Відкрити приклад сайту» lead. `root` is the
// site's base with a trailing slash; `url` defaults to offer.demoSiteUrl and `tryOpen` to offer.demoOpen (parameters so
// every state is testable). A read-only demo site when one exists; else, once the demo «Спробувати» is public, that
// page (owner, 2026-11-15: a link to an «У розробці» page beside a working demo was confusing); else the page «Демо-сайт».
export function demoHref(root, url = offer.demoSiteUrl, tryOpen = offer.demoOpen) {
	if (url) return url;
	return tryOpen ? `${root}sprobuvaty/` : `${root}demo/`;
}

// Is there a separate example site to offer beside the demo? Only a read-only demo site (demoSiteUrl), or, while
// the demo «Спробувати» is not public, the page «Демо-сайт». With the demo public and no demo site, the example
// link would only repeat «Спробувати демо», so the hero drops it and «Такий вигляд» names the demo instead.
export function exampleIsSeparate(url = offer.demoSiteUrl, tryOpen = offer.demoOpen) {
	return Boolean(url) || !tryOpen;
}

// Story 80, round 3: what the page «Демо-сайт» shows. Without a demo site: the «У розробці» chip and the two sentences
// (`buttonHref` is null); with one: the button «Відкрити демо-сайт» to `buttonHref`, no chip. src/content/pages/demo.mdx
// reads this, so the branch is unit-tested (test/offer.test.mjs).
// With the demo «Спробувати» public and no demo site (`tryDemo`): no chip, a button to that page; nothing links to
// «Демо-сайт» then, and it stays only for old links.
export function demoPageState(url = offer.demoSiteUrl, tryOpen = offer.demoOpen) {
	if (url) return { chip: false, buttonHref: url, tryDemo: false };
	return tryOpen ? { chip: false, buttonHref: null, tryDemo: true } : { chip: true, buttonHref: null, tryDemo: false };
}

// ---------------------------------------------------------------------------------------------
// Spec 83: the texts and lists of the audience pages (below the helpers they use).

/**
 * {рішення: …} of spec 83: texts that wait for the owner's confirmation. A page shows one only through `decided()`,
 * which returns null until `confirmed` is true, so an unconfirmed promise never reaches the site. `text: null` is a
 * decision the spec names without a wording yet (`todo` says what is missing).
 */
export const decisions = Object.freeze({
	// Decision 1: notice and the archive (Для директора, «Що буде, якщо Tabula припинить роботу?»; spec 84: Безпека й
	// дані, after «Що буде з даними»). Still open, and this repository is public: no proposed wording is kept here.
	terminationNotice: Object.freeze({
		confirmed: false,
		text: null,
		todo: 'попередження про припинення роботи Tabula і передача архіву (строк попередження)',
	}),
	// Spec 83, decision 6 (spec 84: «Як це працює», «Хто вестиме сайт, якщо працівник захворіє»). Still open.
	twoAdmins: Object.freeze({
		confirmed: false,
		text: null,
		todo: 'чи може бути два адміністратори',
	}),
	// Decision 2 (confirmed by the owner, 2026-11-14; issue #85): no monthly acts — every free act costs the institution a
	// Treasury statement and an estimate change. One act on the last day of the trial, and one on 31 December when the
	// trial crosses the year (п. 3.4 of the contract; Для бухгалтерії, the trial stage).
	pilotActs: Object.freeze({
		confirmed: true,
		text: `Акт складаємо в останній день пробного періоду, а якщо він переходить на наступний календарний рік — ще й 31 грудня.`,
	}),
	// Decision 2: the value of the pilot's services in the act (Для бухгалтерії, «Коротко», «Пробний період»).
	pilotActValue: Object.freeze({
		confirmed: true,
		text: `Вартість послуг в акті — ${formatGrn(offer.pilotValueUah)} за кожні ${offer.trialDays} днів, за менший строк — пропорційно дням.`,
	}),
	// Decision 3: the contract for the paid year (Для бухгалтерії, the timeline's step 7).
	contract2027: Object.freeze({
		confirmed: true,
		text: `Договір продовжується автоматично, а ціна не змінюється протягом року. Заклад платить у межах бюджетних асигнувань протягом ${offer.paymentBankDays} робочих днів після підписання акта. Якщо асигнувань не виділили, заклад може відмовитися від договору без строку попередження. Штрафів і пені договір не містить.`,
	}),
	// Decision 4: free days from the first day of the paid period until the yearly application is signed (Для директора, FAQ).
	januaryGrace: Object.freeze({
		confirmed: true,
		text: `Сайт працює далі: договір продовжується автоматично. Першу річну заяву заклад підписує до закінчення пробного періоду, після затвердження кошторису. Якщо вона ще не підписана, ми чекаємо на неї ${offer.graceDays} календарних днів від ${formatDateLongYear(nextDay(offer.pilotUntil))}, тобто до ${formatDateLongYear(offer.graceUntil)}, а потім напишемо керівникові закладу. Сайт ми через це не вимикаємо.`,
	}),
	// Decision 4: a late payment (Для бухгалтерії, «Довідка»; Ціна й оплата, its own section).
	latePayment: Object.freeze({
		confirmed: true,
		text: `Публічний сайт ми не вимикаємо: у закладу обовʼязок за статтею 30. Якщо оплата за актом затримується понад ${offer.graceDays} календарних днів, ми напишемо керівникові закладу. Якщо ще через 30 календарних днів немає ні оплати, ні відповіді, ми можемо припинити договір; архів сайту лишається в закладу.`,
	}),
	// Decision 8 (spec 84: decision 19): who stands behind the service and who answers when the operator is ill
	// (Для директора, «Хто ми»). No wording yet.
	whoIfIll: Object.freeze({
		confirmed: false,
		text: null,
		todo: 'хто відповідає, якщо виконавець хворіє; «учителі» в множині, а виконавець — один ФОП',
	}),
});

/**
 * The sum for the first paid calendar year by п. 4.7 of the contract: the full quarters from the first paid day to 31 December
 * at `priceQuarterUah`, plus, when the first paid day is inside a quarter, `priceQuarterUah` × the days from that day to the
 * quarter's end ÷ the quarter's days, rounded to the kopeck. 3 600 for a paid period that starts on 1 April 2027.
 */
export function firstPaidYearSum(pilotUntil = offer.pilotUntil, quarterUah = offer.priceQuarterUah) {
	const [y, m, d] = nextDay(pilotUntil).split('-').map(Number);
	const startMonth = Math.floor((m - 1) / 3) * 3; // 0-based month the started quarter begins in
	const quarterStart = Date.UTC(y, startMonth, 1);
	const quarterEnd = Date.UTC(y, startMonth + 3, 1); // the day after the quarter
	const start = Date.UTC(y, m - 1, d);
	const DAY = 86400000;
	const quartersAfter = (12 - startMonth) / 3 - 1; // whole quarters after the started one
	if (start === quarterStart) return quarterUah * (quartersAfter + 1);
	const part = Math.round((quarterUah * ((quarterEnd - start) / DAY) * 100) / ((quarterEnd - quarterStart) / DAY)) / 100;
	return Math.round((part + quarterUah * quartersAfter) * 100) / 100;
}

/** The first paid year's sum for the current `pilotUntil` (3 600 now): the estimate «Для бухгалтерії» and the FAQ quote. */
export const firstPaidYearUah = firstPaidYearSum();

const MONTHS_NOMINATIVE = ['січень', 'лютий', 'березень', 'квітень', 'травень', 'червень', 'липень', 'серпень', 'вересень', 'жовтень', 'листопад', 'грудень'];

/** `'2027-04-01'` -> `'квітня'` (the month of an ISO date, genitive: «з квітня 2027 року»). */
export function monthGenitive(iso) {
	return formatDateLong(iso).replace(/^\d+ /, '').replace(/ \d{4}$/, '');
}

/** `'2027-03-31'` -> `'березень 2027 року'` (month and year, nominative: the old «січень 2027 року» form of a plan line). */
export function monthYearNominative(iso) {
	const [y, m] = iso.split('-').map(Number);
	return `${MONTHS_NOMINATIVE[m - 1]} ${y} року`;
}

/** The text of a confirmed decision, or null (unconfirmed or without a wording): the page then leaves it out. */
export function decided(key, all = decisions) {
	const d = all[key];
	if (!d) throw new Error(`offer: no decision "${key}"`);
	return d.confirmed && d.text ? d.text : null;
}

// Spec 83 §7, «Які документи ми надаємо». `status`: 'ready' | 'preparing' | 'onRequest' | 'off' (StatusBadge.astro).
// `pdf` is the file under public/ (written by `npm run documents`, relative to the site's root): the row then shows
// «Завантажити PDF». The two extracts name the operator, so they are not on the site: they come with the application.
export const documents = Object.freeze([
	{ name: 'Договір приєднання (оферта)', why: 'умови, однакові для всіх закладів; примірник із КЕП виконавця надсилаємо разом із заявою', when: 'до підписання заяви', status: 'ready', pdf: 'dokumenty/dohovir.pdf' },
	{ name: 'Заява про приєднання на пробний період і акт до неї', why: 'для пробного періоду; заповнену заяву з нашим підписом надсилаємо закладу', when: 'до підписання', status: 'ready', pdf: 'dokumenty/zaiava-probnyi-period.pdf' },
	{ name: `Річна заява на ${yearOf(nextDay(offer.pilotUntil))} рік`, why: 'для основної закупівлі й реєстрації зобовʼязання в Казначействі', when: 'до закінчення пробного періоду, після затвердження кошторису', status: 'ready', pdf: 'dokumenty/richna-zaiava.pdf' },
	{ name: 'Акт приймання-передачі наданих послуг і рахунок на оплату', why: 'для щоквартальної оплати', when: 'щокварталу', status: 'ready', pdf: 'dokumenty/akt-i-rakhunok.pdf' },
	{ name: 'Згода Замовника на оплату рахунку іншою особою', why: 'якщо квартал оплачує не заклад, а інша особа; рахунок лишається виписаним на заклад', when: 'до оплати такого кварталу', status: 'ready', pdf: 'dokumenty/zghoda-oplata-inshoiu-osoboiu.pdf' },
	{ name: 'Зразок протоколу уповноваженої особи', why: 'щоб внести закупівлю до річного плану', when: 'до підписання річної заяви', status: 'ready', pdf: 'dokumenty/protokol-upovnovazhenoi-osoby.pdf' },
	{ name: 'Зразок наказу про прийняття безоплатно отриманих послуг', why: 'для обліку пробного періоду', when: 'після акта пробного періоду', status: 'ready', pdf: 'dokumenty/nakaz-bezoplatni-posluhy.pdf' },
	{ name: 'Зразок наказу про призначення працівника, який веде сайт', why: 'щоб призначити відповідального', when: 'на початку роботи', status: 'ready', pdf: 'dokumenty/nakaz-vidpovidalnyi-za-sait.pdf' },
	{ name: 'Зразок згоди батьків на фото й відео дитини', why: 'для публікації фото', when: 'до зйомки', status: 'ready', pdf: 'dokumenty/zghoda-batkiv.pdf' },
	{ name: 'Витяг із ЄДР', why: 'щоб не утримувати ПДФО й військовий збір і не нараховувати ЄСВ', when: 'разом із заявою', status: 'onRequest', pdf: null },
	{ name: 'Витяг із реєстру платників єдиного податку', why: 'щоб підтвердити групу єдиного податку й статус неплатника ПДВ', when: 'разом із заявою', status: 'onRequest', pdf: null },
]);

// Spec 83 §8, «Що входить у ціну» on «Ціна й оплата». `assistant: true` marks the line that carries the
// «Ще не ввімкнено» badge while `assistantStatus` is 'testing'.
export const priceIncludes = Object.freeze([
	{ text: 'Сервер, на якому працює сайт: окремо за хостинг платити не треба' },
	{ text: 'Сайт за адресою ваш-заклад.tabula.org.ua або на власному домені закладу' },
	{ text: 'Усі девʼять шаблонів і готові розділи за статтею 30 Закону України «Про освіту»' },
	{ text: 'Панель керування сайтом українською' },
	{ text: 'Щоденні зашифровані резервні копії' },
	{ text: 'Оновлення й захищене зʼєднання (HTTPS)' },
	{ text: 'Допомога електронною поштою' },
	{ text: 'Сайт без реклами' },
	{ text: 'Помічник зі штучним інтелектом у межах місячного ліміту', assistant: true },
	{ text: 'Налаштування сайту разом із вами під час онлайн-розмови або перенесення всього старого сайту' },
]);

// Spec 83 §8, «Що буде, якщо вирішите відмовитися» (`#vykhid` of «Ціна й оплата»): the exit, step by step.
// Steps [3] and [4] (the deletion, the locked copies) are owner decision K1 (2026-11-12) and match the control
// plane's letters; «Безпека й дані» (`#vykhid-dani`) renders the same two steps, so their wording lives only here.
export const exitSteps = Object.freeze([
	'Усі документи, фото й новини отримаєте одним архівом. Його можна відкрити в будь-якому браузері, а матеріали — перенести на будь-який інший сайт.',
	'Сайт працює до кінця строку договору.',
	`Ще ${offer.exitClosedDays} днів після цього сайт буде закритий для відвідувачів, але ви зможете увійти й завантажити архів. Якщо назвете адресу нового сайту, стара адреса вестиме туди.`,
	'Потім ми видаляємо сайт, усі його дані й резервні копії на нашому сервері та надсилаємо керівнику лист-підтвердження з датою.',
	`Зашифровані копії сайту в нашому сховищі копій раніше строку не може видалити ніхто, навіть ми: так сховище захищає їх від помилкового чи зловмисного стирання. Прочитати їх можна лише нашим ключем, що зберігається офлайн, і ми цього не робимо. Файли копій зникнуть зі сховища самі — не пізніше ніж через ${offer.copiesGoneDays} днів після видалення; точну дату назве лист-підтвердження.`,
	`Адреса на tabula.org.ua зникає разом із сайтом і щонайменше протягом ${offer.addressHoldMonths} місяців не передається іншому закладу. Власний домен лишається вашим.`,
]);

/** Spec 84 §4: the date «Перевірено …» of an own page — the group «Про сервіс» has its own (`checkedAt.service`). */
export const SERVICE_SLUGS = Object.freeze(['yak-tse-pratsiuie', 'khostynh-i-tsina', 'bezpeka-i-dani', 'zakon-i-sait-shkoly']);
export function checkedOnFor(slug, o = offer) {
	return SERVICE_SLUGS.includes(slug) ? o.checkedAt.service : o.checkedAt.roles;
}

// Spec 84 §5, «Що робимо ми, а що — заклад» (ResponsibilitySplit.astro): `ours` and `school`, each item a text and an
// optional link (href relative to the site's root). «Для директора» shows the same points in short.
export const responsibilities = Object.freeze({
	ours: Object.freeze([
		{ text: 'Розміщуємо сайт на своїх серверах і стежимо, щоб він працював.' },
		{ text: 'Щодня робимо зашифровані резервні копії.' },
		{ text: 'Оновлюємо систему й сертифікат захищеного зʼєднання (HTTPS).' },
		{ text: 'Безкоштовно налаштовуємо сайт разом із закладом або переносимо весь старий сайт.' },
		{ text: `На листи з темою «${offer.urgentSubject}» відповідаємо того самого робочого дня, на інші — протягом ${offer.supportReplyDays} робочих днів.` },
		{ text: 'Надсилаємо договір, акти й рахунки на оплату так, як зручно закладу.' },
	]),
	school: Object.freeze([
		{ text: 'Призначає працівника, який веде сайт.' },
		{ text: 'Наповнює сайт новинами, сторінками й документами.' },
		{
			text: 'Вчасно оприлюднює те, чого вимагає закон, і не оприлюднює інформації з обмеженим доступом.',
			link: { text: 'Що треба оприлюднити', href: 'zakon-i-sait-shkoly/' },
		},
		{ text: 'Отримує згоду батьків, перш ніж фотографувати дітей.' },
		{ text: 'Підписує договір і акти.' },
	]),
});
