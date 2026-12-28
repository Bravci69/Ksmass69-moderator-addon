// Z denných meraní počíta, koľko čoho pribudlo. Deň je poradové číslo dňa od 1. 1. 1970.
export const NETWORKS = ['instagram', 'shorts', 'youtube', 'tiktok'];
export const METRICS = ['views', 'likes', 'dislikes', 'comments', 'shares', 'saves', 'reach', 'watched', 'plays'];

// Hodnoty v danom dni. Medzi dvoma meraniami, ktoré nejdú po sebe, sa rozdiel rozloží rovnomerne a deň sa označí ako odhad.
function valuesAt(marks, born, day) {
  if (day < born || !marks.length) return { values: null, exact: true };
  let next = marks.length;
  while (next > 0 && marks[next - 1].day > day) next--;
  const before = marks[next - 1];
  const after = marks[next];
  if (before && (before.day === day || !after)) return { values: before.values, exact: true };
  const start = before ? before.day : born - 1;
  const share = (day - start) / (after.day - start);
  const values = after.values.map((end, i) => {
    const from = before?.values[i] ?? 0;
    return end === null ? null : from + (end - from) * share;
  });
  return { values, exact: false };
}

export function buildModel(snapshots) {
  const posts = new Map();
  const followers = { born: 0, marks: [] };
  const measured = Object.fromEntries(NETWORKS.map((network) => [network, new Set()]));

  // Čo zdroj tentoraz nedal, ostáva z predošlého merania.
  const addMark = (marks, day, values) => {
    const known = marks.at(-1)?.values;
    if (marks.at(-1)?.day === day) marks.pop();
    if (!marks.length || marks.at(-1).day < day) marks.push({ day, values: values.map((value, i) => value ?? known?.[i] ?? null) });
  };

  for (const snapshot of snapshots.toSorted((a, b) => a.at - b.at)) {
    if (snapshot.subscribers !== null) addMark(followers.marks, snapshot.day, [snapshot.subscribers]);
    for (const network of NETWORKS) if (snapshot.measured[network] !== null) measured[network].add(snapshot.measured[network]);
    for (const { day, values, ...about } of snapshot.posts) {
      const post = posts.get(about.id) ?? { marks: [] };
      Object.assign(post, about);
      if (day !== null) addMark(post.marks, day, values);
      posts.set(about.id, post);
    }
  }

  const all = [...posts.values()].filter((post) => post.network); // video, ktoré zber zachytil až po čase, nemá ani názov
  const first = Math.min(...all.map((post) => post.born)) - 1; // posledný deň, keď ešte nič nebolo zverejnené
  const lastMeasured = Object.fromEntries(NETWORKS.map((network) => [network, Math.max(first, ...measured[network])]));
  const last = Math.max(...Object.values(lastMeasured));
  followers.born = first + 1;

  // Súčet zhliadnutí každej siete na konci každého dňa
  const totals = Object.fromEntries(NETWORKS.map((network) => [network, new Float64Array(last - first + 1)]));
  for (const post of all) {
    for (let day = Math.max(post.born, first); day <= last; day++) {
      totals[post.network][day - first] += valuesAt(post.marks, post.born, day).values?.[0] ?? 0;
    }
  }

  const gain = (item, from, to) => {
    const end = valuesAt(item.marks, item.born, to).values;
    const start = valuesAt(item.marks, item.born, from).values;
    return end && end.map((value, i) => (value === null ? null : value - (start?.[i] ?? 0)));
  };

  const isMeasured = (network, day) => day === first || measured[network].has(day);

  return {
    first,
    last,
    posts: all,
    total: (network, day) => totals[network][Math.min(Math.max(day, first), last) - first],
    isMeasured,
    // Či je prírastok za skupinu dní nameraný. Inak je to odhad.
    isExact: (network, { from, to }) => isMeasured(network, to) && (to - from > 1 || isMeasured(network, from)),
    firstMeasured: (networks) => Math.min(...networks.flatMap((network) => [...measured[network]])),
    lastMeasured: (network) => lastMeasured[network],

    // Čo pribudlo od konca dňa `from` do konca dňa `to` na vybraných sieťach
    window(networks, from, to) {
      const rows = [];
      const sum = Object.fromEntries(METRICS.map((metric) => [metric, null]));
      let seen = 0; // pozeraný čas pri videách so známou dĺžkou
      let length = 0;
      for (const post of all) {
        if (!networks.includes(post.network) || post.born > to) continue;
        const values = gain(post, from, to);
        const row = { post, ...Object.fromEntries(METRICS.map((metric, i) => [metric, values?.[i] ?? null])) };
        for (const metric of METRICS) if (row[metric] !== null) sum[metric] = (sum[metric] ?? 0) + row[metric];
        if (row.plays && post.length) { seen += row.watched; length += row.plays * post.length; }
        if (post.born > from || row.views) rows.push(row); // staré video, na ktorom sa nič nepohlo, do prehľadu nepatrí
      }
      return {
        ...sum,
        rows,
        watchedShare: length ? seen / length : null,
        subscribers: followers.marks.length ? gain(followers, from, to)?.[0] ?? null : null,
      };
    },
  };
}

// Lajky, komentáre, zdieľania a uloženia na 100 zhliadnutí
export const reactions = (item) => (item.views ? ((item.likes ?? 0) + (item.comments ?? 0) + (item.shares ?? 0) + (item.saves ?? 0)) / item.views * 100 : null);
export const watchTime = (item) => (item.plays ? item.watched / item.plays : null);
