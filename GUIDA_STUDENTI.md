# Guida passo passo

Questa guida porta dal PC vuoto alla prova nel visore, e poi al vostro progetto d'anno. Seguitela nell'ordine. I comandi sono per **Windows** (Prompt dei comandi o PowerShell); su macOS e Linux sono uguali, con `/` al posto di `\` e `python3` al posto di `python`.

Ogni passo finisce con una **verifica**: se la verifica non torna, non andate avanti e guardate *Problemi frequenti* in fondo.

---

## 1. Installare i programmi (una volta sola, circa 20 minuti)

| Programma | Dove si scarica | Nota |
|---|---|---|
| **Git** | git-scm.com → Download for Windows | opzioni predefinite |
| **Python 3.12** | python.org → Downloads | nella prima schermata spuntate **Add python.exe to PATH** |
| **Node.js LTS** | nodejs.org → LTS | opzioni predefinite |
| **Platform-tools (adb)** | developer.android.com/tools/releases/platform-tools → *Download SDK Platform-Tools for Windows* | estraete lo zip in `C:\platform-tools` e aggiungete questa cartella al **Path** (Impostazioni → Sistema → Informazioni → Impostazioni di sistema avanzate → Variabili d'ambiente → Path → Nuovo) |
| **Google Chrome** | google.com/chrome | facoltativo: estensione **Immersive Web Emulator** di Meta, per provare l'AR senza visore |

Poi, in un **nuovo** Prompt dei comandi:

```
pip install build123d pytest
```

**Verifica.** Ognuno di questi comandi deve stampare un numero di versione:

```
git --version
python --version
node --version
adb version
python -c "import build123d; print('build123d ok')"
```

---

## 2. Scaricare il progetto

Scegliete una cartella di lavoro (per esempio `Documenti`) e:

```
cd %USERPROFILE%\Documents
git clone https://github.com/Ferrari248F1AQ/esercitazione_XR.git
cd esercitazione_XR
```

Senza Git: sulla pagina GitHub, *Code → Download ZIP*, ed estraete lo zip.

**Verifica.** `dir` mostra le cartelle `converter`, `data`, `web` e i file `README.md`, `METODO.md`, `serve.py`.

D'ora in poi **la cartella principale** è `esercitazione_XR`: tutti i comandi partono da lì.

---

## 3. Completare i quattro moduli

Ogni modulo è un file con funzioni marcate **DA IMPLEMENTARE**. Il commento sopra ciascuna funzione è la specifica; i test dicono quando la funzione è giusta. Non cambiate nomi e firme delle funzioni.

| Modulo | File da completare | Teoria (slide) | Comando di test, dalla cartella principale |
|---|---|---|---|
| 1 Conversione | `converter\convert.py` | Il modello convertito · Gli assi delle coppie · La trasformazione M | `cd converter` poi `python -m pytest -q` poi `cd ..` |
| 2 Editor | `web\src\editor\descriptor.js` | Il descrittore · Editor, passi 1–3 | `node --test web\tests\editor.test.js` |
| 3 Solutore e mano | `web\src\solver\solver.js` | La presa · La chiusura · Incognite ed equazioni · Il solutore fornito · I moti automatici | `node --test web\tests\solver.test.js` |
| 4 Sessione | `web\src\session\session.js` | Il punto morto · La misura · La nota | `node --test web\tests\session.test.js` |

I moduli sono **indipendenti**: i file di `data\morsetto\` fanno da riferimento, quindi potete dividerveli nel gruppo.

### Come lavorare su un modulo, anche con l'IA

1. Leggete in `METODO.md` la scheda del modulo: ragionamento, strumenti forniti, ordine di lavoro, esempio da controllare a mano, errori tipici.
2. Lanciate il test del modulo: all'inizio fallisce, ed è normale.
3. Prendete **una funzione alla volta**, nell'ordine della scheda. Se usate un assistente IA (ChatGPT, Claude, Copilot…), dategli:
   - il commento di specifica della funzione e la sua firma;
   - la parte di `METODO.md` che la riguarda;
   - il test che la controlla e, se fallisce, il messaggio d'errore completo.
4. Prima di incollare il codice, **controllatelo a mano** con l'esempio della scheda (per esempio: 40 mm fra i fulcri, 3·3 − 2·4 = 1 grado di libertà).
5. Rilanciate il test. Passate alla funzione successiva solo quando il test di quella funzione passa.
6. Annotate in `REGISTRO_IA.md` (create il file nella cartella principale) ogni richiesta importante:

```
## Modulo 3 · jointResiduals
Richiesta: …
Risposta utile: …
Errore trovato: …
Come l'abbiamo corretto: …
```

**Verifica.** I quattro comandi di test finiscono senza `fail`.

### Solo per il modulo 1: convertire davvero

Quando i test passano, convertite lo STEP del morsetto in una cartella vostra e confrontate con il riferimento:

```
python converter\convert.py data\morsetto\Morsetto_ginocchiera.step data\morsetto_nostro --up Y
```

(`--up Y` perché questo STEP è stato modellato con Y verticale; i file di CATIA vogliono `--up Z`.)

**Verifica.** In `data\morsetto_nostro\` ci sono `model.glb` e `axes.json`. Copiateci anche `data\morsetto\descriptor.json`, poi al passo 4 aprite `http://localhost:8000/web/?dati=../data/morsetto_nostro/`: il morsetto deve comparire in piedi e alla stessa scala.

---

## 4. Avviare l'app sul PC

Dalla cartella principale:

```
python serve.py
```

Lasciate aperta questa finestra (il server resta acceso finché non la chiudete). Poi aprite in Chrome:

```
http://localhost:8000/web/
```

**Verifica.** In alto a destra compare «Moduli 1 ✓ 2 ✓ 3 ✓ 4 ✓» (un ✗ indica il modulo che non funziona ancora). Poi:
- **Editor del descrittore:** *Carica il descrittore di riferimento*, poi *Verifica*: nessun errore, 1 grado di libertà;
- **Sessione** (menu in alto): *Presa* e trascinate l'impugnatura; *Misura* fra i fulcri D e A: 40,00 mm.

---

## 5. Preparare il visore (una volta sola per visore)

Se il docente l'ha già fatto, saltate al passo 6.

1. **Modalità sviluppatore.** Serve un account sviluppatore Meta (developers.meta.com, creare una *organization*). Poi, nell'app **Meta Horizon** sul telefono associato al visore: *Menu → Dispositivi → il visore → Impostazioni del visore → Modalità sviluppatore → attiva*. Riavviate il visore.
2. **Il tavolo.** Nel visore: *Impostazioni → Ambiente fisico → Configurazione dello spazio (Space Setup)*: scansionate la stanza e segnate il **tavolo** come mobile. Così l'app lo riconosce subito.
3. **Primo collegamento.** Collegate il visore al PC con il cavo USB-C. Nel visore compare *Consentire il debug USB?*: spuntate *Consenti sempre da questo computer* e confermate.

**Verifica.** Sul PC:

```
adb devices
```

deve mostrare una riga con il numero del visore e la parola `device` (non `unauthorized`).

---

## 6. Ogni volta che provate nel visore

1. **Finestra 1**, dalla cartella principale: `python serve.py` (se non è già acceso).
2. **Finestra 2**, con il visore collegato via USB:

```
adb reverse tcp:8000 tcp:8000
```

   Va ripetuto **ogni volta** che ricollegate il cavo o riavviate il visore.
3. Nel visore aprite il **Browser** e scrivete (al posto di G3 il nome del vostro gruppo):

```
http://localhost:8000/web/?gruppo=G3
```

   Usate proprio `localhost`, non l'indirizzo IP del PC: la realtà mista parte solo da `localhost` o da un sito HTTPS.
4. Premete **START AR** e seguite il pannello accanto al morsetto. La prova ha quattro passi:
   1. **posa:** puntate il tavolo; quando compare il cerchio verde, grilletto;
   2. **chiusura:** avvicinate il controller alla leva finché si illumina, tenete premuto il **tasto laterale**, aprite e richiudete; alla chiusura il controller vibra;
   3. **misura:** grilletto sul cerchio 1, sotto il tampone, poi sul cerchio 2, sul banco;
   4. **nota:** grilletto sulla parte che lampeggia, poi scegliete una frase sul pannello.

   Sul polso sinistro trovate sempre la scheda dei comandi.

**Verifica.** Sul PC, nella cartella principale, compare `consegna\prova_G3_<ora>.json`: è il file da consegnare.

---

## 7. Sul vostro progetto d'anno

Stessa app, stessi passi: cambiano lo STEP e il descrittore.

### 7.1 Preparare il modello in CATIA

- **Un assieme (Product)** con una parte per ogni pezzo e nomi univoci: l'editor assegna le parti ai membri per nome.
- **Coppie con facce cilindriche vere**: foro e perno coassiali, uno in ciascuno dei due membri. Gli assi si leggono dalle superfici cilindriche: una linea di costruzione non basta. Per una coppia prismatica serve un cilindro lungo la guida (per esempio un'asta).
- **Una configurazione nota** (per esempio chiuso): la posizione dell'assieme nello STEP è lo zero di tutte le coppie.
- **Che cosa si può descrivere:** coppie rotoidali e prismatiche, un solo membro fisso, al più una coppia azionata, un grado di libertà. Ingranaggi, camme, viti, cinghie e contatti no: scegliete il sottomeccanismo che si descrive così; il resto lo assegnate come parte di un membro.
- **Esportazione:** *File → Salva con nome → tipo stp*. In *Strumenti → Opzioni → Generale → Compatibilità → STEP* scegliete **AP214** (o AP242) e unità **mm**.

### 7.2 Convertire

Copiate lo STEP nella cartella principale, poi:

```
python converter\convert.py progetto.stp data\progetto --up Z
```

**Verifica.** In `data\progetto\` ci sono `model.glb` e `axes.json`; il terminale riporta il numero di occorrenze e di assi. Se gli assi sono pochissimi, i fori e i perni non sono cilindri veri.

### 7.3 Descrivere il meccanismo

1. Con `python serve.py` acceso, aprite `http://localhost:8000/web/?dati=../data/progetto/`.
2. **Membri:** scrivete un nome, *Aggiungi membro* (spuntate *fisso* per il telaio); clic su una parte nella vista 3D, scegliete il membro, *Assegna al membro*. Tutte le parti devono avere un membro. Una parte interna, coperta da altre, si seleziona da *Elenco delle parti*; in alternativa si nascondono le parti che la coprono con *Nascondi la parte selezionata* (*Mostra tutte* le ripristina).
3. **Coppie:** clic su una parte, scegliete un asse nella tabella; l'editor propone i due membri; scegliete tipo e limiti, *Aggiungi coppia*.
4. **Verifica:** devono passare V1, V2, V4 (1 grado di libertà) e V5.
5. *Esporta descriptor.json*: il file finisce nei **Download**; spostatelo in `data\progetto\`.

### 7.4 Comportamento e prova nel visore

Aprite `data\progetto\descriptor.json` con un editor di testo (per esempio Blocco note o VS Code) e completate, con i requisiti del **vostro** progetto:

- `interazione.afferrabili`: le parti che si prendono con la mano;
- `stati`: gli intervalli da segnalare (con il segnale, per esempio la vibrazione);
- `moti`: i moti automatici (`"legge": "cicloidale"`);
- `prova`: che cosa si verifica nel visore:

```json
"prova": { "stato": "nome di uno dei vostri stati",
           "misura": { "parte": "Pezzo:1", "quota_mm": 25, "descrizione": "il pezzo" },
           "nota": "Pezzo:1" }
```

Per scegliere le verifiche partite da un **requisito** del progetto, individuate la **grandezza** che lo controlla e lo **strumento** (stato con segnale, misura, nota). Esempi sul morsetto: «pezzi fino a 30 mm» → apertura tampone–banco → misura; «resta chiuso da solo» → leva oltre il punto morto → stato con vibrazione.

**Verifica.** Ricaricate la pagina, *Verifica* senza errori; poi il passo 6 con `http://localhost:8000/web/?dati=../data/progetto/&gruppo=G3`.

---

## 8. Che cosa consegnare

- i quattro file dei moduli completati;
- `REGISTRO_IA.md`;
- un diagramma per modulo (anche una foto di un disegno a mano);
- `consegna\prova_<gruppo>_<ora>.json` del morsetto;
- per il progetto d'anno: `data\progetto\` (`model.glb`, `axes.json`, `descriptor.json`), il file della prova e le annotazioni esportate.

---

## Problemi frequenti

| Problema | Soluzione |
|---|---|
| `python` non è riconosciuto | Reinstallate Python spuntando *Add python.exe to PATH*, oppure usate `py` al posto di `python`. Aprite sempre un **nuovo** terminale dopo un'installazione. |
| `pip install build123d` fallisce | Usate Python 3.12 (le versioni troppo nuove possono non avere i pacchetti pronti). |
| `adb` non è riconosciuto | La cartella `C:\platform-tools` non è nel Path: rifate l'ultima colonna del passo 1 e aprite un nuovo terminale. |
| `adb devices` non mostra nulla | Cavo solo di ricarica: usatene uno dati. Controllate che la modalità sviluppatore sia attiva. |
| `adb devices` dice `unauthorized` | Mettete il visore: c'è da confermare *Consenti debug USB*. |
| Nel visore la pagina non si apre | `serve.py` è acceso? Avete rifatto `adb reverse tcp:8000 tcp:8000` dopo aver ricollegato il cavo? |
| Il pulsante START AR non compare o è grigio | State usando l'indirizzo IP: usate `http://localhost:8000/web/`. |
| Dopo una modifica il visore usa il codice vecchio | Usate `serve.py`, non `python -m http.server`; ricaricate la pagina. |
| «Moduli … ✗» in alto | Il modulo con ✗ non passa ancora i test: tornate al passo 3. |
| Il tavolo non diventa verde | Segnatelo in *Space Setup* (passo 5). Altrimenti premete comunque il grilletto: il modello va sulla punta del controller. |
| Il modello è sotto il tavolo o fluttua | Riprendete lo stick premuto per riposarlo. Se succede sempre, controllate `--up` nella conversione. |
| Il file della prova non compare in `consegna\` | Il visore deve essere collegato con il cavo e `adb reverse` attivo: il file lo scrive `serve.py` sul PC. |

Le domande frequenti sull'uso nel visore sono anche nel `README.md`, sezione *Nel visore: domande frequenti*.
