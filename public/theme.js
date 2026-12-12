// Vóór het eerste beeld, zodat de pagina niet kort in het verkeerde thema verschijnt. Een los bestand (geen inline
// script), zodat de Content-Security-Policy alleen scripts van deze site toestaat (public/_headers).
try {
  var theme = localStorage.getItem('symbios:theme');
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  if (localStorage.getItem('symbios:lang') === 'en') document.documentElement.lang = 'en';
  // Tekstgrootte en beweging uit Instellingen (src/data/local.ts, Defaults).
  var shown = JSON.parse(localStorage.getItem('symbios:standaard') || '{}') || {};
  if (shown.text === 'large' || shown.text === 'larger') document.documentElement.dataset.text = shown.text;
  if (shown.motion === 'reduce') document.documentElement.dataset.motion = 'reduce';
} catch {
  // Geen opslag (bijvoorbeeld privévenster): dan het standaardthema.
}
