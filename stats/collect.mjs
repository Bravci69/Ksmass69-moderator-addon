// Denný zber čísel pre docs/statistiky. Spúšťa ho Claude v relácii, ktorá má konektory Buffer a Zapier (YouTube).
//
//   node stats/collect.mjs <ID organizácie v Bufferi> <ID kanála Instagram> <ID kanála TikTok> [--partial]
//
// Skript vypíše, ktoré otázky treba konektorom ešte položiť. Odpovede si prečíta sám zo záznamu relácie, takže ich
// nikto neprepisuje ručne. Keď má všetko, pridá meranie. Na disk idú čísla iba zašifrované.
// S --partial zapíše aj neúplné meranie, keď niektorý zdroj neodpovedá.
import { appendFileSync, existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { seal } from '../docs/statistiky/crypto.js';

const HOUR = 36e5;
const DAY = 24 * HOUR;
const BUFFER_DAYS = 32; // Buffer meria príspevok 30 dní, potom sa jeho čísla už nemenia
const CHANNEL_START = '2026-12-25';
const UPLOADS = 'UUFZiGrkqd5AmkIdKywPC6BQ'; // zoznam všetkých videí kanála na YouTube
const SITE = new URL('../docs/statistiky/', import.meta.url);

const now = Date.now();
const [organizationId, ...channelIds] = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
const partial = process.argv.includes('--partial');
if (channelIds.length !== 2) {
  console.error('Použitie: node stats/collect.mjs <ID organizácie v Bufferi> <ID kanála Instagram> <ID kanála TikTok> [--partial]');
  process.exit(2);
}

const prague = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Prague' });
const dayOf = (time) => Date.parse(prague.format(time)) / DAY;
// Buffer meria okolo polnoci a zber beží ráno. Meranie do poludnia preto patrí ešte predošlému dňu.
const measuredDay = (time) => dayOf(time - 12 * HOUR);

/* Odpovede konektorov z tejto relácie */

function newestTranscript() {
  const root = join(process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude'), 'projects');
  const files = readdirSync(root, { recursive: true }).filter((file) => file.endsWith('.jsonl')).map((file) => join(root, file));
  return files.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
}

const parse = (text) => { try { return JSON.parse(text); } catch { return null; } }; // null je chybové hlásenie, nie dáta

// Konektor má v názve nástroja raz svoje meno, inokedy náhodné ID. Berú sa preto odpovede všetkých a vyberá sa podľa ich tvaru.
function* answers() {
  const calls = new Set();
  for (const line of readFileSync(newestTranscript(), 'utf8').split('\n')) {
    if (!line.includes('tool_use') && !line.includes('tool_result')) continue;
    const entry = JSON.parse(line);
    if (now - Date.parse(entry.timestamp) > 3 * HOUR || !Array.isArray(entry.message?.content)) continue;
    for (const block of entry.message.content) {
      if (block.type === 'tool_use' && block.name.startsWith('mcp__')) calls.add(block.id);
      if (block.type !== 'tool_result') continue;
      const parts = typeof block.content === 'string' ? [{ text: block.content }] : block.content ?? [];
      for (const { text = '' } of parts) {
        if (/^Zapísané do docs\/statistiky\/data\/\d/m.test(text)) forget(); // staršie odpovede už patria predošlému meraniu
        if (!calls.has(block.tool_use_id)) continue;
        const file = text.match(/saved to:? (\/\S+\.(?:txt|json))/)?.[1]; // dlhú odpoveď relácia odloží do súboru
        const saved = file && existsSync(file) ? parse(readFileSync(file, 'utf8')) : null;
        if (Array.isArray(saved)) yield* saved.map((part) => parse(part.text));
        else yield saved ?? parse(text);
      }
    }
  }
}

const buffer = new Map();
const videos = new Map();
const analytics = new Map();
let bufferPage = null;
let uploads = [];
let subscribers = null;

function forget() {
  for (const known of [buffer, videos, analytics]) known.clear();
  bufferPage = null;
  uploads = [];
  subscribers = null;
}

function read(node) {
  if (!node || typeof node !== 'object') return;
  if (node.pageInfo && node.edges) bufferPage = node.pageInfo;
  if (channelIds.includes(node.channelId) && node.status === 'sent' && 'metrics' in node) buffer.set(node.id, node);
  if (node.kind === 'youtube#video' && node.statistics) videos.set(node.id, node);
  if (node.kind === 'youtube#channel' && node.statistics) subscribers = Number(node.statistics.subscriberCount);
  if (node.kind === 'youtube#playlistItemListResponse') uploads = node.items.map((item) => item.contentDetails.videoId);
  if (node.columnHeaders?.[0].name === 'video') {
    for (const row of node.rows ?? []) analytics.set(row[0], Object.fromEntries(node.columnHeaders.map(({ name }, i) => [name, row[i]])));
  }
  for (const child of Object.values(node)) read(child);
}
for (const answer of answers()) read(answer);

/* Otázky, na ktoré ešte nie je odpoveď */

const questions = [];
const askYouTube = (url, querystring) => questions.push(['Zapier youtube_make_api_get_request', {
  url, querystring, output_hint: 'the complete raw response body exactly as returned, all fields and all items, unmodified',
}]);

if (!bufferPage || bufferPage.hasNextPage) {
  questions.push(['Buffer list_posts', {
    organizationId,
    channelIds,
    status: ['sent'],
    includeMetrics: true,
    first: 100,
    sort: [{ field: 'dueAt', direction: 'desc' }],
    dueAt: { start: `${prague.format(now - BUFFER_DAYS * DAY)}T00:00:00Z` },
    ...(bufferPage && { after: bufferPage.endCursor }),
  }]);
}
if (subscribers === null) {
  askYouTube('https://www.googleapis.com/youtube/v3/channels', { part: 'statistics', mine: 'true', fields: 'items(kind,statistics)' });
}
if (!uploads.length) {
  askYouTube('https://www.googleapis.com/youtube/v3/playlistItems', { part: 'contentDetails', playlistId: UPLOADS, maxResults: '50', fields: 'kind,items(contentDetails/videoId)' });
}
if (uploads.some((id) => !videos.has(id))) {
  askYouTube('https://www.googleapis.com/youtube/v3/videos', {
    part: 'snippet,statistics,contentDetails,status,fileDetails',
    id: uploads.filter((id) => !videos.has(id)).join(','),
    fields: 'items(kind,id,snippet(title,publishedAt),contentDetails/duration,status/privacyStatus,statistics(viewCount,likeCount,dislikeCount,commentCount),fileDetails/videoStreams(widthPixels,heightPixels,rotation))',
  });
}
if (!analytics.size) {
  askYouTube('https://youtubeanalytics.googleapis.com/v2/reports', {
    ids: 'channel==MINE',
    startDate: CHANNEL_START,
    endDate: new Date(now).toISOString().slice(0, 10),
    dimensions: 'video',
    metrics: 'views,likes,dislikes,comments,shares,engagedViews,averageViewDuration',
    sort: '-views',
    maxResults: '200',
  });
}

if (questions.length) {
  console.log('Chýbajú odpovede na tieto otázky:');
  for (const [tool, input] of questions) console.log(`\n${tool}\n${JSON.stringify(input)}`);
  if (!partial) process.exit(1);
}

/* Jednotný tvar: [zhliadnutia, lajky, dislajky, komentáre, zdieľania, uloženia, dosah, pozeraný čas v s, počet pozretí]
   null znamená, že sieť to číslo nedáva alebo ešte nedala. */

const title = (text) => text.split('\n')[0].replace(/(\s+#[\p{L}\p{N}_]+)+$/u, '').trim() || 'Bez popisu';
const seconds = (iso) => { const [, h = 0, m = 0, s = 0] = iso.match(/(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/); return h * 3600 + m * 60 + +s; };

function fromBuffer(post) {
  const metric = Object.fromEntries((post.metrics ?? []).map(({ type, value }) => [type, value]));
  const sent = Date.parse(post.sentAt);
  const measured = Date.parse(post.metricsUpdatedAt);
  const watched = metric.totalTimeWatched * 60;
  const plays = metric.averageTimeWatched ? watched / metric.averageTimeWatched : 0;
  return {
    id: post.id,
    network: post.channelService,
    title: title(post.text),
    at: sent,
    born: dayOf(sent),
    length: Math.round((post.assets[0]?.video?.durationMs ?? 0) / 1000) || null,
    story: post.metrics?.some(({ type, name }) => type === 'comments' && name === 'Replies') ?? false,
    day: 'views' in metric && measured > sent ? measuredDay(measured) : null,
    values: [metric.views, metric.reactions, null, metric.comments, metric.shares ?? null, metric.saves ?? null, metric.reach || null,
      plays ? Math.round(watched) : null, plays ? Math.round(plays) : null],
  };
}

const watching = (row) => (row?.engagedViews ? [Math.round(row.averageViewDuration * row.engagedViews), row.engagedViews] : [null, null]);

function fromYouTube(video) {
  const { statistics } = video;
  const length = seconds(video.contentDetails.duration);
  const stream = video.fileDetails?.videoStreams?.[0];
  const turned = /clockwise/i.test(stream?.rotation ?? '');
  const tall = stream ? (turned ? stream.widthPixels >= stream.heightPixels : stream.heightPixels >= stream.widthPixels) : length <= 60;
  const row = analytics.get(video.id);
  const at = Date.parse(video.snippet.publishedAt);
  return {
    id: video.id,
    network: tall && length <= 180 ? 'shorts' : 'youtube',
    title: title(video.snippet.title),
    at,
    born: dayOf(at),
    length,
    story: false,
    day: measuredDay(now),
    values: [+(statistics.viewCount ?? 0), +(statistics.likeCount ?? 0), +(statistics.dislikeCount ?? 0), +(statistics.commentCount ?? 0), row?.shares ?? null, null, null, ...watching(row)],
  };
}

// Staršie videá už medzi päťdesiatimi najnovšími nie sú. Ich čísla dáva iba YouTube Analytics, asi s trojdňovým oneskorením.
const fromAnalytics = (row) => ({
  id: row.video,
  day: measuredDay(now) - 3,
  values: [row.views, row.likes, row.dislikes, row.comments, row.shares, null, null, ...watching(row)],
});

const posts = [
  ...[...buffer.values()].map(fromBuffer),
  ...[...videos.values()].filter((video) => video.status.privacyStatus !== 'private').map(fromYouTube),
  ...[...analytics.values()].filter((row) => !videos.has(row.video)).map(fromAnalytics),
];
if (!posts.length) {
  console.log('Nie je čo zapísať.');
  process.exit(1);
}

// Deň, v ktorom sa merala celá sieť. Určí ho väčšina príspevkov, lebo Stories a čerstvé príspevky meria Buffer aj mimo nočného zberu.
function commonDay(network) {
  const counts = new Map();
  for (const { day } of posts.filter((post) => post.network === network && post.day !== null)) counts.set(day, (counts.get(day) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
const measured = Object.fromEntries(['instagram', 'shorts', 'youtube', 'tiktok'].map((network) => [network, commonDay(network)]));
// Také príspevky počkajú na najbližší nočný zber, aby boli čísla siete vždy z jedného času.
for (const post of posts) if (post.day > measured[post.network]) post.day = null;

/* Zápis */

for (const [network, day] of Object.entries(measured)) {
  const own = posts.filter((post) => post.network === network);
  const views = own.reduce((sum, post) => sum + (post.day === null ? 0 : post.values[0]), 0);
  console.log(`${network}: ${own.length} videí, ${views} zhliadnutí, merané ${day === null ? 'ešte nie je' : new Date(day * DAY).toISOString().slice(0, 10)}`);
}
console.log(`odberatelia YouTube: ${subscribers}`);

const { publicKey } = JSON.parse(readFileSync(new URL('key.json', SITE), 'utf8'));
const file = `data/${prague.format(now).slice(0, 7)}.txt`;
appendFileSync(new URL(file, SITE), `${await seal(publicKey, { at: now, day: measuredDay(now), measured, subscribers, posts })}\n`);
console.log(`Zapísané do docs/statistiky/${file}`);
