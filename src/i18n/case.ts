// Hoofdletters: een los label begint met een hoofdletter, midden in een zin met een kleine.
// Een afkorting (PM2,5, NO₂, ERA5) blijft zoals hij is.
const acronym = (text: string) => /^\p{Lu}[\p{Lu}\p{N}]/u.test(text);

export const upperFirst = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);
export const lowerFirst = (text: string) => (acronym(text) ? text : text.charAt(0).toLocaleLowerCase() + text.slice(1));
