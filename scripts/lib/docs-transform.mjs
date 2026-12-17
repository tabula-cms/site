// Pure functions used by scripts/fetch-docs.mjs to turn tabula-cms/tabula's docs/ into
// Starlight content. Nothing here touches the filesystem or the network, so it is unit-tested
// directly with fixture strings (see test/docs-transform.test.mjs).
//
// See issue #3 ("spec: import Tabula docs into the site") for the rules this implements.

/** The four folders of tabula-cms/tabula's docs/ the import knows, in the fixed sidebar order. */
export const IMPORTED_FOLDERS = ['editor', 'install', 'qa', 'dev'];

/** The folders actually published on the site. Tabula is a closed service now (no self-hosting, no public
 * repository): install/ (own server), qa/ (internal) and dev/ (developers) are not published, and a link
 * from a published page into them, or anywhere else outside the published set, keeps its text and loses
 * the link (`unlinkOutside` in rewriteLink()). */
export const PUBLISHED_FOLDERS = ['editor'];

// Anything else under docs/ — INDEX.md itself, issues/, audits/, design/ — is internal-only and
// never copied; classifyRepoPath() below falls through to "not published" for all of it, which
// is what turns a link to any of them into an absolute GitHub link (see rewriteLink()).

const TABULA_REPO = 'tabula-cms/tabula';

/**
 * `README.md` becomes `index.md` (Starlight folder index); every other file keeps its name.
 */
export function outputFileName(fileName) {
	return fileName === 'README.md' ? 'index.md' : fileName;
}

/**
 * Starlight's slug for a page file name: the lower-cased file name without its extension.
 * Every real Tabula doc file name is already a lower-case, hyphenated, ASCII slug, so this is
 * intentionally just a lower-case + strip-extension, not a full transliterating slugifier.
 */
export function slugFromFileName(fileName) {
	return fileName.replace(/\.md$/i, '').toLowerCase();
}

/**
 * The site URL of a page, given its folder (`editor`, `install`, `qa`, `dev`) and original file
 * name (`README.md` or `name.md`). Always begins and ends with `/`, never has a leading site
 * `base` (Starlight does not prefix Markdown body links with `base` — see CLAUDE.md/astro.config.mjs
 * — so links are computed and emitted relative, never absolute-from-root).
 */
export function pageUrl(folder, fileName) {
	if (fileName === 'README.md') return `/${folder}/`;
	return `/${folder}/${slugFromFileName(fileName)}/`;
}

/**
 * The relative href from one page's URL to another, per the spec's rule:
 * `path.posix.relative(dirOf(from), dirOf(to)) + '/'` (`./` when the pages are the same),
 * with the anchor appended verbatim. Both URLs are directory-like (they end in `/`), which is
 * exactly what makes plain `path.posix.relative` do the right thing here: a page's own URL is
 * its own "directory" for the purpose of resolving a relative link from it.
 */
export function relativeHref(fromUrl, toUrl, anchor = '') {
	const relative = posixRelative(fromUrl, toUrl);
	const href = relative === '' ? './' : `${relative}/`;
	return `${href}${anchor}`;
}

// Minimal reimplementation of path.posix.relative for two slash-separated absolute paths, kept
// local so this module has zero imports and is trivially importable in tests and in the CLI.
function posixRelative(from, to) {
	const fromParts = from.split('/').filter(Boolean);
	const toParts = to.split('/').filter(Boolean);
	let common = 0;
	while (
		common < fromParts.length &&
		common < toParts.length &&
		fromParts[common] === toParts[common]
	) {
		common += 1;
	}
	const up = fromParts.length - common;
	const down = toParts.slice(common);
	return [...Array(up).fill('..'), ...down].join('/');
}

/**
 * Resolves a relative (or root-relative) link target (posix-style, may contain `..`) against
 * the directory of the repository path it was written in, and normalises `..`/`.` segments.
 * Both paths are repository paths (posix, no leading slash), e.g. `docs/editor/novyny.md` +
 * `../install/README.md` -> `docs/install/README.md`. A target starting with `/` is resolved
 * from the repository root instead of the current page's directory (e.g. `/SECURITY.md` ->
 * `SECURITY.md`, regardless of where the link was written) — no real Tabula doc link does this
 * today, but a root-relative link is valid Markdown and must not be treated as external.
 */
export function resolveRepoPath(fromRepoPath, target) {
	const trailingSlash = target.endsWith('/');
	const isRooted = target.startsWith('/');
	const fromDir = isRooted ? [] : fromRepoPath.split('/').slice(0, -1);
	const targetParts = (isRooted ? target.slice(1) : target).split('/');
	const parts = [...fromDir, ...targetParts];
	const resolved = [];
	for (const part of parts) {
		if (part === '' || part === '.') continue;
		if (part === '..') {
			resolved.pop();
			continue;
		}
		resolved.push(part);
	}
	return resolved.join('/') + (trailingSlash ? '/' : '');
}

/**
 * Splits a Markdown link/image target into its path part and its `#anchor` (kept verbatim,
 * including the `#`), e.g. `bekapy.md#anchor` -> `{ pathPart: 'bekapy.md', anchor: '#anchor' }`,
 * `#anchor` -> `{ pathPart: '', anchor: '#anchor' }`.
 */
export function splitTargetAndAnchor(target) {
	const hashIndex = target.indexOf('#');
	if (hashIndex === -1) return { pathPart: target, anchor: '' };
	return { pathPart: target.slice(0, hashIndex), anchor: target.slice(hashIndex) };
}

/**
 * Parses the raw text between `(` and `)` in `[label](target)`: an optional `"title"` (or
 * `'title'`) suffix, and the URL itself optionally wrapped in `<...>`. None of this appears in
 * the real docs today, but both forms are valid Markdown and must not be swallowed into the
 * path when resolving a link. `title` is returned with its leading whitespace intact (empty
 * string when absent) so callers can just concatenate it back onto the end of a rewritten href.
 */
export function parseLinkTarget(raw) {
	let rest = raw;
	let title = '';
	const titleMatch = /^(.*?)(\s+"[^"]*"|\s+'[^']*')$/.exec(rest);
	if (titleMatch) {
		rest = titleMatch[1];
		title = titleMatch[2];
	}
	let url = rest.trim();
	if (url.startsWith('<') && url.endsWith('>') && url.length >= 2) {
		url = url.slice(1, -1);
	}
	return { url, title };
}

/** Splits a `?query` suffix off a path (before any `#anchor` has already been removed). Returns
 * the query with its leading `?`, or `''` when absent. */
export function splitQuery(pathPart) {
	const queryIndex = pathPart.indexOf('?');
	if (queryIndex === -1) return { pathOnly: pathPart, query: '' };
	return { pathOnly: pathPart.slice(0, queryIndex), query: pathPart.slice(queryIndex) };
}

function isExternalScheme(pathPart) {
	return /^([a-z][a-z0-9+.-]*:)/i.test(pathPart) && !/^\.{0,2}\//.test(pathPart);
}

/** A repository path is "published" when it is exactly `docs/<one of the four folders>/<file>.md`
 * (no nested subfolders exist in the real docs, and none are expected). Any other file in one
 * of the four folders — none exist today, but a future non-Markdown file would — is not a page
 * and becomes a GitHub link like anything else outside the published set. */
export function classifyRepoPath(repoPath, folders = IMPORTED_FOLDERS) {
	const match = /^docs\/([^/]+)\/([^/]+)$/.exec(repoPath);
	if (match && folders.includes(match[1]) && /\.md$/i.test(match[2])) {
		return { published: true, folder: match[1], fileName: match[2] };
	}
	return { published: false };
}

export function githubBlobUrl(ref, repoPath, suffix = '') {
	return `https://github.com/${TABULA_REPO}/blob/${ref}/${repoPath}${suffix}`;
}

export function githubEditUrl(ref, folder, originalFileName) {
	return `https://github.com/${TABULA_REPO}/edit/${ref}/docs/${folder}/${originalFileName}`;
}

const NOT_PUBLIC_DOCS_SUBFOLDER_RE = /^docs\/(audits|design)\//;

/**
 * Rewrites a single link/image target found in an imported page.
 *
 * @param {string} target - the raw text between `(` and `)` in `[label](target)`.
 * @param {object} ctx
 * @param {string} ctx.fromRepoPath - repo path of the page being processed, e.g. `docs/editor/novyny.md`.
 * @param {string} ctx.ref - TABULA_REF, used for GitHub links.
 * @param {(folder: string, fileName: string) => boolean} ctx.fileExists - whether a candidate
 *   page exists in the source `docs/<folder>/<fileName>` (used only to warn on broken internal
 *   links; the spec puts real enforcement at build time via the link checker).
 * @param {boolean} [ctx.isImage] - `![alt](target)` links are never rewritten (see class doc),
 *   only reported so the caller can decide whether to copy a local image file.
 * @param {string[]} [ctx.folders] - the published folders (default IMPORTED_FOLDERS).
 * @param {boolean} [ctx.unlinkOutside] - a link outside the published set becomes plain text
 *   (kind 'unlinked': transformLinks() keeps the label only) instead of a GitHub link.
 * @returns {{ href: string, kind: 'unchanged' | 'relative' | 'github' | 'unlinked', warning?: string }}
 */
export function rewriteLink(
	target,
	{ fromRepoPath, ref, fileExists, isImage = false, folders = IMPORTED_FOLDERS, unlinkOutside = false },
) {
	const { url, title } = parseLinkTarget(target);
	const { pathPart: pathWithQuery, anchor } = splitTargetAndAnchor(url);
	const { pathOnly: pathPart, query } = splitQuery(pathWithQuery);

	// http(s)://, mailto:, and bare #anchor links are untouched — returned exactly as written,
	// title/angle-brackets included, since nothing about them needs rewriting.
	if (pathPart === '' || isExternalScheme(pathPart)) {
		return { href: target, kind: 'unchanged' };
	}

	// Images: no real relative images exist in the docs today; per the spec, if one appears its
	// path is left as-is (the CLI copies the file next to the page — see fetch-docs.mjs).
	if (isImage) {
		return { href: target, kind: 'unchanged' };
	}

	const repoPath = resolveRepoPath(fromRepoPath, pathPart);
	const classified = classifyRepoPath(repoPath, folders);

	if (classified.published) {
		const { folder, fileName } = classified;
		const exists = fileExists ? fileExists(folder, fileName) : true;
		const fromClassified = classifyRepoPath(fromRepoPath);
		const fromUrl = pageUrl(fromClassified.folder, fromClassified.fileName);
		const toUrl = pageUrl(folder, fileName);
		// A page's own URL has no room for a query string (none exist today) — dropped rather
		// than carried onto a relative href, which has no meaningful place to put it.
		const href = relativeHref(fromUrl, toUrl, anchor) + title;
		if (!exists) {
			return {
				href,
				kind: 'relative',
				warning: `link target does not exist in source: ${repoPath} (linked from ${fromRepoPath})`,
			};
		}
		return { href, kind: 'relative' };
	}

	if (unlinkOutside) return { href: '', kind: 'unlinked' };

	// Anything else — leaves docs/ entirely, or lands in docs/INDEX.md or docs/{issues,audits,design}/
	// (internal-only, not published) — becomes an absolute link into tabula-cms/tabula on GitHub.
	// A query string, unlike for a page link above, is meaningful on a GitHub URL and is kept.
	const href = githubBlobUrl(ref, repoPath, `${query}${anchor}`) + title;
	if (NOT_PUBLIC_DOCS_SUBFOLDER_RE.test(repoPath)) {
		return {
			href,
			kind: 'github',
			warning: `link points into ${repoPath.split('/')[1]}/, which isn't in the public tabula-cms/tabula tree (see issue #3) — likely a 404 on GitHub: ${repoPath} (linked from ${fromRepoPath})`,
		};
	}
	return { href, kind: 'github' };
}

// A fenced code block: opening and closing lines of 3+ backticks or 3+ tildes, optionally
// indented (e.g. inside a list item), with the closer matching the opener's indentation (or
// less, per CommonMark) and marker character/length. `[ \t]*` on the opening line's own
// indentation group is reused via `\1?` on the closer so both are allowed to differ slightly —
// good enough for every fence in the real docs and in Markdown generally; a plain 4-space
// indented code block (no fence markers at all) is not detected as code by this regex.
const FENCE_RE = /^([ \t]*)(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n\1?\2[ \t]*$/gm;
const INLINE_CODE_RE = /`[^`\n]*`/g;
const LINK_RE = /(!?)\[([^\]]*)\]\(([^)]+)\)/g;
const REFERENCE_DEFINITION_RE = /^\s*\[[^\]]+\]:\s/;

/**
 * Rewrites every Markdown link/image target in `body`, skipping fenced code blocks and inline
 * code spans entirely (their contents are never touched, even if they look like a link — e.g.
 * `` `![caption](example)` `` stays exactly as written). A link is only skipped when the whole
 * `[label](target)` (or `![...]`) sits inside a code span; a label that merely *contains* inline
 * code, like `` [`SECURITY.md`](../../SECURITY.md) ``, is still rewritten normally — only the
 * `[` that opens it decides whether the match counts as "inside code". A reference-style link
 * definition (`[label]: url "title"`) outside code is never rewritten — this transform only
 * understands inline `[label](target)` links — and is instead reported as a warning, so an
 * upstream page that starts using one doesn't silently ship a wrong link.
 *
 * @param {string} body
 * @param {(target: string, isImage: boolean) => { href: string, kind: string, warning?: string }} rewrite
 * @param {{ githubRewrites: number, warnings: string[] }} [stats] - optional accumulator; when
 *   given, mutated in place so the caller can print a summary.
 */
export function transformLinks(body, rewrite, stats) {
	let result = '';
	let cursor = 0;
	for (const [start, end] of fenceRangesOf(body)) {
		result += transformLinksOutsideFence(body.slice(cursor, start), rewrite, stats);
		result += body.slice(start, end); // fenced code block, untouched
		cursor = end;
	}
	result += transformLinksOutsideFence(body.slice(cursor), rewrite, stats);
	return result;
}

/** The [start, end) ranges of the fenced code blocks of `body`, in order. */
function fenceRangesOf(body) {
	const ranges = [];
	const fenceRe = new RegExp(FENCE_RE.source, FENCE_RE.flags);
	let fenceMatch;
	while ((fenceMatch = fenceRe.exec(body))) {
		ranges.push([fenceMatch.index, fenceMatch.index + fenceMatch[0].length]);
	}
	return ranges;
}

function transformLinksOutsideFence(text, rewrite, stats) {
	if (stats) {
		for (const line of text.split('\n')) {
			if (REFERENCE_DEFINITION_RE.test(line)) {
				stats.warnings.push(`reference-style link definition found, not rewritten: ${line.trim()}`);
			}
		}
	}

	const codeRanges = [];
	const codeRe = new RegExp(INLINE_CODE_RE.source, INLINE_CODE_RE.flags);
	let codeMatch;
	while ((codeMatch = codeRe.exec(text))) {
		codeRanges.push([codeMatch.index, codeMatch.index + codeMatch[0].length]);
	}
	const isInsideCode = (index) => codeRanges.some(([start, end]) => index >= start && index < end);

	const linkRe = new RegExp(LINK_RE.source, LINK_RE.flags);
	let result = '';
	let lastIndex = 0;
	let linkMatch;
	while ((linkMatch = linkRe.exec(text))) {
		if (isInsideCode(linkMatch.index)) continue;
		const [full, bang, label, target] = linkMatch;
		const rewritten = rewrite(target, bang === '!');
		if (stats) {
			if (rewritten.kind === 'github') stats.githubRewrites += 1;
			if (rewritten.kind === 'unlinked') stats.unlinked = (stats.unlinked ?? 0) + 1;
			if (rewritten.warning) stats.warnings.push(rewritten.warning);
		}
		result += text.slice(lastIndex, linkMatch.index);
		result += rewritten.kind === 'unlinked' ? label : `${bang}[${label}](${rewritten.href})`;
		lastIndex = linkMatch.index + full.length;
	}
	result += text.slice(lastIndex);
	return result;
}

// ---------------------------------------------------------------------------------------------
// The guide's clips. A how-to article marks where its short clip belongs with a line `<!-- video: <name> -->`; the
// clips themselves are this repository's files, public/guide/clips/<name>.mp4 with the poster <name>.webp.

/** Where the clips are served, as a site URL without `base` (links to them are emitted relative, like page links). */
export const CLIPS_URL = '/guide/clips/';
/** The size of every clip and of its poster. */
export const CLIP_WIDTH = 1280;
export const CLIP_HEIGHT = 720;
/** The music's licence, linked from the credit line. */
export const CLIP_LICENCE_URL = 'https://creativecommons.org/licenses/by/4.0/';
const CLIP_LICENCE_NAME = 'Creative Commons Attribution 4.0';
const CLIP_CREDIT_BEFORE = 'Музика: «Easy Lemon» — Kevin MacLeod (incompetech.com), ліцензія ';
const CLIP_CREDIT_AFTER = '. Трек скорочено й приглушено.';
/** The credit under every player, as the reader sees it (scripts/check-built.mjs holds it on the built pages). */
export const CLIP_CREDIT_TEXT = `${CLIP_CREDIT_BEFORE}${CLIP_LICENCE_NAME}${CLIP_CREDIT_AFTER}`;

// A marker is a line of its own (indentation allowed); the name is a slug, so it can never be a path.
const CLIP_MARKER_RE = /^([ \t]*)<!--[ \t]*video:[ \t]*([a-z0-9]+(?:-[a-z0-9]+)*)[ \t]*-->[ \t]*$/gm;

function escapeAttribute(text) {
	return text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * The player of one clip with its credit, as one line of HTML (one line, so Markdown takes it as a single HTML block
 * wherever the marker stood): a `<figure>` holding the `<video>` — controls, `preload="none"` (nothing but the poster
 * is fetched before the reader presses play), the poster, the explicit size (no layout shift), an accessible name
 * from the page's title, one MP4 source, never autoplay — and the music's credit as its `<figcaption>`.
 *
 * @param {object} options
 * @param {string} options.name - the clip's name (the marker's).
 * @param {string} options.title - the page's title, for the accessible name.
 * @param {string} options.fromUrl - the page's URL (`pageUrl()`); the files are linked relative to it, so the
 *   player works under any `base`.
 */
export function clipFigure({ name, title, fromUrl }) {
	const dir = `${posixRelative(fromUrl, CLIPS_URL) || '.'}/`;
	const label = escapeAttribute(title ? `Відео: ${title}` : 'Відео');
	return (
		`<figure class="guide-clip">` +
		`<video controls preload="none" playsinline poster="${dir}${name}.webp" width="${CLIP_WIDTH}" height="${CLIP_HEIGHT}" aria-label="${label}">` +
		`<source src="${dir}${name}.mp4" type="video/mp4"></video>` +
		`<figcaption>${CLIP_CREDIT_BEFORE}<a href="${CLIP_LICENCE_URL}">${CLIP_LICENCE_NAME}</a>${CLIP_CREDIT_AFTER}</figcaption>` +
		`</figure>`
	);
}

/**
 * Turns every `<!-- video: <name> -->` line of a page into that clip's player (`clipFigure()`), outside fenced code
 * blocks. A marker whose clip is not in `clips` is left exactly as written — the page then shows no player (the
 * comment is dropped at render time by src/lib/guide-markdown.mjs) — and its name is returned in `missing`, for the
 * caller's warning. A body without a marker is returned unchanged.
 *
 * @param {string} body
 * @param {object} options
 * @param {string} options.title - the page's title.
 * @param {string} options.fromUrl - the page's URL (`pageUrl()`).
 * @param {{ has(name: string): boolean }} options.clips - the names of the clips that exist (a Set).
 * @returns {{ body: string, shown: string[], missing: string[] }}
 */
export function insertClips(body, { title, fromUrl, clips }) {
	const shown = [];
	const missing = [];
	const replace = (text) =>
		text.replace(CLIP_MARKER_RE, (line, indent, name) => {
			if (!clips.has(name)) {
				missing.push(name);
				return line;
			}
			shown.push(name);
			return `${indent}${clipFigure({ name, title, fromUrl })}`;
		});

	let result = '';
	let cursor = 0;
	for (const [start, end] of fenceRangesOf(body)) {
		result += replace(body.slice(cursor, start));
		result += body.slice(start, end); // fenced code block, untouched
		cursor = end;
	}
	result += replace(body.slice(cursor));
	return { body: result, shown, missing };
}

const HEADING_RE = /^#[ \t]+(.+?)[ \t]*$/;
// The CMS's marker of a page that exists on hosted sites only: `<!-- hosted -->` at the end of the `#` line.
const HOSTED_MARKER_RE = /<!--[ \t]*hosted[ \t]*-->[ \t]*$/;
const CLOSING_HEADING_HASHES_RE = /[ \t]+#+$/;

/**
 * Finds the first `# ` heading (the page title) and removes its line from the body. Blank lines
 * before the heading are removed too, so the body starts cleanly at whatever followed it. A
 * closing run of `#` characters (CommonMark allows `# Title #` / `# Title ###`) is stripped from
 * the returned title, but only when preceded by whitespace, so a title that genuinely ends in a
 * word containing `#` (e.g. `C#`) is left alone. An HTML comment in the heading (`# Title<!-- hosted -->`, the
 * CMS's marker for a page that exists on hosted sites only) is not part of the title and is dropped from it; the
 * hosted marker is reported as `hosted: true` (the key is absent otherwise), which the import writes into the front matter.
 */
export function extractTitle(markdown) {
	const lines = markdown.split('\n');
	for (let i = 0; i < lines.length; i += 1) {
		const line = lines[i];
		if (line.trim() === '') continue;
		const match = HEADING_RE.exec(line);
		if (!match) return { title: null, body: markdown };
		const title = match[1].replace(/<!--[\s\S]*?-->/g, '').trim().replace(CLOSING_HEADING_HASHES_RE, '');
		const rest = lines.slice(i + 1).join('\n');
		const result = { title, body: rest.replace(/^\n+/, '') };
		// `hosted` is only present when the marker is: a page without it keeps the exact shape it always had.
		if (HOSTED_MARKER_RE.test(match[1])) result.hosted = true;
		return result;
	}
	return { title: null, body: markdown };
}

const SEPARATOR_SPLIT_RE = / · | — | \| /;
const NAV_BACK_RE = /^\[←[^\]]*\]\([^)]*\)$/;
const NAV_NEXT_RE = /^(?:Далі:\s*|Next:\s*|Далі\s*—\s*)?\[[^\]]*→\]\([^)]*\)$/;
const NAV_TARGET_RE = /^\[[^\]]*\]\((?:README\.md|\.\.\/INDEX\.md)\)$/;

function isNavigationSegment(segment) {
	const trimmed = segment.trim();
	return NAV_BACK_RE.test(trimmed) || NAV_NEXT_RE.test(trimmed) || NAV_TARGET_RE.test(trimmed);
}

/**
 * Removes Tabula's in-page navigation from the first non-blank line after the heading — the
 * sidebar replaces it. That line is split on ` · ` / ` — ` / ` | ` into segments, and every
 * segment that is *pure* navigation is dropped: a link whose label starts with `←`; a link whose
 * label ends with `→` (with an optional `Далі:`/`Next:`/`Далі —` prefix before it); or any link
 * (regardless of label) whose target is `README.md` or `../INDEX.md`. Only lines whose first
 * segment is a leading `←` link are touched at all — everything else is returned unchanged,
 * matching how every real back-link line in the docs is written. Surviving segments are
 * rejoined with ` · ` and go through normal link rewriting like the rest of the body — several
 * real Tabula pages put a genuine cross-reference on this line (e.g.
 * `docs/dev/architecture.md`'s `[← Developer docs](README.md) · Deep reference:
 * [\`CLAUDE.md\`](../../CLAUDE.md)`), and only the navigation itself should disappear. When
 * nothing survives, the whole line is dropped, along with the blank line(s) that leaves at the
 * top.
 */
export function removeBackLink(body) {
	const lines = body.split('\n');
	for (let i = 0; i < lines.length; i += 1) {
		const line = lines[i];
		if (line.trim() === '') continue;

		const segments = line.split(SEPARATOR_SPLIT_RE);
		if (!NAV_BACK_RE.test(segments[0].trim())) return body;

		const kept = segments.filter((segment) => !isNavigationSegment(segment));

		if (kept.length === 0) {
			return lines
				.slice(i + 1)
				.join('\n')
				.replace(/^\n+/, '');
		}

		const newLines = [...lines];
		newLines[i] = kept.join(' · ');
		return newLines.join('\n');
	}
	return body;
}

/**
 * 1-based order of each file's first appearance as `](<folder>/<file>)` in docs/INDEX.md.
 * `README.md` is not looked up — it is always order 0 (handled by the caller). Files never
 * mentioned in INDEX.md get the next integers after the highest found order, alphabetically.
 *
 * @returns {Map<string, number>} fileName -> order, README.md not included.
 */
export function computeOrder(indexMarkdown, folder, fileNames) {
	const seen = new Map();
	const re = new RegExp(`\\]\\(${escapeRegExp(folder)}/([^)]+\\.md)\\)`, 'g');
	let match;
	while ((match = re.exec(indexMarkdown))) {
		const fileName = match[1];
		if (!seen.has(fileName)) seen.set(fileName, seen.size + 1);
	}

	const order = new Map();
	const others = [];
	for (const fileName of fileNames) {
		if (fileName === 'README.md') continue;
		if (seen.has(fileName)) {
			order.set(fileName, seen.get(fileName));
		} else {
			others.push(fileName);
		}
	}
	others.sort((a, b) => a.localeCompare(b));
	let next = seen.size + 1;
	for (const fileName of others) {
		order.set(fileName, next);
		next += 1;
	}
	return order;
}

function escapeRegExp(str) {
	return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Serialises a frontmatter value the way YAML needs it: strings are JSON-stringified (a JSON
 * string literal is always a valid, unambiguous YAML flow scalar — safe for embedded quotes,
 * colons, and `#`), numbers and booleans are written bare, and a one-level-deep plain object
 * (used for `sidebar: { order }`) is written as an indented block.
 */
function serializeYamlValue(value, indent = '') {
	if (typeof value === 'string') return JSON.stringify(value);
	if (typeof value === 'number' || typeof value === 'boolean') return String(value);
	if (value && typeof value === 'object') {
		return Object.entries(value)
			.map(([key, val]) => `\n${indent}  ${key}: ${serializeYamlValue(val, `${indent}  `)}`)
			.join('');
	}
	throw new TypeError(`unsupported frontmatter value: ${value}`);
}

/** Plain text of one line of Markdown: images dropped, links to their text, emphasis and code marks removed. */
function markdownToText(md) {
	return md
		.replace(/!\[[^\]]*\]\([^)]*\)/g, '')
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/<[^>]+>/g, '')
		.replace(/(\*\*|__|\*|_|`)/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

/**
 * The page's meta description, taken from its own text (never written here): the first plain paragraph of the lead
 * (before the first `##`), or else the lead's first numbered steps joined, or else the titles of the short articles a long page lists. Skipped: the italic role note, «Де знайти:»,
 * images, HTML (the CMS's markers, players), a paragraph ending with a colon, tables, quotes, fenced code. Cut to `max` characters: at the
 * last whole sentence when that keeps at least half, else at a word boundary with «…». Null when the lead has nothing usable. `body` is the page after its `#` heading.
 */
export function extractDescription(body, max = 155) {
	const lead = body.split(/^##\s/m)[0].replace(/^(```|~~~)[\s\S]*?^\1/gm, '');
	const blocks = lead
		.split(/\n\s*\n/)
		.map((b) => b.trim())
		.filter(Boolean);
	const skip = (b) =>
		/^(#|!\[|<|\||>|\*\*Де знайти)/.test(b) ||
		// a note or a label wholly in italics or bold («*Може адміністратор.*», «**Лише адміністратор.**»)
		/^(\*\*|\*|_)[^*_\n][^\n]*\1$/.test(b) ||
		// a pointer to another page: «Коротка стаття на одне завдання: [Як …](…)»
		/^[^[\n]*:\s*\[[^\]]*\]\([^)]*\)\.?$/.test(b);
	const isList = (b) => /^(\d+[.)]|[-*+])\s/.test(b);
	// A paragraph that ends with a colon only introduces the list after it («Короткі статті на одне завдання:»).
	const paragraph = blocks.find((b) => !skip(b) && !isList(b) && !/:\s*$/.test(b));
	let text;
	if (paragraph) text = markdownToText(paragraph);
	else {
		const steps = blocks.find((b) => /^\d+[.)]\s/.test(b));
		// A long page's lead is often only the list of its short articles: their titles say what the page covers.
		const links = blocks.find((b) => /^[-*+]\s+\[/.test(b));
		if (steps) {
			text = steps
				.split('\n')
				.filter((l) => /^\d+[.)]\s/.test(l))
				.map((l) => markdownToText(l.replace(/^\d+[.)]\s+/, '')))
				.join(' ');
		} else if (links) {
			const items = links
				.split('\n')
				.filter((l) => /^[-*+]\s/.test(l))
				.map((l) => markdownToText(l.replace(/^[-*+]\s+/, '')).replace(/[.;]$/, ''));
			text = `${items.map((t, i) => (i === 0 ? t : t.charAt(0).toLowerCase() + t.slice(1))).join('; ')}.`;
		} else return null;
	}
	if (!text) return null;
	if (text.length <= max) return text;
	// Whole sentences when they fill at least half of the room; else a word boundary and «…».
	const sentences = text.slice(0, max + 1).match(/^[\s\S]*[.!?](?=\s|$)/)?.[0];
	if (sentences && sentences.length >= max / 2) return sentences;
	const cut = text.slice(0, max - 1);
	return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s.,;:—–-]+$/, '')}…`;
}

/**
 * Builds the full frontmatter block (including the `---` fences and the trailing blank line)
 * from an ordered list of `[key, value]` entries, so callers control field order.
 */
export function buildFrontmatter(entries) {
	const lines = entries.map(([key, value]) => {
		const isNestedBlock = value && typeof value === 'object';
		const separator = isNestedBlock ? ':' : ': ';
		return `${key}${separator}${serializeYamlValue(value)}`;
	});
	return `---\n${lines.join('\n')}\n---\n\n`;
}

/**
 * Convenience wrapper: the frontmatter for one imported page, in the fixed field order the
 * project uses (title, description when the page has one, lang, sidebar.order, editUrl, then `hosted: true` only for a page the CMS marks hosted-only).
 */
export function buildPageFrontmatter({ title, description = null, lang, order, editUrl, hosted = false }) {
	const entries = [['title', title]];
	if (description) entries.push(['description', description]);
	if (lang) entries.push(['lang', lang]);
	entries.push(['sidebar', { order }]);
	entries.push(['editUrl', editUrl]);
	if (hosted) entries.push(['hosted', true]);
	return buildFrontmatter(entries);
}
