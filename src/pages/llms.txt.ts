// llms.txt (llmstxt.org): a short plain-text account of the service for language models and AI search, with the pages
// to read. Every number and date comes from src/config/offer.mjs, every description from the page's own frontmatter.
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { offer, formatDateLongYear, formatGrn, heroKinds } from '../config/offer.mjs';
import { llmsTxt, rootUrl } from '../lib/structured-data.mjs';

const MAIN = ['yak-tse-pratsiuie', 'khostynh-i-tsina', 'dlia-dyrektora', 'dlia-vidpovidalnoho', 'dlia-bukhhalterii', 'zakon-i-sait-shkoly', 'perenesty-sait-z-ucoz', 'sait-dlia-sadochka', 'zrazky-dokumentiv', 'bezpeka-i-dani', 'zaiavka'];
const MORE = ['pidtrymka', 'dohovir', 'personalni-dani', 'dostupnist', 'pro-proiekt'];

export const GET: APIRoute = async ({ site }) => {
	const root = rootUrl(site!, import.meta.env.BASE_URL);
	const pages = new Map((await getCollection('pages')).map((p) => [p.id, p.data]));
	const link = (slug: string) => {
		const data = pages.get(slug);
		if (!data) throw new Error(`llms.txt: no page «${slug}» in src/content/pages/`);
		return { title: data.title, url: `${root}${slug}/`, description: data.description };
	};
	// The guide is imported at build time and may be missing (a fresh clone, a fork build): linked only when it is there.
	const guide = existsSync(path.join(process.cwd(), 'src/content/docs/editor'));
	const text = llmsTxt({
		summary:
			'Табула (Tabula) — сервіс сайтів для закладів освіти України. Заклад отримує готовий сайт із розділами за статтею 30 Закону «Про освіту» разом із сервером, адресою й підтримкою за одну ціну. Сайт ведуть працівники закладу в простій панелі керування.',
		facts: [
			`Для кого: ${heroKinds.join(', ').toLowerCase()}.`,
			`Ціна: ${formatGrn(offer.priceYearUah)} на рік за один сайт, без ПДВ; заклад платить щокварталу по ${formatGrn(offer.priceQuarterUah)} за договором приєднання. Грошей у батьків чи працівників ми не просимо.`,
			`У ціні: сервер, адреса на tabula.org.ua, сайт, резервні копії й підтримка; сайт може працювати й на власному домені, який заклад оплачує реєстраторові окремо; перенесення старого сайту без доплат.`,
			`Безкоштовно до ${formatDateLongYear(offer.pilotUntil)}; кожен новий заклад має щонайменше ${offer.trialDays} безкоштовних днів.`,
			'Що вміє: готові розділи за статтею 30, меню харчування з телефона, документи з КЕП, новини, фото й події, шаблони оформлення.',
			'Де дані: сайт і резервні копії на серверах у ЄС.',
			`Звʼязок: ${offer.supportEmail}.`,
		],
		sections: [
			{ title: 'Основне', links: [{ title: 'Головна', url: root, description: 'що таке Табула, ціна, шаблони, часті запитання' }, ...MAIN.map(link), ...(offer.demoOpen ? [{ title: 'Спробувати демо', url: `${root}sprobuvaty/`, description: 'власна копія вигаданого шкільного сайту в панелі керування, потрібна лише пошта' }] : [])] },
			...(guide ? [{ title: 'Посібник редактора', links: [{ title: 'Посібник редактора', url: `${root}editor/`, description: 'як вести сайт закладу в панелі керування' }] }] : []),
			{ title: 'Optional', links: MORE.map(link) },
		],
	});
	return new Response(text, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
