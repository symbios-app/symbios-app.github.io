// Openbare gegevens van het Supabase-project. De publishable key is bedoeld voor de browser: wat iemand mag
// lezen of schrijven bepaalt de database zelf (RLS, supabase/migrations/20261130150000_groepen.sql).
// Geheime sleutels (service role) staan hier nooit; die bestaan alleen als Worker-secret.
export const SUPABASE_URL = 'https://frbrjiavwqdskowobhlu.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_g9O0qLabv5Patjlr53Jl-g_g8M4KYGw';

/** Waar de sessie in de browser staat; ook om zonder de bibliotheek te zien of iemand ingelogd is. */
export const AUTH_STORAGE_KEY = 'symbios:account';
/** Waarheen na het inloggen (pad binnen de site). */
export const RETURN_KEY = 'symbios:na-inloggen';
