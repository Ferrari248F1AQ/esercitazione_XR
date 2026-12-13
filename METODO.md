# Schede di metodo

Per ogni modulo:
1. il ragionamento che risolve il problema;
2. gli strumenti già forniti e l'ordine in cui lavorare;
3. un esempio da controllare a mano, gli errori tipici e come usare l'IA.

Le slide del laboratorio riportano le stesse schede con le figure.

---

## Modulo 1 · Conversione (`converter/convert.py`)

### Ragionamento

**Matrice della scena.** Le colonne di R sono le immagini degli assi del CAD nella scena.
- Con Z in alto: X → X, Y → −Z, Z → Y, quindi R = [[1,0,0],[0,0,1],[0,−1,0]].
- det R = +1, quindi il modello non viene specchiato.
- M = s·R con s = 0,001 (da mm a m). La matrice si applica una volta sola, alla radice.

**Stesso asse.** Due facce cilindriche (punto p, direzione d, raggio r) sono lo stesso asse se valgono tutte e tre le condizioni:
- `|d₁ × d₂| < ε`: direzioni parallele, anche con verso opposto;
- `|(p₂ − p₁) × d₁| < ε`: il secondo punto sta sulla retta del primo;
- `|r₁ − r₂| < ε`: stesso raggio.

Il tratto dell'asse va dalla minima alla massima proiezione `s = (q − p₁)·d₁` degli estremi delle facce.

### Strumenti forniti
- `read_assembly`: albero delle occorrenze.
- `tessellate`: mesh di un solido.
- `cylinders_of(solido)`: punto, direzione, raggio, v0 e v1 di ogni faccia cilindrica.
- `GLBWriter.add_mesh`.
- numpy: `np.cross`, `np.dot`, `np.linalg.norm`.

### Ordine di lavoro
`root_matrix` → `tolerance_for` → `build_meshes` → `extract_axes`.

Per eseguire un test alla volta: `python -m pytest -q -k root_matrix`.

### Verifica a mano
- `root_matrix("Z") · (10; 20; 300) mm = (0,010; 0,300; −0,020) m`.
- Due facce dello stesso foro con estremi a z = −12,5 e z = +12,5 danno un asse solo, lungo 25 mm, centrato in z = 0.

### Errori tipici
- det R = −1: il modello arriva specchiato.
- Scala dimenticata: modello mille volte più grande.
- d e −d considerati non paralleli: un foro diventa due assi.
- Una mesh per occorrenza: 21 mesh invece di 13.

### Con l'IA
Date all'IA la specifica e la firma di `cylinders_of`. Chiedete di spiegare perché `|(p₂ − p₁) × d|` è la distanza dalla retta. Controllate la risposta con l'esempio prima di eseguire i test.

---

## Modulo 2 · Editor del descrittore (`web/src/editor/descriptor.js`)

### Ragionamento
- Membri e coppie formano un grafo: i membri sono i nodi, le coppie gli archi.
- Una visita in ampiezza a partire da un membro trova i membri collegati; quelli non raggiunti sono un errore.
- Anelli indipendenti = E − V + K (coppie − membri + componenti connesse).
- Coassialità: è il test del modulo 1 **senza il raggio**. Perno Ø6 e boccola Ø10 stanno sullo stesso asse, ed è proprio così che si trovano le parti di una coppia.

### Strumenti forniti
- `memberOfPart`: tiene già conto dei sottoassiemi.
- `axesOfPart`, `newDescriptor`, `addMember`.
- `sub`, `cross`, `norm`, `normalize` da `src/lib/linalg.js`.
- `catalogo.padri`.

### Ordine di lavoro
`assignPart` → `coaxialAxes` → `membersOnAxis` → `addJoint` → `loopCount` → `validateBehaviour` → `validate`.

**Comportamento oltre le coppie (`validateBehaviour`).** Il descrittore ha altre tre sezioni: `interazione.afferrabili` (quali parti si afferrano e come), `stati` (nome, coppia, intervallo, segnale), `moti` (coppia, valore finale, durata, legge). Si controlla che ogni riferimento esista e che i valori siano coerenti: una parte afferrabile non può stare nel membro fisso; un moto non può portare la coppia fuori dai suoi limiti.

Per eseguire un test alla volta: `node --test --test-name-pattern "anelli" tests/editor.test.js`.

### Verifica a mano
- Morsetto: 4 − 4 + 1 = 1 anello.
- Senza la coppia B: 3 − 4 + 1 = 0 anelli; il meccanismo resta connesso.
- Senza B e C: la biella resta isolata; 2 − 4 + 2 = 0 anelli e la verifica segnala «non connesso».

### Errori tipici
- Cercare la parte solo negli elenchi dei membri: le piastrine stanno nel sottoassieme Biella.
- Confrontare direzioni non normalizzate.
- Lasciare più coppie azionate.
- Assegnare una parte senza toglierla dall'altro membro.

### Con l'IA
Chiedete all'IA di spiegare la visita in ampiezza su questo grafo prima di scrivere il codice. Poi verificate i tre casi con il pulsante *Verifica* dell'editor.

---

## Modulo 3 · Solutore e mano (`web/src/solver/solver.js`)

### Ragionamento

**Coppia rotoidale: 5 equazioni.**
- Il punto dell'asse coincide nei due membri: `(Rᵢ p₀ + tᵢ) − (Rⱼ p₀ + tⱼ) = 0` (3 equazioni).
- L'asse resta parallelo: `aᵢ·b₁ⱼ = 0` e `aᵢ·b₂ⱼ = 0` (2 equazioni).
- Le residue di direzione vanno moltiplicate per `L_REF`, così sono in mm come le altre.

**Coordinata della coppia.** `θ = atan2(a·(bᵢ × bⱼ), bᵢ·bⱼ)`. Va usato atan2: con arccos si perde il segno.

**Coppia prismatica.** Rotazione relativa nulla (3 equazioni) e spostamento solo lungo l'asse (2 equazioni).

**Incognite.** Per ogni membro mobile 6 numeri: 3 per la rotazione e 3 per la traslazione, rispetto alla posizione dello STEP. La rotazione si aggiorna con un vettore di rotazione incrementale `w` (`applyIncrement`: `R ← exp(w) R`), la traslazione sommando `v`.

**Funzione obiettivo.** Le equazioni sono più delle incognite e in parte dipendenti, quindi il sistema si risolve ai minimi quadrati: si minimizza la somma dei quadrati delle residue pesate. Pesi: `W_HARD = 1000` per coppie, limiti e azionamento; `√k` per la mano, che si comporta come una molla virtuale di energia `½ k d²`. Le residue di direzione e di angolo sono moltiplicate per `L_REF = 50 mm`, così tutte le residue sono in millimetri e una sola tolleranza ha senso.

**Ciclo del solutore (metodo di Levenberg-Marquardt), già fornito in `solve`:** serve sapere che cosa fa, perché usa le vostre funzioni.
1. limiti attivi, poi tutte le residue pesate r;
2. jacobiano J per differenze finite (`numericJacobian`: si perturba un'incognita alla volta);
3. passo `(JᵀJ + λ·diag(JᵀJ)) Δx = −Jᵀr`, limitato a 0,2 rad e 20 mm per membro;
4. se la somma dei quadrati diminuisce il passo si accetta e λ ÷ 3; altrimenti λ × 4 e si riprova (fino a 8 volte).

Arresto: somma dei quadrati sotto soglia, oppure nessun passo migliora (succede quando la mano chiede una posizione irraggiungibile: le coppie restano rispettate e la mano no), oppure 12 iterazioni.

Perché non il metodo di Newton: le 20 equazioni delle coppie hanno rango 17, quindi `JᵀJ` è singolare. Il termine `λ` la rende invertibile; con `λ` piccolo il passo coincide con quello di Gauss-Newton, rapido vicino alla soluzione; con `λ` grande il passo è breve e diretto come l'antigradiente `−Jᵀr`, stabile lontano dalla soluzione. Partire dalla soluzione del fotogramma precedente riduce le iterazioni (3 invece di 6) e mantiene il meccanismo nella stessa configurazione di montaggio: a leva data il quadrilatero ha due soluzioni.

**Gradi di libertà** = 6 × (membri liberi) − rango dello jacobiano delle sole equazioni delle coppie. Per il morsetto: 18 − 17 = 1. Il criterio di Kutzbach spaziale darebbe 6·3 − 5·4 = −2: con i quattro assi paralleli 3 equazioni sono linearmente dipendenti (vincoli ridondanti, meccanismo piano sovravincolato). Il risultato coincide con Grübler piano: 3·3 − 2·4 = 1.

### Strumenti forniti
- `placePoint`, `placeDir`, `applyIncrement`.
- `numericJacobian`, `solveLinear`, `rank`, `perpBasis`.
- `solve`: il ciclo iterativo, già scritto; chiama `residuals` e `activeLimits`.

### Ordine di lavoro
`jointCoordinate` → `jointResiduals` → `residuals` → `activeLimits` → `dof` → `motionLaw`. Il test di `solve` passa quando le vostre funzioni sono giuste.

**Moti automatici (`motionLaw`).** Un moto automatico è un azionamento che cambia nel tempo: a ogni fotogramma il valore imposto alla coppia è `inizio + (fine − inizio) · s(t/T)`. La legge cicloidale `s(τ) = τ − sin(2πτ)/(2π)` ha velocità e accelerazione nulle all'inizio e alla fine; la legge lineare ha un salto di velocità all'avvio e all'arresto.

### Verifica a mano
Si ruota la leva di 10° in apertura attorno a D, lasciando fermi gli altri membri:
- `jointCoordinate(D) = +10`;
- le residue della coppia C valgono `2 · 24 · sin 5° = 4,18 mm` (24 mm è la distanza D–C, il braccio della leva), le altre sono nulle;
- dopo `solve` il braccio è a −0,81°, vicino al punto morto.

**Gradi di libertà.** 3 membri mobili × 6 incognite (3 rotazioni, 3 traslazioni) = 18 incognite; 4 coppie × 5 = 20 equazioni. Con i quattro assi paralleli alcune equazioni si ripetono: il rango è 17, quindi 18 − 17 = 1 grado di libertà.

**Azionamento, mano, limiti: equazioni in più in `residuals`.**
- Leva imposta: `θ_D − θ* = 0`, rigida (peso `W_HARD`).
- Mano: `√k · (punto di presa − posizione della mano)`, cedevole (peso piccolo): il solutore la soddisfa quanto possibile senza violare le coppie.
- Limiti: se θ esce da [min, max], si aggiunge `θ − limite = 0` finché il limite resta attivo.

### Errori tipici
- arccos al posto di atan2.
- `L_REF` dimenticato.
- Passo non limitato: salto sull'altro ramo.
- Passo accettato senza controllare |r|².
- Tolleranza del rango sbagliata: gradi di libertà 0 oppure −2.

### Con l'IA
Chiedete all'IA di ricavare le equazioni dal disegno della coppia prima di scrivere il codice. Poi controllate i 4,18 mm e il test con la soluzione in forma chiusa.

---

## Modulo 4 · Sessione e revisione (`web/src/session/session.js`)

### Ragionamento

**Trasformazione affine.** Andata `p_s = A p_c + t`; ritorno `p_c = A⁻¹(p_s − t)`. L'inversa a blocchi di `[A | t]` è `[A⁻¹ | −A⁻¹t]`. La trasposta basta solo per una rotazione pura: qui `A = sR`, quindi `A⁻¹ = Rᵀ/s`.

**Finestra mobile dei fotogrammi.**
- Si aggiunge la durata dell'ultimo fotogramma e si scartano i più vecchi finché la finestra non supera la durata fissata.
- fps medi = 1000·n/Σdt; fps minimi = 1000/max dt.

### Strumenti forniti
- `catalogo.cad_to_scene`: matrice riga per riga.
- I punti arrivano già in coordinate della scena glTF (li passa `main.js`).
- `FrameStats.push(dt)` viene chiamata a ogni fotogramma.

### Ordine di lavoro
`transformPoint` → `invertAffine` → `measureMm` e `scaleCheck` → `makeAnnotation` → `exportAnnotations` → `FrameStats` → `updateState`.

**Stati e regole (`updateState`).** A ogni fotogramma si confrontano le coordinate delle coppie con gli intervalli degli stati del descrittore; quando lo stato cambia si restituisce il segnale associato (per il morsetto: «serrato» oltre il punto morto, con vibrazione del controller).

### Verifica a mano
- Fulcri (0; 36; 0) e (−40; 36; 0) mm → nella scena (0; 0,036; 0) e (−0,040; 0,036; 0) m → distanza 40,00 mm.
- CAD con Z in alto: (10; 20; 300) mm → (0,010; 0,300; −0,020) m.
- Visore a 72 Hz: ogni fotogramma dura 1000/72 = 13,89 ms → 72 fps. Un fotogramma non pronto in tempo dura due periodi, 27,78 ms → minimo 36 fps. Il controllo della sessione chiede minimo ≥ 65 fps nella finestra di 2 s, cioè nessun fotogramma perso.

### Errori tipici
- Inversa per trasposizione.
- Traslazione dimenticata.
- Finestra che scarta tutto, o che non scarta mai.
- Arrotondare prima di convertire, invece che dopo.

### Con l'IA
Chiedete all'IA la formula dell'inversa a blocchi e fatela verificare con M·M⁻¹ = I sui due casi dell'esempio.
