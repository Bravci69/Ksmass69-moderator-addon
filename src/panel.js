// Panel s tlačidlami nad políčkom chatu.

const TITLE_LIMIT = 140; // najdlhší názov streamu, aký Twitch dovolí
const LIT_FOR = 1500;

const oneLine = (text) => text.replace(/\s+/g, ' ').trim();

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (typeof value === 'function') node.addEventListener(name, value);
    else if (name in node) node[name] = value;
    else node.setAttribute(name, value);
  }
  node.append(...children);
  return node;
}

// Otázka pre page.js. Udalosti sa vybavujú hneď, takže odpoveď je hotová skôr, než sa funkcia vráti.
function askPage(action, details) {
  let answer = null;
  const listen = (event) => { answer = JSON.parse(event.detail); };
  document.addEventListener('ksmass69:answer', listen);
  document.dispatchEvent(new CustomEvent('ksmass69:ask', { detail: JSON.stringify({ action, ...details }) }));
  document.removeEventListener('ksmass69:answer', listen);
  return answer;
}

function createPanel(settings, collapsed) {
  const host = el('div', { 'data-ksmass69': '' });
  const root = host.attachShadow({ mode: 'open' });
  const error = el('p', { className: 'error', role: 'alert', hidden: true });
  let popup = null;

  function send(command, text, button) {
    const message = `${command} ${text}`;
    const sent = askPage('send', { channel: CONFIG.channel, text: message });
    error.hidden = Boolean(sent);
    if (sent) {
      button.classList.add('lit');
      setTimeout(() => button.classList.remove('lit'), LIT_FOR);
    } else {
      error.textContent = `Príkaz „${message}“ sa neodoslal. Skontroluj, či si prihlásený a chat je pripojený.`;
    }
    return sent;
  }

  // Scény

  function sceneKey(scene) {
    const button = el('button', {
      type: 'button',
      textContent: scene,
      title: `${CONFIG.commands.scene} ${scene}`,
      click() {
        // Kým tlačidlo svieti, druhé kliknutie nič nepošle.
        if (!button.classList.contains('lit')) send(CONFIG.commands.scene, scene, button);
      },
    });
    return button;
  }

  const bank = (title, className, scenes) =>
    scenes.length ? el('section', {}, el('h3', { className, textContent: title }), el('div', { className: 'keys' }, ...scenes.map(sceneKey))) : '';

  const scenes = el('div', { id: 'scenes', hidden: collapsed },
    bank('League of Legends', 'lol', settings.lol),
    bank('Ostatné hry', '', settings.other));

  const toggle = el('button', {
    type: 'button',
    className: 'toggle',
    textContent: 'Scény',
    'aria-controls': 'scenes',
    'aria-expanded': String(!collapsed),
    click() {
      scenes.hidden = !scenes.hidden;
      toggle.setAttribute('aria-expanded', String(!scenes.hidden));
      api.storage.local.set({ collapsed: scenes.hidden });
    },
  });

  // Popupy

  function closePopup() {
    if (!popup) return;
    popup.node.remove();
    popup.opener.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', closeFromOutside, true);
    popup = null;
  }

  function closeFromOutside(event) {
    const path = event.composedPath();
    if (!path.includes(popup.node) && !path.includes(popup.opener)) closePopup();
  }

  function popupButton(label, content) {
    const button = el('button', {
      type: 'button',
      textContent: label,
      'aria-haspopup': 'dialog',
      'aria-expanded': 'false',
      click() {
        const wasOpen = popup?.opener === button;
        closePopup();
        if (wasOpen) return;
        popup = { opener: button, node: el('div', { className: 'popup', role: 'dialog', 'aria-label': label }, ...content(button)) };
        button.setAttribute('aria-expanded', 'true');
        bar.after(popup.node);
        popup.node.querySelector('input, textarea').focus();
        document.addEventListener('pointerdown', closeFromOutside, true);
      },
    });
    return button;
  }

  const popupForm = (field, submit) =>
    el('form', {
      submit(event) {
        event.preventDefault();
        const text = oneLine(field.value);
        if (text) submit(text);
      },
    }, field, el('button', { type: 'submit', textContent: 'Zmeniť' }));

  function gameContent(opener) {
    const change = (name) => { if (send(CONFIG.commands.game, name, opener)) closePopup(); };

    const heading = el('h3');
    const tiles = el('div', { className: 'tiles' });
    const field = el('input', { type: 'text', placeholder: 'Napíš názov hry', 'aria-label': 'Názov hry', maxLength: 100, autocomplete: 'off' });

    function tile({ name, art }) {
      const cover = el('span', { className: 'cover' }, name[0].toUpperCase());
      if (art) {
        const image = el('img', { alt: '', load: () => cover.replaceChildren(image) });
        image.src = art;
      }
      return el('button', { type: 'button', className: 'tile', title: `${CONFIG.commands.game} ${name}`, click: () => change(name) },
        cover, el('span', { className: 'name', textContent: name }));
    }

    function show(title, games, emptyText = '') {
      heading.textContent = title;
      tiles.replaceChildren(...(games.length ? games.map(tile) : [el('p', { textContent: emptyText })]));
    }

    const quick = quickGames(settings).catch(() => mostPlayed(CONFIG.playtime));
    async function showQuick() {
      const games = await quick;
      if (!oneLine(field.value)) show(settings.games.length ? 'Rýchly výber' : 'Najhranejšie na kanáli', games);
    }

    async function search() {
      const text = oneLine(field.value);
      if (!text) return showQuick();
      const found = await searchGames(text).catch(() => null);
      if (oneLine(field.value) !== text) return; // medzitým sa písalo ďalej
      show('Nájdené na Twitchi', found ?? [], `${found ? 'Twitch takú hru nepozná.' : 'Hľadanie teraz nefunguje.'} Názov môžeš odoslať aj tak.`);
    }

    let timer;
    field.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(search, 250);
    });
    showQuick();

    const { name } = CONFIG.justChatting;
    return [
      el('div', { className: 'head' }, heading, el('button', { type: 'button', textContent: name, click: () => change(name) })),
      tiles,
      popupForm(field, change),
    ];
  }

  function titleContent(opener) {
    const count = el('span', { className: 'count' });
    const updateCount = () => { count.textContent = `${field.value.length}/${TITLE_LIMIT}`; };
    const field = el('textarea', {
      'aria-label': 'Názov streamu',
      placeholder: 'Napíš nový názov',
      maxLength: TITLE_LIMIT,
      input: updateCount,
      keydown(event) {
        if (event.key !== 'Enter' || event.isComposing) return;
        event.preventDefault();
        form.requestSubmit();
      },
    });
    const form = popupForm(field, (title) => { if (send(CONFIG.commands.title, title, opener)) closePopup(); });
    updateCount();

    // Predvyplní súčasný názov, aby sa dal len upraviť. Označený sa prepíše prvým písmenom.
    streamTitle().then((title) => {
      if (field.value) return;
      field.value = title;
      field.select();
      updateCount();
    }).catch(() => {});

    return [el('div', { className: 'head' }, el('h3', { textContent: 'Názov streamu' }), count), form];
  }

  const bar = el('div', { className: 'bar' }, toggle, popupButton('Zmeniť hru', gameContent), popupButton('Zmeniť názov', titleContent));
  root.append(el('style', { textContent: PANEL_CSS }), el('div', { className: 'panel' }, bar, error, scenes));

  // Klávesy písané v paneli sa nesmú dostať k skratkám prehrávača (M stíši zvuk, F zapne celú obrazovku).
  for (const type of ['keydown', 'keypress', 'keyup']) host.addEventListener(type, (event) => event.stopPropagation());
  root.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !popup) return;
    popup.opener.focus();
    closePopup();
  });
  // Klik na tlačidlo nezoberie kurzor z rozpísanej správy v chate.
  root.addEventListener('mousedown', (event) => { if (event.target.closest('button')) event.preventDefault(); });

  return host;
}

// Twitch mení stránku bez načítania a chat pri tom vytvára nanovo, preto sa miesto panela kontroluje priebežne.
(async () => {
  for (const old of document.querySelectorAll('[data-ksmass69]')) old.remove(); // zvyšok po aktualizácii doplnku

  let settings = await loadSettings();
  let panel = null;
  let missing = 0;

  // Twitchu sa pýta najviac raz za hodinu, častejšie iba vtedy, keď sa to nepodarilo.
  function refreshGames() {
    if (panel) refreshPlaytime().catch((error) => console.warn('[ksmass69] Odohraný čas sa neobnovil:', error));
  }

  function removePanel() {
    panel?.remove();
    panel = null;
  }

  async function update() {
    const input = document.querySelector('.chat-input');
    const chat = input && askPage('state');
    if (chat && chat.channel !== CONFIG.channel) return removePanel();
    if (!chat || !(chat.canControl || settings.always)) {
      // Chat pri prekresľovaní na okamih nemusí vedieť rolu, panel preto zmizne až po treťom raze.
      if (++missing >= 3) removePanel();
      return;
    }
    missing = 0;
    if (!panel) {
      const { collapsed = false } = await api.storage.local.get('collapsed');
      panel ??= createPanel(settings, collapsed);
      refreshGames();
    }
    if (panel.parentElement !== input.parentElement) input.before(panel);
  }

  api.storage.onChanged.addListener(async (changes) => {
    if (!changes.settings) return;
    settings = await loadSettings();
    removePanel();
    update();
  });

  update();
  setInterval(update, 1000);
  setInterval(refreshGames, 60 * 1000);
})();
