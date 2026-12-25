// The smooth camera of the long film (scripts/film.mjs): everything is played SLOW times slower than a viewer will see
// it, the browser's screencast is kept as single pictures with their moments, and the film is put together from them at
// FPS frames a second. A recording made at full speed (Playwright's recordVideo: 25 frames a second, some of them
// dropped) reads as jerky; here every frame of a glide or of the pointer's way was really drawn.
//
// What else it does for the eye:
//   - a page that a press opens never cuts in: the press is seen to the end, the wait for the page is left out, and the old
//     screen dissolves into the new one;
//   - a caption fades out before the next one fades in, and slides when it only has to step aside;
//   - a scroll is slower and gentler than in the guide's short clips.
// tabula's scripts/guide-screens/clip.js is used as it is: it is loaded with a slowed clock (loadClipLib).
import { once } from 'node:events';
import { mkdirSync, readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import sharp from 'sharp';

export const SLOW = Number(process.env.FILM_SLOW) || 2; // FILM_SLOW=1: a quick rough take, to see that the steps still pass
export const FPS = 60;
const DISSOLVE_MS = 600;
const PRESS_SEEN_MS = 420; // between a press and the page it opens: the ring's pulse ends, the caption fades
const NEW_PAGE_MS = 200; // the new page stands still before the next step
const CAPTION_OUT_MS = 220;
const STILL_AFTER_MS = 700; // a longer wait is played this long, the rest of it is one still picture
const SETTLED_MS = 350; // real time after a page's load, for its last late drawing

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const base = Date.now();
const slowNow = () => base + (Date.now() - base) / SLOW;
/** A moment of the slowed clock (clip.state.beganAt) as a real one. */
export const toReal = (slow) => base + (slow - base) * SLOW;

/** tabula's clip.js with its own `Date` and `setTimeout` slowed, nothing else changed. */
export function loadClipLib(file) {
	const mod = { exports: {} };
	const run = new Function('require', 'module', 'exports', 'Date', 'setTimeout', readFileSync(file, 'utf8'));
	run(createRequire(file), mod, mod.exports, { now: slowNow }, (fn, ms) => setTimeout(fn, ms * SLOW));
	return mod.exports;
}

// In the page: clip.js's glide with a sine ease (its fastest moment is half as fast as the cubic one's).
function softGlide([top, slow, min, max, first, perPx]) {
	const win = globalThis;
	const from = win.scrollY;
	const distance = top - from;
	if (!distance) return Promise.resolve();
	const ms = Math.min(max, Math.max(min, first + Math.abs(distance) * perPx)) * slow;
	win.__guideGlide = true;
	return new Promise((resolve) => {
		const began = win.performance.now();
		// Not the frame's own time: with the page's animations slowed, that clock is slowed too.
		const step = () => {
			const t = Math.min(1, (win.performance.now() - began) / ms);
			win.scrollTo({ top: from + (distance * (1 - Math.cos(Math.PI * t))) / 2, behavior: 'instant' });
			if (t < 1) win.requestAnimationFrame(step);
			else {
				win.__guideGlide = false;
				resolve();
			}
		};
		win.requestAnimationFrame(step);
	});
}

// In the page: clip.js's own placing of a caption; the same words in another place slide there.
function placeSoftly([source, arg]) {
	const box = () => globalThis.document.getElementById('guide-caption');
	const before = box() && { words: box().textContent, r: box().getBoundingClientRect() };
	(0, eval)(`(${source})`)(arg);
	if (!before || before.words !== box().textContent) {
		// The helper's own fade is short and steep, and the screencast misses the first pictures of an animation: this one
		// waits a moment unseen and comes in evenly.
		for (const run of box().getAnimations()) run.cancel();
		box().animate([{ opacity: 0 }, { opacity: 0, offset: 0.25, easing: 'ease-in-out' }, { opacity: 1 }], { duration: 560 });
		return;
	}
	const r = box().getBoundingClientRect();
	const dx = before.r.x - r.x;
	const dy = before.r.y - r.y;
	if (Math.abs(dx) + Math.abs(dy) < 1) return;
	box().animate([{ translate: `${dx}px ${dy}px` }, { translate: `${dx}px ${dy}px`, offset: 0.2, easing: 'ease-in-out' }, { translate: '0px 0px' }], { duration: 640 });
}

function captionOut(ms) {
	globalThis.sessionStorage.removeItem('guide-caption');
	const box = globalThis.document.getElementById('guide-caption');
	if (!box) return Promise.resolve();
	return box
		.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'ease-in', fill: 'forwards' })
		.finished.then(() => box.remove());
}

/** Slows `page` down and records it into `dir`. -> { direct(clip), stop(), assemble({ from, file }), at(real) } */
export async function startCamera(page, dir) {
	mkdirSync(dir, { recursive: true });
	const cdp = await page.context().newCDPSession(page);
	const frames = []; // { file, at }: at in real ms
	const writes = [];
	const cuts = []; // { from, to }: real ms left out, a dissolve in their place; { from, to, still }: `still` ms of one picture
	let rolling = false;
	let opening = null;

	cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
		cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
		const file = path.join(dir, `${String(frames.length).padStart(6, '0')}.jpg`);
		frames.push({ file, at: metadata.timestamp * 1000 });
		writes.push(writeFile(file, Buffer.from(data, 'base64')));
	});
	// The page's own transitions and animations run at the slowed pace too; a caret would blink SLOW times too fast.
	const pace = async () => {
		await cdp.send('Animation.enable');
		await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 / SLOW });
	};
	await pace();
	await page.addInitScript(() => {
		globalThis.document.addEventListener('DOMContentLoaded', () => {
			const style = globalThis.document.createElement('style');
			style.textContent = '*{caret-animation:manual!important}';
			globalThis.document.head.append(style);
		});
	});

	const wait = page.waitForTimeout.bind(page);
	// The helper's shortest waits are its polling and the pointer's steps: they stay short, so there are more of them.
	page.waitForTimeout = async (ms) => {
		if (ms <= 60) return wait(ms);
		const played = rolling && !opening ? Math.min(ms, STILL_AFTER_MS) : ms;
		await wait(played * SLOW);
		if (ms > played) cuts.push({ from: Date.now(), to: Date.now(), still: ms - played });
	};
	const type = page.keyboard.type.bind(page.keyboard);
	page.keyboard.type = (text, { delay = 0 } = {}) => type(text, { delay: delay * SLOW });
	const evaluate = page.evaluate.bind(page);
	page.evaluate = (fn, arg) => {
		if (fn?.name === 'glideInPage') return evaluate(softGlide, [arg[0], SLOW, 650, 2200, 550, 0.8]);
		if (fn?.name === 'placeInPage') return evaluate(placeSoftly, [fn.toString(), arg]);
		return evaluate(fn, arg);
	};

	const hideCaption = () =>
		Promise.race([evaluate(captionOut, CAPTION_OUT_MS).catch(() => {}), sleep(CAPTION_OUT_MS * SLOW * 2)]);

	// Every page the window opens: held while the press is seen, then left out of the film until it is drawn.
	await page.route('**/*', async (route) => {
		const request = route.request();
		if (!rolling || !request.isNavigationRequest() || request.frame() !== page.mainFrame()) return route.fallback();
		let done;
		if (!opening) {
			opening = new Promise((resolve) => (done = resolve));
			await Promise.all([hideCaption(), sleep(PRESS_SEEN_MS * SLOW)]);
			const cut = { from: Date.now(), to: 0 };
			page.once('load', async () => {
				await pace();
				await evaluate(() => globalThis.document.fonts.ready.then(() => {})).catch(() => {});
				await sleep(SETTLED_MS);
				cut.to = Date.now();
				cuts.push(cut);
				opening = null;
				done();
			});
		}
		return route.fallback();
	});
	const opened = async () => {
		if (!opening) return false;
		await opening;
		return true;
	};

	await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95 });

	/** The clip's actions wait for the page they open; a new caption comes after the old one has gone. */
	function direct(clip) {
		const { say, click, visit } = clip;
		const after = async () => {
			if (await opened()) await page.waitForTimeout(NEW_PAGE_MS);
		};
		return {
			...clip,
			say: async (text, ...rest) => {
				await opened();
				if (rolling) await hideCaption();
				rolling = true;
				await say(text, ...rest);
			},
			click: async (locator) => {
				await click(locator);
				await after();
			},
			visit: async (open, ...rest) => {
				if (rolling) await hideCaption();
				await visit(async (address) => {
					await open(address);
					await opened();
				}, ...rest);
			},
		};
	}

	async function stop() {
		await opened();
		const ended = Date.now();
		await cdp.send('Page.stopScreencast');
		await Promise.all(writes);
		return ended;
	}

	// The film's stretches between the real moments `from` and `to`: { start, end } in real ms, `film` the second each
	// begins at, `dissolve`: it comes in over the last picture of the one before.
	function stretches(from, to) {
		const list = [];
		let start = from;
		let film = 0;
		let dissolve = false;
		const add = (end, still = 0) => {
			list.push({ start, end, film, dissolve });
			film += ((end - start) / SLOW + still) / 1000;
		};
		for (const cut of cuts.filter((c) => c.from > from).sort((a, b) => a.from - b.from)) {
			add(cut.from, cut.still);
			start = cut.to;
			dissolve = !cut.still;
		}
		add(to);
		return { list, seconds: film };
	}

	/** Puts the film together: an MP4 (H.264 + AAC) with the track under it, quiet, a second of fade at each end. */
	async function assemble({ from, to, file, view, music }) {
		const { list, seconds } = stretches(from, to);
		// The same levels as the guide's clips (tabula's clip.js, finishClip): -24 dB on average, peaks under -6 dB.
		const heard = spawnSync('ffmpeg', ['-t', String(seconds), '-i', music, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' });
		const mean = Number(/mean_volume: (-?[\d.]+) dB/.exec(heard.stderr)?.[1]);
		if (!Number.isFinite(mean)) throw new Error(`smooth-camera: no level for ${music}`);
		const sound = `volume=${(-24 - mean).toFixed(2)}dB,alimiter=limit=0.5:level=disabled,afade=t=in:st=0:d=1,afade=t=out:st=${(seconds - 1).toFixed(2)}:d=1`;
		const ffmpeg = spawn(
			'ffmpeg',
			// prettier-ignore
			['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${view.width}x${view.height}`, '-r', String(FPS), '-i', '-',
				'-stream_loop', '-1', '-i', music, '-t', seconds.toFixed(2), '-map', '0:v', '-map', '1:a', '-af', sound,
				'-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
				'-c:v', 'libx264', '-crf', '22', '-preset', 'slow', '-tune', 'animation', '-c:a', 'aac', '-movflags', '+faststart', file],
			{ stdio: ['pipe', 'inherit', 'inherit'] },
		);
		const closed = once(ffmpeg, 'close');
		let n = 0;
		const indexAt = (real) => {
			while (n + 1 < frames.length && frames[n + 1].at <= real) n += 1;
			return n;
		};
		const cache = new Map();
		const pixels = async (index) => {
			if (!cache.has(index)) {
				cache.set(index, await sharp(frames[index].file).resize(view.width, view.height, { fit: 'fill' }).removeAlpha().raw().toBuffer());
				if (cache.size > 3) cache.delete(cache.keys().next().value);
			}
			return cache.get(index);
		};
		let part = 0;
		let old = null; // the last picture before the dissolve
		let last = null;
		for (let i = 0; i < Math.floor(seconds * FPS); i += 1) {
			const t = i / FPS;
			while (part + 1 < list.length && t >= list[part + 1].film) {
				part += 1;
				old = list[part].dissolve ? last : null;
			}
			const into = (t - list[part].film) * 1000;
			let picture = await pixels(indexAt(Math.min(list[part].end, list[part].start + into * SLOW)));
			if (old && into < DISSOLVE_MS) {
				const k = (1 - Math.cos((Math.PI * into) / DISSOLVE_MS)) / 2;
				const mixed = Buffer.allocUnsafe(picture.length);
				for (let p = 0; p < mixed.length; p += 1) mixed[p] = old[p] + (picture[p] - old[p]) * k + 0.5;
				picture = mixed;
			}
			last = picture;
			if (!ffmpeg.stdin.write(picture)) await once(ffmpeg.stdin, 'drain');
		}
		ffmpeg.stdin.end();
		const [code] = await closed;
		if (code !== 0) throw new Error(`smooth-camera: ffmpeg ended with ${code}`);
		/** The second of the film a real moment is at. */
		const at = (real) => {
			const s = list.findLast((one) => one.start <= real) ?? list[0];
			return s.film + (Math.min(real, s.end) - s.start) / SLOW / 1000;
		};
		// How often the browser drew while something moved, as the film shows it: the middle gap and the 95th of a hundred, ms.
		const gaps = frames.slice(1).map((one, i) => (one.at - frames[i].at) / SLOW).filter((gap) => gap < 100 / SLOW).sort((a, b) => a - b);
		return { seconds, at, pictures: frames.length, dissolves: list.filter((s) => s.dissolve).map((s) => s.film), pace: gaps[gaps.length >> 1], slowest: gaps[Math.floor(gaps.length * 0.95)] };
	}

	return { direct, stop, assemble };
}
