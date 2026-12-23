/**
 * Einstellungen für die Google-Drive-Anbindung.
 *
 * Die Client-ID stammt aus der Google Cloud Console (Anleitung im README, Abschnitt
 * „Google Drive einrichten“). Sie ist nicht geheim und darf im Repository stehen.
 * Leer = Drive-Funktionen sind ausgeblendet, die App speichert nur auf dem Gerät.
 */
export const GOOGLE_CLIENT_ID = '92211779072-43rfu8s09s87pved2pbp1v5l95re06i6.apps.googleusercontent.com';

/** Name des Ordners, der beim ersten Anmelden gesucht bzw. angelegt wird */
export const DEFAULT_FOLDER_NAME = 'Rezepte';
