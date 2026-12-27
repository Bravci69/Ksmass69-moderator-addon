// Všetko, čo sa týka kanála, je na jednom mieste.
// Scény a hry sa dajú zmeniť aj v nastaveniach doplnku, bez zásahu do kódu.
const CONFIG = {
  channel: 'ksmass69',

  commands: {
    scene: '!scena',
    game: '!setgame',
    title: '!settitle',
  },

  // Presne ako v OBS, vrátane diakritiky a veľkých písmen.
  scenes: {
    lol: ['Start', 'Čekání na hru', 'Hra', 'Pauza'],
    other: ['Start (jiné hry)', 'Jiná hra', 'Jiná hra s postavičkou', 'Pauza (jiné hry)', 'pouze obrazovka'],
  },

  // Nie je to hra, preto sa neráta medzi najhranejšie a má vlastné tlačidlo.
  justChatting: { id: '509658', name: 'Just Chatting' },

  // Streamy z 23. a 24. 12. 2026, z ktorých na Twitchi nezostal záznam (časy sú z verejných štatistík).
  // Všetko novšie si doplnok počíta sám zo záznamov na Twitchi, pozri twitch.js.
  playtime: {
    checkedAt: 0,
    streams: {
      'december-2026': {
        date: '2026-12-24T18:48:00Z',
        seconds: { 21779: 12600, 1081998272: 6300, 516575: 1800, 1924917214: 1800, 1269041770: 900, 23020: 900 },
      },
    },
    games: {
      21779: { id: '21779', name: 'League of Legends', art: 'https://static-cdn.jtvnw.net/ttv-boxart/21779-144x192.jpg' },
      1081998272: { id: '1081998272', name: 'PEAK', art: 'https://static-cdn.jtvnw.net/ttv-boxart/1081998272_IGDB-144x192.jpg' },
      516575: { id: '516575', name: 'VALORANT', art: 'https://static-cdn.jtvnw.net/ttv-boxart/516575-144x192.jpg' },
      1924917214: { id: '1924917214', name: 'One-Armed Cook', art: 'https://static-cdn.jtvnw.net/ttv-boxart/1924917214_IGDB-144x192.jpg' },
      1269041770: { id: '1269041770', name: "Liar's Bar", art: 'https://static-cdn.jtvnw.net/ttv-boxart/1269041770_IGDB-144x192.jpg' },
      23020: { id: '23020', name: 'ROBLOX', art: 'https://static-cdn.jtvnw.net/ttv-boxart/23020_IGDB-144x192.jpg' },
    },
  },
};

const DEFAULT_SETTINGS = {
  lol: CONFIG.scenes.lol,
  other: CONFIG.scenes.other,
  games: [], // prázdne = 5 najhranejších hier automaticky
  always: false, // zobraziť tlačidlá aj bez roly na kanáli
};

const api = globalThis.browser ?? globalThis.chrome;

async function loadSettings() {
  const { settings } = await api.storage.local.get('settings');
  return { ...DEFAULT_SETTINGS, ...settings };
}
