// robots.txt (built as a file): every crawler, the AI ones named too, may read the whole site; the sitemap's address.
import type { APIRoute } from 'astro';
import { robotsTxt, rootUrl } from '../lib/structured-data.mjs';

export const GET: APIRoute = ({ site }) =>
	new Response(robotsTxt(rootUrl(site!, import.meta.env.BASE_URL)), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
