#!/usr/bin/env node
// The second film, «Як працює демо»: what a visitor sees from the page «Спробувати» to a saved demo site that
// comes back a fortnight later — the form, the letter with the code, the demo copy of a school's site (the strip,
// the card «З чого почати», a news item in the panel, the public site), «Показати колезі» and the colleague's side,
// «Завершити», the reminder letter and «Продовжити з того місця». Written to
// public/guide/clips/yak-pratsiuie-demo.mp4 with its poster; the pages show it with the music's credit.
//
//   npm run film:demo               (needs a tabula checkout and a cloud checkout beside this one, ffmpeg, Chromium)
//
// What is REAL, all on this computer:
//   - this site, built into a temporary folder with Cloudflare's published always-pass INVISIBLE Turnstile key; the page
//     «Спробувати» and its script are the site's own, unchanged.
//   - the demo broker of the cloud checkout (demo/src: pool, passes, snapshots, shares, the strip and its texts, the
//     pages of «Продовжити», «Демо завершено» and of the colleague), built by its own buildBroker().
//   - a real tabula 1.3 in DEMO_MODE=1 as every slot, from tabula's own `npm run demo:golden -- --seed school` copy,
//     entered the way the host does it (a one-time token in DATA_DIR/demo-entry, sent in X-Tabula-Demo-Entry by the broker).
//   - the demo letter, rendered by the control plane's own letters.js (demoCodeLetter, demoReminderLetter) in a plain
//     mailbox page made here. The code in the letter is a throwaway local one, shown on purpose: the visitor types it.
// What is SIMULATED (and where):
//   - the control plane. The browser never sends the page's two POSTs (/v1/demo/signin, /v1/demo/code) out: the
//     recording answers them here — a code of six digits, the pass signed with a key the broker trusts (cloud's own
//     fake signer), the lead's saved snapshot named in it. The broker's calls to the control plane go to cloud's fake
//     control plane (the settings, «saved» reports). The share letter «Ми також надіслали їх вам на пошту» is that fake's
//     «sent: true»; no such letter is drawn.
//   - the host helper. Cloud's fake helper (src/fake/helper.js) keeps the books; its recycle, snapshot, restore and
//     enter are replaced here by real ones over real tabula processes: a slot is a data folder and a process, a
//     snapshot is a copy of the folder (SQLite's own backup of site.db + the uploads), a restore is that copy laid
//     back and the process started again.
//   - the broker's clock. It runs on a made-up day (12 November 2026, 10:15, the day every clip shows); the pause between
//     «Завершити» and the return is a jump of 13 days of that clock, which no one waits for. Tabula runs on the real clock;
//     its dates are written over, as in every clip (tabula's clip.js).
//   - the colleague's browser: the same recorded window with the lead's cookies set aside and a fade between (a second
//     context cannot be recorded into one video). The lead's cookies come back when the lead does.
//   - the colleague's page is the broker's own with its development switch: a hidden token instead of Cloudflare's
//     widget (the test key prints «only for testing» on it), taken by a stand-in check.
//   - the broker's `Clear-Site-Data` header (it clears the tab's storage on a new session) is dropped by the local front
//     address, otherwise it wipes the clip's pointer and caption between pages.
// The three apps are served from ONE local address (a small proxy below), so tabula's clip helper
// (scripts/guide-screens/clip.js, used as it is) carries its pointer and captions from page to page. The addresses on
// screen are replaced: licey0.tabula.org.ua for the copy, demo.tabula.org.ua for the broker's links. The operator's side
// is not shown.
//
// Environment: TABULA_DIR (default ../tabula), CLOUD_DIR (default ../cloud), FILM_MUSIC (default ~/Downloads/Easy
// Lemon.mp3: the track credited under every player, THIRD_PARTY_LICENSES.md), FILM_SKIP_BUILD=1 (reuse the build),
// FILM_DEMO_SHOTS=<folder> (debug: a screenshot at each `shot()`), FILM_DEMO_PORT (the front address, default 47311).

import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import { createServer, request as httpRequest } from 'node:http';
import net from 'node:net';
import {
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { offer } from '../src/config/offer.mjs';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('../', import.meta.url));
const tabulaDir = path.resolve(process.env.TABULA_DIR || path.join(root, '..', 'tabula'));
const cloudDir = path.resolve(process.env.CLOUD_DIR || path.join(root, '..', 'cloud'));
const music = process.env.FILM_MUSIC || path.join(os.homedir(), 'Downloads', 'Easy Lemon.mp3');
const distDir = path.join(os.tmpdir(), 'tabula-demo-film-dist');
const outDir = path.join(root, 'public', 'guide', 'clips');
export const FILM_NAME = 'yak-pratsiuie-demo';
const BASE = '/site';
const FRONT_PORT = Number(process.env.FILM_DEMO_PORT || 47311);
const FRONT = `http://127.0.0.1:${FRONT_PORT}`;
const CP = 'http://cp.demo-film.invalid';
const PUBLIC_HOST = 'licey0.tabula.org.ua';
const DEMO_HOST = new URL(offer.demoUrl).host;
// Cloudflare's published test key of the INVISIBLE widget that always passes (the visible one prints «only for testing» in the form).
const TEST_SITEKEY = '1x00000000000000000000BB';
const SHOTS = process.env.FILM_DEMO_SHOTS || '';

// The day and the hour the broker's clock starts on (the clip's own «12.11.2026 10:15», Kyiv winter time).
const START_AT = Date.parse('2026-11-12T10:15:00+02:00');
const DAY = 86_400_000;

// The values clip.js keeps steady (its STEADY), for a moment of the broker's clock: the day in Kyiv and the hour.
export function steadyFor(ms) {
	const parts = Object.fromEntries(
		new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Kyiv', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
			.formatToParts(new Date(ms))
			.map((p) => [p.type, p.value]),
	);
	const weekday = new Intl.DateTimeFormat('uk-UA', { timeZone: 'Europe/Kyiv', weekday: 'long' }).format(new Date(ms)).replace(/'/g, 'ʼ');
	const month = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'][Number(parts.month) - 1];
	return {
		date: `${parts.day}.${parts.month}.${parts.year}`,
		iso: `${parts.year}-${parts.month}-${parts.day}`,
		time: `${parts.hour}:${parts.minute}`,
		weekday,
		day: String(Number(parts.day)),
		month,
	};
}
// The broker keeps two slots warm (its WARM_KEPT); the third is laid when a colleague's copy needs it.
const WARM_SLOTS = 2;

const HEAD = { email: 'dyrektor@licey0.example' };
const NEWS = {
	title: 'Запрошуємо на день відкритих дверей',
	text: 'Двері ліцею відкриті для майбутніх першокласників і їхніх батьків. Покажемо класи, лабораторії та бібліотеку.',
};

const escape = (text) =>
	String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** «1 день», «2 дні», «5 днів»: the Ukrainian plural of a count. */
const plural = (n, one, few, many) => {
	const last = n % 10;
	const tens = n % 100;
	if (last === 1 && tens !== 11) return `${n} ${one}`;
	return `${n} ${last >= 2 && last <= 4 && (tens < 12 || tens > 14) ? few : many}`;
};
const daysOf = (n) => plural(n, 'день', 'дні', 'днів');
const minutesOf = (n) => plural(n, 'хвилина', 'хвилини', 'хвилин');

const dateFmt = new Intl.DateTimeFormat('uk-UA', { timeZone: 'Europe/Kyiv', day: 'numeric', month: 'long' });

/**
 * The mailbox page: the list on the left (newest first), the open letter on the right. `letters` are
 * { subject, text, date, to } in the order they came; `open` is the index shown. A line of six grouped digits is the code.
 */
export function mailboxPage(letters, open) {
	const list = letters
		.map((l, i) => ({ l, i }))
		.reverse()
		.map(
			({ l, i }) =>
				`<li class="${i === open ? 'on' : ''}"><b>Tabula</b><span>${escape(l.subject)}</span><small>${escape(l.date)}</small></li>`,
		)
		.join('');
	const letter = letters[open];
	const body = letter.text
		.trimEnd()
		.split('\n')
		.map((line) => {
			if (/^\d{3} \d{3}$/.test(line)) return `<p class="code">${escape(line)}</p>`;
			if (!line) return '<p class="gap"></p>';
			return `<p>${escape(line)}</p>`;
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
article{background:#fff;padding:24px 40px;overflow:auto}
h1{font-size:22px;margin:0 0 6px}.meta{color:#5c636a;font-size:14px;margin:0 0 16px;padding-bottom:12px;border-bottom:1px solid #dee2df}
article p{margin:0;max-width:820px;font-size:15px}article p.gap{height:10px}a{color:#1e6a52}
article p.code{font:700 30px/1.3 ui-monospace,Menlo,monospace;letter-spacing:3px;margin:2px 0}
</style></head><body><div class="top">Пошта <small>${escape(HEAD.email)}</small></div><div class="wrap"><ul>${list}</ul>
<article><h1>${escape(letter.subject)}</h1><p class="meta">Від: Tabula · ${escape(offer.supportEmail)} · Кому: ${escape(letter.to)} · ${escape(letter.date)}</p>${body}</article></div></body></html>`;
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

/**
 * ONE local address for the three: /site/… is this site's build, /__film/… the mailbox, /sprobuvaty/ (the broker's
 * «Спробувати самостійно» link, which names the site's root) goes to /site/sprobuvaty/, the rest is the broker
 * (its Host and Origin untouched: it checks them against the address the page was opened at).
 */
function startFront({ brokerPort, pages }) {
	const server = createServer((req, res) => {
		const url = new URL(req.url, FRONT);
		if (url.pathname === '/sprobuvaty' || url.pathname === '/sprobuvaty/') {
			res.writeHead(302, { location: `${BASE}/sprobuvaty/` });
			return res.end();
		}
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
			{ host: '127.0.0.1', port: brokerPort, method: req.method, path: req.url, headers: req.headers },
			(answer) => {
				const headers = { ...answer.headers };
				delete headers['clear-site-data'];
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
	return new Promise((resolve, reject) => {
		server.once('error', reject);
		server.listen(FRONT_PORT, '127.0.0.1', () => resolve(server));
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
			TABULA_DEMO_TURNSTILE_SITEKEY: TEST_SITEKEY,
			TABULA_CP_URL: CP,
			TABULA_DEMO_URL: FRONT,
			TABULA_DEMO_OPEN: '1',
			TABULA_REQUESTS_OPEN: '1',
		},
	});
	if (run.status !== 0) throw new Error('demo-film: the site build failed');
}

const freePort = () =>
	new Promise((resolve, reject) => {
		const probe = net.createServer();
		probe.once('error', reject);
		probe.listen(0, '127.0.0.1', () => {
			const { port } = probe.address();
			probe.close(() => resolve(port));
		});
	});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Real tabula slots for the broker. Every slot is a data folder and a `node src/server.js` in DEMO_MODE=1 (the
 * environment the host's compose file gives a slot, without the container). Replaces the fake helper's recycle,
 * recycleSnapshot, snapshot, enter and drop; the fake keeps the books (its snapshot list, the status).
 */
async function realHelper({ fake, work, golden, count, origin }) {
	const Database = createRequire(path.join(cloudDir, 'demo', 'package.json'))('better-sqlite3');
	const snaps = path.join(work, 'snapshots');
	mkdirSync(snaps, { recursive: true });
	const slots = [];
	for (let n = 0; n < count; n += 1) {
		slots.push({ name: `slot-${String(n).padStart(2, '0')}`, dir: path.join(work, `slot-${n}`), port: await freePort(), child: null });
	}
	const slotOf = (name) => slots.find((s) => s.name === name);
	const secret = crypto.randomBytes(32).toString('hex');
	const dataKey = crypto.randomBytes(32).toString('base64');

	async function stop(slot) {
		const { child } = slot;
		slot.child = null;
		if (!child || child.exitCode !== null) return;
		await new Promise((resolve) => {
			child.once('exit', resolve);
			child.kill('SIGTERM');
			setTimeout(() => child.kill('SIGKILL'), 8000).unref();
		});
	}
	async function start(slot) {
		const child = spawn('node', ['src/server.js'], {
			cwd: tabulaDir,
			stdio: ['ignore', 'pipe', 'pipe'],
			env: {
				PATH: process.env.PATH,
				NODE_ENV: 'production',
				DATA_DIR: slot.dir,
				PORT: String(slot.port),
				LOG_LEVEL: 'warn',
				DEMO_MODE: '1',
				SITE_VERIFIED: '0',
				TRUST_PROXY: '1',
				SITE_URL: origin,
				SESSION_SECRET: secret,
				DATA_KEY: dataKey,
			},
		});
		slot.child = child;
		let said = '';
		for (const stream of [child.stdout, child.stderr]) {
			stream.on('data', (chunk) => {
				said = (said + chunk).slice(-1500);
			});
		}
		process.once('exit', () => child.kill('SIGKILL')); // a failed run leaves no tabula behind
		for (let n = 0; n < 150; n += 1) {
			if (child.exitCode !== null) throw new Error(`demo-film: tabula of ${slot.name} exited (${child.exitCode}): ${said}`);
			try {
				const res = await fetch(`http://127.0.0.1:${slot.port}/health`);
				if (res.ok) return;
			} catch {
				// not up yet
			}
			await sleep(200);
		}
		throw new Error(`demo-film: tabula of ${slot.name} did not come up`);
	}
	async function lay(slot, from) {
		await stop(slot);
		rmSync(slot.dir, { recursive: true, force: true });
		cpSync(from, slot.dir, { recursive: true });
		await start(slot);
	}

	let recycled = 0;
	// A failed call says why on stderr (the broker's log carries only a code).
	const loud = (name, run) => async (...args) => {
		try {
			return await run(...args);
		} catch (err) {
			console.error(`demo-film: helper ${name} failed:`, err);
			throw err;
		}
	};
	const helper = {
		fake,
		slots,
		portOf: (name) => slotOf(name).port,
		get recycled() {
			return recycled;
		},
		recycle: loud('recycle', async (name, kind) => {
			await fake.recycle(name, kind); // the fake checks the arguments and records the call
			await lay(slotOf(name), golden);
			recycled += 1;
		}),
		recycleSnapshot: loud('recycleSnapshot', async (name, id) => {
			await fake.recycleSnapshot(name, id);
			await lay(slotOf(name), path.join(snaps, id));
		}),
		snapshot: loud('snapshot', async (name, id) => {
			const answer = await fake.snapshot(name, id);
			if (!answer.ok) return answer;
			const slot = slotOf(name);
			const to = path.join(snaps, id);
			cpSync(slot.dir, to, {
				recursive: true,
				filter: (src) => !/(^|\/)(site\.db(-wal|-shm)?|demo-entry|\.server\.lock|\.tmp)$/.test(src),
			});
			const db = new Database(path.join(slot.dir, 'site.db'), { readonly: true });
			try {
				await db.backup(path.join(to, 'site.db'));
			} finally {
				db.close();
			}
			return { ok: true, bytes: statSync(path.join(to, 'site.db')).size };
		}),
		async drop(id) {
			await fake.drop(id);
			rmSync(path.join(snaps, id), { recursive: true, force: true });
		},
		// The host writes the one-time entry: the sha-256 of the token and its expiry, mode 0600; the broker sends the token.
		async enter(name) {
			const token = await fake.enter(name);
			const hash = crypto.createHash('sha256').update(token).digest('hex');
			writeFileSync(path.join(slotOf(name).dir, 'demo-entry'), `${hash} ${Math.floor(Date.now() / 1000) + 120}\n`, { mode: 0o600 });
			return token;
		},
		status: () => fake.status(),
		update: (target) => fake.update(target),
		async stopAll() {
			await Promise.all(slots.map(stop));
		},
	};
	fake.state.status.slots = slots.map((s) => ({ slot: s.name, state: 'running', tag: fake.state.tag }));
	return helper;
}

/**
 * The control plane's two public answers, played in the browser: a code letter for an address (the CP's own
 * letters.js), and, for the right code, a pass the broker accepts, naming the lead's last saved snapshot.
 */
function miniControlPlane({ letters, kyivToday, signer, fakeCp, clock, mail }) {
	const attempts = new Map();
	const leads = new Map();
	const eraseUrl = (token) => `https://cp.tabula.org.ua/v1/demo/erase/${token}`;
	const leadOf = (email) => {
		const key = email.trim().toLowerCase();
		if (!leads.has(key)) leads.set(key, { lead: signer.token(), cta: signer.token(), erase: signer.token() });
		return leads.get(key);
	};
	const savedOf = (lead) => {
		const saved = fakeCp.rec.sessions.filter((x) => x.lead === lead && x.phase === 'saved' && x.snapshot);
		return saved.length ? saved[saved.length - 1] : null;
	};
	const json = (status, body) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
	return {
		signin(form) {
			const email = form.get('email') || '';
			if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !form.get('consent_save')) return json(400, { error: { code: 'invalid' } });
			if (!form.get('cf-turnstile-response')) return json(403, { error: { code: 'bot' } });
			const id = signer.token();
			const code = String(crypto.randomInt(100000, 1000000));
			const who = leadOf(email);
			attempts.set(id, { code, email, who, left: 5 });
			const letter = letters.demoCodeLetter({ code, eraseUrl: eraseUrl(who.erase), demoHost: DEMO_HOST });
			mail({ subject: letter.subject, text: letter.text, to: email });
			return json(200, { attempt: id });
		},
		code(form) {
			const attempt = attempts.get(form.get('attempt') || '');
			if (!attempt) return json(410, { error: { code: 'gone' } });
			if (String(form.get('code') || '').replace(/\s+/g, '') !== attempt.code) {
				attempt.left -= 1;
				return json(400, { error: { code: 'wrong-code' }, left: attempt.left });
			}
			attempts.delete(form.get('attempt'));
			const saved = savedOf(attempt.who.lead);
			const iat = Math.floor(clock() / 1000);
			const pass = signer.sign(
				{ lead: attempt.who.lead, cta: attempt.who.cta, kind: 'school', snapshot: saved ? saved.snapshot : null, source: '', iat, exp: iat + 50 },
			);
			return json(200, { pass, saved: saved ? saved.saved_at || null : null });
		},
		// `untilMs`: the day the snapshot ends; the CP gives the letter its calendar date (Kyiv), as `claimReminder` does.
		reminderLetter({ untilMs, email }) {
			const who = leadOf(email);
			const letter = letters.demoReminderLetter({ until: kyivToday(new Date(untilMs)), tryUrl: `https://tabula.org.ua/sprobuvaty/`, eraseUrl: eraseUrl(who.erase) });
			return { subject: letter.subject, text: letter.text, to: email };
		},
	};
}

async function main() {
	for (const tool of ['ffmpeg', 'ffprobe']) {
		if (spawnSync(tool, ['-version']).status !== 0) throw new Error(`demo-film: ${tool} is not in PATH`);
	}
	if (!existsSync(music)) throw new Error(`demo-film: no music at ${music} (FILM_MUSIC)`);
	if (SHOTS) mkdirSync(SHOTS, { recursive: true });
	buildSite();

	const clipLib = require(path.join(tabulaDir, 'scripts', 'guide-screens', 'clip.js'));
	const letters = require(path.join(cloudDir, 'control', 'src', 'letters.js'));
	const { kyivToday } = require(path.join(cloudDir, 'control', 'src', 'dates.js'));
	const cloudDemo = path.join(cloudDir, 'demo');
	const { buildBroker } = require(path.join(cloudDemo, 'src', 'build.js'));
	const { createPassSigner } = require(path.join(cloudDemo, 'src', 'fake', 'pass.js'));
	const { createFakeHelper } = require(path.join(cloudDemo, 'src', 'fake', 'helper.js'));
	const { createFakeCp } = require(path.join(cloudDemo, 'src', 'fake', 'cp.js'));
	const { createLogger } = require(path.join(cloudDemo, 'src', 'log.js'));
	const { DEFAULTS } = require(path.join(cloudDemo, 'src', 'settings.js'));
	const { LIFE_MS } = require(path.join(cloudDemo, 'src', 'snapshots.js'));
	// The numbers of the captions are the offer's and the broker's own; the two must agree.
	if (LIFE_MS !== offer.demoKeepDays * DAY) throw new Error('demo-film: offer.demoKeepDays is not the broker\'s snapshot life');
	const sessionMinutes = DEFAULTS.hardMin;
	const viewerMinutes = offer.demoViewMinutes;

	const work = mkdtempSync(path.join(os.tmpdir(), 'tabula-demo-film-'));
	const videoDir = mkdtempSync(path.join(os.tmpdir(), 'tabula-demo-film-video-'));
	const golden = path.join(work, 'golden');
	const golder = spawnSync('node', ['scripts/demo-golden.js', '--seed', 'school', '--out', golden], {
		cwd: tabulaDir,
		env: { PATH: process.env.PATH },
		encoding: 'utf8',
	});
	if (golder.status !== 0) throw new Error(`demo-film: demo:golden failed: ${golder.stderr}`);

	// The broker's clock: the made-up day, moving at the real speed, jumpable.
	let shift = Date.now() - START_AT;
	const clock = () => Date.now() - shift;

	const signer = createPassSigner();
	const fakeHelper = createFakeHelper({ delayMs: 0 });
	const slotCount = 3;
	const helper = await realHelper({ fake: fakeHelper, work, golden, count: slotCount, origin: FRONT });
	const fakeCp = createFakeCp({
		key: 'demo-film-key-not-for-production-0123456789',
		config: {
			'demo.open': true,
			'demo.kinds': ['school'],
			'demo.slots': slotCount,
			'demo.idleMin': DEFAULTS.idleMin,
			'demo.hardMin': sessionMinutes,
			'demo.viewerMin': viewerMinutes,
			'demo.viewerSlots': 1,
			'demo.minFreeMb': 0,
		},
	});
	const cpPort = await fakeCp.listen();
	const brokerDir = path.join(work, 'broker');
	mkdirSync(brokerDir, { recursive: true });
	const brokerPort = await freePort();
	const fixtures = path.join(cloudDemo, 'test', 'fixtures');
	const broker = buildBroker(
		{
			host: '127.0.0.1',
			port: brokerPort,
			dataDir: brokerDir,
			logLevel: 'warn',
			cpUrl: `http://127.0.0.1:${cpPort}`,
			cpKey: 'demo-film-key-not-for-production-0123456789',
			shareCodeKey: Buffer.from('demo-film-share-code-key-not-for-production-0123'),
			passPubKeys: [signer.pubKey],
			siteOrigin: FRONT,
			opsOrigin: 'http://127.0.0.1:47312',
			helper: null,
			slotUrl: 'http://127.0.0.1:1',
			cfRanges: [],
			routeMapFile: path.join(fixtures, 'route-map.json'),
			demoKeysFile: path.join(fixtures, 'demo-keys.json'),
			priceUrl: `${FRONT}${BASE}/khostynh-i-tsina/`,
			pollS: 3,
			tickS: 1,
			turnstileSiteKey: 'dev-fake', // the viewer's page without Cloudflare's widget (the test key prints «only for testing» on it)
			snapshotsBudgetMb: 20480,
			orphanSweepS: 86400,
		},
		{
			helper,
			now: clock,
			restartSelf: async () => {},
			turnstile: async (token) => ({ success: token === 'dev-fake-turnstile', action: 'demo-view', hostname: '127.0.0.1' }),
			logger: createLogger({ level: 'warn' }),
			slotTarget: (slot) => new URL(`http://127.0.0.1:${helper.portOf(slot)}`),
		},
	);
	await broker.start();
	for (let n = 0; n < 300 && helper.recycled < WARM_SLOTS; n += 1) await sleep(200);
	if (helper.recycled < WARM_SLOTS) throw new Error('demo-film: the broker did not warm its slots');
	await sleep(2500);

	// The mailbox: the letters in the order they came; the pages the front serves.
	const mailbox = [];
	const addMail = (letter, date = clock()) => mailbox.push({ ...letter, date: dateFmt.format(new Date(date)) });
	const mini = miniControlPlane({ letters, kyivToday, signer, fakeCp, clock, mail: (letter) => addMail(letter) });
	const pages = {
		mailbox: () => mailboxPage(mailbox, mailbox.length - 1),
		'mailbox-first': () => mailboxPage(mailbox, 0),
	};
	const front = await startFront({ brokerPort, pages });

	const browser = await chromium.launch();
	let failed = null;
	try {
		const context = await browser.newContext({
			viewport: clipLib.VIEW,
			recordVideo: { dir: videoDir, size: clipLib.VIEW },
			locale: 'uk-UA',
			colorScheme: 'light',
			reducedMotion: 'reduce',
			bypassCSP: true,
		});
		const quote = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
		const hostRules = [
			[`https?://127\\.0\\.0\\.1:${FRONT_PORT}/__demo`, 'g', `https://${DEMO_HOST}/__demo`],
			[`http://127\\.0\\.0\\.1:${FRONT_PORT}`, 'g', `https://${PUBLIC_HOST}`],
			[quote(`127.0.0.1:${FRONT_PORT}`), 'g', PUBLIC_HOST],
		];
		// The steady day is the broker's: 12 November until the jump, then the day the lead comes back. A page reads it from
		// the cookie `film_steady` that the recording sets after the jump (steadyFor); without it, clip.js's own day.
		const steadyBase = { ...clipLib.STEADY, rules: hostRules, veilStyle: clipLib.VEIL_STYLE };
		await context.addInitScript({
			content: `(${clipLib.steadyScript.toString()})(Object.assign(${JSON.stringify(steadyBase)}, (() => {
				try {
					const m = document.cookie.match(/(?:^|; )film_steady=([^;]+)/);
					return m ? JSON.parse(decodeURIComponent(m[1])) : {};
				} catch {
					return {};
				}
			})()));`,
		});
		await context.addInitScript(clipLib.pointerScript, { touch: false });
		const cors = { 'access-control-allow-origin': FRONT, vary: 'Origin' };
		// The control plane's two public answers (the page's own POSTs never leave the computer).
		await context.route(`${CP}/**`, async (route) => {
			const request = route.request();
			const where = new URL(request.url()).pathname;
			if (request.method() === 'OPTIONS') {
				return route.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'Content-Type' } });
			}
			const form = new URLSearchParams(request.postData() || '');
			const answer = where === '/v1/demo/signin' ? mini.signin(form) : where === '/v1/demo/code' ? mini.code(form) : where === '/v1/demo/landing' ? { status: 204 } : { status: 404, body: '' };
			return route.fulfill({ ...answer, headers: cors });
		});
		// The e-mail check of the broker's own page needs none; this site's page asks nothing from DNS.
		const page = await context.newPage();
		if (SHOTS) {
			page.on('console', (m) => console.log(`[page] ${m.type()}: ${m.text()}`));
			page.on('response', (r) => r.status() >= 400 && console.log(`[page] ${r.status()} ${r.url()}`));
			page.on('requestfailed', (r) => console.log(`[page] failed ${r.url()} ${r.failure()?.errorText}`));
		}
		const pageStarted = Date.now();
		const open = async (address) => {
			await page.goto(`${FRONT}${address}`);
			await page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {});
		};
		const clip = clipLib.makeClip(page);
		const world = { page, context, open, clip, mini, mailbox, addMail, jump: (ms) => { shift -= ms; }, clock, broker, sessionMinutes, viewerMinutes };
		await record(world);
		await clip.finish();
		const recorded = page.video();
		await context.close();
		const lead = Math.max(0, (clip.state.beganAt - pageStarted) / 1000 - 0.15);
		const posterAt = Math.max(0, (posterMark - pageStarted) / 1000 - lead + 2);
		const made = await clipLib.finishClip({ raw: await recorded.path(), dir: videoDir, name: FILM_NAME, lead, music });
		for (const note of clip.state.notes) console.warn(`demo-film: ${note}`);
		const png = spawnSync('ffmpeg', ['-v', 'error', '-ss', String(posterAt), '-i', made.mp4, '-frames:v', '1', '-f', 'image2pipe', '-vcodec', 'png', '-']);
		await sharp(png.stdout).resize({ width: 1280 }).webp({ quality: 80 }).toFile(made.poster);
		for (const [from, ext] of [
			[made.mp4, 'mp4'],
			[made.poster, 'webp'],
		]) {
			const to = path.join(outDir, `${FILM_NAME}.${ext}`);
			spawnSync('cp', [from, to]);
			console.log(`demo-film: ${path.relative(root, to)} — ${Math.round(statSync(to).size / 1024)} KB`);
		}
		console.log(`demo-film: ${made.seconds.toFixed(1)} s`);
		for (const line of timeline) console.log(`demo-film: ${line}`);
	} catch (err) {
		failed = err;
	} finally {
		await browser.close();
		await broker.stop();
		await fakeCp.close();
		await helper.stopAll();
		front.close();
		rmSync(work, { recursive: true, force: true });
		rmSync(videoDir, { recursive: true, force: true });
	}
	if (failed) throw failed;
}

// The moment of the poster's caption (Date.now()), set by record().
let posterMark = 0;
// The steps with their time in the film, printed at the end (the recording's own clock, from the first caption).
const timeline = [];

// The film, scene by scene. Every press goes through the clip's pointer; the mailbox and the colleague's window open
// under a fade, never by a cut.
async function record(world) {
	const { page, context, open, clip, mini, mailbox, addMail, jump, clock, broker, sessionMinutes, viewerMinutes } = world;
	// The page «Спробувати» never goes quiet (the widget polls), so a wait for quiet is a best effort.
	const settle = () => page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {});
	const press = async (locator) => {
		await clip.click(locator);
		await settle();
	};
	let shotNo = 0;
	const shot = async (name) => {
		if (!SHOTS) return;
		shotNo += 1;
		await page.screenshot({ path: path.join(SHOTS, `${String(shotNo).padStart(2, '0')}-${name}.png`) });
	};
	const step = (name) => {
		const at = clip.state.beganAt ? (Date.now() - clip.state.beganAt) / 1000 : 0;
		timeline.push(`${at.toFixed(0).padStart(4)} s  ${name}`);
	};
	// «26 листопада»: the day the saved copy ends, by the broker's own clock.
	const keepUntil = () => dateFmt.format(new Date(clock() + offer.demoKeepDays * DAY));
	const heading = () => page.locator('main h1').first();
	const strip = () => page.locator('.tdemo-strip');
	const stripButton = (name) => strip().getByRole('button', { name, exact: true });

	// 1. The page «Спробувати» on this site.
	step('сторінка «Спробувати», форма');
	await open(`${BASE}/`);
	const tryLink = page.locator('header').getByRole('link', { name: 'Спробувати', exact: true }).first();
	await clip.say('Демо — власна копія вигаданого шкільного сайту. Починаємо зі сторінки «Спробувати»', tryLink);
	await press(tryLink);
	const email = page.locator('#try-email');
	await clip.say('Потрібна лише пошта: на неї прийде код для входу. Решта полів — за бажанням', email, { read: false });
	await clip.fill(email, HEAD.email);
	const consent = page.locator('#try-consent-save');
	await clip.say(`Погодьтеся з умовами: копія зберігається ${daysOf(offer.demoKeepDays)} після останнього збереження`, consent);
	await clip.check(consent);
	// The widget gives its token to the page itself (no hidden field); the press below waits for it.
	const send = page.getByRole('button', { name: 'Надіслати код' });
	await clip.say('Натисніть «Надіслати код»', send);
	await shot('form');
	await press(send);
	await clip.say('Код надіслано. Тепер — до пошти', page.locator('[data-try-code]'));

	// 2. The letter.
	step('лист із кодом');
	await clip.visit(open, '/__film/mailbox', 'Пошта закладу');
	await clip.say('Прийшов лист із кодом для входу в демо', page.locator('article h1'));
	await shot('letter');
	await clip.say(
		`У листі — правила демо: копія зберігається ${daysOf(offer.demoKeepDays)}, а один сеанс обмежений у часі`,
		page.locator('article p', { hasText: 'Як працює демо' }),
	);
	const code = (await page.locator('.code').first().innerText()).replace(/\s+/g, '');
	await clip.visit(open, `${BASE}/sprobuvaty/`, 'Назад на сторінку «Спробувати»');
	const codeField = page.locator('#try-code');
	await clip.say('Впишіть код із листа й натисніть «Увійти»', codeField, { read: false });
	await clip.fill(codeField, code);
	const enter = page.getByRole('button', { name: 'Увійти' });
	await Promise.all([page.waitForURL((url) => url.pathname.startsWith('/admin')), clip.click(enter)]);
	await settle();

	// 3. The demo copy.
	step('демо відкрилося: смужка, картка');
	posterMark = Date.now();
	await page.locator('.tdemo-strip').waitFor();
	await shot('demo-open');
	await clip.say(`Демо відкрилося. Смужка вгорі показує, до котрої години триває сеанс: один сеанс — до ${minutesOf(sessionMinutes)}`, strip());
	await clip.say('Робота зберігається сама, кнопок «Зберегти демо» немає', strip().locator('.tdemo-line.tdemo-full'));
	const card = page.locator('#tdemo-start');
	await clip.say('Картка «З чого почати» підкаже перші кроки', card);
	await clip.click(card.getByRole('button', { name: 'Закрити' }));

	// 4. A news item.
	step('новина в панелі');
	const newsTab = page.locator('nav').getByRole('link', { name: 'Новини' }).first();
	await clip.say('Додамо новину. Відкрийте «Новини»', newsTab);
	await press(newsTab);
	const write = page.getByRole('link', { name: 'Написати новину' }).first();
	await clip.say('Натисніть «Написати новину»', write);
	await press(write);
	await clip.say('Заголовок і текст', page.locator('#title'), { read: false });
	await clip.fill(page.locator('#title'), NEWS.title);
	await page.locator('.ed[data-ready="true"]').first().waitFor();
	await clip.fill(page.locator('.ed-content').first(), NEWS.text);
	const save = page.getByRole('button', { name: /^Зберегти( чернетку)?$/ });
	await clip.say('«Зберегти» — і новина в чернетках', save);
	await clip.click(save);
	await settle();
	const publish = page.locator('.savebar').getByRole('button', { name: 'Опублікувати' });
	await clip.say('«Опублікувати» — і підтвердіть', publish);
	await clip.click(publish);
	await clip.hold(800);
	const dialog = page.locator('#dlg-act[open]');
	await dialog.waitFor();
	await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle' }), clip.click(dialog.locator('[data-slot="ok"]'))]);
	await shot('news-published');

	// 5. The public site.
	step('публічний сайт копії');
	await clip.visit(open, '/', 'Тепер — на сайті');
	await shot('public');
	await clip.say('Так її бачить відвідувач сайту', page.getByText(NEWS.title).first());

	// 6. «Показати колезі».
	step('«Показати колезі»: посилання і код');
	await clip.visit(open, '/admin', 'Назад у панель');
	const share = stripButton('Показати колезі');
	await clip.say('Щоб показати сайт колезі, натисніть «Показати колезі» на смужці', share);
	await press(share);
	const sharePanel = strip().locator('[role="group"][aria-label="Показати колезі"]');
	await clip.say('Колега отримає посилання й код. Код спрацює лише один раз', sharePanel);
	const create = stripButton('Створити посилання і код');
	const created = page.waitForResponse((r) => new URL(r.url()).pathname === '/__demo/share');
	await clip.click(create);
	const link = await (await created).json();
	if (!link.ok) throw new Error('demo-film: the share was refused');
	const viewPath = new URL(link.link).pathname;
	await shot('share');
	await clip.say('Сайт збережено, і з’явилися посилання та код. Надішліть їх колезі, наприклад, у Viber', sharePanel);
	await clip.click(sharePanel.getByRole('button', { name: 'Закрити' }));

	// 7. The colleague's side: another browser (the lead's cookies are set aside), the link, the code.
	step('колега: посилання, код, перегляд');
	const leadCookies = await context.cookies();
	// The strip keeps its card and drafts per copy in the browser's storage (and clears another copy's): one window plays both
	// people, so the lead's storage is set aside with the cookies and comes back with them.
	const leadStorage = await page.evaluate(() => {
		const all = { ...globalThis.localStorage };
		globalThis.localStorage.clear();
		return all;
	});
	const asColleague = async (address) => {
		await context.clearCookies();
		await open(address);
	};
	const asLead = async (address) => {
		await page.evaluate((all) => {
			globalThis.localStorage.clear();
			for (const [key, value] of Object.entries(all)) globalThis.localStorage.setItem(key, value);
		}, leadStorage);
		await context.clearCookies();
		await context.addCookies(leadCookies);
		await open(address);
	};
	await clip.visit(asColleague, viewPath, 'Колега відкриває посилання у своєму браузері', { hold: 1800 });
	await shot('viewer-gate');
	await clip.say('Колега відкриває посилання й вписує код', page.locator('#tdemo-code'), { read: false });
	await clip.fill(page.locator('#tdemo-code'), link.code);
	await Promise.all([page.waitForURL((url) => url.pathname === '/'), clip.click(page.getByRole('button', { name: 'Відкрити сайт' }))]);
	await settle();
	await page.locator('.tdemo-strip').waitFor();
	await shot('viewer-site');
	await clip.say(`Посилання працює один раз, а сайт відкритий для колеги ${minutesOf(viewerMinutes)}`, strip().locator('.tdemo-line.tdemo-full'));
	await clip.say('Колега бачить вашу новину. Його зміни ніде не збережуться', page.getByText(NEWS.title).first());

	// 8. Back to the lead: the one-use link, then «Завершити».
	step('«Завершити», робота збережена');
	const backAddress = '/admin';
	await clip.visit(asLead, backAddress, 'Назад до вашого демо');
	const end = stripButton('Завершити');
	await clip.say('Закінчили? Натисніть «Завершити»', end);
	await press(end);
	const endPanel = strip().locator('[role="group"][aria-label="Завершити"]');
	await clip.say(`Демо збережеться до ${keepUntil()}, і його можна буде продовжити`, endPanel);
	await Promise.all([page.waitForURL((url) => url.pathname === '/__demo/ended'), clip.click(endPanel.getByRole('button', { name: 'Завершити' }))]);
	await settle();
	await shot('ended');
	await clip.say(`Демо завершено. Роботу збережено до ${keepUntil()}`, page.locator('.tdemo-text').last());

	// 9. The reminder, and the way back thirteen days later.
	step('нагадування і повернення');
	jump(13 * DAY);
	// From here the pages show the day of the broker's clock (the panel's «Огляд» says the new day, not 12 November).
	await context.addCookies([{ name: 'film_steady', value: encodeURIComponent(JSON.stringify(steadyFor(clock()))), url: FRONT }]);
	addMail(mini.reminderLetter({ untilMs: clock() + DAY, email: HEAD.email }), clock() - DAY);
	await clip.visit(open, '/__film/mailbox', 'За кілька днів, у пошті', { hold: 1800 });
	await clip.say(`За ${daysOf(offer.demoReminderDays)} до кінця строку надходить нагадування`, page.locator('article h1'));
	await shot('reminder');
	await clip.say('Щоб строк почався заново, достатньо знову зайти в демо за посиланням із листа', page.locator('article p', { hasText: 'просто зайдіть у демо' }));
	await clip.visit(open, `${BASE}/sprobuvaty/`, 'Знову на сторінці «Спробувати»', { hold: 1800 });
	await clip.say('Вписуємо ту саму пошту', page.locator('#try-email'), { read: false });
	await clip.fill(page.locator('#try-email'), HEAD.email);
	await clip.check(page.locator('#try-consent-save'));
	const send2 = page.getByRole('button', { name: 'Надіслати код' });
	await clip.say('Знову «Надіслати код»: кожного разу потрібен новий', send2);
	await press(send2);
	await page.locator('[data-try-code]').waitFor({ state: 'visible' });
	await clip.visit(open, '/__film/mailbox', 'Пошта закладу');
	await clip.say('Новий лист — новий код', page.locator('.code').first());
	const code2 = (await page.locator('.code').first().innerText()).replace(/\s+/g, '');
	await clip.visit(open, `${BASE}/sprobuvaty/`, 'Назад на сторінку «Спробувати»');
	await clip.say('Вписуємо код і входимо', page.locator('#try-code'), { read: false });
	await clip.fill(page.locator('#try-code'), code2);
	await clip.click(page.getByRole('button', { name: 'Увійти' }));

	// 10. «Продовжити з того місця».
	step('«Продовжити з того місця»');
	const resume = page.getByRole('button', { name: 'Продовжити з того місця' });
	await resume.waitFor();
	await shot('chooser');
	await clip.say('Демо знайшло збережений сайт. Оберіть «Продовжити з того місця»', resume);
	await Promise.all([page.waitForURL((url) => url.pathname.startsWith('/admin')), clip.click(resume)]);
	await settle();
	await page.locator('.tdemo-strip').waitFor();
	await clip.say(`Новий сеанс на ${minutesOf(sessionMinutes)}, а строк зберігання відлічується заново: знову ${daysOf(offer.demoKeepDays)}`, strip().locator('.tdemo-line.tdemo-full'));
	await clip.click(page.locator('#tdemo-start').getByRole('button', { name: 'Закрити' }));
	const newsTab2 = page.locator('nav').getByRole('link', { name: 'Новини' }).first();
	await clip.say('Перевіримо, що зроблене раніше на місці. Відкрийте «Новини»', newsTab2);
	await press(newsTab2);
	await shot('news-after');
	await clip.say('Ваша новина тут: робота продовжується з того місця, де ви зупинилися', page.getByText(NEWS.title).first());
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	main().catch((err) => {
		console.error(err);
		process.exit(1);
	});
}
