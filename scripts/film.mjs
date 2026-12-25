#!/usr/bin/env node
// The long film «Від заявки до готового сайту»: what an institution sees from the request on this site to its
// first site set up — the request form, the two letters, the first run of its new site (the code, the name, the
// administrator) and the whole setup guide, ending on the public site. Written to
// public/guide/clips/vid-zaiavky-do-saitu.mp4 with its poster; the pages show it with the music's credit.
//
//   npm run film                    (needs a tabula checkout and a cloud checkout beside this one, ffmpeg, Chromium)
//
// What it runs, all on this computer:
//   - this site, built into dist-film/ (gitignored) with Cloudflare's published always-pass Turnstile key and a made-up
//     control-plane address, whose POST the browser never sends out: the recording answers it with the control plane's
//     own 303 to /zaiavka/diakuiemo/. The e-mail check's DNS question is answered «this domain takes mail».
//   - a fresh tabula site (tabula's test/helpers/seededSite.js, `fresh: true`, «on hosting» against tabula's fake control
//     plane), the same throwaway site the guide's «Початок» clip records.
//   - the two letters, rendered from the control plane's own letters.js (requestLetter, handoverLetter), in a plain
//     mailbox page made here. The setup code is hidden behind dots, as in the guide's clip.
// All three are served from ONE local address (a small proxy below), so the pointer, the caption and the fades of
// tabula's clip helper (scripts/guide-screens/clip.js, used as it is) carry over from page to page. The address the
// pages show is replaced by licey0.tabula.org.ua. The operator's side (checking the request, creating the site) is not
// shown: a caption says it happens.
//
// Environment: TABULA_DIR (default ../tabula), CLOUD_DIR (default ../cloud), FILM_MUSIC (default ~/Downloads/Easy
// Lemon.mp3: the track credited under every player, THIRD_PARTY_LICENSES.md), FILM_SKIP_BUILD=1 (reuse dist-film/),
// FILM_OUT (another folder for the result: a trial). The camera is scripts/lib/smooth-camera.mjs: the film is played slower
// than it is shown and put together picture by picture, so a run takes about ten minutes.

import { spawnSync } from 'node:child_process';
import { createServer, request as httpRequest } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { offer } from '../src/config/offer.mjs';
import { FPS, loadClipLib, startCamera, toReal } from './lib/smooth-camera.mjs';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('../', import.meta.url));
const tabulaDir = path.resolve(process.env.TABULA_DIR || path.join(root, '..', 'tabula'));
const cloudDir = path.resolve(process.env.CLOUD_DIR || path.join(root, '..', 'cloud'));
const music = process.env.FILM_MUSIC || path.join(os.homedir(), 'Downloads', 'Easy Lemon.mp3');
const distDir = path.join(root, 'dist-film');
const outDir = path.join(root, 'public', 'guide', 'clips');
export const FILM_NAME = 'vid-zaiavky-do-saitu';
const BASE = '/site';
const CP = 'http://cp.film.invalid';
const PUBLIC_HOST = 'licey0.tabula.org.ua';
// Cloudflare's published test key: the widget always passes (offer.mjs names it for a local control plane).
const TEST_SITEKEY = '1x00000000000000000000AA';

const SCHOOL = 'Вигаданий ліцей № 0';
const PLACE = 'м. Вигадане';
const HEAD = { name: 'Олена Уявна', position: 'Директорка', email: 'dyrektor@licey0.example' };
const ADMIN = { name: HEAD.name, email: HEAD.email, password: 'guide-demo-passw0rd' };

/** An eight-digit ЄДРПОУ with a right check digit (the form's own rule): a made-up code that passes the form. */
export function edrpouFor(seven) {
	const d = [...seven].map(Number);
	const n = Number(`${seven}0`);
	const shifted = n > 30_000_000 && n < 60_000_000;
	const first = shifted ? [7, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 7];
	const second = shifted ? [9, 3, 4, 5, 6, 7, 8] : [3, 4, 5, 6, 7, 8, 9];
	const mod = (w) => w.reduce((sum, weight, i) => sum + weight * d[i], 0) % 11;
	let check = mod(first);
	if (check === 10) check = mod(second);
	if (check === 10) check = 0;
	return `${seven}${check}`;
}

const escape = (text) =>
	String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * The mailbox page: the list on the left (newest first), the open letter on the right. `letters` are
 * { subject, text, links: { [line prefix]: href }, mask: [line prefix] } in the order they came; `open` is the index shown.
 */
export function mailboxPage(letters, open) {
	const from = `Tabula · ${offer.supportEmail}`;
	const list = letters
		.map((l, i) => ({ l, i }))
		.reverse()
		.map(
			({ l, i }) =>
				`<li class="${i === open ? 'on' : ''}"><b>Tabula</b><span>${escape(l.subject)}</span><small>12 листопада</small></li>`,
		)
		.join('');
	const letter = letters[open];
	const body = letter.text
		.trimEnd()
		.split('\n')
		.map((line) => {
			const masked = (letter.mask || []).find((prefix) => line.startsWith(prefix));
			if (masked) return `<p>${escape(masked)}<span class="code">••••••••••••</span></p>`;
			const linked = Object.keys(letter.links || {}).find((prefix) => line.startsWith(prefix));
			if (linked) {
				const href = letter.links[linked];
				return `<p>${escape(linked)}<a href="${escape(href)}" id="letter-link">${escape(line.slice(linked.length))}</a></p>`;
			}
			return line ? `<p>${escape(line)}</p>` : '<p class="gap"></p>';
		})
		.join('');
	return `<!doctype html><html lang="uk"><head><meta charset="utf-8"><title>Пошта</title><style>
*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,sans-serif;color:#1d2125;background:#eef1ef}
.top{height:56px;display:flex;align-items:center;gap:12px;padding:0 24px;background:#fff;border-bottom:1px solid #dee2df;font-weight:600}
.top small{font-weight:400;color:#5c636a}
.wrap{display:grid;grid-template-columns:340px 1fr;height:calc(100vh - 56px)}
ul{list-style:none;margin:0;padding:8px;background:#f7f8f7;border-right:1px solid #dee2df;overflow:auto}
li{display:grid;gap:2px;padding:12px 14px;border-radius:8px;margin-bottom:4px}
li span{font-size:14px}li small{color:#5c636a;font-size:13px}li.on{background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.08)}
article{background:#fff;padding:28px 40px;overflow:auto}
h1{font-size:24px;margin:0 0 8px}.meta{color:#5c636a;font-size:14px;margin:0 0 22px;padding-bottom:14px;border-bottom:1px solid #dee2df}
article p{margin:0;max-width:760px}article p.gap{height:12px}a{color:#1e6a52}.code{letter-spacing:2px;font-weight:600}
</style></head><body><div class="top">Пошта <small>${escape(HEAD.email)}</small></div><div class="wrap"><ul>${list}</ul>
<article><h1>${escape(letter.subject)}</h1><p class="meta">Від: ${escape(from)} · Кому: ${escape(HEAD.email)}</p>${body}</article></div></body></html>`;
}

const TYPES = {
	'.html': 'text/html; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.json': 'application/json; charset=utf-8',
	'.svg': 'image/svg+xml',
	'.webp': 'image/webp',
	'.jpg': 'image/jpeg',
	'.png': 'image/png',
	'.woff2': 'font/woff2',
	'.pdf': 'application/pdf',
	'.mp4': 'video/mp4',
};

/** One local address for the three: /site/… is this site's build, /__film/… the mailbox, the rest the tabula site. */
function startProxy({ tabulaUrl, pages }) {
	const target = new URL(tabulaUrl);
	const server = createServer((req, res) => {
		const url = new URL(req.url, 'http://film.local');
		if (url.pathname === BASE || url.pathname.startsWith(`${BASE}/`)) {
			let file = path.join(distDir, path.normalize(decodeURIComponent(url.pathname.slice(BASE.length)) || '/'));
			if (!file.startsWith(distDir)) file = '';
			if (file && existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
			if (!file || !existsSync(file)) {
				res.writeHead(404, { 'content-type': 'text/plain' });
				return res.end('not found');
			}
			res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
			return res.end(readFileSync(file));
		}
		if (url.pathname.startsWith('/__film/')) {
			const page = pages[url.pathname.slice('/__film/'.length)];
			res.writeHead(page ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' });
			return res.end(page ? page() : 'not found');
		}
		const upstream = httpRequest(
			{
				host: target.hostname,
				port: target.port,
				method: req.method,
				path: req.url,
				headers: { ...req.headers, host: target.host },
			},
			(answer) => {
				const headers = { ...answer.headers };
				if (headers.location) headers.location = headers.location.replace(target.origin, '');
				res.writeHead(answer.statusCode, headers);
				answer.pipe(res);
			},
		);
		upstream.on('error', (err) => {
			res.writeHead(502);
			res.end(String(err));
		});
		req.pipe(upstream);
	});
	return new Promise((resolve) => {
		server.listen(0, '127.0.0.1', () => resolve({ server, origin: `http://127.0.0.1:${server.address().port}` }));
	});
}

function buildSite() {
	if (process.env.FILM_SKIP_BUILD === '1' && existsSync(distDir)) return;
	const run = spawnSync('npx', ['astro', 'build', '--outDir', distDir], {
		cwd: root,
		stdio: 'inherit',
		env: {
			...process.env,
			SITE_BASE: BASE,
			TABULA_TURNSTILE_SITEKEY: TEST_SITEKEY,
			TABULA_CP_URL: CP,
			TABULA_REQUESTS_OPEN: '1',
		},
	});
	if (run.status !== 0) throw new Error('film: the site build failed');
}

async function main() {
	for (const tool of ['ffmpeg', 'ffprobe']) {
		if (spawnSync(tool, ['-version']).status !== 0) throw new Error(`film: ${tool} is not in PATH`);
	}
	if (!existsSync(music)) throw new Error(`film: no music at ${music} (FILM_MUSIC)`);
	buildSite();

	const clipLib = loadClipLib(path.join(tabulaDir, 'scripts', 'guide-screens', 'clip.js'));
	const { startSeededSite } = require(path.join(tabulaDir, 'test', 'helpers', 'seededSite.js'));
	const { startFakeControlPlane } = require(path.join(tabulaDir, 'test', 'helpers', 'fakeControlPlane.js'));
	const letters = require(path.join(cloudDir, 'control', 'src', 'letters.js'));

	const dataDir = mkdtempSync(path.join(os.tmpdir(), 'tabula-film-'));
	const videoDir = mkdtempSync(path.join(os.tmpdir(), 'tabula-film-video-'));
	const platform = await startFakeControlPlane({});
	const site = await startSeededSite(dataDir, {
		fresh: true,
		envOverrides: { TABULA_HOSTED: true, PLATFORM_URL: platform.url, PLATFORM_SITE_KEY: platform.siteKey },
	});
	const received = letters.requestLetter({ days: offer.requestReplyDays });
	const handover = letters.handoverLetter({
		// A school that joins before offer.pilotUntil gets the pilot (the control plane's planForNewSite while
		// pilot.openUntil has not passed), so its letter names the same day as the site: «безкоштовно до …».
		site: { plan_key: 'pilot', pilot_until: offer.pilotUntil, created_at: '2026-11-12', verified: 'yes' },
		schoolName: SCHOOL,
		address: PUBLIC_HOST,
		code: 'hidden',
		guideUrl: 'https://tabula.org.ua/editor/',
	});
	const mail = [
		{ subject: received.subject, text: received.text },
		{
			subject: handover.subject,
			text: handover.text,
			links: { 'Панель керування: ': '/admin/setup' },
			mask: ['Код першого запуску: '],
		},
	];
	const pages = {
		'mail-1': () => mailboxPage(mail.slice(0, 1), 0),
		'mail-2': () => mailboxPage(mail, 1),
	};
	const proxy = await startProxy({ tabulaUrl: site.baseUrl, pages });
	const port = new URL(proxy.origin).port;
	const browser = await chromium.launch();
	try {
		const context = await browser.newContext({
			viewport: clipLib.VIEW,
			locale: 'uk-UA',
			colorScheme: 'light',
			reducedMotion: 'reduce',
			bypassCSP: true,
		});
		// The day the support's access ends (two weeks from today) is shown on «Огляд»: the same made-up day as the letter's
		// (12.11 + 14), since the recording writes today over as 12.11.
		const inTwoWeeks = new Date(Date.now() + 14 * 86400000);
		const pad = (n) => String(n).padStart(2, '0');
		const supportUntil = `${pad(inTwoWeeks.getDate())}\\.${pad(inTwoWeeks.getMonth() + 1)}\\.${inTwoWeeks.getFullYear()}`;
		const hostRules = [
			[supportUntil, 'g', '26.11.2026'],
			[`http://127\\.0\\.0\\.1:${port}`, 'g', `https://${PUBLIC_HOST}`],
			[`127\\.0\\.0\\.1:${port}`, 'g', PUBLIC_HOST],
		];
		await context.addInitScript(clipLib.steadyScript, { ...clipLib.STEADY, rules: hostRules, veilStyle: clipLib.VEIL_STYLE });
		await context.addInitScript(clipLib.pointerScript, { touch: false });
		// The request leaves for nowhere: the control plane's answer is its own 303 to the thank-you page.
		await context.route(`${CP}/**`, (route) =>
			route.fulfill({ status: 303, headers: { location: `${proxy.origin}${BASE}/zaiavka/diakuiemo/` } }),
		);
		// The e-mail check asks DNS whether the domain takes mail: yes, for this made-up one.
		await context.route('https://cloudflare-dns.com/**', (route) =>
			route.fulfill({
				status: 200,
				contentType: 'application/dns-json',
				body: JSON.stringify({ Status: 0, Answer: [{ type: 15, data: '10 mx.licey0.example.' }] }),
			}),
		);
		const page = await context.newPage();
		const camera = await startCamera(page, path.join(videoDir, 'frames'));
		const open = async (address) => {
			await page.goto(`${proxy.origin}${address}`, { waitUntil: 'networkidle' });
		};
		const clip = camera.direct(clipLib.makeClip(page));
		await record({ page, open, clip });
		await clip.finish();
		const ended = await camera.stop();
		await context.close();
		const film = path.join(videoDir, `${FILM_NAME}.mp4`);
		const poster = path.join(videoDir, `${FILM_NAME}.webp`);
		const put = await camera.assemble({ from: toReal(clip.state.beganAt), to: ended, file: film, view: clipLib.VIEW, music });
		console.log(`film: ${put.pictures} pictures, ${FPS} frames a second (drawn every ${put.pace.toFixed(1)} ms, 95 % within ${put.slowest.toFixed(1)} ms), pages dissolve at ${put.dissolves.map((t) => t.toFixed(1)).join(', ')} s`);
		const posterAt = put.at(posterMark) + 2.5;
		for (const note of clip.state.notes) console.warn(`film: ${note}`);
		// The poster is the moment the site works and the setup guide begins (a frame of our own home would read as a page in a
		// page): the caption that says so is on screen.
		const png = spawnSync('ffmpeg', ['-v', 'error', '-ss', String(posterAt), '-i', film, '-frames:v', '1', '-f', 'image2pipe', '-vcodec', 'png', '-']);
		await sharp(png.stdout).resize({ width: 1280 }).webp({ quality: 80 }).toFile(poster);
		for (const [from, ext] of [
			[film, 'mp4'],
			[poster, 'webp'],
		]) {
			const to = path.join(process.env.FILM_OUT || outDir, `${FILM_NAME}.${ext}`);
			spawnSync('cp', [from, to]);
			console.log(`film: ${path.relative(root, to)} — ${Math.round(statSync(to).size / 1024)} KB`);
		}
		console.log(`film: ${put.seconds.toFixed(1)} s`);
	} finally {
		await browser.close();
		await site.stop();
		await platform.close();
		proxy.server.close();
		rmSync(dataDir, { recursive: true, force: true });
		rmSync(videoDir, { recursive: true, force: true });
	}
}

// The moment of the poster's caption (Date.now()), set by record().
let posterMark = 0;

// The film, scene by scene. Every press goes through the clip's pointer; nothing is reached by its address but the
// mailbox, which opens under a fade.
async function record({ page, open, clip }) {
	const settle = () => page.waitForLoadState('networkidle');
	const press = async (locator) => {
		await clip.click(locator);
		await settle();
	};
	const go = () => page.locator('.form-act .btn--go').last();
	const heading = () => page.locator('main h1').first();
	const field = (name) => page.locator(`#req-${name}`);

	// 1. The request on this site.
	await open(`${BASE}/`);
	const ask = page.locator('main').getByRole('link', { name: 'Подати заявку' }).first();
	await clip.say('Усе починається із заявки на сайті Tabula', ask);
	await press(ask);
	await clip.say('Код ЄДРПОУ й пошта: на неї надійдуть наші листи', [field('edrpou'), field('email')], {
		read: false,
	});
	await clip.fill(field('edrpou'), edrpouFor('2015479'));
	await clip.fill(field('email'), HEAD.email);
	// Leaving the field shows the line about the mail service, which moves the form down: before the next press, not under it.
	await field('email').blur();
	await clip.hold(600);
	await clip.say('Назва закладу й населений пункт', [field('school'), field('place')], { read: false });
	await clip.fill(field('school'), SCHOOL);
	await clip.fill(field('place'), PLACE);
	await clip.say('Хто подає заявку', [field('name'), field('position')], { read: false });
	await clip.fill(field('name'), HEAD.name);
	await clip.fill(field('position'), HEAD.position);
	const signer = page.locator('label[for="req-signer-school"]');
	await clip.say('Хто у вас підписує договори? Можна відповісти «Не знаю»', page.locator('[name="signer"]').first());
	await clip.click(signer);
	await clip.say('Згода на обробку даних — і «Надіслати заявку»', field('consent'));
	await clip.check(field('consent'));
	await page.waitForFunction(() => {
		const token = globalThis.document.querySelector('[name="cf-turnstile-response"]');
		return token && token.value;
	});
	const send = page.getByRole('button', { name: 'Надіслати заявку' });
	await press(send);
	await clip.say('Заявку надіслано', heading());

	// 2. The letters.
	await clip.visit(open, '/__film/mail-1', 'Пошта закладу');
	await clip.say('Одразу надходить лист: заявку отримано', page.locator('article h1'));
	await clip.hold(900);
	await clip.visit(open, '/__film/mail-2', 'Ми телефонуємо, відповідаємо на запитання й створюємо сайт', {
		hold: 2400,
	});
	await clip.say('Коли сайт готовий, надходить лист з адресою й кодом першого запуску', page.locator('article h1'));
	await clip.say('Код діє, доки ви не створите обліковий запис. Не пересилайте цей лист', page.locator('.code'));
	const link = page.locator('#letter-link');
	await clip.say('Відкрийте панель керування за посиланням з листа', link);
	await press(link);

	// 3. The first run.
	await page.evaluate(() => {
		const code = globalThis.document.getElementById('code');
		if (code) code.style.webkitTextSecurity = 'disc';
	});
	await clip.say('Перший запуск: введіть код з листа', page.locator('#code'), { read: false });
	await clip.fill(page.locator('#code'), 'e2e0-setup-code');
	await clip.say('Натисніть «Далі»', go());
	await press(go());
	await clip.say('Повна назва закладу — так, як у статуті', page.locator('#site_name'), { read: false });
	await clip.fill(page.locator('#site_name'), SCHOOL);
	await clip.say('Натисніть «Далі»', go());
	await press(go());
	const names = ['#display_name', '#email', '#password', '#passwordConfirm'].map((s) => page.locator(s));
	await clip.say('Ваш обліковий запис адміністратора: імʼя, пошта й пароль', names, { read: false });
	await clip.fill(names[0], ADMIN.name);
	await clip.fill(names[1], ADMIN.email);
	await clip.fill(names[2], ADMIN.password);
	await clip.fill(names[3], ADMIN.password);
	const create = page.getByRole('button', { name: 'Створити сайт' }).last();
	await clip.say('Натисніть «Створити сайт»', create);
	await Promise.all([page.waitForURL(/setup-guide\/kind/), clip.click(create)]);
	await settle();

	// 4. The setup guide, step by step.
	posterMark = Date.now();
	await clip.say('Сайт уже працює. Майстер налаштування проведе через шість кроків', page.locator('.stps'));
	await clip.say('Крок 1 — вид закладу', page.locator('fieldset').first());
	await clip.click(page.locator('label:has(#institution-kind-zzso), label[for="institution-kind-zzso"]').first());
	await clip.say('Натисніть «Зберегти й далі»', go());
	await press(go());
	await clip.say('Крок 2 — область і населений пункт. Лого й контакти можна додати пізніше', [
		page.locator('#region'),
		page.locator('#settlement'),
	]);
	await clip.select(page.locator('#region'), { index: 1 });
	await clip.fill(page.locator('#settlement'), PLACE);
	await clip.say('Натисніть «Зберегти й далі»', go());
	await press(go());
	await clip.say('Крок 3 — шаблон. Праворуч видно, як виглядатиме сайт', page.locator('#guide-template-title'));
	await press(page.locator('label.card', { hasText: 'Газета' }));
	await clip.hold(900);
	await clip.say('Подобається? «Зберегти й далі». Змінити шаблон можна будь-коли', go());
	await press(go());
	await clip.say('Кольори шаблону можна лишити як є', heading());
	await press(go());
	await clip.say('Шрифти й кути — теж за бажанням', heading());
	await press(go());
	await clip.say('Крок 4 — меню, розділ за розділом: чи потрібен він і як називається', [
		heading(),
		page.locator('#section-name'),
	]);
	await clip.say('Сторінки розділу вже позначено: вони зʼявляться на сайті одразу', page.locator('#guide-pages-h'));
	await clip.say('Натисніть «Зберегти й далі» — і до наступного розділу', go());
	await press(go());
	for (let n = 0; n < 4; n += 1) {
		const name = (await heading().innerText()).trim();
		await clip.say(`Розділ «${name}»: перегляньте й збережіть`, go());
		await press(go());
	}
	await clip.say('Підсумок меню: стан кожного розділу, а «Змінити» веде до нього', heading());
	await clip.say('Усе гаразд — «Зберегти й далі»', go());
	await press(go());
	const skip = page.getByRole('button', { name: 'Пропустити цей крок' });
	await clip.say('Крок 5 — пошта сайту. Її можна налаштувати пізніше', skip);
	await press(skip);
	await clip.say('Крок 6 — резервні копії, вхід і колеги: усе вже обрано', go());
	await press(go());
	const done = page.getByRole('button', { name: 'Готово — до „Огляду“' });
	await clip.say('Готово: видно, що зроблено, а що пропущено', done);
	await press(done);
	await clip.say('«Огляд» підкаже, з чого почати наповнення', heading());

	// 5. The public site.
	await clip.visit(open, '/', 'Тепер — на сайті');
	const nav = page.locator('nav').first();
	await clip.say('Сайт закладу працює: меню вже на місці', nav);
	await clip.click(nav.locator('a:visible, button:visible, summary:visible', { hasText: 'Про заклад' }).first());
	await clip.say('А в кожному розділі — його сторінки. Далі — наповнення: посібник допоможе', nav);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	main().catch((err) => {
		console.error(err);
		process.exit(1);
	});
}
