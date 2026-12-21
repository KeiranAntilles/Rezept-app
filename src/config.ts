/**
 * Einstellungen für die Google-Drive-Anbindung.
 *
 * Die Client-ID stammt aus der Google Cloud Console (Anleitung im README, Abschnitt
 * „Google Drive einrichten“). Sie ist nicht geheim und darf im Repository stehen.
 * Leer = Drive-Funktionen sind ausgeblendet, die App speichert nur auf dem Gerät.
 */
export const GOOGLE_CLIENT_ID = '';

/** Name des Ordners, der beim ersten Anmelden gesucht bzw. angelegt wird */
export const DEFAULT_FOLDER_NAME = 'Rezepte';
