const field = (id) => document.getElementById(id);
const message = field('status');

const lines = (id) => field(id).value.split('\n').map((line) => line.trim()).filter(Boolean);

function fill(settings) {
  for (const id of ['lol', 'other', 'games']) field(id).value = settings[id].join('\n');
  field('always').checked = settings.always;
}

function say(text) {
  message.textContent = text;
  setTimeout(() => { message.textContent = ''; }, 2500);
}

document.querySelector('form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const settings = { lol: lines('lol'), other: lines('other'), games: lines('games').slice(0, 5), always: field('always').checked };
  await api.storage.local.set({ settings });
  fill(settings);
  say('Uložené');
});

field('reset').addEventListener('click', async () => {
  await api.storage.local.remove('settings');
  fill(DEFAULT_SETTINGS);
  say('Obnovené');
});

loadSettings().then(fill);
