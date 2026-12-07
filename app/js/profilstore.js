// Gespeichertes Anlegerprofil (Antworten des Quiz). Einmal erfasst, danach direkt der Anlagevorschlag.
// Aufbau ist versioniert und serialisierbar, damit es später pro Benutzer auf einem Server liegen kann:
//   { v: 1, antworten: { ziel, horizont, reaktion, erfahrung, einzeltitel }, erstellt, geaendert }
// Login-Vorbereitung: nur die zwei Funktionen `ladenRemote` / `speichernRemote` ersetzen (heute leer);
// der Rest der App liest und schreibt ausschliesslich über profilLaden / profilSpeichern / profilLoeschen.
import { store } from "./data.js";
import { FRAGEN, profil } from "./genius.js";

export const PROFIL_VERSION = 1;
const KEY = "nutzerprofil";

const vollstaendig = (a) => !!a && FRAGEN.every((q) => Number.isInteger(a[q.id]) && a[q.id] >= 0 && a[q.id] < q.opts.length);

// Platzhalter für den späteren Server-Abgleich (auth.js liefert dann die Sitzung).
async function ladenRemote() { return null; }
async function speichernRemote(_obj) { /* später: PUT /profil mit auth.authHeaders() */ }

export function profilLaden() {
  let p = store.get(KEY);
  if (!p) { // Übernahme aus früheren Versionen (Schlüssel «antworten»)
    const alt = store.get("antworten");
    if (vollstaendig(alt)) {
      const jetzt = new Date().toISOString();
      p = { v: PROFIL_VERSION, antworten: alt, erstellt: jetzt, geaendert: jetzt };
      store.set(KEY, p);
    }
    store.del("antworten"); store.del("profil");
  }
  if (!p || !vollstaendig(p.antworten)) return null;
  return { ...p, abgeleitet: profil(p.antworten) };
}

export function profilSpeichern(antworten) {
  if (!vollstaendig(antworten)) return null;
  const alt = store.get(KEY);
  const jetzt = new Date().toISOString();
  const p = { v: PROFIL_VERSION, antworten: { ...antworten }, erstellt: alt?.erstellt || jetzt, geaendert: jetzt };
  store.set(KEY, p);
  speichernRemote(p);
  return { ...p, abgeleitet: profil(p.antworten) };
}

export function profilLoeschen() { store.del(KEY); store.del("antworten"); store.del("profil"); store.del("ergebnisOpt"); }
export { ladenRemote };
export const profilVollstaendig = vollstaendig;
