// Farby a písmo preberá z premenných Twitchu, takže sedí v tmavej aj svetlej téme.
const PANEL_CSS = `
:host { all: initial; display: block; flex: none; }

/* Písmo a farby sú až tu, lebo pravidlá Twitchu majú na samotnom :host prednosť. */
.panel {
  /* Rovnaká modrá, akou OBS označuje vybranú scénu. */
  --lit: #284cb8;
  --lit-line: #c9d4f5;
  --text: var(--color-text-base, #efeff1);
  --muted: var(--color-text-alt-2, #adadb8);
  --key: var(--color-background-button-secondary-default, rgba(83, 83, 95, 0.38));
  --key-hover: var(--color-background-button-secondary-hover, rgba(83, 83, 95, 0.55));
  --line: var(--color-border-base, rgba(83, 83, 95, 0.48));
  --accent: var(--color-background-button-primary-default, #9147ff);
  --accent-hover: var(--color-background-button-primary-hover, #772ce8);
  --focus: var(--color-border-input-focus, #a970ff);
  position: relative;
  padding: 8px 10px 4px;
  border-top: 1px solid var(--line);
  font: 400 12px/16px var(--font-base, Inter, Roobert, "Helvetica Neue", Helvetica, Arial, sans-serif);
  color: var(--text);
}
* { box-sizing: border-box; }
[hidden] { display: none !important; }

button, input, textarea { margin: 0; font: inherit; color: inherit; }
button {
  border: 0;
  background: var(--key);
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
}
button:hover { background: var(--key-hover); }
:focus-visible { outline: 2px solid var(--focus); outline-offset: 1px; }

.bar { display: flex; flex-wrap: wrap; gap: 6px; }
.bar button { height: 28px; padding: 0 12px; border-radius: 14px; }
.bar button[aria-haspopup][aria-expanded="true"] { background: var(--key-hover); }
.bar .toggle { margin-right: auto; padding: 0 6px; background: none; }
.bar .toggle:hover { background: var(--key); }
.toggle::after {
  content: "";
  display: inline-block;
  width: 5px;
  height: 5px;
  margin: 0 2px 3px 7px;
  border: solid currentColor;
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
}
.toggle[aria-expanded="false"]::after { margin-bottom: 0; transform: rotate(-135deg); }

.error { margin: 8px 0 0; color: var(--color-text-error, #ff8280); }

h3 { margin: 8px 0 4px; font-size: 12px; font-weight: 600; color: var(--muted); }
/* Zlatá z League of Legends, primiešaná k farbe textu, aby bola čitateľná v oboch témach. */
h3.lol { color: color-mix(in srgb, #c8aa6e 60%, var(--text)); }

/* Klávesy vyplnia celý riadok, nech je široký akokoľvek. */
.keys { display: flex; flex-wrap: wrap; gap: 4px; }
.keys button {
  flex: 1 1 auto;
  max-width: 100%;
  height: 28px;
  padding: 0 8px;
  border-radius: 4px;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Práve odoslané. */
.lit, .lit:hover { background: var(--lit); color: #fff; box-shadow: inset 0 0 0 1px var(--lit-line); cursor: default; }

.popup {
  position: absolute;
  z-index: 10;
  right: 4px;
  bottom: calc(100% + 4px);
  left: 4px;
  max-width: 380px;
  margin-left: auto;
  padding: 8px;
  border-radius: 8px;
  background: var(--color-background-float, #18181b);
  box-shadow: 0 0 0 1px var(--line), var(--shadow-elevation-3, 0 6px 16px rgba(0, 0, 0, 0.5));
}
.head { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 24px; margin-bottom: 8px; }
.head h3 { margin: 0; }
.head button { height: 24px; padding: 0 10px; border-radius: 12px; }
.count { color: var(--muted); font-variant-numeric: tabular-nums; }

.tiles {
  container-type: inline-size;
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  align-items: start;
  gap: 3px;
  min-height: 105px;
}
.tiles p { grid-column: 1 / -1; align-self: center; margin: 0; color: var(--muted); }
.tile { display: block; padding: 0; background: none; font-weight: 400; font-size: 10.5px; line-height: 13px; text-align: left; white-space: normal; }
.tile:hover { background: none; }
/* V užšom chate, napríklad v pohľade moderátora, sa tak celé zmestia aj dlhšie slová ako VALORANT. */
@container (max-width: 280px) {
  .tile { font-size: 10px; letter-spacing: -0.04em; }
}
.cover {
  display: grid;
  place-items: center;
  aspect-ratio: 3 / 4;
  margin-bottom: 4px;
  border-radius: 4px;
  overflow: hidden;
  background: var(--key);
  font-size: 18px;
  font-weight: 600;
}
.cover img { width: 100%; height: 100%; object-fit: cover; }
.tile:hover .cover, .tile:focus-visible .cover { box-shadow: 0 0 0 2px var(--accent); }
.tile:focus-visible { outline: none; }
.name { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; text-overflow: ellipsis; }

form { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
.tiles + form { margin-top: 8px; }
input, textarea {
  flex: 1 1 0;
  min-width: 0;
  height: 32px;
  padding: 0 10px;
  border: 1px solid var(--color-border-input, rgba(173, 173, 184, 0.5));
  border-radius: var(--input-border-radius-default, 8px);
  background: var(--color-background-input, #18181b);
}
textarea { flex-basis: 100%; height: 66px; padding: 7px 10px; line-height: 17px; resize: none; }
input:focus, textarea:focus { outline: 2px solid var(--focus); outline-offset: -1px; }
::placeholder { color: var(--muted); opacity: 1; }
form button { height: 32px; padding: 0 14px; border-radius: 16px; background: var(--accent); color: #fff; }
form button:hover { background: var(--accent-hover); }
`;
