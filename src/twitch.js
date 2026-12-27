// Verejné údaje z Twitchu: kategórie, názov streamu a odohraný čas. Dopyty idú bez prihlásenia a bez cookies.

const GAME_FIELDS = 'id name boxArtURL(width: 144, height: 192)';
const TOP_GAMES = 5;
const CHECK_EVERY = 60 * 60 * 1000;
const REMEMBER = 90 * 24 * 60 * 60 * 1000;

// Do príkazu patrí name, nie displayName: ten Twitch prekladá (Just Chatting je v češtine „Prostě pokec“).
const toGame = ({ id, name, boxArtURL }) => ({ id, name, art: boxArtURL });

async function askTwitch(query, variables) {
  const response = await fetch('https://gql.twitch.tv/gql', {
    method: 'POST',
    credentials: 'omit',
    // Verejné ID, ktorým sa hlási samotný web Twitchu.
    headers: { 'Client-ID': 'kimne78kx3ncx6brgo4mv6wki5h1ko', 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const { data, errors } = await response.json();
  if (!data) throw new Error(errors?.[0]?.message ?? `Twitch odpovedal ${response.status}`);
  return data;
}

async function searchGames(text) {
  const { searchCategories } = await askTwitch(
    `query($text: String!) { searchCategories(query: $text, first: 20) { edges { node { ${GAME_FIELDS} } } } }`,
    { text },
  );
  // Rôzne hry môžu mať rovnaký názov a príkaz ich aj tak nerozlíši, stačí prvá.
  const byName = new Map();
  for (const { node } of searchCategories.edges) if (node && !byName.has(node.name)) byName.set(node.name, toGame(node));
  return [...byName.values()].slice(0, TOP_GAMES);
}

async function findGames(names) {
  const data = await askTwitch(
    `query(${names.map((_, i) => `$n${i}: String!`)}) { ${names.map((_, i) => `g${i}: game(name: $n${i}) { ${GAME_FIELDS} }`).join(' ')} }`,
    Object.fromEntries(names.map((name, i) => [`n${i}`, name])),
  );
  return names.map((name, i) => (data[`g${i}`] ? toGame(data[`g${i}`]) : { name }));
}

async function streamTitle() {
  const { user } = await askTwitch('query($login: String!) { user(login: $login) { broadcastSettings { title } } }', {
    login: CONFIG.channel,
  });
  return user.broadcastSettings.title;
}

async function loadPlaytime() {
  const { playtime } = await api.storage.local.get('playtime');
  return playtime ?? structuredClone(CONFIG.playtime);
}

// Twitch maže záznamy streamov po pár dňoch, preto sa odohraný čas z každého z nich ukladá v prehliadači.
async function refreshPlaytime() {
  const playtime = await loadPlaytime();
  if (Date.now() - playtime.checkedAt < CHECK_EVERY) return;

  const { user } = await askTwitch(
    `query($login: String!) { user(login: $login) { videos(first: 30, type: ARCHIVE, sort: TIME) { edges { node {
      id status createdAt lengthSeconds game { ${GAME_FIELDS} }
      moments(first: 100, momentRequestType: VIDEO_CHAPTER_MARKERS, types: [GAME_CHANGE]) { edges { node {
        durationMilliseconds details { ... on GameChangeMomentDetails { game { ${GAME_FIELDS} } } }
      } } }
    } } } } }`,
    { login: CONFIG.channel },
  );

  let complete = true;
  for (const { node: video } of user.videos.edges) {
    if (video.status !== 'RECORDED') continue; // prebiehajúci stream ešte nemá správne časy
    if (!video.moments) { // Twitch občas kapitoly nevráti, o chvíľu sa to skúsi znova
      complete = false;
      continue;
    }
    const chapters = video.moments.edges.map(({ node }) => [node.details.game, node.durationMilliseconds / 1000]);
    // Stream s jedinou hrou kapitoly nemá.
    if (!chapters.length) chapters.push([video.game, video.lengthSeconds]);

    const seconds = {};
    for (const [game, time] of chapters) {
      if (!game) continue;
      seconds[game.id] = (seconds[game.id] ?? 0) + Math.round(time);
      playtime.games[game.id] = toGame(game);
    }
    playtime.streams[video.id] = { date: video.createdAt, seconds };
  }

  // Ráta sa posledných 90 dní pred najnovším streamom, takže dlhšia pauza zoznam nevymaže.
  const newest = Math.max(...Object.values(playtime.streams).map(({ date }) => Date.parse(date)));
  for (const [id, { date }] of Object.entries(playtime.streams)) {
    if (newest - Date.parse(date) > REMEMBER) delete playtime.streams[id];
  }

  if (complete) playtime.checkedAt = Date.now();
  await api.storage.local.set({ playtime });
}

function mostPlayed({ streams, games }) {
  const total = {};
  for (const { seconds } of Object.values(streams)) {
    for (const [id, time] of Object.entries(seconds)) total[id] = (total[id] ?? 0) + time;
  }
  delete total[CONFIG.justChatting.id];
  return Object.keys(total)
    .sort((a, b) => total[b] - total[a])
    .slice(0, TOP_GAMES)
    .map((id) => games[id]);
}

// Vlastný zoznam z nastavení, inak najhranejšie hry kanála.
async function quickGames(settings) {
  if (settings.games.length) return findGames(settings.games).catch(() => settings.games.map((name) => ({ name })));
  return mostPlayed(await loadPlaytime());
}
