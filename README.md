# Conviene lo scambio?

Web app che calcola quanto conviene uno scambio al fantacalcio tra due squadre della stessa lega. Per ogni squadra dice quanto guadagna o perde, in crediti e in percentuale, e perché.

È un progetto personale. Usa solo HTML, CSS e JavaScript: nessun server, nessun account, nessun programma da installare.

## A che punto siamo

1. **Scambio 1 contro 1: fatto.**
   In più: lettura dei file Excel di Fantacalcio.it, anticipata rispetto al piano.
2. Da 1 a 5 giocatori per parte, con avviso se il numero è diverso: da fare.
3. Archivio degli scambi, esporta e importa in JSON, importazione da CSV con scelta delle colonne: da fare.

## I file

| File | A che cosa serve |
| --- | --- |
| `index.html` | La struttura della pagina: titoli, caselle, pulsanti |
| `style.css` | L'aspetto: i colori sono tutti all'inizio |
| `app.js` | Il calcolo e il funzionamento: i coefficienti sono tutti all'inizio |
| `README.md` | Questa documentazione |

## I dati usati e da dove vengono

I dati si scrivono a mano oppure si caricano dai file Excel di Fantacalcio.it. L'app non legge nessun sito da sola.

| Dato | Che cos'è | Dove si trova |
| --- | --- | --- |
| FVM e ruolo | FantaValore di Mercato: il valore teorico all'asta di un giocatore in quel momento, su un budget di 1000 crediti | File Quotazioni di Fantacalcio.it |
| Fantamedia e presenze a voto | La media dei voti con bonus e malus, e quante partite con voto ha fatto | File Statistiche di Fantacalcio.it |
| pE | Probabilità che lasci la Serie A | Le voci di mercato su Transfermarkt, lette a mano; l'aiuto fa il conto |
| pI | Probabilità che cambi squadra restando in Serie A | Come pE |
| Crediti iniziali e recupero | Le regole della tua lega | Il regolamento della lega |
| Fantamedia di riferimento | La fantamedia "normale" di ogni ruolo: P 5,0; D 6,0; C 6,3; A 6,8 | Valori indicativi, da adattare alla tua lega |

L'FVM esiste in due versioni, Classic e Mantra: usa quella della tua lega. L'app conosce solo i ruoli Classic (P, D, C, A).

L'FVM cambia durante la stagione: per i due lati dello scambio prendi i valori dello stesso giorno.

## I file Excel

Si caricano dalla sezione "File Excel dei giocatori", uno alla volta o tutti insieme. L'app li riconosce dal contenuto, non dal nome.

| File | Che cosa prende l'app | A che cosa serve |
| --- | --- | --- |
| Quotazioni | Id, R, Nome, Squadra, FVM; foglio Ceduti | Cercare il giocatore e riempire ruolo e FVM |
| Statistiche | Id, R, Pv (presenze a voto), Fm (fantamedia) | Riempire presenze e fantamedia; calcolare le medie per ruolo |
| Griglia portieri | La tabella squadra per squadra | Mostrare le coppie di portieri migliori. È solo un'informazione: non cambia il valore |

I primi due file si uniscono con l'Id, il codice di ogni giocatore: così due giocatori con lo stesso cognome non si confondono.

- **Giocatori ceduti:** chi è nel foglio Ceduti non è più in Serie A, quindi l'app mette pE a 100.
- **Nessuna presenza:** nei file la fantamedia è 0, ma non è un voto. L'app lascia la casella vuota.
- **Medie per ruolo:** in "Dati della lega" un pulsante le calcola dal file delle statistiche. Usa i giocatori con almeno 5 presenze e dà più peso a chi ha giocato di più. Non parte da solo, perché cambia i risultati.
- **Aggiornare:** basta caricare i file nuovi. I giocatori già scelti prendono i numeri nuovi, anche se li avevi corretti a mano.
- **Griglia portieri:** conta le partite di tutta la stagione, anche quelle già giocate.

I file restano nel browser. Non caricarli nel repository: è pubblico, e i dati sono di Fantacalcio.it. Per leggerli serve un browser aggiornato (su iPhone, iOS 16.4 o successivo).

## L'aiuto per pE e pI

Si apre con "Aiutami con pE e pI", nella scheda del giocatore. Le voci di mercato si leggono a mano su Transfermarkt: l'app apre la ricerca del nome, ma non legge la pagina.

1. Per ogni squadra che vuole il giocatore si scrive dove si trova (in Serie A o fuori) e la probabilità.
2. Se non c'è una percentuale si sceglie a che punto è la trattativa: solo una voce 15%, trattativa 40%, accordo vicino 85%. Sono valori indicativi, scelti a buon senso.
3. L'app unisce le voci e scrive pE, pI e la data di oggi. Si possono sempre correggere a mano.

**Il conto, spiegato semplice.** Una squadra estera lo vuole al 40% e una di Serie A al 20%. La probabilità che salti tutto è 0,6 x 0,8 = 0,48, quindi parte al 52%. Ma può andare in una squadra sola: il 52% si divide in proporzione, 40 parti all'estero e 20 in Serie A. Risultato: pE 35 e pI 17.

### Se non c'è nessuna voce

Bisogna distinguere due casi:

- **Non ho controllato.** Le caselle restano vuote, il calcolo usa 0 e l'app scrive "rischio non inserito".
- **Ho controllato e non ci sono voci.** Si preme "Nessuna voce su di lui" e l'app scrive il rischio di base: pE 6 e pI 2. Non è zero, perché qualcuno parte anche senza che se ne parli prima.

Da dove vengono 6 e 2: nell'elenco di Sky Sport del mercato di gennaio 2026 si contano 124 cessioni, 98 fuori dalla Serie A e 26 verso un'altra squadra di Serie A. Con circa 544 giocatori in lista fanno il 18% e il 5%. Queste medie comprendono anche chi aveva voci e tante riserve, quindi per chi non ha voci ne usiamo un terzo. Il conteggio è approssimato (i 544 sono quelli di questa stagione) e il "terzo" è una scelta a buon senso, non una misura. Per un titolare fisso il rischio vero è probabilmente più basso, per una riserva più alto.

L'effetto è piccolo: con il recupero al 50%, un giocatore da 100 crediti nella media scende a 96,6.

### Altri casi

- **Trasferimento sicuro:** una voce al 100% cancella le altre.
- **Mercato chiuso:** le voci verso la Serie A non contano più, quelle verso l'estero sì. Il mercato invernale 2026/27 chiude il 1 febbraio 2027 alle 20: le date sono nel blocco `COEFFICIENTI` e vanno aggiornate ogni stagione.
- **Il limite:** molte voci non si avverano, e le percentuali di Transfermarkt sono in buona parte opinioni degli utenti. Il conto tratta le voci come indipendenti: è una semplificazione.

Non esiste, per quanto trovato a dicembre 2026, una fonte gratuita e aggiornata con pE e pI già pronti. Transfermarkt non va letto con programmi automatici.

## La formula, spiegata semplice

Immagina di mettere un prezzo a ogni giocatore, un passo alla volta.

**1. Quanto costa nella tua lega (FVMp).** L'FVM è pensato per chi ha 1000 crediti. Se voi ne avete 500, il prezzo si dimezza: FVM 200 diventa 100 crediti.

**2. Quanto sta giocando bene, senza farsi ingannare.** Uno che ha fatto 9 di fantamedia in due partite è un fenomeno o ha avuto fortuna? Per prudenza l'app fa finta che ogni giocatore abbia 5 partite in più, giocate alla media del suo ruolo. Con poche presenze quelle 5 partite pesano tanto, con molte presenze quasi niente.

**3. Il bonus o la penalità.** Per ogni punto di fantamedia sopra la media del ruolo il prezzo sale del 15%; per ogni punto sotto, scende del 15%. Non può mai salire o scendere più del 30%.

**4. Il valore base.** È il prezzo del passo 1 con il bonus o la penalità del passo 3.

**5. E se a gennaio se ne va?** Se un giocatore ha il 30% di probabilità di lasciare la Serie A, togliamo il 30% del valore. Però in quel caso la lega restituisce una parte dei crediti, quindi un po' ne rimettiamo. Se invece cambia squadra restando in Serie A, lo puoi ancora schierare: il rischio pesa solo un quinto.

**6. Quanto vale per te.** Se hai un gran bisogno di difensori, per te un difensore vale il 10% in più. Se ne hai già troppi, il 10% in meno. Poi si sommano i giocatori e i crediti che ricevi, e si fa lo stesso con quelli che cedi.

**7. Conviene?** Convenienza = quello che ricevi meno quello che cedi. Per la percentuale si divide per il più grande dei due.

| Percentuale | Giudizio |
| --- | --- |
| Fino a 5% | Equilibrato |
| Da 5% a 15% | Leggermente favorevole o sfavorevole |
| Oltre 15% | Molto favorevole o sfavorevole |

### Le stesse cose, in formule

```text
1. FVMp = FVM x crediti iniziali / 1000
2. Fantamedia corretta = (presenze x fantamedia + 5 x riferimento) / (presenze + 5)
3. Moltiplicatore = 1 + 0,15 x (fantamedia corretta - riferimento), tra 0,7 e 1,3
4. Valore base = FVMp x moltiplicatore
5. Valore finale = valore base x (1 - pE - 0,2 x pI) + pE x recupero x FVMp
6. Ricevuto = somma (valore finale x bisogno nel ruolo) + crediti ricevuti
   Ceduto   = somma (valore finale x bisogno nel ruolo) + crediti ceduti
7. Convenienza = ricevuto - ceduto
   Percentuale = convenienza / il maggiore tra ricevuto e ceduto
```

### Come si calcola il conguaglio

L'app cerca i crediti interi che danno alle due squadre la stessa convenienza. Se i bisogni sono uguali, quel punto è vicino allo zero per tutte e due. Se i bisogni sono diversi, lo scambio può far guadagnare entrambe (oppure far perdere entrambe): in quel caso il conguaglio divide il guadagno, o la perdita, in parti uguali.

### Esempio di controllo

500 crediti, recupero 50%, bisogni normali. Nell'app si carica con il pulsante "Carica l'esempio".

| Giocatore | Dati | FVMp | Moltiplicatore | Base | Finale |
| --- | --- | --- | --- | --- | --- |
| X (lo cede A) | Attaccante, FVM 200, fantamedia 7,4, 15 presenze, pE 30, pI 0 | 100 | 1,0675 | 106,75 | **89,7** |
| Y (lo cede B) | Centrocampista, FVM 180, fantamedia 7,0, 16 presenze, pE 0, pI 0 | 90 | 1,08 | 97,2 | **97,2** |

Risultato per A: **+7,5 crediti, +7,7%, leggermente favorevole**. Per B è lo stesso con il segno meno. Se cambi il codice, ricontrolla questi numeri.

## I limiti del calcolo

- È una stima. I coefficienti (15%, 5 partite, un quinto...) sono scelte ragionevoli, non misurate sui dati di stagioni passate.
- L'FVM segue già il rendimento, quindi la fantamedia conta in parte due volte. Nei file del 25/12/2026, tra gli attaccanti con almeno 5 presenze, la correlazione (di Spearman) tra FVM e fantamedia è 0,79, dove 1 vuol dire che vanno sempre insieme. L'effetto è più forte sui campioni. Per ridurlo si abbassa `pesoFantamedia`. Anche il rischio cessione potrebbe essere già in parte nell'FVM.
- Il riferimento dei portieri (5,0) è più alto della media vera nei file (4,71): i portieri risultano un po' svalutati. Il pulsante delle medie lo corregge.
- Le probabilità di cessione le decidi tu: se sono sbagliate, lo è anche il risultato.
- L'app non sa niente di infortuni, squalifiche, rigoristi, calendario e ballottaggi.
- Il recupero è calcolato sull'FVMp. Se la tua lega restituisce i crediti in un altro modo (per esempio metà del prezzo pagato all'asta), il risultato è solo approssimato.
- "Equilibrato" non vuol dire "da fare": dipende anche da come è messa la tua rosa.

## Modificare l'app

- **Formula:** cambia i numeri nel blocco `COEFFICIENTI` in cima ad `app.js`.
- **Colori:** cambia i valori nel blocco `:root` in cima a `style.css`. Nascono tutti dal viola `#3B369E`: più chiaro e più scuro per fondi e testi, girato di 75 gradi verso il verde sul cerchio dei colori per il petrolio della squadra B, girato di 180 gradi per il giallo. Se cambi un colore, controlla che i testi si leggano ancora bene.
- **Provare sul computer:** apri `index.html` con un doppio clic.

I valori della lega nel blocco `COEFFICIENTI` valgono alla prima apertura. Dopo, l'app ricorda quelli scritti nella pagina.

## Pubblicare su GitHub Pages

1. Entra su github.com con un account personale e crea un nuovo repository, per esempio `scambio-fantacalcio`. Sceglilo **Public**: con il piano gratuito serve per usare Pages.
2. Nel repository premi **Add file**, poi **Upload files**. Trascina `index.html`, `style.css`, `app.js` e `README.md` e premi **Commit changes**.
3. Vai in **Settings**, poi **Pages**. In **Source** scegli **Deploy from a branch**, come branch `main` e come cartella `/ (root)`. Premi **Save**.
4. Aspetta un paio di minuti e ricarica: in alto compare l'indirizzo, del tipo `https://nomeutente.github.io/scambio-fantacalcio/`.

Per aggiornare l'app carica di nuovo i file cambiati, come al punto 2. Se sul telefono vedi ancora la versione vecchia, ricarica la pagina.

Il repository e il sito sono pubblici: non metterci nomi veri o altri dati personali.

## Privacy

Quello che scrivi resta nel browser del tuo dispositivo e non viene inviato a nessuno. Usa nickname, non nomi veri. Su un altro telefono non troverai gli stessi dati.

## Diario delle versioni

| Versione | Data | Che cosa è cambiato |
| --- | --- | --- |
| 0.6 | 25/12/2026 | Pulsante "Nessuna voce su di lui" con il rischio di base; avviso se il rischio è inserito solo per alcuni giocatori. |
| 0.5 | 25/12/2026 | Squadra B color petrolio. Il calcolo non cambia. |
| 0.4 | 25/12/2026 | Aiuto per pE e pI: unisce le voci di mercato in due percentuali. |
| 0.3 | 25/12/2026 | Nuovo stile, con i colori ricavati da `#3B369E`. Il calcolo non cambia. |
| 0.2 | 25/12/2026 | Lettura dei file Excel (Quotazioni, Statistiche, Griglia portieri), ricerca del giocatore per nome, medie per ruolo calcolate dai file, ceduti riconosciuti, controllo sui giocatori ripetuti. |
| 0.1 | 25/12/2026 | Primo passo: scambio 1 contro 1, dati della lega, bisogni per ruolo, crediti a conguaglio, spiegazione del risultato, conguaglio consigliato, controllo degli errori. L'app ricorda quello che stai scrivendo. |
