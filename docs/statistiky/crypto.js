// Repozitár je verejný, preto sú v ňom čísla iba zašifrované. Pridávať ich vie ktokoľvek s verejným kľúčom,
// takže denný zber heslo nepotrebuje. Prečíta ich len súkromný kľúč a ten odomkne meno s heslom.
const { subtle } = globalThis.crypto;
const CURVE = { name: 'ECDH', namedCurve: 'P-256' };
const ITERATIONS = 600_000;
const POINT = 65; // dĺžka verejného kľúča na začiatku každej správy
const encoder = new TextEncoder();

const random = (length) => globalThis.crypto.getRandomValues(new Uint8Array(length));
const toBase64 = (bytes) => btoa(Array.from(new Uint8Array(bytes), (byte) => String.fromCharCode(byte)).join(''));
const fromBase64 = (text) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0));
const pipe = async (bytes, transform) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(transform)).arrayBuffer());

async function passwordKey(name, password, salt, iterations) {
  const secret = encoder.encode(`${name.trim().toLowerCase()}\n${password.trim()}`);
  const base = await subtle.importKey('raw', secret, 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

// Každá správa má vlastný jednorazový kľúč, takže nulový inicializačný vektor je v poriadku.
const MESSAGE = { name: 'AES-GCM', iv: new Uint8Array(12) };

async function messageKey(privateKey, publicKey, point) {
  const shared = await subtle.deriveBits({ name: 'ECDH', public: publicKey }, privateKey, 256);
  const base = await subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: point, info: encoder.encode('ksmass69-stats') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function createKey(name, password) {
  const pair = await subtle.generateKey(CURVE, true, ['deriveBits']);
  const salt = random(16);
  const iv = random(12);
  const lock = await passwordKey(name, password, salt, ITERATIONS);
  const privateKey = await subtle.encrypt({ name: 'AES-GCM', iv }, lock, await subtle.exportKey('pkcs8', pair.privateKey));
  return {
    publicKey: toBase64(await subtle.exportKey('raw', pair.publicKey)),
    privateKey: toBase64(privateKey),
    iv: toBase64(iv),
    salt: toBase64(salt),
    iterations: ITERATIONS,
  };
}

// Pri zlom mene alebo hesle dešifrovanie zlyhá s chybou OperationError.
export async function unlock(key, name, password) {
  const lock = await passwordKey(name, password, fromBase64(key.salt), key.iterations);
  const privateKey = await subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(key.iv) }, lock, fromBase64(key.privateKey));
  return subtle.importKey('pkcs8', privateKey, CURVE, false, ['deriveBits']);
}

export async function seal(publicKey, value) {
  const recipient = await subtle.importKey('raw', fromBase64(publicKey), CURVE, false, []);
  const pair = await subtle.generateKey(CURVE, true, ['deriveBits']);
  const point = new Uint8Array(await subtle.exportKey('raw', pair.publicKey));
  const key = await messageKey(pair.privateKey, recipient, point);
  const packed = await pipe(encoder.encode(JSON.stringify(value)), new CompressionStream('gzip'));
  const body = new Uint8Array(await subtle.encrypt(MESSAGE, key, packed));
  return toBase64(new Uint8Array([...point, ...body]));
}

export async function open(privateKey, line) {
  const bytes = fromBase64(line);
  const point = bytes.slice(0, POINT);
  const sender = await subtle.importKey('raw', point, CURVE, false, []);
  const key = await messageKey(privateKey, sender, point);
  const packed = await subtle.decrypt(MESSAGE, key, bytes.slice(POINT));
  return JSON.parse(new TextDecoder().decode(await pipe(packed, new DecompressionStream('gzip'))));
}
