// Zugriffsschicht. Version 1: offen (wer den Link kennt). Die App fragt alle Daten über
// data.js ab; dort wird authHeaders() angehängt. Ein späterer Login-Anbieter (z. B. Cloudflare
// Access, Netlify Identity, Supabase Auth oder ein eigener Token-Dienst) muss nur
// ensureSession() und authHeaders() umsetzen – Ansichten und Daten bleiben unverändert.
import { CONFIG } from "./config.js";

const anbieter = {
  offen: {
    async ensureSession() { return { user: null, offen: true }; },
    authHeaders() { return {}; },
    benutzer() { return null; },
  },
};

export const auth = {
  get modus() { return CONFIG.auth.modus; },
  ensureSession() { return (anbieter[CONFIG.auth.modus] || anbieter.offen).ensureSession(); },
  authHeaders() { return (anbieter[CONFIG.auth.modus] || anbieter.offen).authHeaders(); },
  benutzer() { return (anbieter[CONFIG.auth.modus] || anbieter.offen).benutzer(); },
};
