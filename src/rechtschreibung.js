/* TexRay – eigene Rechtschreibprüfung (ab 0.16), Teil im Editor.
   Geprüft wird in Rust (rechtschreibung.rs); hier: Wörter aus dem Fliesstext holen, Ergebnisse merken,
   Wellenlinien zeichnen. Den Fliesstext liefert die Maske der Wortzählung (Befehle, Formeln, Code sind Leerzeichen). */

// Wort: Buchstaben, darin Apostroph oder Bindestrich erlaubt (Bindestrich-Wörter werden in Teile zerlegt)
const WORT = /[\p{L}\p{M}]+(?:['’][\p{L}]+)*/gu;

/** Wörter (mit Lage) im maskierten Text zwischen von und bis.
    Ausgelassen: 1 Buchstabe, Abkürzungen in Grossbuchstaben (PDF, ETH), Wörter direkt an Ziffern (3D, x2), Teile von Adressen. */
export function woerterIn(maske, von = 0, bis = maske.length) {
  const raus = [];
  const buchstabe = (c) => /[\p{L}\p{M}]/u.test(c || "");
  while (von > 0 && buchstabe(maske[von - 1])) von--; // nie mitten in einem Wort anfangen oder aufhören
  while (bis < maske.length && buchstabe(maske[bis])) bis++;
  const s = maske.slice(von, bis);
  for (const m of s.matchAll(WORT)) {
    const w = m[0], a = von + m.index, b = a + w.length;
    if ([...w].length < 2) continue;
    if (w === w.toUpperCase() && [...w].length <= 6) continue;
    const vor = maske[a - 1] || "", nach = maske[b] || "";
    if (/[\p{N}_@/\\.:]/u.test(vor) && vor !== "." || /[\p{N}_@/\\]/u.test(nach)) continue;
    if (vor === "." && /\p{L}/u.test(maske[a - 2] || "")) continue; // z.B., www.texray.org
    if (nach === "." && /\p{L}/u.test(maske[b + 1] || "")) continue;
    raus.push({ von: a, bis: b, wort: w.replace(/’/g, "'") });
  }
  return raus;
}

/** Merkt sich Ergebnisse pro Sprache; fragt Unbekanntes gesammelt nach */
export function neuerSpeicher(pruefe) {
  const bekannt = new Map(); // sprache → Map(wort → bool)
  const fuer = (sp) => { if (!bekannt.has(sp)) bekannt.set(sp, new Map()); return bekannt.get(sp); };
  return {
    falsch(sp, wort) { const v = fuer(sp).get(wort); return v === false; },
    bekannt(sp, wort) { return fuer(sp).has(wort); },
    /** prüft alle noch unbekannten Wörter; true, wenn neue Ergebnisse da sind */
    async nachfragen(sp, woerter) {
      const m = fuer(sp);
      const neu = [...new Set(woerter)].filter((w) => !m.has(w));
      if (!neu.length) return false;
      for (let i = 0; i < neu.length; i += 2000) {
        const teil = neu.slice(i, i + 2000);
        const ok = await pruefe(sp, teil);
        teil.forEach((w, k) => m.set(w, !!ok[k]));
      }
      return true;
    },
    vergessen() { bekannt.clear(); },
  };
}
