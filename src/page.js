// Beží priamo v stránke Twitchu (world: MAIN), lebo iba odtiaľ vidno jej React komponenty.
// Zistí rolu prihláseného človeka a pošle správu tou istou funkciou, akou ju posiela políčko chatu.
// Prihlasovací token ani cookies nečíta.
(() => {
  const CHAT = ['section[data-test-selector="chat-room-component-layout"]', '.chat-input'];

  function reactNode(element) {
    const key = element && Object.keys(element).find((name) => name.startsWith('__reactFiber$'));
    return key && element[key];
  }

  // Ide od prvku chatu smerom hore, kým nenájde komponent, ktorý pozná kanál aj rolu a vie odoslať správu.
  function findChat() {
    for (const selector of CHAT) {
      for (let node = reactNode(document.querySelector(selector)); node; node = node.return) {
        const props = node.stateNode?.props ?? node.memoizedProps;
        if (typeof props?.onSendMessage === 'function' && props.channelLogin) return props;
      }
    }
    return null;
  }

  const actions = {
    state() {
      const chat = findChat();
      return chat && {
        channel: chat.channelLogin,
        canControl: Boolean(chat.isOwnChannel || chat.isCurrentUserModerator || chat.isCurrentUserEditor),
      };
    },

    // Kanál sa kontroluje aj tu, aby sa príkaz nikdy nedostal do cudzieho chatu.
    send({ channel, text }) {
      const chat = findChat();
      if (chat?.channelLogin !== channel) return false;
      return chat.onSendMessage(text) !== false; // false = neprihlásený alebo odpojený chat
    },
  };

  document.addEventListener('ksmass69:ask', (event) => {
    // Po aktualizácii doplnku môže byť tento skript v stránke dvakrát, odpovie len prvý a príkaz odíde raz.
    event.stopImmediatePropagation();
    let answer = null;
    try {
      const request = JSON.parse(event.detail);
      answer = actions[request.action](request);
    } catch (error) {
      console.error('[ksmass69]', error);
    }
    document.dispatchEvent(new CustomEvent('ksmass69:answer', { detail: JSON.stringify(answer) }));
  });
})();
