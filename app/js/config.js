// Zentrale Einstellungen. Für spätere persönliche Logins: auth.modus auf z. B. "token" stellen und in auth.js einen Anbieter ergänzen.
export const CONFIG = {
  appName: "Anlageideen",
  version: "3.0.1",
  datenBasis: "data/",
  auth: { modus: "offen" }, // "offen" = wer den Link kennt
  speicherPrefix: "anlageideen:",
};
