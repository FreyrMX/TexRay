/* TexRay – Lexikon (ab 0.16, ersetzt den Spickzettel)
   Einträge mit Stichwörtern auf Deutsch und Englisch, damit man Befehle mit Alltagswörtern findet.
   Die Menüfunktionen kommen automatisch aus menue.js dazu (ausMenue).
   Zeile: [befehl, vorschau, Name DE, Name EN, "stichwörter de, … | keywords en, …", Erklärung DE?, Erklärung EN?]
   vorschau: TeX für KaTeX (Formeln) bzw. Text; einfügen: Formeln als $…$, sonst wie angegeben. */

const GRUPPEN = {
  formeln: { de: "Formeln", en: "Formulas" },
  symbole: { de: "Symbole", en: "Symbols" },
  text: { de: "Text & Absatz", en: "Text & paragraph" },
  einfuegen: { de: "Einfügen", en: "Insert" },
  layout: { de: "Layout & Dokument", en: "Layout & document" },
  chemie: { de: "Chemie & Einheiten", en: "Chemistry & units" },
  tasten: { de: "Tastenkürzel", en: "Shortcuts" },
};
export const LEXIKON_GRUPPEN = GRUPPEN;

const t = (s) => { const [de, en] = s.split("|"); const l = (x) => (x || "").split(",").map((w) => w.trim()).filter(Boolean); return { de: l(de), en: l(en) }; };

/* ---------- Formeln: Strukturen ---------- */
const FORMELN = [
  ["\\frac{a}{b}", "\\frac{a}{b}", "Bruch", "Fraction", "bruch, geteilt, durch, division, zähler, nenner | fraction, divide, divided by, over, numerator", "Zähler oben, Nenner unten", "Numerator on top, denominator below"],
  ["\\dfrac{a}{b}", "\\dfrac{a}{b}", "Grosser Bruch", "Large fraction", "bruch gross, display bruch, geteilt | display fraction, big fraction"],
  ["\\tfrac{a}{b}", "\\tfrac{a}{b}", "Kleiner Bruch", "Small fraction", "bruch klein, geteilt | text fraction, small fraction"],
  ["\\sqrt{x}", "\\sqrt{x}", "Wurzel", "Square root", "wurzel, quadratwurzel, radix | square root, root, sqrt"],
  ["\\sqrt[n]{x}", "\\sqrt[n]{x}", "n-te Wurzel", "n-th root", "wurzel, kubikwurzel, n-te wurzel | nth root, cube root, root"],
  ["x^{2}", "x^{2}", "Hochgestellt (Potenz)", "Superscript (power)", "hoch, potenz, quadrat, exponent, hochzahl | power, superscript, squared, exponent"],
  ["x_{i}", "x_{i}", "Tiefgestellt (Index)", "Subscript (index)", "index, tief, tiefgestellt | subscript, index, lower"],
  ["x_{i}^{2}", "x_{i}^{2}", "Index und Potenz", "Index and power", "index, potenz, hoch und tief | subscript and superscript, index, power"],
  ["\\sum_{i=1}^{n}", "\\sum_{i=1}^{n}", "Summe", "Sum", "summe, summenzeichen, sigma | sum, sigma, summation"],
  ["\\prod_{i=1}^{n}", "\\prod_{i=1}^{n}", "Produkt", "Product", "produkt, produktzeichen, pi gross | product, pi"],
  ["\\int_{a}^{b}", "\\int_{a}^{b}", "Integral", "Integral", "integral, integrieren, fläche | integral, integrate, area"],
  ["\\int", "\\int", "Unbestimmtes Integral", "Indefinite integral", "integral, stammfunktion | indefinite integral, antiderivative"],
  ["\\iint", "\\iint", "Doppelintegral", "Double integral", "doppelintegral, integral zwei | double integral"],
  ["\\iiint", "\\iiint", "Dreifachintegral", "Triple integral", "dreifachintegral, volumenintegral | triple integral"],
  ["\\oint", "\\oint", "Kurvenintegral", "Contour integral", "kurvenintegral, ringintegral | contour integral, line integral"],
  ["\\,\\mathrm{d}x", "\\,\\mathrm{d}x", "dx (Differential)", "dx (differential)", "dx, differential, integrationsvariable | dx, differential"],
  ["\\lim_{x\\to\\infty}", "\\lim_{x\\to\\infty}", "Grenzwert", "Limit", "grenzwert, limes, gegen unendlich | limit, lim, tends to"],
  ["\\lim_{x\\to 0}", "\\lim_{x\\to 0}", "Grenzwert gegen 0", "Limit to 0", "grenzwert, limes, gegen null | limit, towards zero"],
  ["\\frac{\\mathrm{d}y}{\\mathrm{d}x}", "\\frac{\\mathrm{d}y}{\\mathrm{d}x}", "Ableitung dy/dx", "Derivative dy/dx", "ableitung, differenzialquotient, dy dx | derivative, dy dx, differentiate"],
  ["f'(x)", "f'(x)", "Ableitung f'", "Derivative f'", "ableitung, strich, f strich | derivative, prime"],
  ["f''(x)", "f''(x)", "Zweite Ableitung", "Second derivative", "zweite ableitung, f zwei strich | second derivative"],
  ["\\dot{x}", "\\dot{x}", "Punkt (Zeitableitung)", "Dot (time derivative)", "punkt, zeitableitung, geschwindigkeit | dot, time derivative"],
  ["\\ddot{x}", "\\ddot{x}", "Zwei Punkte", "Double dot", "zwei punkte, beschleunigung | double dot, acceleration"],
  ["\\frac{\\partial f}{\\partial x}", "\\frac{\\partial f}{\\partial x}", "Partielle Ableitung", "Partial derivative", "partielle ableitung, partiell, del | partial derivative, partial"],
  ["\\nabla", "\\nabla", "Nabla", "Nabla", "nabla, gradient, divergenz | nabla, gradient, del"],
  ["\\vec{v}", "\\vec{v}", "Vektor", "Vector", "vektor, pfeil über | vector, arrow over"],
  ["\\overrightarrow{AB}", "\\overrightarrow{AB}", "Vektor AB", "Vector AB", "vektor, strecke, pfeil darüber | vector, arrow over segment"],
  ["\\overline{AB}", "\\overline{AB}", "Strich darüber", "Overline", "strich darüber, strecke, mittelwert | overline, bar, segment"],
  ["\\underline{x}", "\\underline{x}", "Strich darunter", "Underline in formula", "unterstrichen, strich unten | underline"],
  ["\\hat{x}", "\\hat{x}", "Dach", "Hat", "dach, schätzer, einheitsvektor | hat, estimator"],
  ["\\tilde{x}", "\\tilde{x}", "Tilde", "Tilde", "tilde, welle darüber | tilde, wave"],
  ["\\bar{x}", "\\bar{x}", "Querstrich", "Bar", "querstrich, mittelwert, bar | bar, mean"],
  ["\\left| x \\right|", "\\left| x \\right|", "Betrag", "Absolute value", "betrag, absolutwert, betragsstriche | absolute value, modulus, abs"],
  ["\\left\\| v \\right\\|", "\\left\\| v \\right\\|", "Norm", "Norm", "norm, länge, doppelstriche | norm, length"],
  ["\\lfloor x \\rfloor", "\\lfloor x \\rfloor", "Abrunden", "Floor", "abrunden, gauss klammer, ganzzahl | floor, round down"],
  ["\\lceil x \\rceil", "\\lceil x \\rceil", "Aufrunden", "Ceiling", "aufrunden, obere gauss klammer | ceiling, round up"],
  ["\\left( x \\right)", "\\left( x \\right)", "Klammern, die mitwachsen", "Growing parentheses", "klammern, gross, mitwachsend, runde klammer | parentheses, brackets, auto size"],
  ["\\left[ x \\right]", "\\left[ x \\right]", "Eckige Klammern", "Square brackets", "eckige klammer, intervall | square brackets, interval"],
  ["\\left\\{ x \\right\\}", "\\left\\{ x \\right\\}", "Geschweifte Klammern", "Curly braces", "geschweifte klammer, menge | braces, curly, set"],
  ["\\langle x \\rangle", "\\langle x \\rangle", "Spitze Klammern", "Angle brackets", "spitze klammer, skalarprodukt, mittelwert | angle brackets, inner product"],
  ["\\binom{n}{k}", "\\binom{n}{k}", "Binomialkoeffizient", "Binomial coefficient", "binomialkoeffizient, n über k, kombinatorik | binomial, n choose k"],
  ["n!", "n!", "Fakultät", "Factorial", "fakultät, ausrufezeichen | factorial"],
  ["\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}", "\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}", "Matrix (runde Klammern)", "Matrix (round brackets)", "matrix, matrize, tabelle in formel | matrix, pmatrix"],
  ["\\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}", "\\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}", "Matrix (eckige Klammern)", "Matrix (square brackets)", "matrix eckig, matrize | matrix, bmatrix"],
  ["\\begin{vmatrix} a & b \\\\ c & d \\end{vmatrix}", "\\begin{vmatrix} a & b \\\\ c & d \\end{vmatrix}", "Determinante", "Determinant", "determinante, det, matrix striche | determinant"],
  ["\\begin{pmatrix} x \\\\ y \\\\ z \\end{pmatrix}", "\\begin{pmatrix} x \\\\ y \\\\ z \\end{pmatrix}", "Spaltenvektor", "Column vector", "spaltenvektor, vektor, koordinaten | column vector, coordinates"],
  ["f(x) = \\begin{cases} 1 & x > 0 \\\\ 0 & x \\le 0 \\end{cases}", "\\begin{cases} 1 & x > 0 \\\\ 0 & x \\le 0 \\end{cases}", "Fallunterscheidung", "Cases", "fallunterscheidung, stückweise, geschweifte klammer links | cases, piecewise"],
  ["\\sin", "\\sin", "Sinus", "Sine", "sinus, sin, trigonometrie | sine, sin, trigonometry"],
  ["\\cos", "\\cos", "Kosinus", "Cosine", "kosinus, cosinus, cos | cosine, cos"],
  ["\\tan", "\\tan", "Tangens", "Tangent", "tangens, tan | tangent, tan"],
  ["\\cot", "\\cot", "Kotangens", "Cotangent", "kotangens, cot | cotangent"],
  ["\\arcsin", "\\arcsin", "Arkussinus", "Arcsine", "arkussinus, umkehrfunktion sinus | arcsine, inverse sine"],
  ["\\arccos", "\\arccos", "Arkuskosinus", "Arccosine", "arkuskosinus, umkehrfunktion kosinus | arccosine"],
  ["\\arctan", "\\arctan", "Arkustangens", "Arctangent", "arkustangens, umkehrfunktion tangens | arctangent"],
  ["\\sinh", "\\sinh", "Sinus hyperbolicus", "Hyperbolic sine", "sinh, hyperbolisch | sinh, hyperbolic"],
  ["\\log", "\\log", "Logarithmus", "Logarithm", "logarithmus, log | logarithm, log"],
  ["\\log_{2}", "\\log_{2}", "Logarithmus zur Basis", "Logarithm to base", "logarithmus basis, log zwei | log base"],
  ["\\ln", "\\ln", "Natürlicher Logarithmus", "Natural logarithm", "ln, natürlicher logarithmus, e | natural log, ln"],
  ["\\lg", "\\lg", "Zehnerlogarithmus", "Common logarithm", "lg, zehnerlogarithmus | common log, base ten"],
  ["\\exp", "\\exp", "Exponentialfunktion", "Exponential", "exp, exponentialfunktion, e hoch | exp, exponential"],
  ["e^{x}", "e^{x}", "e hoch x", "e to the x", "e hoch, eulersche zahl, exponential | e to the power, euler"],
  ["\\max", "\\max", "Maximum", "Maximum", "maximum, max, grösster wert | maximum, max"],
  ["\\min", "\\min", "Minimum", "Minimum", "minimum, min, kleinster wert | minimum, min"],
  ["\\gcd", "\\gcd", "Grösster gemeinsamer Teiler", "Greatest common divisor", "ggt, grösster gemeinsamer teiler | gcd, greatest common divisor"],
  ["\\det", "\\det", "det", "det", "determinante, det | determinant, det"],
  ["\\operatorname{kgV}", "\\operatorname{kgV}", "Eigener Funktionsname", "Custom operator name", "funktionsname, operator, aufrecht | operator name, upright"],
  ["\\text{wenn}", "\\text{wenn}", "Text in einer Formel", "Text in a formula", "text in formel, wort, normal schrift | text in formula, words"],
  ["\\mathrm{m}", "\\mathrm{m}", "Aufrechte Buchstaben", "Upright letters", "aufrecht, nicht kursiv, roman | upright, roman"],
  ["\\mathbf{v}", "\\mathbf{v}", "Fett in Formeln", "Bold in formulas", "fett formel, vektor fett | bold math"],
  ["\\boldsymbol{\\alpha}", "\\boldsymbol{\\alpha}", "Fettes Symbol", "Bold symbol", "fettes symbol, fett griechisch | bold symbol"],
  ["\\mathcal{L}", "\\mathcal{L}", "Schreibschrift (kalligrafisch)", "Calligraphic", "schreibschrift, kalligrafisch, geschwungen | calligraphic, script"],
  ["\\mathbb{R}", "\\mathbb{R}", "Doppelstrich (ℝ, ℕ …)", "Blackboard bold", "doppelstrich, zahlenmenge | blackboard bold, number set"],
  ["\\overbrace{a+b}^{n}", "\\overbrace{a+b}^{n}", "Klammer oben", "Overbrace", "klammer oben, geschweift oben | overbrace"],
  ["\\underbrace{a+b}_{n}", "\\underbrace{a+b}_{n}", "Klammer unten", "Underbrace", "klammer unten, geschweift unten | underbrace"],
  ["\\overset{!}{=}", "\\overset{!}{=}", "Zeichen über einem Zeichen", "Symbol over symbol", "darüber, gleich mit ausrufezeichen, overset | overset, symbol above"],
  ["\\xrightarrow{\\text{Text}}", "\\xrightarrow{\\text{Text}}", "Pfeil mit Beschriftung", "Labelled arrow", "pfeil mit text, beschrifteter pfeil | labelled arrow"],
  ["a \\equiv b \\pmod{n}", "a \\equiv b \\pmod{n}", "Modulo", "Modulo", "modulo, mod, rest, kongruent | modulo, mod, congruent"],
  ["\\quad", "a \\quad b", "Abstand in Formeln", "Space in formulas", "abstand formel, leerraum, quad | space, quad"],
  ["\\,", "a\\,b", "Kleiner Abstand", "Thin space", "kleiner abstand, schmaler leerraum | thin space"],
  ["\\cdots", "\\cdots", "Punkte mittig", "Centred dots", "punkte, pünktchen mitte, und so weiter | dots, cdots, centred dots"],
  ["\\ldots", "\\ldots", "Punkte unten", "Low dots", "punkte unten, auslassung | dots, ldots"],
  ["\\vdots", "\\vdots", "Punkte senkrecht", "Vertical dots", "punkte senkrecht, vertikal | vertical dots"],
  ["\\ddots", "\\ddots", "Punkte diagonal", "Diagonal dots", "punkte diagonal, schräg | diagonal dots"],
  ["\\boxed{x=2}", "\\boxed{x=2}", "Ergebnis einrahmen", "Box a result", "kasten, rahmen, ergebnis, resultat | box, frame, result"],
  ["\\cancel{x}", "\\cancel{x}", "Durchstreichen (kürzen)", "Cancel", "durchstreichen, kürzen, wegstreichen | cancel, strike out"],
  ["\\stackrel{\\text{def}}{=}", "\\stackrel{\\text{def}}{=}", "Definiert als", "Defined as", "definiert, def gleich | defined as"],
  ["\\pm", "\\pm", "Plus-minus", "Plus-minus", "plus minus, plusminus | plus minus"],
];

/* ---------- Symbole ---------- */
const GRIECHISCH = [
  ["alpha", "α"], ["beta", "β"], ["gamma", "γ"], ["delta", "δ"], ["epsilon", "ϵ"], ["varepsilon", "ε"], ["zeta", "ζ"], ["eta", "η"], ["theta", "θ"], ["vartheta", "ϑ"],
  ["iota", "ι"], ["kappa", "κ"], ["lambda", "λ"], ["mu", "μ"], ["nu", "ν"], ["xi", "ξ"], ["pi", "π"], ["varpi", "ϖ"], ["rho", "ρ"], ["varrho", "ϱ"],
  ["sigma", "σ"], ["varsigma", "ς"], ["tau", "τ"], ["upsilon", "υ"], ["phi", "ϕ"], ["varphi", "φ"], ["chi", "χ"], ["psi", "ψ"], ["omega", "ω"],
  ["Gamma", "Γ"], ["Delta", "Δ"], ["Theta", "Θ"], ["Lambda", "Λ"], ["Xi", "Ξ"], ["Pi", "Π"], ["Sigma", "Σ"], ["Upsilon", "Υ"], ["Phi", "Φ"], ["Psi", "Ψ"], ["Omega", "Ω"],
];
const GR_EXTRA = { pi: "kreiszahl | circle constant", Delta: "differenz, änderung | difference, change", Omega: "ohm | ohm", mu: "mikro, reibung | micro, friction", lambda: "wellenlänge | wavelength", rho: "dichte | density", sigma: "standardabweichung | standard deviation", omega: "kreisfrequenz | angular frequency", phi: "winkel, goldener schnitt | angle, golden ratio", varphi: "winkel | angle", theta: "winkel | angle", alpha: "winkel | angle", epsilon: "klein | small", Sigma: "summe | sum", Pi: "produkt | product", tau: "zeitkonstante | time constant", eta: "wirkungsgrad | efficiency", chi: "chi quadrat | chi squared" };
const sym = (rows) => rows.map(([b, v, de, en, tags]) => [b, v, de, en, tags]);
const RELATIONEN = sym([
  ["=", "=", "Gleich", "Equals", "gleich, ist gleich | equals, equal"],
  ["\\neq", "\\neq", "Ungleich", "Not equal", "ungleich, nicht gleich | not equal, unequal"],
  ["\\approx", "\\approx", "Ungefähr gleich", "Approximately equal", "ungefähr, circa, etwa, rund | approximately, about, roughly"],
  ["\\equiv", "\\equiv", "Identisch", "Identical", "identisch, kongruent, drei striche | identical, congruent, equivalent"],
  ["\\sim", "\\sim", "Ähnlich / verteilt", "Similar / distributed", "ähnlich, tilde, verteilt nach | similar, distributed as"],
  ["\\simeq", "\\simeq", "Asymptotisch gleich", "Asymptotically equal", "asymptotisch, ähnlich gleich | asymptotically equal"],
  ["\\cong", "\\cong", "Kongruent", "Congruent", "kongruent, deckungsgleich | congruent"],
  ["\\propto", "\\propto", "Proportional", "Proportional", "proportional, verhältnisgleich | proportional to"],
  ["<", "<", "Kleiner als", "Less than", "kleiner, weniger als | less than, smaller"],
  [">", ">", "Grösser als", "Greater than", "grösser, mehr als | greater than, larger"],
  ["\\le", "\\le", "Kleiner gleich", "Less or equal", "kleiner gleich, höchstens | less or equal, at most"],
  ["\\ge", "\\ge", "Grösser gleich", "Greater or equal", "grösser gleich, mindestens | greater or equal, at least"],
  ["\\ll", "\\ll", "Viel kleiner", "Much less", "viel kleiner, sehr klein | much less than"],
  ["\\gg", "\\gg", "Viel grösser", "Much greater", "viel grösser, sehr gross | much greater than"],
  ["\\mp", "\\mp", "Minus-plus", "Minus-plus", "minus plus | minus plus"],
  ["\\times", "\\times", "Mal-Kreuz", "Times (cross)", "mal, kreuz, multiplikation, kreuzprodukt | times, multiply, cross product"],
  ["\\cdot", "\\cdot", "Mal-Punkt", "Times (dot)", "mal, punkt, multiplikation, skalarprodukt | times, dot, multiply"],
  ["\\div", "\\div", "Divisionszeichen ÷", "Division sign ÷", "geteilt zeichen, division, obelus | divide, division sign"],
  ["\\circ", "\\circ", "Verkettung", "Composition", "verkettung, kreis, nach | composition, circle"],
  ["\\ast", "\\ast", "Stern", "Asterisk", "stern, faltung | asterisk, star, convolution"],
  ["\\oplus", "\\oplus", "Plus im Kreis", "Circled plus", "plus im kreis, direkte summe, xor | circled plus, direct sum"],
  ["\\otimes", "\\otimes", "Mal im Kreis", "Circled times", "mal im kreis, tensorprodukt | circled times, tensor product"],
  ["\\perp", "\\perp", "Senkrecht", "Perpendicular", "senkrecht, orthogonal, rechtwinklig | perpendicular, orthogonal"],
  ["\\parallel", "\\parallel", "Parallel", "Parallel", "parallel, gleichlaufend | parallel"],
  ["\\mid", "\\mid", "Teilt", "Divides", "teilt, teiler, senkrechter strich | divides, divisor"],
  ["\\infty", "\\infty", "Unendlich", "Infinity", "unendlich, liegende acht | infinity, infinite"],
  ["\\partial", "\\partial", "Partiell (∂)", "Partial (∂)", "partiell, rundes d | partial, curly d"],
  ["\\angle", "\\angle", "Winkel", "Angle", "winkel, winkelzeichen | angle"],
  ["\\triangle", "\\triangle", "Dreieck", "Triangle", "dreieck | triangle"],
  ["\\square", "\\square", "Quadrat (Kästchen)", "Square", "quadrat, kästchen | square, box"],
  ["^{\\circ}", "90^{\\circ}", "Grad (Winkel)", "Degree (angle)", "grad, winkelgrad, kringel | degree, degrees"],
  ["\\ell", "\\ell", "Schreib-l", "Script l", "l geschwungen, länge | script l, length"],
  ["\\hbar", "\\hbar", "h quer", "h-bar", "h quer, planck, reduziert | h bar, planck"],
  ["\\Re", "\\Re", "Realteil", "Real part", "realteil, re | real part"],
  ["\\Im", "\\Im", "Imaginärteil", "Imaginary part", "imaginärteil, im | imaginary part"],
  ["\\aleph", "\\aleph", "Aleph", "Aleph", "aleph, mächtigkeit | aleph, cardinality"],
  ["\\prime", "f^{\\prime}", "Strich (′)", "Prime (′)", "strich, prime, ableitung | prime"],
  ["\\star", "\\star", "Stern (gefüllt)", "Star", "stern, sternchen | star"],
  ["\\dagger", "\\dagger", "Kreuz (†)", "Dagger", "kreuz, adjungiert | dagger, adjoint"],
  ["\\checkmark", "\\checkmark", "Häkchen", "Check mark", "häkchen, richtig, erledigt | check mark, tick"],
]);
const PFEILE = sym([
  ["\\rightarrow", "\\rightarrow", "Pfeil nach rechts", "Right arrow", "pfeil rechts, nach rechts, gegen | right arrow, to, tends to"],
  ["\\leftarrow", "\\leftarrow", "Pfeil nach links", "Left arrow", "pfeil links, nach links | left arrow"],
  ["\\leftrightarrow", "\\leftrightarrow", "Pfeil in beide Richtungen", "Left-right arrow", "pfeil beide richtungen, doppelpfeil | left right arrow"],
  ["\\Rightarrow", "\\Rightarrow", "Folgepfeil", "Implies", "folgt, daraus folgt, implikation, doppelpfeil rechts | implies, therefore"],
  ["\\Leftarrow", "\\Leftarrow", "Folgepfeil nach links", "Implied by", "folgt aus, doppelpfeil links | implied by"],
  ["\\Leftrightarrow", "\\Leftrightarrow", "Äquivalenzpfeil", "If and only if", "äquivalent, genau dann wenn, gleichwertig | iff, equivalent, if and only if"],
  ["\\uparrow", "\\uparrow", "Pfeil nach oben", "Up arrow", "pfeil oben, nach oben, steigend, gas | up arrow, increasing"],
  ["\\downarrow", "\\downarrow", "Pfeil nach unten", "Down arrow", "pfeil unten, nach unten, fallend, niederschlag | down arrow, decreasing"],
  ["\\updownarrow", "\\updownarrow", "Pfeil hoch und runter", "Up-down arrow", "pfeil hoch runter | up down arrow"],
  ["\\nearrow", "\\nearrow", "Pfeil schräg nach oben", "North-east arrow", "pfeil schräg oben, steigt | north east arrow"],
  ["\\searrow", "\\searrow", "Pfeil schräg nach unten", "South-east arrow", "pfeil schräg unten, sinkt | south east arrow"],
  ["\\mapsto", "\\mapsto", "Zuordnungspfeil", "Maps to", "zuordnung, abbildung, wird zu | maps to"],
  ["\\longrightarrow", "\\longrightarrow", "Langer Pfeil", "Long arrow", "langer pfeil rechts | long right arrow"],
  ["\\Longrightarrow", "\\Longrightarrow", "Langer Folgepfeil", "Long implies", "langer folgepfeil | long implies"],
  ["\\rightleftharpoons", "\\rightleftharpoons", "Gleichgewichtspfeil", "Equilibrium arrow", "gleichgewicht, hin und rück, reaktion | equilibrium, reversible"],
  ["\\hookrightarrow", "\\hookrightarrow", "Hakenpfeil (Einbettung)", "Hook arrow", "hakenpfeil, einbettung, injektiv | hook arrow, embedding"],
  ["\\to", "\\to", "Gegen (→)", "To (→)", "gegen, strebt gegen, pfeil | to, tends to, arrow"],
  ["\\circlearrowright", "\\circlearrowright", "Kreispfeil", "Circular arrow", "kreispfeil, drehung, im uhrzeigersinn | circular arrow, rotation"],
]);
const MENGEN = sym([
  ["\\in", "\\in", "Element von", "Element of", "element, ist in, gehört zu | element of, in, belongs to"],
  ["\\notin", "\\notin", "Kein Element von", "Not an element of", "nicht element, nicht in | not element, not in"],
  ["\\ni", "\\ni", "Enthält als Element", "Contains as member", "enthält, besitzt | contains, owns"],
  ["\\subset", "\\subset", "Echte Teilmenge", "Proper subset", "teilmenge, untermenge | subset, proper subset"],
  ["\\subseteq", "\\subseteq", "Teilmenge", "Subset", "teilmenge gleich, untermenge | subset or equal"],
  ["\\supset", "\\supset", "Obermenge", "Superset", "obermenge | superset"],
  ["\\supseteq", "\\supseteq", "Obermenge oder gleich", "Superset or equal", "obermenge gleich | superset or equal"],
  ["\\cup", "\\cup", "Vereinigung", "Union", "vereinigung, oder, u | union, cup"],
  ["\\cap", "\\cap", "Schnittmenge", "Intersection", "schnittmenge, durchschnitt, und | intersection, cap"],
  ["\\setminus", "\\setminus", "Ohne (Differenz)", "Set minus", "ohne, differenz, minus menge | set minus, difference"],
  ["\\emptyset", "\\emptyset", "Leere Menge", "Empty set", "leere menge, nichts | empty set"],
  ["\\varnothing", "\\varnothing", "Leere Menge (rund)", "Empty set (round)", "leere menge rund | empty set"],
  ["\\mathbb{N}", "\\mathbb{N}", "Natürliche Zahlen", "Natural numbers", "natürliche zahlen, n | natural numbers"],
  ["\\mathbb{Z}", "\\mathbb{Z}", "Ganze Zahlen", "Integers", "ganze zahlen, z | integers, whole numbers"],
  ["\\mathbb{Q}", "\\mathbb{Q}", "Rationale Zahlen", "Rational numbers", "rationale zahlen, brüche, q | rational numbers"],
  ["\\mathbb{R}", "\\mathbb{R}", "Reelle Zahlen", "Real numbers", "reelle zahlen, r | real numbers, reals"],
  ["\\mathbb{C}", "\\mathbb{C}", "Komplexe Zahlen", "Complex numbers", "komplexe zahlen, c | complex numbers"],
  ["\\{ 1, 2, 3 \\}", "\\{ 1, 2, 3 \\}", "Menge mit Elementen", "Set with elements", "menge, geschweifte klammern, aufzählen | set, braces, elements"],
  ["\\{ x \\mid x > 0 \\}", "\\{ x \\mid x > 0 \\}", "Menge mit Bedingung", "Set builder", "menge bedingung, für die gilt | set builder, such that"],
  ["\\forall", "\\forall", "Für alle", "For all", "für alle, allquantor | for all, every"],
  ["\\exists", "\\exists", "Es gibt", "There exists", "es gibt, existiert, existenzquantor | exists, there is"],
  ["\\nexists", "\\nexists", "Es gibt kein", "There is no", "es gibt kein, existiert nicht | does not exist"],
  ["\\neg", "\\neg", "Nicht", "Not", "nicht, negation | not, negation"],
  ["\\land", "\\land", "Und", "And", "und, logisch und, konjunktion | and, conjunction"],
  ["\\lor", "\\lor", "Oder", "Or", "oder, logisch oder, disjunktion | or, disjunction"],
  ["\\top", "\\top", "Wahr", "True", "wahr, oben | true, top"],
  ["\\bot", "\\bot", "Falsch", "False", "falsch, widerspruch | false, bottom, contradiction"],
  ["\\therefore", "\\therefore", "Also (∴)", "Therefore (∴)", "also, folglich, drei punkte | therefore"],
  ["\\because", "\\because", "Weil (∵)", "Because (∵)", "weil, da | because"],
  ["\\vdash", "\\vdash", "Ableitbar", "Proves", "ableitbar, beweisbar | proves, turnstile"],
  ["\\models", "\\models", "Erfüllt", "Models", "erfüllt, modell | models, satisfies"],
  ["\\mathcal{P}(A)", "\\mathcal{P}(A)", "Potenzmenge", "Power set", "potenzmenge | power set"],
  ["|A|", "|A|", "Mächtigkeit", "Cardinality", "mächtigkeit, anzahl elemente | cardinality, size"],
  ["A \\times B", "A \\times B", "Kartesisches Produkt", "Cartesian product", "kartesisches produkt, kreuzprodukt mengen | cartesian product"],
  ["[a, b]", "[a, b]", "Geschlossenes Intervall", "Closed interval", "intervall geschlossen | closed interval"],
  ["\\left] a, b \\right[", "\\left] a, b \\right[", "Offenes Intervall", "Open interval", "intervall offen | open interval"],
]);

/* ---------- Text & Absatz ---------- */
const TEXT = [
  ["\\textbf{}", "Fett", "Fett", "Bold", "fett, dick, hervorheben | bold, strong, thick"],
  ["\\emph{}", "Kursiv", "Hervorheben (kursiv)", "Emphasise (italic)", "kursiv, schräg, betonen | italic, emphasis"],
  ["\\textit{}", "Kursiv", "Kursiv", "Italic", "kursiv, schräg | italic, slanted"],
  ["\\underline{}", "Unterstrichen", "Unterstrichen", "Underlined", "unterstrichen, linie unten | underline"],
  ["\\sout{}", "Durchgestrichen", "Durchgestrichen", "Strikethrough", "durchgestrichen, streichen | strikethrough, strike out"],
  ["\\textsc{}", "Kapitälchen", "Kapitälchen", "Small caps", "kapitälchen, grossbuchstaben klein | small caps"],
  ["\\texttt{}", "Schreibmaschine", "Schreibmaschine", "Typewriter", "schreibmaschine, code, monospace | typewriter, monospace, code"],
  ["\\textsf{}", "Serifenlos", "Serifenlos", "Sans serif", "serifenlos, ohne serifen, arial | sans serif"],
  ["\\textsuperscript{}", "Hochgestellt", "Hochgestellt im Text", "Superscript in text", "hochgestellt, hoch | superscript"],
  ["\\textsubscript{}", "Tiefgestellt", "Tiefgestellt im Text", "Subscript in text", "tiefgestellt, tief | subscript"],
  ["\\tiny", "winzig", "Winzig", "Tiny", "winzig, sehr klein, schriftgrösse | tiny, font size"],
  ["\\scriptsize", "sehr klein", "Sehr klein", "Script size", "sehr klein, schriftgrösse | script size"],
  ["\\footnotesize", "Fussnote", "Fussnotengrösse", "Footnote size", "fussnotengrösse, klein | footnote size"],
  ["\\small", "klein", "Klein", "Small", "klein, schriftgrösse | small, font size"],
  ["\\normalsize", "normal", "Normal", "Normal size", "normal, standardgrösse | normal size"],
  ["\\large", "gross", "Gross", "Large", "gross, schriftgrösse | large, font size"],
  ["\\Large", "grösser", "Grösser", "Larger", "grösser, schriftgrösse | larger"],
  ["\\LARGE", "sehr gross", "Sehr gross", "Very large", "sehr gross | very large"],
  ["\\huge", "riesig", "Riesig", "Huge", "riesig, schriftgrösse | huge"],
  ["\\Huge", "am grössten", "Am grössten", "Hugest", "am grössten, maximal | hugest, biggest"],
  ["\\begin{center}\n\n\\end{center}", "zentriert", "Zentrieren", "Centre", "zentriert, mitte, mittig | centre, center, middle"],
  ["\\begin{flushright}\n\n\\end{flushright}", "rechtsbündig", "Rechtsbündig", "Align right", "rechtsbündig, rechts | right aligned"],
  ["\\begin{flushleft}\n\n\\end{flushleft}", "linksbündig", "Linksbündig", "Align left", "linksbündig, links, flattersatz | left aligned, ragged right"],
  ["\\noindent", "⇤", "Ohne Einzug", "No indent", "ohne einzug, kein einzug | no indent"],
  ["\\indent", "⇥", "Einzug", "Indent", "einzug, einrücken | indent"],
  ["\\newline", "↵", "Neue Zeile", "New line", "neue zeile, zeilenumbruch | new line, line break"],
  ["\\\\", "↵", "Zeilenumbruch", "Line break", "zeilenumbruch, zwei backslash | line break"],
  ["\\hfill", "⟷", "Bis zum Rand füllen", "Fill horizontally", "füllen, an den rand, rechts schieben | fill, push right"],
  ["\\vspace{1cm}", "↕", "Senkrechter Abstand", "Vertical space", "abstand, leerraum senkrecht, vspace | vertical space"],
  ["\\hspace{1cm}", "↔", "Waagrechter Abstand", "Horizontal space", "abstand, leerraum waagrecht, hspace | horizontal space"],
  ["\\smallskip", "↕", "Kleiner Abstand", "Small skip", "kleiner abstand | small skip"],
  ["\\medskip", "↕", "Mittlerer Abstand", "Medium skip", "mittlerer abstand | medium skip"],
  ["\\bigskip", "↕", "Grosser Abstand", "Big skip", "grosser abstand | big skip"],
  ["~", "␣", "Geschütztes Leerzeichen", "Non-breaking space", "geschütztes leerzeichen, nicht trennen, tilde | non-breaking space, tie"],
  ["\\ldots", "…", "Auslassungspunkte", "Ellipsis", "drei punkte, auslassung, und so weiter | ellipsis, dots"],
  ["--", "–", "Halbgeviertstrich", "En dash", "gedankenstrich, bis strich, halbgeviert | en dash, range"],
  ["---", "—", "Geviertstrich", "Em dash", "langer strich, geviert | em dash, long dash"],
  ["\\today", "19.12.2026", "Heutiges Datum", "Today's date", "datum, heute | date, today"],
  ["\\LaTeX", "LaTeX", "LaTeX-Logo", "LaTeX logo", "latex logo, schriftzug | latex logo"],
  ["\\TeX", "TeX", "TeX-Logo", "TeX logo", "tex logo | tex logo"],
  ["\\S", "§", "Paragrafenzeichen", "Section sign", "paragraf, paragraph zeichen | section sign, paragraph"],
  ["\\P", "¶", "Absatzzeichen", "Pilcrow", "absatzzeichen, pilcrow | pilcrow, paragraph mark"],
  ["\\copyright", "©", "Copyright", "Copyright", "copyright, urheberrecht | copyright"],
  ["\\textregistered", "®", "Eingetragene Marke", "Registered", "eingetragen, marke, r im kreis | registered, trademark"],
  ["\\texttrademark", "™", "Marke (TM)", "Trademark", "trademark, marke | trademark"],
  ["\\textdegree", "°", "Grad im Text", "Degree in text", "grad, gradzeichen, temperatur | degree, temperature"],
  ["\\euro", "€", "Euro", "Euro", "euro, währung | euro, currency"],
  ["\\textbackslash", "\\", "Backslash", "Backslash", "backslash, rückstrich | backslash"],
  ["\\%", "%", "Prozent", "Percent", "prozent, prozentzeichen | percent"],
  ["\\&", "&", "Und-Zeichen", "Ampersand", "und zeichen, ampersand | ampersand, and sign"],
  ["\\#", "#", "Raute", "Hash", "raute, nummer, hashtag | hash, number sign"],
  ["\\$", "$", "Dollar", "Dollar", "dollar, dollarzeichen | dollar"],
  ["\\_", "_", "Unterstrich-Zeichen", "Underscore", "unterstrich zeichen, unterstrich | underscore"],
  ["\\{ \\}", "{ }", "Geschweifte Klammern im Text", "Braces in text", "geschweifte klammern text | braces"],
  ["\\enquote{}", "„…“", "Anführungszeichen", "Quotation marks", "anführungszeichen, gänsefüsschen, zitat | quotation marks, quotes"],
  ["\\textcolor{red}{}", "rot", "Rote Schrift", "Red text", "rot, farbe, schriftfarbe | red, colour, color"],
  ["\\textcolor{blue}{}", "blau", "Blaue Schrift", "Blue text", "blau, farbe | blue, colour"],
  ["\\colorbox{yellow}{}", "markiert", "Hintergrundfarbe", "Background colour", "hintergrund, markieren, leuchtstift | background, highlight"],
  ["\\fbox{}", "Rahmen", "Rahmen um Text", "Frame around text", "rahmen, kasten, umrahmen | frame, box"],
  ["\\mbox{}", "Box", "Nicht trennen (Box)", "Keep together", "nicht trennen, zusammenhalten | keep together, no break"],
  ["\\hyphenation{Ma-tu-ra-ar-beit}", "Ma-tu-ra", "Silbentrennung festlegen", "Set hyphenation", "silbentrennung, trennung, worttrennung | hyphenation"],
  ["\\-", "Ma\\-tu", "Mögliche Trennstelle", "Discretionary hyphen", "trennstelle, weiches trennzeichen | soft hyphen"],
  ["\\verb|code|", "code", "Code im Text", "Inline code", "code im text, wörtlich | inline code, verbatim"],
  ["\\begin{verbatim}\n\n\\end{verbatim}", "code", "Unformatierter Text", "Verbatim", "unformatiert, wörtlich, roh | verbatim, raw"],
  ["\\begin{quote}\n\n\\end{quote}", "❝", "Zitat (eingerückt)", "Block quotation", "zitat, eingerückt, quote | quotation, quote"],
  ["\\begin{itemize}\n  \\item \n\\end{itemize}", "•", "Aufzählung", "Bullet list", "aufzählung, punkte, liste | bullet list, list, items"],
  ["\\begin{enumerate}\n  \\item \n\\end{enumerate}", "1.", "Nummerierte Liste", "Numbered list", "nummeriert, liste, zahlen | numbered list, enumerate"],
  ["\\begin{description}\n  \\item[Begriff] \n\\end{description}", "☰", "Begriffsliste", "Description list", "begriffe, glossar, beschreibung | description, glossary"],
  ["\\item", "•", "Listenpunkt", "List item", "punkt, eintrag, item | item, bullet"],
  ["\\footnote{}", "¹", "Fussnote", "Footnote", "fussnote, anmerkung unten | footnote"],
  ["\\marginpar{}", "▸", "Randnotiz", "Margin note", "randnotiz, am rand | margin note"],
];

/* ---------- Einfügen: Struktur ---------- */
const STRUKTUR = [
  ["\\part{}", "Teil", "Teil", "Part", "teil, grösste gliederung | part"],
  ["\\chapter{}", "Kapitel", "Kapitel", "Chapter", "kapitel, nur bericht | chapter"],
  ["\\section{}", "1", "Abschnitt (Überschrift 1)", "Section (heading 1)", "überschrift, abschnitt, titel | heading, section, title"],
  ["\\subsection{}", "1.1", "Unterabschnitt (Überschrift 2)", "Subsection (heading 2)", "unterabschnitt, überschrift 2 | subsection, heading 2"],
  ["\\subsubsection{}", "1.1.1", "Überschrift 3", "Heading 3", "unterunterabschnitt, überschrift 3 | subsubsection, heading 3"],
  ["\\paragraph{}", "¶", "Absatzüberschrift", "Paragraph heading", "absatzüberschrift, kleine überschrift | paragraph heading"],
  ["\\section*{}", "§", "Überschrift ohne Nummer", "Unnumbered heading", "ohne nummer, stern, unnummeriert | unnumbered, starred"],
  ["\\label{}", "🏷", "Marke (Label)", "Label", "marke, label, anker, ziel | label, anchor"],
  ["\\ref{}", "↪", "Verweis (Nummer)", "Reference (number)", "verweis, querverweis, nummer | reference, cross reference"],
  ["\\pageref{}", "S.", "Seitenverweis", "Page reference", "seitenverweis, seite von | page reference"],
  ["\\eqref{}", "(1)", "Verweis auf Gleichung", "Equation reference", "gleichung verweis, formelnummer | equation reference"],
  ["\\cite{}", "[1]", "Zitieren", "Cite", "zitieren, quelle, literatur | cite, citation, source"],
  ["\\url{https://}", "🔗", "Webadresse", "URL", "url, webadresse, link, internet | url, web address, link"],
  ["\\href{https://}{Text}", "🔗", "Link mit Text", "Link with text", "link, hyperlink, verknüpfung | link, hyperlink"],
  ["\\includegraphics[width=0.8\\textwidth]{bild}", "🖼", "Bild einbinden", "Include image", "bild, grafik, foto, einbinden | image, picture, graphic"],
  ["\\begin{figure}[htbp]\n  \\centering\n  \n  \\caption{}\n\\end{figure}", "🖼", "Abbildung mit Beschriftung", "Figure with caption", "abbildung, figur, beschriftung, bildunterschrift | figure, caption"],
  ["\\caption{}", "Abb.", "Beschriftung", "Caption", "beschriftung, bildunterschrift, titel tabelle | caption"],
  ["\\begin{table}[htbp]\n  \\centering\n  \n  \\caption{}\n\\end{table}", "▦", "Tabelle mit Beschriftung", "Table with caption", "tabelle, beschriftung, gleitumgebung | table, caption"],
  ["\\begin{tabular}{ll}\n  a & b \\\\\n  c & d\n\\end{tabular}", "▦", "Tabellen-Inhalt", "Tabular", "tabular, spalten, zeilen | tabular, columns, rows"],
  ["\\hline", "—", "Linie in Tabelle", "Table line", "linie, trennlinie, tabelle | horizontal line, rule"],
  ["\\toprule", "━", "Linie oben (schön)", "Top rule", "linie oben, booktabs | top rule"],
  ["\\midrule", "─", "Linie Mitte (schön)", "Mid rule", "linie mitte, booktabs | mid rule"],
  ["\\bottomrule", "━", "Linie unten (schön)", "Bottom rule", "linie unten, booktabs | bottom rule"],
  ["\\multicolumn{2}{c}{}", "⊞", "Zellen verbinden (waagrecht)", "Merge cells (columns)", "zellen verbinden, multicolumn | merge cells, span columns"],
  ["\\begin{minipage}{0.48\\textwidth}\n\n\\end{minipage}", "◧", "Kasten nebeneinander (Minipage)", "Minipage", "minipage, nebeneinander, spalte | minipage, side by side"],
  ["\\newpage", "⤓", "Neue Seite", "New page", "neue seite, seitenumbruch | new page, page break"],
  ["\\clearpage", "⤓", "Seite leeren", "Clear page", "seite leeren, bilder ausgeben | clear page, flush floats"],
  ["\\maketitle", "T", "Titel setzen", "Make title", "titel, titelblock | title, make title"],
  ["\\tableofcontents", "≡", "Inhaltsverzeichnis", "Table of contents", "inhaltsverzeichnis, inhalt | contents, toc"],
  ["\\listoffigures", "≡", "Abbildungsverzeichnis", "List of figures", "abbildungsverzeichnis, bilder | list of figures"],
  ["\\listoftables", "≡", "Tabellenverzeichnis", "List of tables", "tabellenverzeichnis | list of tables"],
  ["\\printbibliography", "[1]", "Literaturverzeichnis", "Bibliography", "literaturverzeichnis, quellen, bibliografie | bibliography, references"],
  ["\\appendix", "A", "Anhang", "Appendix", "anhang, beilagen | appendix"],
  ["\\begin{abstract}\n\n\\end{abstract}", "¶", "Zusammenfassung (Abstract)", "Abstract", "zusammenfassung, abstract, kurzfassung | abstract, summary"],
  ["\\begin{equation}\n  a = b\n\\end{equation}", "(1)", "Gleichung mit Nummer", "Numbered equation", "gleichung nummer, equation | numbered equation"],
  ["\\begin{equation*}\n  a = b\n\\end{equation*}", "=", "Gleichung ohne Nummer", "Unnumbered equation", "gleichung ohne nummer | unnumbered equation"],
  ["\\begin{align}\n  a &= b \\\\\n  &= c\n\\end{align}", "⇉", "Ausgerichtete Gleichungen", "Aligned equations", "align, ausrichten, rechenweg, mehrzeilig | align, multi-line"],
  ["\\begin{align*}\n  a &= b \\\\\n  &= c\n\\end{align*}", "⇉", "Ausgerichtet ohne Nummern", "Aligned without numbers", "align stern, ohne nummer | align starred"],
  ["\\[\n  a = b\n\\]", "∫", "Abgesetzte Formel", "Display formula", "formelblock, abgesetzt, eigene zeile | display math, block"],
  ["$ $", "x²", "Formel im Text", "Inline formula", "formel im text, mathe, dollar | inline math, formula"],
  ["\\begin{multicols}{2}\n\n\\end{multicols}", "▥", "Spalten ab hier", "Columns from here", "spalten ab hier, drei spalten, abschnitt spalten | columns from here, multicol, three columns"],
  ["\\begin{landscape}\n\n\\end{landscape}", "⟲", "Querseite", "Landscape page", "querformat, seite quer | landscape"],
  ["\\todo{}", "💬", "Notiz am Rand", "To-do note", "notiz, todo, erinnerung | to-do, note, reminder"],
  ["\\input{datei}", "⎘", "Datei einbinden", "Input file", "datei einbinden, input, kapiteldatei | input, include file"],
];

/* ---------- Chemie & Einheiten ---------- */
const CHEMIE = [
  ["H2O", "H₂O", "Wasser", "Water", "wasser, h2o | water"],
  ["CO2", "CO₂", "Kohlendioxid", "Carbon dioxide", "kohlendioxid, co2, kohlenstoffdioxid | carbon dioxide"],
  ["O2", "O₂", "Sauerstoff", "Oxygen", "sauerstoff, o2 | oxygen"],
  ["H2", "H₂", "Wasserstoff", "Hydrogen", "wasserstoff, h2 | hydrogen"],
  ["N2", "N₂", "Stickstoff", "Nitrogen", "stickstoff, n2 | nitrogen"],
  ["NaCl", "NaCl", "Kochsalz", "Sodium chloride", "kochsalz, natriumchlorid, salz | salt, sodium chloride"],
  ["H2SO4", "H₂SO₄", "Schwefelsäure", "Sulfuric acid", "schwefelsäure, säure | sulfuric acid"],
  ["HCl", "HCl", "Salzsäure", "Hydrochloric acid", "salzsäure, chlorwasserstoff | hydrochloric acid"],
  ["NaOH", "NaOH", "Natronlauge", "Sodium hydroxide", "natronlauge, base, lauge | sodium hydroxide, base"],
  ["NH3", "NH₃", "Ammoniak", "Ammonia", "ammoniak, nh3 | ammonia"],
  ["CH4", "CH₄", "Methan", "Methane", "methan, erdgas | methane"],
  ["C6H12O6", "C₆H₁₂O₆", "Glucose", "Glucose", "glucose, traubenzucker, zucker | glucose, sugar"],
  ["CaCO3", "CaCO₃", "Kalk", "Calcium carbonate", "kalk, calciumcarbonat | calcium carbonate, limestone"],
  ["Fe2O3", "Fe₂O₃", "Eisenoxid", "Iron oxide", "eisenoxid, rost | iron oxide, rust"],
  ["2H2 + O2 -> 2H2O", "2H₂ + O₂ → 2H₂O", "Reaktionsgleichung", "Reaction equation", "reaktionsgleichung, reaktion, pfeil | reaction, chemical equation"],
  ["A <=> B", "A ⇌ B", "Gleichgewichtsreaktion", "Equilibrium reaction", "gleichgewicht, umkehrbar | equilibrium, reversible"],
  ["Na+", "Na⁺", "Positives Ion", "Positive ion", "ion, kation, positiv geladen | ion, cation"],
  ["Cl-", "Cl⁻", "Negatives Ion", "Negative ion", "ion, anion, negativ geladen | ion, anion"],
  ["SO4^2-", "SO₄²⁻", "Sulfat-Ion", "Sulfate ion", "sulfat, ion zweifach | sulfate ion"],
  ["^{14}_{6}C", "¹⁴₆C", "Isotop", "Isotope", "isotop, massenzahl, kernladung | isotope, mass number"],
  ["NaCl(aq)", "NaCl(aq)", "In Wasser gelöst (aq)", "Aqueous (aq)", "gelöst, aq, wässrig | aqueous, dissolved"],
  ["CO2 ^", "CO₂↑", "Gas entweicht", "Gas evolves", "gas, entweicht, pfeil hoch | gas, escapes"],
  ["AgCl v", "AgCl↓", "Niederschlag", "Precipitate", "niederschlag, fällt aus, pfeil runter | precipitate"],
  ["->[\\Delta]", "→Δ", "Pfeil mit Bedingung", "Arrow with condition", "pfeil bedingung, erhitzen, katalysator | arrow with condition, heat"],
  ["H3O+", "H₃O⁺", "Oxonium-Ion", "Hydronium ion", "oxonium, hydronium, säure | hydronium"],
  ["OH-", "OH⁻", "Hydroxid-Ion", "Hydroxide ion", "hydroxid, base | hydroxide"],
];
const EINHEITEN = [
  ["\\SI{9.81}{\\metre\\per\\second\\squared}", "9,81 m/s²", "Erdbeschleunigung", "Gravitational acceleration", "erdbeschleunigung, g, fallbeschleunigung | gravity, acceleration"],
  ["\\SI{3.00e8}{\\metre\\per\\second}", "3,00·10⁸ m/s", "Lichtgeschwindigkeit", "Speed of light", "lichtgeschwindigkeit, c | speed of light"],
  ["\\SI{20}{\\celsius}", "20 °C", "Grad Celsius", "Degrees Celsius", "celsius, temperatur, grad | celsius, temperature"],
  ["\\SI{300}{\\kelvin}", "300 K", "Kelvin", "Kelvin", "kelvin, temperatur, absolut | kelvin, temperature"],
  ["\\SI{5}{\\metre}", "5 m", "Meter", "Metre", "meter, länge, m | metre, meter, length"],
  ["\\SI{2}{\\centi\\metre}", "2 cm", "Zentimeter", "Centimetre", "zentimeter, cm | centimetre"],
  ["\\SI{3}{\\milli\\metre}", "3 mm", "Millimeter", "Millimetre", "millimeter, mm | millimetre"],
  ["\\SI{5}{\\micro\\metre}", "5 µm", "Mikrometer", "Micrometre", "mikrometer, µm, mü | micrometre"],
  ["\\SI{12}{\\kilo\\metre}", "12 km", "Kilometer", "Kilometre", "kilometer, km | kilometre"],
  ["\\SI{2}{\\kilogram}", "2 kg", "Kilogramm", "Kilogram", "kilogramm, masse, kg | kilogram, mass"],
  ["\\SI{50}{\\gram}", "50 g", "Gramm", "Gram", "gramm, g | gram"],
  ["\\SI{10}{\\second}", "10 s", "Sekunde", "Second", "sekunde, zeit, s | second, time"],
  ["\\SI{5}{\\minute}", "5 min", "Minute", "Minute", "minute, min | minute"],
  ["\\SI{2}{\\hour}", "2 h", "Stunde", "Hour", "stunde, h | hour"],
  ["\\SI{50}{\\kilo\\metre\\per\\hour}", "50 km/h", "Kilometer pro Stunde", "Kilometres per hour", "km/h, geschwindigkeit, tempo | km/h, speed"],
  ["\\SI{10}{\\metre\\per\\second}", "10 m/s", "Meter pro Sekunde", "Metres per second", "m/s, geschwindigkeit | m/s, velocity"],
  ["\\SI{100}{\\newton}", "100 N", "Newton", "Newton", "newton, kraft, n | newton, force"],
  ["\\SI{500}{\\joule}", "500 J", "Joule", "Joule", "joule, energie, arbeit | joule, energy, work"],
  ["\\SI{60}{\\watt}", "60 W", "Watt", "Watt", "watt, leistung | watt, power"],
  ["\\SI{2}{\\kilo\\watt\\hour}", "2 kWh", "Kilowattstunde", "Kilowatt hour", "kilowattstunde, kwh, strom | kilowatt hour"],
  ["\\SI{1013}{\\hecto\\pascal}", "1013 hPa", "Hektopascal", "Hectopascal", "hektopascal, luftdruck, druck | hectopascal, pressure"],
  ["\\SI{2}{\\bar}", "2 bar", "Bar", "Bar", "bar, druck | bar, pressure"],
  ["\\SI{230}{\\volt}", "230 V", "Volt", "Volt", "volt, spannung | volt, voltage"],
  ["\\SI{2}{\\ampere}", "2 A", "Ampere", "Ampere", "ampere, stromstärke | ampere, current"],
  ["\\SI{100}{\\ohm}", "100 Ω", "Ohm", "Ohm", "ohm, widerstand | ohm, resistance"],
  ["\\SI{50}{\\hertz}", "50 Hz", "Hertz", "Hertz", "hertz, frequenz | hertz, frequency"],
  ["\\SI{1}{\\mole}", "1 mol", "Mol", "Mole", "mol, stoffmenge | mole, amount"],
  ["\\SI{0.1}{\\mole\\per\\litre}", "0,1 mol/l", "Konzentration", "Concentration", "konzentration, mol pro liter | concentration, molarity"],
  ["\\SI{2}{\\litre}", "2 l", "Liter", "Litre", "liter, volumen | litre, volume"],
  ["\\SI{250}{\\milli\\litre}", "250 ml", "Milliliter", "Millilitre", "milliliter, ml | millilitre"],
  ["\\SI{1000}{\\kilogram\\per\\cubic\\metre}", "1000 kg/m³", "Dichte", "Density", "dichte, kg pro kubikmeter | density"],
  ["\\SI{4}{\\square\\metre}", "4 m²", "Quadratmeter", "Square metre", "quadratmeter, fläche | square metre, area"],
  ["\\SI{1}{\\cubic\\metre}", "1 m³", "Kubikmeter", "Cubic metre", "kubikmeter, volumen | cubic metre, volume"],
  ["\\SI{45}{\\degree}", "45°", "Winkel in Grad", "Angle in degrees", "grad, winkel | degree, angle"],
  ["\\SI{25}{\\percent}", "25 %", "Prozent (Einheit)", "Percent (unit)", "prozent, anteil | percent"],
  ["\\num{1234567}", "1 234 567", "Grosse Zahl gruppiert", "Grouped number", "zahl, tausender, gruppiert | number, grouping"],
  ["\\num{6.022e23}", "6,022·10²³", "Zahl mit Zehnerpotenz", "Scientific notation", "zehnerpotenz, wissenschaftlich, exponent | scientific notation"],
  ["\\si{\\metre\\per\\second}", "m/s", "Nur Einheit", "Unit only", "einheit alleine, ohne zahl | unit only"],
];

/* ---------- Tastenkürzel ---------- */
const TASTEN = [
  ["Strg+B", "Fett", "Bold", "fett, tastenkürzel | bold, shortcut"],
  ["Strg+I", "Kursiv", "Italic", "kursiv, tastenkürzel | italic, shortcut"],
  ["Strg+U", "Unterstrichen", "Underline", "unterstrichen, tastenkürzel | underline, shortcut"],
  ["Strg+M", "Formel im Text", "Inline formula", "formel, mathe, tastenkürzel | formula, math, shortcut"],
  ["Strg+Shift+M", "Formelblock", "Formula block", "formelblock, abgesetzt, tastenkürzel | formula block, shortcut"],
  ["Strg+K", "Link", "Link", "link, tastenkürzel | link, shortcut"],
  ["Strg+S", "Speichern", "Save", "speichern, sichern | save, shortcut"],
  ["Strg+O", "Öffnen", "Open", "öffnen, datei | open, file"],
  ["Strg+Enter", "PDF erstellen / Seitenumbruch", "Create PDF / page break", "pdf, kompilieren, seitenumbruch | pdf, compile, page break"],
  ["Strg+Z", "Rückgängig", "Undo", "rückgängig, zurück | undo"],
  ["Strg+Y", "Wiederholen", "Redo", "wiederholen, vorwärts | redo"],
  ["Strg+F", "Suchen", "Find", "suchen, finden | find, search"],
  ["Strg + Mausrad", "Zoomen", "Zoom", "zoomen, vergrössern | zoom"],
  ["Strg+0", "Zoom zurücksetzen", "Reset zoom", "zoom zurück, hundert prozent | reset zoom"],
  ["Tab", "Liste einrücken", "Indent list", "einrücken, tab, liste | indent, tab"],
  ["Shift+Tab", "Liste ausrücken", "Outdent list", "ausrücken, liste | outdent"],
  ["Esc", "Menü oder Fenster schliessen", "Close menu or window", "schliessen, escape | close, escape"],
  ["Win + .", "Emoji-Auswahl von Windows", "Windows emoji picker", "emoji, smiley | emoji picker"],
];

/* ---------- Einträge bauen ---------- */
const ERKL = {
  formeln: ["Baustein für Formeln", "Building block for formulas"],
  symbole: ["Zeichen für Formeln", "Symbol for formulas"],
  text: ["Text und Absatz", "Text and paragraph"],
  einfuegen: ["Einfügen", "Insert"],
  chemie: ["Chemische Formel", "Chemical formula"],
  einheit: ["Zahl mit Einheit", "Number with unit"],
  tasten: ["Tastenkürzel", "Keyboard shortcut"],
};
const id = (g, b) => g + ":" + b;
function bau(gruppe, [befehl, vorschau, de, en, tags, ed, ee], art) {
  const st = t(tags);
  // Name und Gruppe zählen immer als Stichwörter mit (in beiden Sprachen)
  const dazu = (l, ...w) => [...new Set([...l, ...w.map((x) => x.toLowerCase())])];
  // «Chemie & Einheiten» nicht als Ganzes: sonst findet «einheit» auch jede chemische Formel
  const gr = art === "chemie" ? ["Chemie", "Chemistry"] : art === "einheit" ? ["Einheit", "Unit"] : [GRUPPEN[gruppe].de, GRUPPEN[gruppe].en];
  const stichwoerter = { de: dazu(st.de, de, gr[0]), en: dazu(st.en, en, gr[1]) };
  const e = { id: id(gruppe, befehl), gruppe, name: { de, en }, befehl, vorschau, stichwoerter, erkl: { de: ed || ERKL[ERKL[art] ? art : gruppe][0], en: ee || ERKL[ERKL[art] ? art : gruppe][1] } };
  if (art === "mathe") { e.einfuegen = "$" + befehl + "$"; e.mathe = true; }
  else if (art === "chemie") { e.befehl = "\\ce{" + befehl + "}"; e.einfuegen = "\\ce{" + befehl + "}"; e.pakete = ["mhchem"]; }
  else if (art === "einheit") { e.einfuegen = befehl; e.pakete = ["siunitx"]; }
  else if (art !== "tasten") e.einfuegen = befehl;
  if (/\\(sout)\{/.test(befehl)) e.pakete = ["ulem"];
  if (/\\enquote\{/.test(befehl)) e.pakete = ["csquotes"];
  if (/\\(cancel)\{/.test(befehl)) e.pakete = ["cancel"];
  if (/\\euro\b/.test(befehl)) e.pakete = ["eurosym"];
  if (/\\todo\{/.test(befehl)) e.pakete = ["todonotes"];
  if (/multicols/.test(befehl)) e.pakete = ["multicol"];
  if (/landscape/.test(befehl)) e.pakete = ["pdflscape"];
  if (/\\(toprule|midrule|bottomrule)/.test(befehl)) e.pakete = ["booktabs"];
  return e;
}
export const LEXIKON = [
  ...FORMELN.map((r) => bau("formeln", r, "mathe")),
  ...GRIECHISCH.map(([n, z]) => {
    const gross = n[0] === n[0].toUpperCase();
    const name = n.replace(/^var/, "");
    const extra = GR_EXTRA[n] ? " , " + GR_EXTRA[n].split("|")[0] : "";
    const extraEn = GR_EXTRA[n] ? GR_EXTRA[n].split("|")[1] + ", " : "";
    const nameDe = (gross ? "Gross-" : "") + name[0].toUpperCase() + name.slice(1).toLowerCase() + (n.startsWith("var") ? " (Variante)" : "");
    const nameEn = (gross ? "Capital " : "") + name.toLowerCase() + (n.startsWith("var") ? " (variant)" : "");
    return bau("symbole", ["\\" + n, "\\" + n, nameDe + " " + z, nameEn + " " + z, `${name.toLowerCase()}, griechisch, ${z}${extra} | ${extraEn}${name.toLowerCase()}, greek, ${z}`, "Griechischer Buchstabe", "Greek letter"], "mathe");
  }),
  ...RELATIONEN.map((r) => bau("symbole", r, "mathe")),
  ...PFEILE.map((r) => bau("symbole", r, "mathe")),
  ...MENGEN.map((r) => bau("symbole", r, "mathe")),
  ...TEXT.map((r) => bau("text", r)),
  ...STRUKTUR.map((r) => bau("einfuegen", r)),
  ...CHEMIE.map((r) => bau("chemie", r, "chemie")),
  ...EINHEITEN.map((r) => bau("chemie", r, "einheit")),
  ...TASTEN.map(([k, de, en, tags]) => bau("tasten", [k, k, de, en, tags], "tasten")),
];

/* ---------- Menüfunktionen als Einträge ---------- */
const MENUE_STICH = {
  "e-spalten": "zwei spalten, mehrspaltig, spaltensatz, zweispaltig | two columns, multi column",
  "e-merksatz": "kasten, hinweis, wichtig, box | box, note, important",
  "e-gleichung": "gleichungsnummer, formel nummer | equation number",
  "e-rechenweg": "rechnung, umformung, mehrere zeilen | calculation, steps, align",
  "e-zitat": "zitieren text, einrücken | quote, indent",
  "e-wasserzeichen": "entwurf, vorlage, draft | draft, watermark",
  "e-zeilennummern": "zeilen zählen, korrektur | line numbering, review",
  "e-querseite": "querformat, breite tabelle | landscape, wide table",
  "e-druck": "doppelseitig, beidseitig drucken, rand innen | double sided, twoside",
  "e-nummertiefe": "nummerierung, kapitelnummern, ohne nummern | numbering, section numbers",
  "e-toctiefe": "inhaltsverzeichnis tiefe, ebenen | toc depth",
  "e-links": "hyperlinks, blaue links, rahmen links | hyperlinks, link colour",
  "e-kopffuss": "kopfzeile, fusszeile, seitenzahl, logo | header, footer, page number",
  "e-absaetze": "absatzabstand, leerzeile, einzug | paragraph spacing, parskip",
};
const TAB_GRUPPE = { start: "text", insert: "einfuegen", layout: "layout", doc: "layout", check: "text" };
const woerter = (s) => normal(s).split(" ").filter((w) => w.length > 2);

/** Einträge für alle Menüfunktionen; enVon(text) liefert den englischen Text */
export function ausMenue(menue, enVon) {
  const out = [];
  for (const tab of menue) for (const block of tab.bloecke) for (const el of block.el) {
    const extra = t(MENUE_STICH[el.id] || "");
    const de = [...woerter(el.text), ...woerter(el.tip || ""), ...extra.de];
    const en = [...woerter(enVon(el.text)), ...woerter(enVon(el.tip || "")), ...extra.en];
    out.push({
      id: "menue:" + el.id, gruppe: TAB_GRUPPE[tab.id] || "einfuegen", elId: el.id,
      name: { de: el.text, en: enVon(el.text) }, erkl: el.tip ? { de: el.tip, en: enVon(el.tip) } : null,
      ort: tab.name + " → " + block.name, ortTeile: [tab.name, block.name], symbol: el.symbol, nur: el.nur,
      stichwoerter: { de, en },
    });
  }
  return out;
}

/* ---------- Suche ---------- */
/** klein, ohne Akzente, ä/ae → a, ö/oe → o, ü/ue → u, ß/ss → s, nur Buchstaben/Ziffern */
export function normal(s) {
  return String(s || "").toLowerCase()
    .replace(/ß/g, "s").replace(/ä/g, "a").replace(/ö/g, "o").replace(/ü/g, "u")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/ae/g, "a").replace(/oe/g, "o").replace(/ue/g, "u").replace(/ss/g, "s")
    .replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}
function abstand1(a, b) { // höchstens 1 Fehler (ersetzen, einfügen, löschen, vertauschen)?
  if (a === b) return true;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  while (i < la && i < lb && a[i] === b[i]) i++;
  if (la === lb) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return la > lb ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}
const indexCache = new WeakMap();
function index(e) {
  let x = indexCache.get(e);
  if (x) return x;
  const name = normal(e.name.de + " " + e.name.en).split(" ").filter(Boolean);
  const tags = [...e.stichwoerter.de, ...e.stichwoerter.en].map(normal);
  const tagW = tags.flatMap((s) => s.split(" ")).filter(Boolean);
  const befehl = normal((e.befehl || "").replace(/\\/g, " "));
  const erkl = e.erkl ? normal(e.erkl.de + " " + e.erkl.en).split(" ") : [];
  x = { name, tags, tagW, befehl, erkl, nameGanz: normal(e.name.de), nameGanzEn: normal(e.name.en) };
  indexCache.set(e, x);
  return x;
}
function punkte(x, w) {
  let p = 0;
  for (const n of x.name) { if (n === w) p = Math.max(p, 12); else if (n.startsWith(w)) p = Math.max(p, 10); }
  for (const n of x.tagW) { if (n === w) p = Math.max(p, 9); else if (n.startsWith(w)) p = Math.max(p, 6); }
  if (p) return p;
  if (w.length >= 2 && x.befehl.split(" ").some((b) => b === w)) return 8;
  if (w.length >= 3 && x.befehl.includes(w)) return 5;
  if (x.erkl.some((n) => n.startsWith(w) && w.length >= 3)) return 2;
  if (w.length >= 4) for (const n of [...x.name, ...x.tagW]) if (abstand1(w, n) || (n.length > w.length && abstand1(w, n.slice(0, w.length)))) return 3;
  return 0;
}
/** Treffer nach Güte sortiert; jedes Suchwort muss irgendwo passen */
export function suche(eintraege, q) {
  const nq = normal(q);
  if (!nq) return [];
  const ws = nq.split(" ");
  const res = [];
  eintraege.forEach((e, i) => {
    const x = index(e);
    let s = 0;
    for (const w of ws) { const p = punkte(x, w); if (!p) return; s += p; }
    if (x.nameGanz === nq || x.nameGanzEn === nq) s += 25;
    else if (ws.length > 1 && x.tags.includes(nq)) s += 20; // ganze Wendung wie «zwei spalten»
    else if (x.nameGanz.startsWith(nq) || x.nameGanzEn.startsWith(nq)) s += 8;
    res.push([s, i, e]);
  });
  return res.sort((a, b) => b[0] - a[0] || a[1] - b[1]).map((r) => r[2]);
}
