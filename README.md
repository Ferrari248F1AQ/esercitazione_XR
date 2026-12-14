# PAC XR – laboratorio di realtà estesa

Progettazione assistita dal calcolatore · Laboratorio XR

Questa web app porta un assieme meccanico dal CAD al visore e permette di azionarlo con la mano. È fatta di quattro moduli in catena. Ogni gruppo lavora da solo e li completa tutti e quattro con l'aiuto dell'IA, partendo da questo scheletro funzionante e dai test.

**Da dove partire:** [GUIDA_STUDENTI.md](GUIDA_STUDENTI.md) porta passo passo dall'installazione alla prova nel visore e al vostro progetto d'anno.

```
CAD qualsiasi ──STEP──▶ 1 Conversione ──▶ model.glb  (mesh, una per componente; radice "CAD")
                                     └──▶ axes.json  (catalogo degli assi: cilindri della B-rep)
                         2 Editor     ──▶ descriptor.json (membri e coppie: solo nomi e id degli assi)
                         3 Solutore   ──▶ pose dei membri a ogni fotogramma (mano = vincolo cedevole)
                         4 Sessione   ──▶ misura, prestazioni, annotazioni.json per il ritorno al CAD
```

Geometria e cinematica viaggiano separate e si ricongiungono tramite i **nomi delle occorrenze** e gli **assi letti dalla B-rep**. Nel descrittore non ci sono coordinate scritte a mano.

## Cartelle

| Cartella | Contenuto | Chi la modifica |
|---|---|---|
| `converter/convert.py` | STEP → GLB + catalogo degli assi (Python) | **Modulo 1** |
| `web/src/editor/descriptor.js` | operazioni e verifiche sul descrittore | **Modulo 2** |
| `web/src/solver/solver.js` | solutore generale dei vincoli e presa della mano | **Modulo 3** |
| `web/src/session/session.js` | conversioni CAD ↔ scena, misura, annotazioni, fps | **Modulo 4** |
| `web/src/app/`, `web/src/lib/`, `converter/glb.py` | interfaccia, collegamento WebXR, algebra lineare, scrittura GLB | fornito |
| `data/morsetto/` | STEP del morsetto e file di riferimento (`model.glb`, `axes.json`, `descriptor.json`) | fornito |

In ogni file da completare le funzioni da implementare sono marcate **DA IMPLEMENTARE**: il commento sopra ciascuna funzione è la specifica. Non cambiate nomi e firme delle funzioni: gli altri moduli e i test le usano così.

**`METODO.md`** contiene, per ogni modulo, il ragionamento da seguire, gli strumenti forniti, l'ordine di lavoro, un esempio da controllare a mano e gli errori tipici.

I file di riferimento in `data/morsetto/` rendono i moduli **indipendenti**: ciascuno si può fare e provare senza aspettare gli altri, anche dividendoli tra i componenti del gruppo. Alla fine i file prodotti dal modulo 1 sostituiscono quelli di riferimento.

## Installazione (una volta sola)

- **Python 3.10 o successivo** (modulo 1): `pip install build123d pytest`
- **Node.js 18 o successivo** (moduli 2, 3, 4): nessun pacchetto da installare. three.js è già nella cartella `web/vendor`.

## Test

Si eseguono i test di ogni modulo, finché non passano tutti:

```bash
cd converter && python -m pytest -q            # modulo 1
cd web && node --test tests/editor.test.js     # modulo 2
cd web && node --test tests/solver.test.js     # modulo 3
cd web && node --test tests/session.test.js    # modulo 4
```

## Avviare la web app sul PC

Dalla cartella principale del progetto, quella che contiene `web/` e `data/`:

```bash
python serve.py            # come python -m http.server 8000, ma senza cache: il visore vede sempre il codice nuovo
```

Poi aprite `http://localhost:8000/web/` nel browser. Per provare la parte XR senza visore installate in Chrome l'estensione **Immersive Web Emulator** di Meta.

- **Editor del descrittore:**
  - clic su una parte, poi la assegnate a un membro; se la parte è coperta da altre, la selezionate da *Elenco delle parti* oppure nascondete quelle che la coprono (*Nascondi la parte selezionata*);
  - scegliete un asse dall'elenco: l'editor mostra le parti coassiali e propone i due membri;
  - create la coppia;
  - *Verifica* mostra errori, anelli e gradi di libertà;
  - il cursore aziona la coppia azionata.
- **Sessione:**
  - *Presa*: trascinate l'impugnatura;
  - *Misura*: due clic, distanza in mm;
  - *Annota*: clic su una parte;
  - *Esporta annotazioni* salva il file da riportare al CAD.

## Nel visore (Meta Quest 3)

WebXR richiede HTTPS oppure `localhost`. Ci sono due strade.

1. **Cavo USB:** collegate il visore con la modalità sviluppatore attiva ed eseguite `adb reverse tcp:8000 tcp:8000`. Poi aprite `http://localhost:8000/web/` nel browser del visore.
2. **Pubblicazione:** caricate la cartella su GitHub Pages (HTTPS) e aprite l'indirizzo pubblicato dal visore.

Prima di entrare scrivete il nome del gruppo nel campo **Gruppo** in alto (oppure aprite `…/web/?gruppo=G3`). In alto a destra, «Moduli 1 ✓ 2 ✓ 3 ✓ 4 ✓» dice quali moduli funzionano: con un ✗ la prova nel visore si ferma al passo che ne ha bisogno.

**START AR** apre la realtà mista con il passthrough. La prova è guidata in quattro passi (slide «La prova finale nel visore»); il pannello accanto al morsetto dice cosa fare:
1. puntate il tavolo: quando compare il cerchio verde, grilletto;
2. avvicinate il controller alla leva finché si illumina, tenete premuto il tasto laterale (o il grilletto), apritela e richiudetela: alla chiusura il controller vibra;
3. misura: grilletto sul cerchio 1 (sotto il tampone), poi sul cerchio 2 (sul banco);
4. nota: grilletto sulla parte che lampeggia, poi scegliete una frase sul pannello.

Ogni passo completato viene salvato **sul PC** in `consegna/prova_<gruppo>_<ora>.json` (tempi, misura, scarto, note): è il file da consegnare. Funziona con `serve.py` e il cavo USB. **A/X tenuto premuto** azzera la prova; ogni nuovo ingresso in AR riparte comunque dal passo 1. Lo **stick premuto** riporta il morsetto davanti a voi. Che cosa si chiude, che cosa si misura e dove va la nota si scelgono nella sezione `prova` del descrittore (vedi *Sul vostro progetto d'anno*); i parametri `?stato=…&misura=…&quota=…&nota=…` la sostituiscono.

## Nel visore: domande frequenti

Sul polso sinistro c'è sempre la scheda dei comandi: basta girarlo.

| Domanda | Risposta |
|---|---|
| Come ricomincio da capo? | Tenete premuto **A** o **X** finché la barra rossa sul pannello si riempie. Anche uscire e rientrare in AR riparte dal passo 1. |
| Non vedo più il morsetto. | Premete lo **stick** (la levetta) di un controller: il morsetto torna davanti a voi e si rifà solo la posa. |
| Il tavolo non diventa verde. | Avvicinatevi e puntate il piano del tavolo. Se non si colora, premete comunque il grilletto: il morsetto va sulla punta del controller. Il tavolo deve essere segnato in *Space Setup*. |
| La leva non si muove. | Avvicinate il controller alla leva finché si illumina, poi tenete premuto il tasto laterale. Se il pannello mostra un riquadro rosso, manca un modulo («Moduli» in alto nella pagina). |
| La misura non parte. | Il punto vale solo sul cerchio indicato: quando il cursore diventa verde, premete il grilletto. |
| Dove finiscono i risultati? | Sul PC collegato, in `consegna/prova_<gruppo>_<ora>.json`. |
| Come esco? | Tasto Meta (il logo) sul controller destro, poi *Esci*. |

## Sul vostro progetto d'anno

L'applicazione è la stessa del morsetto: cambiano lo STEP e il descrittore.

**Il modello in CATIA.**
- Un assieme (Product) con una parte per pezzo e nomi univoci: l'editor assegna le parti ai membri per nome dell'occorrenza.
- Coppie con facce cilindriche vere, foro e perno coassiali nei due membri: gli assi si leggono dalla B-rep, una linea di costruzione non basta. Per un prismatico serve un cilindro lungo la guida.
- L'assieme salvato in una configurazione nota (per esempio chiuso): la posizione dello STEP è lo zero di tutte le coppie.
- STEP AP214 o AP242, in mm.
- Si descrivono coppie rotoidali e prismatiche, un membro fisso, al più una coppia azionata, un grado di libertà. Ingranaggi, camme, viti, cinghie e contatti no: scegliete il sottomeccanismo descrivibile, il resto va come parte di un membro.

**Il flusso.**
```bash
python converter/convert.py progetto.stp data/progetto --up Z     # CATIA: Z in alto
python serve.py                                                   # poi http://localhost:8000/web/?dati=../data/progetto/
```
Nell'editor: membri, coppie, *Verifica* (V1, V2, V4, V5 superate), comportamento (afferrabili, stati, moti); salvate `descriptor.json` in `data/progetto/`. Il modello si appoggia da solo sul banco con il suo punto più basso.

**La prova guidata sul vostro modello.** Aggiungete al descrittore la sezione facoltativa `prova`, scelta dai requisiti del vostro progetto:
```json
"prova": { "stato": "serrato",
           "misura": { "parte": "Tampone:1", "quota_mm": 11, "descrizione": "il tampone" },
           "nota": "Tampone:1" }
```
- `stato`: lo stato del descrittore in cui il meccanismo deve rientrare al passo 2 (con il suo segnale).
- `misura`: la parte di cui si misura l'altezza sul banco e la quota del disegno con cui confrontarla (scarto ammesso ±5 %).
- `nota`: la parte su cui lasciare la nota.

Senza la sezione valgono i valori del morsetto.

## Formati di scambio tra i moduli

**axes.json** (dal modulo 1):
- `modello`, `versione`, `unita: "mm"`, `up`;
- `cad_to_scene`: matrice 4×4, riga per riga, dalle coordinate CAD in mm alla scena in m con Y in alto;
- `occorrenze`: nomi univoci `Componente:n`;
- `padri`: occorrenza → sottoassieme che la contiene;
- `assi`: elenco di `{ id: "Parte:n#k", parte, raggio, centro, direzione, lunghezza }`, in coordinate CAD.

**descriptor.json** (dal modulo 2):
- `membri`: elenco di `{ nome, fisso?, parti: [occorrenze] }`. Un sottoassieme porta con sé le sue parti.
- `coppie`: elenco di `{ nome, tipo: "rotoidale"|"prismatico", membri: [i, j], asse: id del catalogo, limiti?: [min, max], inverti?, azionato? }`.
- `interazione.afferrabili`: elenco di `{ parte, presa }`; se la sezione c'è, si afferrano solo queste parti.
- `stati`: elenco di `{ nome, coppia, intervallo: [min, max], segnale? }`, ad esempio «serrato» oltre il punto morto, con vibrazione.
- `moti`: elenco di `{ nome, coppia, a, durata_s, legge: "lineare"|"cicloidale" }`: moti automatici che partono dal valore corrente.
- `prova` (facoltativa): `{ stato, misura: { parte, quota_mm, descrizione }, nota }`, la prova guidata nel visore (vedi sopra).
- La coordinata della coppia è l'angolo in gradi (o lo spostamento in mm) del membro j rispetto al membro i attorno all'asse, ed è 0 nella posizione dello STEP. `inverti` cambia il verso positivo.

**annotazioni.json** (dal modulo 4):
- `modello`, `versione`, `unita: "mm"`, `riferimento: "CAD"`;
- `annotazioni`: elenco di `{ parte, punto_cad_mm, testo, autore, ora, versione }`.

## Uso dell'IA

Usate l'IA per scrivere e correggere il vostro modulo e tenete un **registro dei prompt** in `REGISTRO_IA.md`: richiesta, risposta utile, errori trovati e come li avete corretti. Il registro entra nella valutazione (voce "IA usata con giudizio").

## Valutazione (10 punti)

- **Funziona: 3.** Il modulo passa i test e lavora nella catena.
- **Progettato: 2.** Diagramma del modulo, casi gestiti, scelte motivate.
- **IA usata con giudizio: 2.** Registro dei prompt, errori trovati e corretti.
- **Colloquio: 3.** Cinque minuti durante le prove in visore.

La gara di revisione di progetto non entra nel voto.
