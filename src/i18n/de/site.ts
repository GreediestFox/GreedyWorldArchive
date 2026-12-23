import type { Dictionary } from "../core";

/**
 * German for site-wide text: header, home, login, campaigns, GM side.
 * Keyed by the exact English text. "GM" is "SL" (Spielleitung) throughout.
 */
export const site: Dictionary = {
  // Header and footer
  "Log in": "Anmelden",
  "Log out": "Abmelden",
  "My campaigns": "Meine Kampagnen",
  "GM side": "SL-Seite",
  "Player side": "Spielerseite",
  "player side": "Spielerseite",
  "Maps, lore and heroes for our table.": "Karten, Lore und Helden für unseren Spieltisch.",

  // Install app button
  "Install app": "App installieren",
  "Open this page in Safari.": "Öffne diese Seite in Safari.",
  "Tap the Share button (the square with the arrow pointing up).": "Tippe auf Teilen (das Quadrat mit dem Pfeil nach oben).",
  "Choose Add to Home Screen, then Add.": "Wähle „Zum Home-Bildschirm“, dann „Hinzufügen“.",
  "The app opens the site in its own window and always shows the newest version.": "Die App öffnet die Seite in einem eigenen Fenster und zeigt immer die neueste Version.",

  // Theme button
  Theme: "Design",
  "Change theme": "Design wechseln",
  "Wulpisch (default)": "Wulpisch (Standard)",
  Light: "Hell",
  Dark: "Dunkel",
  "Custom colours": "Eigene Farben",
  Background: "Hintergrund",
  Panels: "Flächen",
  Text: "Text",
  Accent: "Akzent",
  "Reset colours": "Farben zurücksetzen",
  "Saved in this browser.": "In diesem Browser gespeichert.",

  // Home
  "A tabletop campaign archive": "Ein Archiv für Pen-&-Paper-Kampagnen",
  "One place for our campaigns: regional maps, battlemaps, lore and handouts from the GM, and a character sheet for every player.":
    "Ein Ort für unsere Kampagnen: Regionalkarten, Battlemaps, Lore und Handouts von der Spielleitung und ein Charakterbogen für alle am Tisch.",
  "Enter the archive": "Zum Archiv",
  "Create an account": "Konto erstellen",
  Maps: "Karten",
  "Upload regional maps and battlemaps and reveal them when the party gets there.":
    "Lade Regionalkarten und Battlemaps hoch und decke sie auf, sobald die Gruppe dort ankommt.",
  Lore: "Lore",
  "Write lore entries or upload .txt files, and choose what your players may read.":
    "Schreibe Lore-Einträge oder lade .txt-Dateien hoch und entscheide, was deine Spieler lesen dürfen.",
  Characters: "Charaktere",
  "Players forge and update their own character sheets inside each campaign.":
    "Spieler erstellen und pflegen ihre eigenen Charakterbögen in jeder Kampagne.",
  "Gather your party": "Versammle deine Gruppe",
  "Start a campaign as the GM and share its invite code, or join a friend's campaign with theirs.":
    "Starte als Spielleitung eine Kampagne und teile ihren Einladungscode, oder tritt mit dem Code eines Freundes seiner Kampagne bei.",
  "Go to my campaigns": "Zu meinen Kampagnen",

  // Login
  "Display name": "Anzeigename",
  Email: "E-Mail",
  Password: "Passwort",
  "Show password": "Passwort anzeigen",
  "Hide password": "Passwort verbergen",
  "Remember me": "Angemeldet bleiben",
  "(stay logged in on this device)": "(auf diesem Gerät)",

  // Cookie notice
  Cookies: "Cookies",
  "We only use essential cookies: one keeps you logged in, the others remember your Remember me choice and your language. No tracking, no ads, and your password is never stored.":
    "Wir verwenden nur notwendige Cookies: eines hält dich angemeldet, die anderen merken sich deine Wahl bei „Angemeldet bleiben“ und deine Sprache. Kein Tracking, keine Werbung, und dein Passwort wird nie gespeichert.",
  "Which cookies?": "Welche Cookies?",
  "Login (sb-…-auth-token): keeps you logged in. Without Remember me it is deleted when you close the browser, with it it stays on this device until you log out.":
    "Anmeldung (sb-…-auth-token): hält dich angemeldet. Ohne „Angemeldet bleiben“ wird es beim Schließen des Browsers gelöscht, mit bleibt es auf diesem Gerät, bis du dich abmeldest.",
  "gwa-remember: whether you ticked Remember me.": "gwa-remember: ob du „Angemeldet bleiben“ angehakt hast.",
  "lang: English or German, if you picked one.": "lang: Englisch oder Deutsch, falls du eine Sprache gewählt hast.",
  "gwa-rules-view: how the rules book shows its entries (cards, pictures, list…), if you picked a view.": "gwa-rules-view: wie das Regelbuch seine Einträge zeigt (Karten, Bilder, Liste …), falls du eine Ansicht gewählt hast.",
  "gwa-list-view: whether lists are shown as tables or as tiles, if you picked one.": "gwa-list-view: ob Listen als Tabelle oder als Kacheln gezeigt werden, falls du eines gewählt hast.",
  "Table view": "Tabelle",
  "Tile view": "Kacheln",
  "Date": "Datum",
  "Uploaded": "Hochgeladen",
  "Folder": "Ordner",
  "Entries": "Einträge",
  "More values": "Weitere Werte",
  "Read all": "Alles lesen",
  "Your theme and this notice are saved in the browser's local storage, not in a cookie.":
    "Dein Design und dieser Hinweis werden im lokalen Speicher des Browsers gespeichert, nicht in einem Cookie.",
  "Got it": "Verstanden",
  "Please wait…": "Bitte warten …",
  "Sign up": "Registrieren",
  "Already have an account? Log in": "Schon ein Konto? Anmelden",
  "New here? Create an account": "Neu hier? Konto erstellen",
  "Check your email for a confirmation link, then come back and log in.":
    "Schau in dein E-Mail-Postfach nach dem Bestätigungslink und melde dich dann hier an.",
  "The confirmation link is missing its code.": "Dem Bestätigungslink fehlt der Code.",

  // Common
  "Loading…": "Wird geladen …",
  "Loading {name}…": "{name} wird geladen …",
  Unknown: "Unbekannt",
  GM: "SL",
  Player: "Spieler",
  Observer: "Beobachter",
  Players: "Spieler",
  Shared: "Geteilt",
  "GM only": "Nur SL",
  Name: "Name",
  Description: "Beschreibung",
  Save: "Speichern",
  "Saved.": "Gespeichert.",
  Remove: "Entfernen",
  Leave: "Verlassen",
  Role: "Rolle",
  "Set role": "Rolle setzen",

  // Campaign list
  "Your table": "Dein Spieltisch",
  "Loading campaigns…": "Kampagnen werden geladen …",
  "Could not load campaigns: {error}": "Kampagnen konnten nicht geladen werden: {error}",
  "You are not in any campaign yet. Start one or join with an invite code.":
    "Du bist noch in keiner Kampagne. Starte eine oder tritt mit einem Einladungscode bei.",
  "Start a campaign (you are the GM)": "Kampagne starten (du leitest sie)",
  "Campaign name": "Name der Kampagne",
  "Short description (optional)": "Kurze Beschreibung (optional)",
  "Create campaign": "Kampagne erstellen",
  "Join a friend's campaign": "Der Kampagne eines Freundes beitreten",
  "Invite code from your GM": "Einladungscode deiner Spielleitung",
  Join: "Beitreten",
  "Give the campaign a name.": "Gib der Kampagne einen Namen.",
  "Enter an invite code.": "Gib einen Einladungscode ein.",

  // A campaign
  "← All campaigns": "← Alle Kampagnen",
  "Player side · you are the GM": "Spielerseite · du bist die Spielleitung",
  "Observer · read only": "Beobachter · nur lesen",
  "You are a player": "Du spielst mit",
  "Campaign modules": "Bereiche der Kampagne",
  "Party:": "Gruppe:",
  "Invite codes and members are on the": "Einladungscodes und Mitglieder findest du auf der",
  "You can look at everything here, including what is hidden from players, but not change it.":
    "Du kannst hier alles ansehen, auch was vor den Spielern verborgen ist, aber nichts ändern.",
  "Loading campaign…": "Kampagne wird geladen …",

  // GM side
  "Behind the screen": "Hinter dem Schirm",
  "The campaigns you run: invite codes, members, observers and session notes.":
    "Die Kampagnen, die du leitest: Einladungscodes, Mitglieder, Beobachter und Sitzungsnotizen.",
  "You are not the GM of any campaign yet. Start one below, or go back to the":
    "Du leitest noch keine Kampagne. Starte unten eine, oder geh zurück zur",
  "1 player": "1 Spieler",
  "{n} players": "{n} Spieler",
  "{n} observing": "{n} beobachten",
  "{n} GMs": "{n} SL",
  Manage: "Verwalten",
  "Open the table": "Spieltisch öffnen",
  "← All your campaigns": "← Alle deine Kampagnen",
  "GM tools": "SL-Werkzeuge",
  "At the table": "Am Spieltisch",
  "Invite codes": "Einladungscodes",
  "Friends join as players with this code under My campaigns.":
    "Freunde treten mit diesem Code unter „Meine Kampagnen“ als Spieler bei.",
  "New code (the old one stops working)": "Neuer Code (der alte gilt dann nicht mehr)",
  "For your tablet: sign in there with a second account and join with this code. It sees what the players see at the table, every character sheet, the whole bestiary, all lore and your session notes, and can change nothing. Keep this code to yourself.":
    "Für dein Tablet: Melde dich dort mit einem zweiten Konto an und tritt mit diesem Code bei. Es sieht, was die Spieler am Tisch sehen, jeden Charakterbogen, das ganze Bestiarium, alle Lore und deine Sitzungsnotizen, kann aber nichts ändern. Behalte diesen Code für dich.",
  "No observer code yet. The database update 0008 has not been run.":
    "Noch kein Beobachter-Code. Das Datenbank-Update 0008 wurde noch nicht ausgeführt.",
  Members: "Mitglieder",
  "(you)": "(du)",
  "A campaign always keeps at least one GM. Removing someone does not delete their characters.":
    "Eine Kampagne behält immer mindestens eine Spielleitung. Wer entfernt wird, behält seine Charaktere.",
  "Session notes": "Sitzungsnotizen",
  "All notes →": "Alle Notizen →",
  "+ New session note": "+ Neue Sitzungsnotiz",
  Campaign: "Kampagne",
  "Pick a role.": "Wähle eine Rolle.",
  "Could not remove this member.": "Dieses Mitglied konnte nicht entfernt werden.",
  // Phone layout: header, welcome screen, campaign home
  Back: "Zurück",
  Menu: "Menü",
  "Close menu": "Menü schließen",
  "Get started": "Los geht's",
  "Welcome back, {name}": "Willkommen zurück, {name}",
  // GM password lock (migration 0010)
  "Too many wrong tries. Try again in 1 minute.": "Zu viele falsche Versuche. Versuch es in 1 Minute noch einmal.",
  "Too many wrong tries. Try again in {n} minutes.": "Zu viele falsche Versuche. Versuch es in {n} Minuten noch einmal.",
  "That is not your GM password.": "Das ist nicht dein SL-Passwort.",
  "The two passwords are not the same.": "Die beiden Passwörter stimmen nicht überein.",
  "The GM password needs at least 4 characters.": "Das SL-Passwort braucht mindestens 4 Zeichen.",
  "Your current GM password is not right.": "Dein aktuelles SL-Passwort stimmt nicht.",
  "The GM side is locked": "Die SL-Seite ist gesperrt",
  "Type your GM password to open it on this device. It stays open for 8 hours, or until you lock it.":
    "Gib dein SL-Passwort ein, um sie auf diesem Gerät zu öffnen. Sie bleibt 8 Stunden offen oder bis du sie sperrst.",
  "GM password": "SL-Passwort",
  Unlock: "Entsperren",
  "Set a GM password": "SL-Passwort festlegen",
  "The GM side locks itself on every new login, so players on your phone or tablet cannot switch to it. Use a password your players do not know, not your login password.":
    "Die SL-Seite sperrt sich bei jeder neuen Anmeldung, damit Spieler an deinem Handy oder Tablet nicht zu ihr wechseln können. Nimm ein Passwort, das deine Spieler nicht kennen, nicht dein Anmeldepasswort.",
  "Repeat the GM password": "SL-Passwort wiederholen",
  "Save and open the GM side": "Speichern und SL-Seite öffnen",
  "GM side open on this device until {time}.": "SL-Seite auf diesem Gerät offen bis {time}.",
  "GM side open on this device.": "SL-Seite auf diesem Gerät offen.",
  "Lock now": "Jetzt sperren",
  "Change GM password": "SL-Passwort ändern",
  "GM password changed.": "SL-Passwort geändert.",
  "Current GM password": "Aktuelles SL-Passwort",
  "New GM password": "Neues SL-Passwort",
  "The GM password lock needs the database update 0010. Until it has been run, the GM side stays open.":
    "Die SL-Passwortsperre braucht das Datenbank-Update 0010. Bis es ausgeführt wurde, bleibt die SL-Seite offen.",
  "Lock the GM side on this device": "SL-Seite auf diesem Gerät sperren",
  Lock: "Sperren",
  "Locked: needs the GM password": "Gesperrt: braucht das SL-Passwort",
};
