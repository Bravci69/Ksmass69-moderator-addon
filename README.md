# Ksmass69 – ovládanie streamu

Addon do prehliadača pre moderátorov, editorov a vlastníka kanála [twitch.tv/ksmass69](https://www.twitch.tv/ksmass69). Nad políčko chatu pridá tlačidlá na scény, hru a názov streamu.

**[Stiahnuť addon](https://bravci69.github.io/Ksmass69-moderator-addon/)**

<p>
  <img src="docs/img/sceny.webp" width="270" alt="Tlačidlá scén nad políčkom chatu">
  <img src="docs/img/hra.webp" width="270" alt="Popup na zmenu hry">
  <img src="docs/img/nazov.webp" width="270" alt="Popup na zmenu názvu streamu">
</p>

Podrobný návod aj s tým, ako addon podpísať pre Firefox a Safari, je v [NAVOD.md](NAVOD.md).

## Úpravy

- `src/` je addon, spoločný pre všetky prehliadače.
- `docs/` je stránka na stiahnutie aj so zipmi.
- `build.py` zo `src/` pripraví zip pre každý prehliadač a uloží ho do `docs/`.

Po zmene v `src/` zvýš `version` v `src/manifest.json`, spusti `python3 build.py` a nahraj všetko na GitHub. Stránka potom ponúka novú verziu.
