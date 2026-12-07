// Zentrale Einstellungen. Für spätere persönliche Logins: auth.modus auf z. B. "token" stellen
// und in auth.js einen Anbieter ergänzen (siehe README, Abschnitt «Logins nachrüsten»).
export const CONFIG = {
  appName: "Anlageideen",
  version: "1.10.0",
  datenBasis: "data/",
  auth: { modus: "offen" }, // "offen" = wer den Link kennt; später z. B. "token" oder "oidc"
  speicherPrefix: "anlageideen:",
};
