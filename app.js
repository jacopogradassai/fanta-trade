"use strict";

/* ==================================================================
   1. COEFFICIENTI
   Tutti i numeri della formula sono qui: per cambiare il calcolo
   basta modificare questo blocco. Nel codice i decimali si scrivono
   con il punto (0.15), nell'app si può usare la virgola.
   ================================================================== */
const COEFFICIENTI = {
  baseFvm: 1000,            // l'FVM è pensato per un budget di 1000 crediti
  presenzePrudenza: 5,      // presenze "finte" alla media del ruolo
  pesoFantamedia: 0.15,     // +15% di valore per ogni punto di fantamedia in più
  moltiplicatoreMin: 0.7,   // la fantamedia toglie al massimo il 30%
  moltiplicatoreMax: 1.3,   // la fantamedia aggiunge al massimo il 30%
  pesoCambioSquadra: 0.2,   // quanto pesa cambiare squadra restando in Serie A
  bisogno: { basso: 0.9, normale: 1, alto: 1.1 },
  sogliaEquilibrio: 5,      // fino a 5%: equilibrato
  sogliaLeggero: 15,        // fino a 15%: leggermente, oltre: molto

  presenzeMinimeMedia: 5,   // chi ha meno presenze non conta nelle medie calcolate dai file

  // Aiuto per pE e pI: probabilità proposte se su Transfermarkt non c'è una percentuale.
  // Sono valori indicativi, scelti a buon senso.
  statiVoce: { voce: 15, trattativa: 40, accordo: 85 },
  vociMassime: 5,
  // Chi non ha voci può partire lo stesso. A gennaio 2026 circa il 18% dei giocatori
  // ha lasciato la Serie A e il 5% ha cambiato squadra: senza voci ne usiamo un terzo.
  rischioBase: { pE: 6, pI: 2 },
  // Mercato invernale 2026/27: chiude il 1 febbraio alle 20. Da aggiornare ogni stagione.
  mercatoChiusoDal: "2027-02-02",
  mercatoChiusoFinoAl: "2027-06-28",

  // Valori della lega proposti alla prima apertura
  lega: { crediti: 500, recupero: 50, rifP: 5.0, rifD: 6.0, rifC: 6.3, rifA: 6.8 }
};

const RUOLI = { P: "portieri", D: "difensori", C: "centrocampisti", A: "attaccanti" };
const LETTERE = ["A", "B"];              // le due squadre
const CHIAVE_BOZZA = "scambio-bozza-v1"; // nomi dei salvataggi nel browser
const CHIAVE_FILE = "scambio-file-v1";

// Esempio di controllo: X deve valere 89,7 e Y 97,2; per A +7,5 crediti (+7,7%)
const ESEMPIO = {
  lega: COEFFICIENTI.lega,
  squadre: [
    { campi: { nickname: "Squadra A" },
      giocatori: [{ nome: "X", ruolo: "A", fvm: 200, fantamedia: 7.4, presenze: 15, pE: 30, pI: 0 }] },
    { campi: { nickname: "Squadra B" },
      giocatori: [{ nome: "Y", ruolo: "C", fvm: 180, fantamedia: 7.0, presenze: 16, pE: 0, pI: 0 }] }
  ]
};


/* ==================================================================
   2. CALCOLO
   Queste funzioni ricevono numeri e restituiscono numeri: non toccano
   la pagina. I passi sono numerati come nel README.
   ================================================================== */

// Somma i risultati di "funzione" su tutti gli elementi di una lista
function somma(lista, funzione) {
  return lista.reduce((totale, elemento) => totale + funzione(elemento), 0);
}

// Passi 1-5: quanto vale un giocatore, in crediti della lega
function calcolaGiocatore(g, lega) {
  const c = COEFFICIENTI;
  const riferimento = lega.riferimenti[g.ruolo];
  const pE = g.pE / 100;
  const pI = g.pI / 100;

  // 1. FVM riportato ai crediti della lega
  const fvmp = g.fvm * lega.crediti / c.baseFvm;

  // 2. Fantamedia corretta: con poche presenze resta vicina alla media del ruolo
  const fantamediaCorretta =
    (g.presenze * g.fantamedia + c.presenzePrudenza * riferimento) / (g.presenze + c.presenzePrudenza);

  // 3. Moltiplicatore, tenuto tra il minimo e il massimo
  const libero = 1 + c.pesoFantamedia * (fantamediaCorretta - riferimento);
  const moltiplicatore = Math.min(c.moltiplicatoreMax, Math.max(c.moltiplicatoreMin, libero));

  // 4. Valore base
  const base = fvmp * moltiplicatore;

  // 5. Valore finale, con il rischio cessione
  const finale = base * (1 - pE - c.pesoCambioSquadra * pI) + pE * (lega.recupero / 100) * fvmp;

  return {
    ...g, riferimento, fvmp, fantamediaCorretta, moltiplicatore, base, finale,
    // Per la spiegazione: fvmp + effettoFantamedia + effettoRischio = finale
    effettoFantamedia: base - fvmp,
    effettoRischio: finale - base
  };
}

// Passi 6-7: il punto di vista di una squadra
function calcolaSquadra(ricevuti, ceduti, creditiRicevuti, creditiCeduti, bisogni) {
  const peso = g => COEFFICIENTI.bisogno[bisogni[g.ruolo]];

  const ricevuto = somma(ricevuti, g => g.finale * peso(g)) + creditiRicevuti;
  const ceduto = somma(ceduti, g => g.finale * peso(g)) + creditiCeduti;
  const convenienza = ricevuto - ceduto;
  const maggiore = Math.max(ricevuto, ceduto);
  const percentuale = maggiore === 0 ? 0 : convenienza / maggiore * 100;

  // Da dove viene la convenienza: ogni voce è "ricevuti meno ceduti".
  // La somma delle cinque voci è uguale alla convenienza.
  const differenza = f => somma(ricevuti, f) - somma(ceduti, f);
  const voci = {
    fvmp: differenza(g => g.fvmp),
    fantamedia: differenza(g => g.effettoFantamedia),
    rischio: differenza(g => g.effettoRischio),
    bisogno: differenza(g => g.finale * (peso(g) - 1)),
    crediti: creditiRicevuti - creditiCeduti
  };

  return { ricevuto, ceduto, convenienza, percentuale, voci };
}

// Tutto lo scambio. "crediti" è [quelli che aggiunge A, quelli che aggiunge B]
function calcolaRisultati(giocatoriA, giocatoriB, crediti, bisogni) {
  return [
    calcolaSquadra(giocatoriB, giocatoriA, crediti[1], crediti[0], bisogni[0]),
    calcolaSquadra(giocatoriA, giocatoriB, crediti[0], crediti[1], bisogni[1])
  ];
}

function calcolaScambio(dati) {
  const [a, b] = dati.squadre;
  const giocatoriA = a.giocatori.map(g => calcolaGiocatore(g, dati.lega));
  const giocatoriB = b.giocatori.map(g => calcolaGiocatore(g, dati.lega));
  const bisogni = [a.bisogni, b.bisogni];
  const crediti = [a.crediti, b.crediti];
  const risultati = calcolaRisultati(giocatoriA, giocatoriB, crediti, bisogni);

  // Conguaglio: cerchiamo i crediti (interi) che danno alle due squadre
  // la stessa convenienza. Se i bisogni sono uguali, è zero per entrambe.
  // "netto" positivo: paga A. "netto" negativo: paga B.
  const nettoAttuale = crediti[0] - crediti[1];
  const spostamento = (risultati[0].convenienza - risultati[1].convenienza) / 2;
  const netto = Math.round(nettoAttuale + spostamento);
  const nuoviCrediti = netto > 0 ? [netto, 0] : [0, -netto];

  return {
    giocatori: [giocatoriA, giocatoriB],
    risultati,
    conguaglio: {
      netto,
      nettoAttuale,
      dopo: calcolaRisultati(giocatoriA, giocatoriB, nuoviCrediti, bisogni)
    }
  };
}

function giudizio(percentuale) {
  const distanza = Math.abs(percentuale);
  if (distanza <= COEFFICIENTI.sogliaEquilibrio) return "Equilibrato";
  const quanto = distanza <= COEFFICIENTI.sogliaLeggero ? "Leggermente" : "Molto";
  return quanto + (percentuale > 0 ? " favorevole" : " sfavorevole");
}


// Unisce le voci di mercato di un giocatore in pE e pI (da 0 a 100).
// Ogni voce è { dove: "E" oppure "I", probabilita: da 0 a 100 }.
function calcolaRischio(voci, mercatoChiuso) {
  // A mercato chiuso non si può più passare a un'altra squadra di Serie A
  let valide = mercatoChiuso ? voci.filter(v => v.dove === "E") : voci;

  // Un trasferimento sicuro (100%) cancella tutte le altre voci
  const sicure = valide.filter(v => v.probabilita === 100);
  if (sicure.length > 1) throw new Error("Due squadre non possono essere entrambe al 100%.");
  if (sicure.length === 1) valide = sicure;

  const totale = somma(valide, v => v.probabilita);
  if (totale === 0) return { pE: 0, pI: 0 };

  // Probabilità che non se ne avveri nessuna: per esempio 0,6 x 0,8 = 0,48
  const resta = valide.reduce((prodotto, v) => prodotto * (1 - v.probabilita / 100), 1);
  const parte = Math.round((1 - resta) * 100);

  // Va in una squadra sola: dividiamo la probabilità in proporzione alle voci
  const estero = somma(valide.filter(v => v.dove === "E"), v => v.probabilita);
  const pE = Math.round((1 - resta) * 100 * estero / totale);
  return { pE, pI: parte - pE };
}


/* ==================================================================
   3. NUMERI ALL'ITALIANA
   ================================================================== */

// Trasforma il testo in numero. Restituisce null se è vuoto,
// lancia un errore con una spiegazione se non si capisce.
function leggiNumero(testo) {
  const pulito = testo.trim().replace(/\s*%$/, "");
  if (pulito === "") return null;
  if (/^\d{1,3}(\.\d{3})+$/.test(pulito)) {
    throw new Error(`"${pulito}" è ambiguo: scrivi ${pulito.replace(/\./g, "")}, oppure usa la virgola per i decimali.`);
  }
  if (!/^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/.test(pulito)) {
    throw new Error(`"${pulito}" non è un numero. Scrivi per esempio 6,5.`);
  }
  return Number(pulito.replace(",", "."));
}

const formatoNormale = new Intl.NumberFormat("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const formatoSegno = new Intl.NumberFormat("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: "exceptZero" });
const formatoLibero = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 2, useGrouping: false });

const numero = n => formatoNormale.format(n);                       // 89,7
const conSegno = n => formatoSegno.format(n).replace("-", "\u2212"); // +7,5
const compatto = n => formatoLibero.format(n);                      // 500 oppure 6,3


/* ==================================================================
   4. LETTURA E SCRITTURA DEL MODULO
   Nell'HTML ogni casella ha un'etichetta data-lega, data-squadra o
   data-giocatore: da lì l'app capisce che cosa contiene.
   ================================================================== */
const pagina = id => document.getElementById(id);

function crea(tag, classe, testo) {
  const elemento = document.createElement(tag);
  if (classe) elemento.className = classe;
  if (testo !== undefined) elemento.textContent = testo;
  return elemento;
}

// Copia il contenuto di tutte le caselle di un tipo ("lega", "squadra", "giocatore")
function leggiCampi(contenitore, tipo) {
  const valori = {};
  contenitore.querySelectorAll(`[data-${tipo}]`).forEach(campo => valori[campo.dataset[tipo]] = campo.value);
  return valori;
}

function scriviCampi(contenitore, tipo, valori) {
  contenitore.querySelectorAll(`[data-${tipo}]`).forEach(campo => {
    const valore = valori[campo.dataset[tipo]];
    if (valore !== undefined) campo.value = typeof valore === "number" ? compatto(valore) : valore;
  });
}

function creaGiocatore(valori = {}) {
  const scheda = pagina("modello-giocatore").content.cloneNode(true).firstElementChild;
  scriviCampi(scheda, "giocatore", valori);
  disegnaVoci(scheda, valori.voci);
  mostraProvenienza(scheda);
  return scheda;
}

// Disegna le due squadre, vuote oppure con i dati passati
function disegnaSquadre(squadre = []) {
  pagina("squadre").replaceChildren(...LETTERE.map((lettera, i) => {
    const dati = squadre[i] || {};
    const riquadro = pagina("modello-squadra").content.cloneNode(true).firstElementChild;
    riquadro.classList.add("squadra-" + lettera.toLowerCase());
    riquadro.querySelector("h2").textContent = "Squadra " + lettera;
    scriviCampi(riquadro, "squadra", dati.campi || {});
    const giocatori = dati.giocatori && dati.giocatori.length ? dati.giocatori : [{}];
    riquadro.querySelector(".giocatori").append(...giocatori.map(creaGiocatore));
    return riquadro;
  }));
}

// Fotografia del modulo, così come è scritto
function leggiBozza() {
  return {
    lega: leggiCampi(pagina("lega"), "lega"),
    squadre: [...document.querySelectorAll(".squadra")].map(riquadro => ({
      campi: leggiCampi(riquadro, "squadra"),
      giocatori: [...riquadro.querySelectorAll(".giocatore")].map(s => ({
        ...leggiCampi(s, "giocatore"),
        voci: leggiVoci(s)
      }))
    }))
  };
}

function scriviBozza(bozza) {
  scriviCampi(pagina("lega"), "lega", { ...COEFFICIENTI.lega, ...bozza.lega });
  disegnaSquadre(bozza.squadre);
  aggiornaRiassuntoLega();
}

function aggiornaRiassuntoLega() {
  const lega = leggiCampi(pagina("lega"), "lega");
  pagina("riassunto-lega").textContent = `${lega.crediti || "?"} crediti, recupero ${lega.recupero || "?"}%`;
}


/* ==================================================================
   5. CONTROLLO DEGLI ERRORI
   ================================================================== */
function mostraErrore(campo, testo) {
  campo.setAttribute("aria-invalid", "true");
  campo.closest(".campo").append(crea("span", "errore", testo));
}

function togliErrori() {
  document.querySelectorAll(".errore").forEach(e => e.remove());
  document.querySelectorAll("[aria-invalid]").forEach(e => e.removeAttribute("aria-invalid"));
  pagina("messaggio").textContent = "";
}

// Legge una casella numerica e la controlla. Se c'è un errore lo mostra e restituisce null.
// regole: min, max, intero, seVuoto (valore da usare se la casella è vuota)
function controllaNumero(campo, regole) {
  try {
    const n = leggiNumero(campo.value);
    if (n === null) {
      if (regole.seVuoto !== undefined) return regole.seVuoto;
      throw new Error("Manca questo numero.");
    }
    if (regole.intero && !Number.isInteger(n)) throw new Error("Serve un numero intero, senza virgola.");
    if (n < regole.min || n > regole.max) {
      throw new Error(regole.max === Infinity
        ? `Deve essere almeno ${compatto(regole.min)}.`
        : `Deve essere tra ${compatto(regole.min)} e ${compatto(regole.max)}.`);
    }
    return n;
  } catch (errore) {
    mostraErrore(campo, errore.message);
    return null;
  }
}

function controllaGiocatore(scheda) {
  const campo = nome => scheda.querySelector(`[data-giocatore="${nome}"]`);
  const g = {
    id: campo("id").value,
    nome: campo("nome").value.trim(),
    ruolo: campo("ruolo").value,
    data: campo("data").value
  };
  if (!g.nome) mostraErrore(campo("nome"), "Scrivi il nome del giocatore.");
  if (!g.ruolo) mostraErrore(campo("ruolo"), "Scegli il ruolo.");

  g.fvm = controllaNumero(campo("fvm"), { min: 0, max: COEFFICIENTI.baseFvm });
  g.presenze = controllaNumero(campo("presenze"), { min: 0, max: 38, intero: true });
  // Con zero presenze la fantamedia non esiste ancora: la casella può restare vuota
  g.fantamedia = controllaNumero(campo("fantamedia"), { min: -5, max: 20, seVuoto: g.presenze === 0 ? 0 : undefined });

  g.mancaPE = campo("pE").value.trim() === "";
  g.mancaPI = campo("pI").value.trim() === "";
  g.pE = controllaNumero(campo("pE"), { min: 0, max: 100, seVuoto: 0 });
  g.pI = controllaNumero(campo("pI"), { min: 0, max: 100, seVuoto: 0 });
  if (g.pE + g.pI > 100) {
    mostraErrore(campo("pI"), `pE + pI fa ${compatto(g.pE + g.pI)}: insieme non possono superare 100.`);
  }

  if (campo("data").validity.badInput) mostraErrore(campo("data"), "La data non è completa.");
  else if (g.data > dataDiOggi()) mostraErrore(campo("data"), "La data è nel futuro.");
  return g;
}

function dataDiOggi() {
  const oggi = new Date();
  const dueCifre = n => String(n).padStart(2, "0");
  return `${oggi.getFullYear()}-${dueCifre(oggi.getMonth() + 1)}-${dueCifre(oggi.getDate())}`;
}

// Controlla tutto il modulo. Restituisce i dati pronti per il calcolo, o null se ci sono errori.
function controllaModulo() {
  togliErrori();
  const campoLega = nome => document.querySelector(`[data-lega="${nome}"]`);
  const riferimento = ruolo => controllaNumero(campoLega("rif" + ruolo), { min: 1, max: 15 });

  const lega = {
    crediti: controllaNumero(campoLega("crediti"), { min: 1, max: 100000, intero: true }),
    recupero: controllaNumero(campoLega("recupero"), { min: 0, max: 100 }),
    riferimenti: { P: riferimento("P"), D: riferimento("D"), C: riferimento("C"), A: riferimento("A") }
  };

  const squadre = [...document.querySelectorAll(".squadra")].map((riquadro, i) => {
    const campi = leggiCampi(riquadro, "squadra");
    return {
      nickname: campi.nickname.trim() || "Squadra " + LETTERE[i],
      crediti: controllaNumero(riquadro.querySelector('[data-squadra="crediti"]'), { min: 0, max: Infinity, seVuoto: 0 }),
      bisogni: { P: campi.bisognoP, D: campi.bisognoD, C: campi.bisognoC, A: campi.bisognoA },
      giocatori: [...riquadro.querySelectorAll(".giocatore")].map(controllaGiocatore)
    };
  });

  // Lo stesso giocatore non può comparire due volte nello scambio
  const visti = new Set();
  squadre.flatMap(s => s.giocatori).forEach((g, i) => {
    const chiave = g.id || semplifica(g.nome) + g.ruolo;
    if (g.nome && visti.has(chiave)) {
      mostraErrore(document.querySelectorAll('[data-giocatore="nome"]')[i], "Questo giocatore è già nello scambio.");
    }
    visti.add(chiave);
  });

  const sbagliati = document.querySelectorAll("[aria-invalid]");
  if (sbagliati.length === 0) return { lega, squadre };

  pagina("messaggio").textContent = sbagliati.length === 1
    ? "C'è una casella da correggere: è segnata in giallo."
    : `Ci sono ${sbagliati.length} caselle da correggere: sono segnate in giallo.`;
  const chiuso = sbagliati[0].closest("details");
  if (chiuso) chiuso.open = true;
  sbagliati[0].focus();
  return null;
}


/* ==================================================================
   6. RISULTATO SULLA PAGINA
   ================================================================== */
const NOMI_VOCI = {
  fvmp: "Valore di mercato (FVMp)",
  fantamedia: "Fantamedia",
  rischio: "Rischio cessione",
  bisogno: "Bisogno nel ruolo",
  crediti: "Crediti a conguaglio"
};

// Riga con un nome a sinistra e un numero a destra
function riga(nome, valore, classe) {
  const r = crea("div", "riga " + (classe || ""));
  r.append(crea("span", "", nome), crea("strong", "", valore));
  return r;
}

const segno = n => Math.abs(n) < 0.05 ? "" : (n > 0 ? "su" : "giu");

// Frase che dice qual è il motivo più importante.
// Guarda solo le voci che spingono dalla stessa parte del risultato.
function motivoPrincipale(squadra) {
  if (Math.abs(squadra.convenienza) < 0.05) return "I pro e i contro si compensano.";
  const aFavore = squadra.convenienza > 0;
  const [nome] = Object.entries(squadra.voci)
    .filter(([, valore]) => (valore > 0) === aFavore)
    .sort((x, y) => Math.abs(y[1]) - Math.abs(x[1]))[0];
  const frasi = {
    fvmp: ["riceve giocatori che sul mercato valgono di più", "riceve giocatori che sul mercato valgono di meno"],
    fantamedia: ["la fantamedia è a suo favore", "la fantamedia è a suo sfavore"],
    rischio: ["prende meno rischio di cessione di quanto ne lascia", "prende più rischio di cessione di quanto ne lascia"],
    bisogno: ["riceve nei ruoli che le servono di più", "riceve nei ruoli che le servono di meno"],
    crediti: ["riceve crediti", "paga crediti"]
  };
  return `Il motivo che pesa di più: ${frasi[nome][aFavore ? 0 : 1]}.`;
}

function disegnaSquadraRisultato(squadra, risultato, lettera) {
  const r = crea("section", "tabellone squadra-" + lettera.toLowerCase());
  const testa = crea("div", "testa");
  testa.append(
    crea("h3", "", "Per " + squadra.nickname),
    crea("p", "giudizio", giudizio(risultato.percentuale)),
    crea("p", "convenienza", `${conSegno(risultato.convenienza)} crediti (${conSegno(risultato.percentuale)}%)`)
  );
  r.append(testa);

  const cambio = crea("div", "cambio");
  cambio.append(
    riga("Cede", numero(risultato.ceduto), "esce"),
    riga("Riceve", numero(risultato.ricevuto), "entra")
  );
  r.append(cambio);

  const perche = crea("div", "perche");
  perche.append(crea("h4", "", `Da dove viene questo ${conSegno(risultato.convenienza)}`));
  perche.append(crea("p", "", motivoPrincipale(risultato)));
  Object.entries(risultato.voci).forEach(([nome, valore]) => {
    // Bisogno e crediti compaiono solo se contano qualcosa
    if ((nome === "bisogno" || nome === "crediti") && Math.abs(valore) < 0.05) return;
    perche.append(riga(NOMI_VOCI[nome], conSegno(valore), segno(valore)));
  });
  r.append(perche);
  return r;
}

function disegnaConguaglio(dati, conguaglio) {
  const [a, b] = dati.squadre;
  const r = crea("section", "conguaglio");
  r.append(crea("h3", "", "Conguaglio per avvicinarsi alla parità"));

  const chi = conguaglio.netto > 0 ? a : b;
  const quanti = Math.abs(conguaglio.netto);
  const frase = quanti === 0
    ? "Nessun credito da aggiungere."
    : `${chi.nickname} aggiunge ${quanti} ${quanti === 1 ? "credito" : "crediti"}.`;
  r.append(crea("p", "frase", frase));

  const [dopoA, dopoB] = conguaglio.dopo;
  const giaInseriti = a.crediti > 0 || b.crediti > 0;
  const giaGiusto = conguaglio.netto === conguaglio.nettoAttuale;
  let testo = giaInseriti && giaGiusto ? "È già quello che hai inserito. "
    : giaInseriti ? "Questo prende il posto dei crediti che hai inserito. " : "";
  testo += `Con questo conguaglio: ${a.nickname} ${conSegno(dopoA.percentuale)}%, ${b.nickname} ${conSegno(dopoB.percentuale)}%.`;
  r.append(crea("p", "", testo));
  if (quanti > 0) r.append(crea("p", "nota", "Arrotondato a crediti interi. Controlla che la squadra li abbia davvero."));
  return r;
}

// Spiega come si arriva al valore di un giocatore
function disegnaGiocatore(g, lega) {
  const r = crea("section", "scheda-valore");
  const neiFile = cercaPerId(g.id);
  r.append(crea("h4", "", neiFile ? `${g.nome} (${neiFile.squadra})` : g.nome));

  const ruolo = RUOLI[g.ruolo];
  let fantamedia = `media corretta ${compatto(g.fantamediaCorretta)}, ${ruolo} ${compatto(g.riferimento)}`;
  if (g.presenze === 0) fantamedia = "nessuna presenza: non cambia il valore";

  let rischio = `lascia la Serie A ${compatto(g.pE)}%, cambia squadra ${compatto(g.pI)}%`;
  if (g.mancaPE && g.mancaPI) rischio = "rischio non inserito";
  else if (g.mancaPE) rischio += " (pE non inserita, usato 0)";
  else if (g.mancaPI) rischio += " (pI non inserita, usato 0)";

  // Voce, spiegazione breve, numero
  const passi = [
    ["Valore di mercato (FVMp)", `FVM ${compatto(g.fvm)} con ${compatto(lega.crediti)} crediti`, numero(g.fvmp), ""],
    ["Fantamedia", fantamedia, conSegno(g.effettoFantamedia), segno(g.effettoFantamedia)],
    ["Rischio cessione", rischio, conSegno(g.effettoRischio), segno(g.effettoRischio)]
  ];
  passi.forEach(([nome, spiegazione, valore, classe]) => {
    const passo = riga(nome, valore, classe);
    passo.firstChild.append(crea("small", "", spiegazione));
    r.append(passo);
  });
  r.append(riga("Valore finale", numero(g.finale), "totale"));

  const griglia = neiFile && !neiFile.ceduto && g.ruolo === "P" ? fraseGriglia(neiFile.squadra) : "";
  if (griglia) r.append(crea("p", "nota", griglia));

  if (neiFile && neiFile.ceduto) {
    r.append(crea("p", "nota", "Nel file delle quotazioni è tra i ceduti: non è più in Serie A."));
  } else if (!g.mancaPE || !g.mancaPI) {
    r.append(crea("p", "nota", g.data
      ? `Percentuali aggiornate il ${g.data.split("-").reverse().join("/")}.`
      : "Data di aggiornamento delle percentuali non inserita."));
  }
  return r;
}

// Se il rischio è stato inserito solo per alcuni, il confronto non è alla pari
function avvisoRischio(giocatori) {
  const senza = giocatori.filter(g => g.mancaPE && g.mancaPI);
  if (senza.length === 0 || senza.length === giocatori.length) return "";
  return `Rischio non inserito per ${senza.map(g => g.nome).join(", ")}: il calcolo usa 0 e il valore può risultare un po' alto. `
    + "Se hai controllato e non ci sono voci, usa \"Nessuna voce su di lui\".";
}

function mostraRisultato(dati, esito) {
  const avviso = avvisoRischio(esito.giocatori.flat());
  const tabelloni = crea("div", "affiancati");
  tabelloni.append(...dati.squadre.map((s, i) => disegnaSquadraRisultato(s, esito.risultati[i], LETTERE[i])));

  const valori = crea("div", "affiancati");
  valori.append(...esito.giocatori.flat().map(g => disegnaGiocatore(g, dati.lega)));

  pagina("risultato").replaceChildren(
    crea("h2", "", "Risultato"),
    ...(avviso ? [crea("p", "avviso", avviso)] : []),
    tabelloni,
    disegnaConguaglio(dati, esito.conguaglio),
    crea("h2", "", "Quanto vale ogni giocatore"),
    valori,
    crea("p", "nota", "I numeri sono arrotondati a un decimale: sommandoli a mano può esserci una piccola differenza.")
  );
  pagina("risultato").hidden = false;
}

function nascondiRisultato() {
  pagina("risultato").hidden = true;
}


/* ==================================================================
   7. SALVATAGGIO NEL BROWSER
   Quello che scrivi resta anche se chiudi la pagina. Se il browser
   non lo permette, l'app funziona lo stesso ma non ricorda.
   ================================================================== */
function salvaBozza() {
  try { localStorage.setItem(CHIAVE_BOZZA, JSON.stringify(leggiBozza())); } catch (e) { /* non disponibile */ }
}

function caricaBozza() {
  try { return JSON.parse(localStorage.getItem(CHIAVE_BOZZA)) || {}; } catch (e) { return {}; }
}


/* ==================================================================
   8. LETTURA DEI FILE EXCEL
   Un file .xlsx è uno ZIP che contiene pagine di testo (XML).
   Lo apriamo con gli strumenti del browser, senza librerie.
   ================================================================== */

// Apre lo ZIP e restituisce una funzione che legge un file al suo interno
function apriZip(buffer) {
  const vista = new DataView(buffer);
  const testo = (inizio, lunghezza) => new TextDecoder().decode(new Uint8Array(buffer, inizio, lunghezza));

  // L'indice dello ZIP è in fondo al file: lo cerchiamo partendo dalla fine
  let fine = buffer.byteLength - 22;
  while (fine >= 0 && vista.getUint32(fine, true) !== 0x06054b50) fine--;
  if (fine < 0) throw new Error("non è un file Excel .xlsx");

  const voci = {};
  let p = vista.getUint32(fine + 16, true);
  for (let i = vista.getUint16(fine + 10, true); i > 0; i--) {
    const lunghezzaNome = vista.getUint16(p + 28, true);
    voci[testo(p + 46, lunghezzaNome)] = {
      compresso: vista.getUint16(p + 10, true) !== 0,
      dimensione: vista.getUint32(p + 20, true),
      posizione: vista.getUint32(p + 42, true)
    };
    p += 46 + lunghezzaNome + vista.getUint16(p + 30, true) + vista.getUint16(p + 32, true);
  }

  return async nome => {
    const voce = voci[nome];
    if (!voce) return "";
    const inizio = voce.posizione + 30
      + vista.getUint16(voce.posizione + 26, true) + vista.getUint16(voce.posizione + 28, true);
    if (!voce.compresso) return testo(inizio, voce.dimensione);
    const dati = new Blob([new Uint8Array(buffer, inizio, voce.dimensione)]);
    return new Response(dati.stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
  };
}

// "C12" -> 2 (la colonna A è la numero 0)
function numeroColonna(riferimento) {
  return [...riferimento.replace(/\d/g, "")].reduce((n, lettera) => n * 26 + lettera.charCodeAt(0) - 64, 0) - 1;
}

// Legge un .xlsx e restituisce i fogli: [{ nome, righe: [[cella, cella...], ...] }]
async function leggiExcel(file) {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("questo browser è troppo vecchio per leggere i file Excel: aggiornalo");
  }
  const leggi = apriZip(await file.arrayBuffer());
  const xml = async nome => new DOMParser().parseFromString(await leggi(nome) || "<vuoto/>", "text/xml");
  const tutti = (nodo, tag) => [...nodo.getElementsByTagNameNS("*", tag)];
  const unisciTesti = nodo => tutti(nodo, "t").map(t => t.textContent).join("");

  // I testi ripetuti stanno in un elenco a parte: le celle ne citano il numero
  const testi = tutti(await xml("xl/sharedStrings.xml"), "si").map(unisciTesti);
  const percorsi = {};
  tutti(await xml("xl/_rels/workbook.xml.rels"), "Relationship").forEach(r => {
    const destinazione = r.getAttribute("Target");
    percorsi[r.getAttribute("Id")] = destinazione.startsWith("/") ? destinazione.slice(1) : "xl/" + destinazione;
  });

  const fogli = [];
  for (const foglio of tutti(await xml("xl/workbook.xml"), "sheet")) {
    const id = [...foglio.attributes].find(a => a.localName === "id").value;
    const righe = tutti(await xml(percorsi[id]), "row").map(riga => {
      const celle = [];
      tutti(riga, "c").forEach(cella => {
        const tipo = cella.getAttribute("t");
        const v = tutti(cella, "v")[0];
        let valore = v ? v.textContent : "";
        if (tipo === "s") valore = testi[Number(valore)];
        else if (tipo === "inlineStr") valore = unisciTesti(cella);
        else if (tipo !== "str" && valore !== "") valore = Number(valore);
        celle[numeroColonna(cella.getAttribute("r"))] = valore;
      });
      return Array.from(celle, c => c === undefined ? "" : c);
    });
    fogli.push({ nome: foglio.getAttribute("name"), righe });
  }
  if (fogli.length === 0) throw new Error("non è un file Excel .xlsx");
  return fogli;
}

// Prende le colonne che servono cercandole per nome, così l'ordine può cambiare.
// Il foglio "Tutti" ripete gli altri: ogni giocatore, con il suo Id, resta uno solo.
function leggiTabella(fogli, colonne, trasforma) {
  const elenco = {};
  fogli.forEach(foglio => {
    const inizio = foglio.righe.findIndex(r => colonne.every(c => r.includes(c)));
    if (inizio < 0) return;
    const posizioni = colonne.map(c => foglio.righe[inizio].indexOf(c));
    foglio.righe.slice(inizio + 1).forEach(riga => {
      const valori = posizioni.map(p => riga[p]);
      if (valori[0]) elenco[valori[0]] = trasforma(valori, foglio.nome);
    });
  });
  return Object.keys(elenco).length ? elenco : null;
}

// Capisce quale dei tre file è e ne estrae i dati utili
function riconosciFile(fogli) {
  const quotazioni = leggiTabella(fogli, ["Id", "R", "Nome", "Squadra", "FVM"],
    ([, ruolo, nome, squadra, fvm], foglio) => ({ ruolo, nome, squadra, fvm, ceduto: foglio === "Ceduti" }));
  if (quotazioni) return { tipo: "quotazioni", dati: quotazioni };

  const statistiche = leggiTabella(fogli, ["Id", "R", "Pv", "Fm"],
    ([, ruolo, presenze, fantamedia]) => ({ ruolo, presenze, fantamedia }));
  if (statistiche) return { tipo: "statistiche", dati: statistiche };

  // Griglia portieri: una tabella squadra per squadra, con le sigle (Ata, Bol...)
  const righe = fogli[0].righe;
  if (/griglia portieri/i.test(righe[0] && righe[0][0])) {
    const sigle = righe[1];
    const griglia = {};
    righe.slice(2).filter(r => sigle.includes(r[0]) && r[0]).forEach(r => {
      griglia[r[0]] = {};
      sigle.forEach((sigla, i) => { if (sigla && typeof r[i] === "number") griglia[r[0]][sigla] = r[i]; });
    });
    if (Object.keys(griglia).length) return { tipo: "griglia", dati: griglia };
  }
  throw new Error("non è uno dei tre file previsti (Quotazioni, Statistiche, Griglia portieri)");
}


/* ==================================================================
   9. USO DEI DATI DEI FILE
   ================================================================== */
const NOMI_FILE = { quotazioni: "Quotazioni", statistiche: "Statistiche", griglia: "Griglia portieri" };

// Per ogni file caricato: { dati, stagione, caricato }
let archivioFile = {};

// Toglie accenti, maiuscole e punti: "Martínez L." diventa "martinez l"
function semplifica(testo) {
  return testo.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

// Unisce quotazioni e statistiche dello stesso giocatore
function cercaPerId(id) {
  const quotazione = id && archivioFile.quotazioni && archivioFile.quotazioni.dati[id];
  if (!quotazione) return null;
  const statistica = archivioFile.statistiche && archivioFile.statistiche.dati[id];
  return { id, ...quotazione, ...statistica };
}

// I primi 6 giocatori che corrispondono al nome scritto, dal più costoso; i ceduti in fondo
function cercaPerNome(testo) {
  if (!archivioFile.quotazioni) return [];
  const parole = semplifica(testo).split(" ");
  return Object.keys(archivioFile.quotazioni.dati)
    .map(cercaPerId)
    .filter(g => {
      const nome = semplifica(g.nome).split(" ");
      return parole.every(p => nome.some(n => n.startsWith(p)));
    })
    .sort((x, y) => x.ceduto - y.ceduto || y.fvm - x.fvm)
    .slice(0, 6);
}

// Fantamedia media di ogni ruolo, dando più peso a chi ha giocato di più
function calcolaMedie() {
  const medie = {};
  Object.keys(RUOLI).forEach(ruolo => {
    const giocatori = Object.values(archivioFile.statistiche.dati)
      .filter(g => g.ruolo === ruolo && g.presenze >= COEFFICIENTI.presenzeMinimeMedia);
    const presenze = somma(giocatori, g => g.presenze);
    if (presenze > 0) medie[ruolo] = somma(giocatori, g => g.presenze * g.fantamedia) / presenze;
  });
  return medie;
}

// Per un portiere: con quali squadre è meno spesso in casa nella stessa giornata
function fraseGriglia(squadra) {
  if (!archivioFile.griglia) return "";
  const griglia = archivioFile.griglia.dati;
  const incroci = Object.entries(griglia[squadra.slice(0, 3)] || {}).sort((x, y) => x[1] - y[1]).slice(0, 3);
  if (incroci.length === 0) return "";
  const nomi = Object.values(archivioFile.quotazioni.dati).map(g => g.squadra);
  const intero = sigla => nomi.find(n => n.startsWith(sigla)) || sigla;
  return "Griglia portieri, le coppie migliori: "
    + incroci.map(([sigla, volte]) => `${intero(sigla)} (${volte})`).join(", ")
    + ". Il numero dice quante volte in tutta la stagione giocano in casa nella stessa giornata: meno è meglio.";
}

// Copia nella scheda i dati del giocatore scelto
function riempiScheda(scheda, g) {
  const valori = { id: g.id, nome: g.nome, ruolo: g.ruolo, fvm: g.fvm, presenze: "", fantamedia: "" };
  if (g.presenze !== undefined) {
    valori.presenze = g.presenze;
    // Nei file chi non ha mai giocato ha fantamedia 0: non è un voto, la lasciamo vuota
    if (g.presenze > 0) valori.fantamedia = g.fantamedia;
  }
  scriviCampi(scheda, "giocatore", valori);
}

function scegliGiocatore(scheda, g) {
  riempiScheda(scheda, g);
  // Le percentuali erano del giocatore di prima. Per un ceduto l'uscita è certa.
  scriviCampi(scheda, "giocatore", { pE: g.ceduto ? 100 : "", pI: g.ceduto ? 0 : "", data: "" });
  disegnaVoci(scheda);
  nascondiSuggerimenti(scheda);
  mostraProvenienza(scheda);
  togliErrori();
  nascondiRisultato();
  salvaBozza();
}

function mostraProvenienza(scheda) {
  aggiornaLinkTransfermarkt(scheda);
  const g = cercaPerId(scheda.querySelector('[data-giocatore="id"]').value);
  // Per un ceduto l'uscita è già certa: l'aiuto non serve
  scheda.querySelector(".aiuto").hidden = Boolean(g && g.ceduto);
  scheda.querySelector(".provenienza").textContent = !g ? ""
    : g.ceduto ? `${g.squadra}. È tra i ceduti: non è più in Serie A, quindi pE è 100.`
    : `${g.squadra}. Dati presi dai file, puoi correggerli.`;
}

function nascondiSuggerimenti(scheda) {
  scheda.querySelector(".suggerimenti").hidden = true;
}

function mostraSuggerimenti(scheda, testo) {
  const riquadro = scheda.querySelector(".suggerimenti");
  riquadro.hidden = !archivioFile.quotazioni || semplifica(testo).length < 2;
  if (riquadro.hidden) return;
  const trovati = cercaPerNome(testo);
  riquadro.replaceChildren(...trovati.map(g => {
    const bottone = crea("button", "", g.nome);
    bottone.type = "button";
    bottone.append(crea("small", "", `${g.squadra}, ${g.ruolo}, ${g.ceduto ? "ceduto" : "FVM " + g.fvm}`));
    bottone.addEventListener("click", () => scegliGiocatore(scheda, g));
    return bottone;
  }));
  if (trovati.length === 0) riquadro.append(crea("p", "nota", "Non è nei file. Puoi scrivere i dati a mano."));
}

// Aggiorna tutto quello che nella pagina dipende dai file
function aggiornaStatoFile() {
  const caricati = Object.keys(archivioFile);
  const quotazioni = archivioFile.quotazioni;
  pagina("riassunto-file").textContent = quotazioni
    ? `${Object.values(quotazioni.dati).filter(g => !g.ceduto).length} giocatori` : "da caricare";
  pagina("togli-file").hidden = caricati.length === 0;

  pagina("stato-file").replaceChildren(...Object.keys(NOMI_FILE).map(tipo => {
    const f = archivioFile[tipo];
    return crea("li", f ? "presente" : "", f
      ? `${NOMI_FILE[tipo]} ${f.stagione}, caricato il ${f.caricato.split("-").reverse().join("/")}`
      : `${NOMI_FILE[tipo]}: non caricato`);
  }));

  pagina("usa-medie").hidden = !archivioFile.statistiche;
  if (archivioFile.statistiche) {
    const medie = calcolaMedie();
    pagina("usa-medie").textContent = "Usa le medie dei file: "
      + Object.keys(medie).map(r => `${r}\u00a0${compatto(medie[r])}`).join("; ");
  }
  document.querySelectorAll(".giocatore").forEach(mostraProvenienza);
}

async function caricaFile(elenco) {
  const messaggi = [];
  for (const file of elenco) {
    try {
      const fogli = await leggiExcel(file);
      const { tipo, dati } = riconosciFile(fogli);
      const anni = String(fogli[0].righe[0][0]).match(/(\d{4})\D(\d{2})/);
      archivioFile[tipo] = { dati, stagione: anni ? `${anni[1]}/${anni[2]}` : "non indicata", caricato: dataDiOggi() };
    } catch (errore) {
      messaggi.push(`${file.name}: ${errore.message}.`);
    }
  }

  // I giocatori già scelti prendono i numeri nuovi
  document.querySelectorAll(".giocatore").forEach(scheda => {
    const g = cercaPerId(scheda.querySelector('[data-giocatore="id"]').value);
    if (g) riempiScheda(scheda, g);
  });

  const stagioni = new Set(Object.values(archivioFile).map(f => f.stagione));
  if (stagioni.size > 1) messaggi.push("Attenzione: i file sono di stagioni diverse.");
  if (!salvaFile()) messaggi.push("Il browser non permette di salvare: alla prossima apertura dovrai ricaricare i file.");
  nascondiRisultato();
  aggiornaStatoFile();
  salvaBozza();
  pagina("messaggio-file").textContent = messaggi.join(" ") || "Fatto. Ora scrivi il nome di un giocatore.";
}

function salvaFile() {
  try { localStorage.setItem(CHIAVE_FILE, JSON.stringify(archivioFile)); return true; } catch (e) { return false; }
}

function ricaricaFileSalvati() {
  try { archivioFile = JSON.parse(localStorage.getItem(CHIAVE_FILE)) || {}; } catch (e) { archivioFile = {}; }
}


/* ==================================================================
   10. AIUTO PER pE E pI
   Le voci si leggono a mano su Transfermarkt: l'app fa solo il conto.
   ================================================================== */

// Righe scritte nell'aiuto, così come sono
function leggiVoci(scheda) {
  return [...scheda.querySelectorAll(".voce")].map(riga => leggiCampi(riga, "voce"));
}

// Disegna le righe salvate, oppure una riga vuota
function disegnaVoci(scheda, voci) {
  const righe = voci && voci.length ? voci : [{}];
  scheda.querySelector(".voci").replaceChildren();
  righe.forEach(valori => aggiungiVoce(scheda, valori));
  scheda.querySelector(".esito-voci").textContent = "";
  scheda.querySelector(".avviso-mercato").textContent = mercatoChiuso()
    ? "Il mercato in Italia è chiuso: le voci verso la Serie A non contano più. All'estero alcuni mercati possono essere ancora aperti." : "";
}

function aggiungiVoce(scheda, valori = {}) {
  const riga = pagina("modello-voce").content.cloneNode(true).firstElementChild;
  scriviCampi(riga, "voce", valori);
  scheda.querySelector(".voci").append(riga);
  aggiornaPulsantiVoci(scheda);
  return riga;
}

function aggiornaPulsantiVoci(scheda) {
  const righe = scheda.querySelectorAll(".voce").length;
  scheda.querySelector(".aggiungi-voce").hidden = righe >= COEFFICIENTI.vociMassime;
  scheda.querySelectorAll(".togli-voce").forEach(b => b.hidden = righe === 1);
}

function mercatoChiuso() {
  const oggi = dataDiOggi();
  return oggi >= COEFFICIENTI.mercatoChiusoDal && oggi <= COEFFICIENTI.mercatoChiusoFinoAl;
}

// Rifà il conto e scrive pE, pI e la data di oggi nelle caselle
function aggiornaRischio(scheda) {
  const esito = scheda.querySelector(".esito-voci");
  try {
    const voci = leggiVoci(scheda)
      .map(v => ({ dove: v.dove, probabilita: leggiNumero(v.percentuale) }))
      .filter(v => v.probabilita !== null);
    if (voci.some(v => v.probabilita < 0 || v.probabilita > 100)) {
      throw new Error("La probabilità deve essere tra 0 e 100.");
    }
    if (voci.length === 0) {
      // Svuotiamo le caselle solo se le aveva riempite l'aiuto
      if (esito.textContent) scriviCampi(scheda, "giocatore", { pE: "", pI: "", data: "" });
      esito.textContent = "";
      return;
    }
    const { pE, pI } = calcolaRischio(voci, mercatoChiuso());
    scriviCampi(scheda, "giocatore", { pE, pI, data: dataDiOggi() });
    esito.textContent = `Ho scritto pE ${pE} e pI ${pI} nelle caselle qui sopra.`;
  } catch (errore) {
    esito.textContent = `${errore.message} Finché non è corretto, pE e pI non cambiano.`;
  }
}

// Ho controllato e non ci sono voci: vale il piccolo rischio di base.
// È diverso da "rischio non inserito", che vuol dire "non ho controllato".
function segnaNessunaVoce(scheda) {
  const { pE, pI } = mercatoChiuso() ? { pE: 0, pI: 0 } : COEFFICIENTI.rischioBase;
  disegnaVoci(scheda);
  scriviCampi(scheda, "giocatore", { pE, pI, data: dataDiOggi() });
  scheda.querySelector(".esito-voci").textContent = mercatoChiuso()
    ? "Mercato chiuso e nessuna voce: ho scritto pE 0 e pI 0."
    : `Nessuna voce: ho scritto il rischio di base, pE ${pE} e pI ${pI}.`;
}

// Il collegamento apre la ricerca del nome su Transfermarkt: l'app non legge la pagina
function aggiornaLinkTransfermarkt(scheda) {
  // I file scrivono "Martinez L.": per la ricerca basta il cognome
  const nome = scheda.querySelector('[data-giocatore="nome"]').value.replace(/\s+\S{1,3}\.(\S\.)*$/, "").trim();
  scheda.querySelector(".cerca").href = "https://www.transfermarkt.it/"
    + (nome ? "schnellsuche/ergebnis/schnellsuche?query=" + encodeURIComponent(nome) : "");
}


/* ==================================================================
   11. PULSANTI E AVVIO
   ================================================================== */
pagina("modulo").addEventListener("submit", evento => {
  evento.preventDefault();
  nascondiRisultato();
  const dati = controllaModulo();
  if (!dati) return;
  mostraRisultato(dati, calcolaScambio(dati));
  pagina("risultato").focus({ preventScroll: true });
  pagina("risultato").scrollIntoView();
});

pagina("scegli-file").addEventListener("change", async evento => {
  await caricaFile([...evento.target.files]);
  evento.target.value = ""; // così si può ricaricare lo stesso file
});

pagina("togli-file").addEventListener("click", () => {
  archivioFile = {};
  salvaFile();
  aggiornaStatoFile();
  pagina("messaggio-file").textContent = "File tolti. I dati già scritti nelle squadre restano.";
});

pagina("usa-medie").addEventListener("click", () => {
  const medie = calcolaMedie();
  Object.keys(medie).forEach(r => scriviCampi(pagina("lega"), "lega", { ["rif" + r]: medie[r] }));
  nascondiRisultato();
  salvaBozza();
});

// Ricerca del giocatore mentre si scrive il nome
const campoNome = evento => evento.target.matches('[data-giocatore="nome"]');
pagina("squadre").addEventListener("input", evento => {
  if (!campoNome(evento)) return;
  const scheda = evento.target.closest(".giocatore");
  // Se il nome cambia, non è più il giocatore scelto prima
  scheda.querySelector('[data-giocatore="id"]').value = "";
  mostraProvenienza(scheda);
  mostraSuggerimenti(scheda, evento.target.value);
});
pagina("squadre").addEventListener("keydown", evento => {
  if (!campoNome(evento)) return;
  const riquadro = evento.target.closest(".giocatore").querySelector(".suggerimenti");
  const primo = riquadro.querySelector("button");
  if (evento.key === "Escape") riquadro.hidden = true;
  if (evento.key === "Enter" && !riquadro.hidden && primo) { evento.preventDefault(); primo.click(); }
});
// Toccare un suggerimento non deve togliere il cursore dal nome, altrimenti l'elenco sparirebbe
pagina("squadre").addEventListener("pointerdown", evento => {
  if (evento.target.closest(".suggerimenti")) evento.preventDefault();
});
pagina("squadre").addEventListener("mousedown", evento => {
  if (evento.target.closest(".suggerimenti")) evento.preventDefault();
});
pagina("squadre").addEventListener("focusout", evento => {
  const scheda = evento.target.closest(".giocatore");
  if (!scheda) return;
  const prossimo = evento.relatedTarget;
  if (!prossimo || !scheda.querySelector(".suggerimenti").contains(prossimo)) nascondiSuggerimenti(scheda);
});

// Aiuto per pE e pI: ogni modifica alle voci rifà il conto
pagina("squadre").addEventListener("input", evento => {
  const campo = evento.target;
  const scheda = campo.closest(".giocatore");
  if (campo.matches('[data-giocatore="pE"], [data-giocatore="pI"]')) {
    // Percentuale corretta a mano: vale quella, il messaggio dell'aiuto non serve più
    scheda.querySelector(".esito-voci").textContent = "";
  }
  if (!campo.dataset.voce) return;
  const riga = campo.closest(".voce");
  if (campo.dataset.voce === "stato") {
    // "Scegli" (valore vuoto) svuota anche la percentuale
    scriviCampi(riga, "voce", { percentuale: campo.value ? COEFFICIENTI.statiVoce[campo.value] : "" });
  }
  if (campo.dataset.voce === "percentuale") scriviCampi(riga, "voce", { stato: "" });
  aggiornaRischio(scheda);
});
pagina("squadre").addEventListener("click", evento => {
  const scheda = evento.target.closest(".giocatore");
  if (evento.target.matches(".aggiungi-voce")) {
    aggiungiVoce(scheda).querySelector("select").focus();
  } else if (evento.target.matches(".nessuna-voce")) {
    segnaNessunaVoce(scheda);
    togliErrori();
    nascondiRisultato();
  } else if (evento.target.matches(".togli-voce")) {
    evento.target.closest(".voce").remove();
    aggiornaPulsantiVoci(scheda);
    aggiornaRischio(scheda);
    nascondiRisultato();
  } else return;
  salvaBozza();
});
// Invio dentro l'aiuto non deve far partire il calcolo dello scambio
pagina("squadre").addEventListener("keydown", evento => {
  if (evento.key === "Enter" && evento.target.matches("input[data-voce]")) evento.preventDefault();
});

// Appena cambia un dato il vecchio risultato non vale più: lo nascondiamo
pagina("modulo").addEventListener("input", () => {
  nascondiRisultato();
  aggiornaRiassuntoLega();
  salvaBozza();
});

pagina("carica-esempio").addEventListener("click", () => {
  togliErrori();
  nascondiRisultato();
  scriviBozza(ESEMPIO);
  salvaBozza();
});

pagina("svuota").addEventListener("click", () => {
  togliErrori();
  nascondiRisultato();
  disegnaSquadre();
  salvaBozza();
});

ricaricaFileSalvati();
scriviBozza(caricaBozza());
aggiornaStatoFile();
pagina("file").open = !archivioFile.quotazioni; // aperto solo finché mancano i dati
