# PAC XR – laboratorio di realtà estesa

Progettazione assistita dal calcolatore · Laboratorio XR

Questa web app porta un assieme meccanico dal CAD al visore e permette di azionarlo con la mano. È fatta di quattro moduli in catena. Ogni gruppo lavora da solo e li completa tutti e quattro con l'aiuto dell'IA, partendo da questo scheletro funzionante e dai test.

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
python -m http.server 8000
```

Poi aprite `http://localhost:8000/web/` nel browser. Per provare la parte XR senza visore installate in Chrome l'estensione **Immersive Web Emulator** di Meta.

- **Editor del descrittore:**
  - clic su una parte, poi la assegnate a un membro;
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

*VR* apre la sessione immersiva; *AR* apre la realtà mista con il passthrough: il morsetto compare sul banco reale. Il grilletto del controller afferra, misura o annota, a seconda dello strumento scelto.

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
