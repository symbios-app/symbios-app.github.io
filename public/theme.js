// Vóór het eerste beeld, zodat de pagina niet kort in het verkeerde thema verschijnt. Een los bestand (geen inline
// script), zodat de Content-Security-Policy alleen scripts van deze site toestaat (public/_headers).
try {
  var theme = localStorage.getItem('symbios:theme');
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  if (localStorage.getItem('symbios:lang') === 'en') document.documentElement.lang = 'en';
} catch {
  // Geen opslag (bijvoorbeeld privévenster): dan het standaardthema.
}
