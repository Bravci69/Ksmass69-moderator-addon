# Ksmass69 – ovládanie streamu

Addon pridá nad políčko chatu na twitch.tv/ksmass69 tlačidlá na scény, hru a názov streamu. Vidí ich iba moderátor, editor a vlastník kanála. Zip pre svoj prehliadač si stiahneš na https://bravci69.github.io/Ksmass69-moderator-addon/

## Inštalácia

Po inštalácii v každom prehliadači obnov stránku Twitchu.

### Chrome (verzia 123 a novšia)

1. Rozbaľ `ksmass69-chrome.zip` do priečinka, kde už zostane. Ak ho zmažeš alebo presunieš, addon prestane fungovať.
2. Otvor `chrome://extensions` a zapni **Režim pre vývojárov** (Developer mode).
3. Klikni na **Načítať rozbalené** (Load unpacked) a vyber priečinok, v ktorom je súbor `manifest.json`.

### Edge (verzia 123 a novšia)

1. Rozbaľ `ksmass69-edge.zip` do priečinka, kde už zostane. Ak ho zmažeš alebo presunieš, addon prestane fungovať.
2. Otvor `edge://extensions` a vľavo dole zapni **Režim vývojára** (Developer mode).
3. Klikni na **Načítať rozbalené** (Load unpacked) a vyber priečinok, v ktorom je súbor `manifest.json`.

Edge môže pri spustení upozorniť, že máš rozšírenie v režime vývojára. Je to preto, že addon nie je z obchodu Microsoftu. Nechaj ho zapnutý, inak tlačidlá zmiznú. Natrvalo sa toto upozornenie podľa Microsoftu vypnúť nedá.

### Opera a Opera GX (verzia 109 a novšia)

Postup je rovnaký ako v Chrome, len s balíčkom `ksmass69-opera.zip` a adresou `opera://extensions`. Prepínač sa volá **Režim vývojára**.

### Firefox (verzia 142 a novšia)

Na vyskúšanie, vydrží do zatvorenia Firefoxu:

1. Otvor `about:debugging` a klikni na **Tento Firefox** (This Firefox).
2. Klikni na **Načítať dočasný doplnok…** (Load Temporary Add-on) a vyber `ksmass69-firefox.zip`.

Natrvalo si Firefox nechá iba addon podpísaný Mozillou. Podpísať ho stačí raz a potom ho môžu používať všetci:

1. Prihlás sa na https://addons.mozilla.org/developers/ (konto je zadarmo) a klikni na **Submit a New Add-on**.
2. Vyber **On your own**, nahraj `ksmass69-firefox.zip` a prejdi formulárom. Na otázku o zdrojovom kóde odpovedz **No**.
3. Podpísanie trvá najviac 24 hodín, pri ručnej kontrole dlhšie. Potom si stiahni súbor `.xpi`, otvor ho vo Firefoxe a pošli ostatným.

### Safari (Mac, verzia 18 a novšia)

Na vyskúšanie, Safari addon odstráni po 24 hodinách alebo po svojom ukončení:

1. V Safari otvor Nastavenia, kartu Pokročilé, a zapni funkcie pre webových vývojárov (Show features for web developers).
2. V Nastaveniach na karte Vývojár (Developer) klikni na **Add Temporary Extension…**, vyber `ksmass69-safari.zip` a potvrď upozornenie na nepodpísaný addon.
3. Na Twitchi klikni na ikonu addonu vedľa adresy a povoľ ho na `www.twitch.tv`.

Natrvalo ho treba zabaliť do aplikácie a podpísať vývojárskym účtom Apple. Na rozdávanie ďalším ľuďom je potrebné platené členstvo v Apple Developer Program. Návod Apple: https://developer.apple.com/documentation/safariservices/packaging-a-web-extension-for-safari

## Ako sa používa

- **Scéna:** klik pošle do chatu `!scena` a názov scény. Keď príkaz odíde, tlačidlo na chvíľu zmodrie.
- **Zmeniť hru:** klik na jednu z 5 najhranejších hier ju hneď prepne (`!setgame`). Inú hru napíš do políčka. Môžeš kliknúť na nájdenú, alebo stlačiť Enter a odošle sa presne to, čo je v políčku.
- **Zmeniť názov:** v políčku je súčasný názov. Prepíš ho a stlač Enter (`!settitle`).
- **Scény:** zbalí a rozbalí tlačidlá scén.

Tlačidlá sú aj v chate otvorenom v samostatnom okne a v pohľade moderátora.

## Nastavenia

Otvoríš ich kliknutím na ikonu addonu v prehliadači. Ak ju nevidíš, je schovaná pod ikonou rozšírení vedľa adresy. Dajú sa tam zmeniť scény, vybrať vlastných 5 hier a zapnúť tlačidlá aj bez roly na kanáli.

## Dobré vedieť

- Addon iba píše príkazy do chatu pod tvojím menom, vykoná ich bot streamera. Kto má tlačidlá používať, musí mať tieto príkazy v bote povolené. Týka sa to hlavne editora, ktorý nie je moderátor.
- 5 najhranejších hier sa počíta z odohraného času za posledných 90 dní streamovania. Addon ho berie zo záznamov streamov, preto musí mať kanál na Twitchi zapnuté ukladanie vysielaní. Začína s údajmi z 23. a 24. 12. 2026.
- Addon nečíta heslo, prihlasovací token ani cookies a pripája sa iba na Twitch.
- Addon závisí od toho, ako je web Twitchu postavený vnútri. Ak ho Twitch zmení, tlačidlá môžu prestať fungovať, kým sa addon neupraví.
