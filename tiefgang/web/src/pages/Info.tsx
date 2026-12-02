import React from 'react';
import { useApp } from '../store';
import { Shell } from './Lists';

const FAQ: { q: { en: string; de: string }; a: { en: string; de: string } }[] = [
  { q: { en: 'How is rarity decided?', de: 'Wie wird Seltenheit bestimmt?' }, a: { en: 'Every question has a hand-curated answer set. Answers are ranked into six tiers (10 / 15 / 30 / 60 / 85 / 100 points). The ranking is stored as data, so it can be reviewed and corrected question by question.', de: 'Jede Frage hat eine von Hand kuratierte Antwortliste. Antworten sind in sechs Stufen eingeteilt (10 / 15 / 30 / 60 / 85 / 100 Punkte). Die Einteilung liegt als Daten vor und kann Frage für Frage geprüft und korrigiert werden.' } },
  { q: { en: 'Why was my answer not found?', de: 'Warum wurde meine Antwort nicht gefunden?' }, a: { en: 'The answer sets are a demonstration dataset and will miss valid answers. Admins can see which answers players typed that were not found and add them.', de: 'Die Antwortlisten sind ein Demo-Datensatz und enthalten nicht alle gültigen Antworten. Admins sehen, welche Antworten nicht gefunden wurden, und können sie ergänzen.' } },
  { q: { en: 'Why is autocorrect sometimes surprising?', de: 'Warum überrascht die Autokorrektur manchmal?' }, a: { en: 'Small typos are forgiven (never for answers under 5 letters, and never when two different answers are equally close). The preview line under the input shows what your guess will count as, without revealing its points.', de: 'Kleine Tippfehler werden verziehen (nie bei Antworten unter 5 Buchstaben und nie, wenn zwei verschiedene Antworten gleich nah sind). Die Vorschau unter dem Eingabefeld zeigt, als was deine Antwort zählt – ohne Punkte zu verraten.' } },
  { q: { en: 'Do both languages work?', de: 'Funktionieren beide Sprachen?' }, a: { en: 'Yes. Prompts follow your language setting, and answers in English or German are both accepted.', de: 'Ja. Die Fragen folgen deiner Spracheinstellung, und Antworten auf Deutsch oder Englisch werden beide akzeptiert.' } },
  { q: { en: 'When does the daily dive reset?', de: 'Wann wechselt der tägliche Tauchgang?' }, a: { en: 'At midnight US Eastern Time, decided by the server — not by your device clock.', de: 'Um Mitternacht US-Ostküstenzeit, bestimmt vom Server – nicht von der Uhr deines Geräts.' } },
  { q: { en: 'Does the Puffer Party timer feel random?', de: 'Fühlt sich der Puffer-Timer zufällig an?' }, a: { en: 'The hidden fuse is random between 10 and 30 seconds and is shared by the room. Passing keeps the remaining time; under 8 seconds resets to 8. After a pop a new fuse starts.', de: 'Die versteckte Lunte ist zufällig zwischen 10 und 30 Sekunden lang und gilt für den ganzen Raum. Beim Weitergeben bleibt die Restzeit; unter 8 Sekunden springt sie auf 8. Nach einem Knall beginnt eine neue Lunte.' } },
  { q: { en: 'Is it free?', de: 'Ist es kostenlos?' }, a: { en: 'Yes: Unlimited, every pack and every mode, with no ads and no paywall.', de: 'Ja: Unbegrenzt, alle Pakete und alle Modi – ohne Werbung und ohne Paywall.' } },
];
export function Faq() {
  const { lang, t } = useApp();
  return <Shell title={t('faq')}>{FAQ.map(f => <details key={f.q.en} className="panel"><summary style={{ cursor: 'pointer', fontSize: 26 }}>{f.q[lang]}</summary><p className="dim" style={{ margin: '8px 0 0' }}>{f.a[lang]}</p></details>)}</Shell>;
}
export function Privacy() {
  const { lang, t } = useApp();
  const de = lang === 'de';
  return (
    <Shell title={t('privacy')}>
      <div className="panel dim" style={{ display: 'grid', gap: 10 }}>
        <p style={{ margin: 0 }}>{de ? 'Tiefgang braucht weder Konto, E-Mail noch Namen. Dein Browser erzeugt beim ersten Besuch eine zufällige Spieler-ID mit geheimem Schlüssel; beides liegt im lokalen Speicher deines Browsers.' : 'Tiefgang needs no account, email or real name. On first visit your browser creates a random player id with a secret key, kept in your browser’s local storage.'}</p>
        <p style={{ margin: 0 }}>{de ? 'Jede Antwort wird zur Auswertung an den Server gesendet und mit deiner Spieler-ID gespeichert (Spielverlauf, Statistiken, Archiv). Es gibt keine Werbung, keine Tracker und keine Weitergabe an Dritte.' : 'Every answer is sent to the server for scoring and stored with your player id (history, statistics, archive). There are no ads, no trackers and no sharing with third parties.'}</p>
        <p style={{ margin: 0 }}>{de ? 'Freundeslisten funktionieren über Codes. Punktevergleiche siehst du erst, nachdem du den Tages-Tauchgang beendet hast.' : 'Friends work through codes. You only see score comparisons after finishing the daily dive.'}</p>
      </div>
    </Shell>
  );
}
