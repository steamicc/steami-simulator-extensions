# L'interface d'une extension

Pour une première extension, commencer par le tutoriel :
[Créer une extension](creer-une-extension.md).

Une extension est un module JavaScript, dans un seul fichier. La plus petite, un thermomètre qui
annonce sa température par radio :

```js
export default {
  interface: 1,
  nom: 'Thermomètre',
  demarrer({ radio, panneau }) {
    const annoncer = (t) => radio.annoncerValeur('THERMO', t);
    panneau.decrire([
      {
        type: 'curseur',
        id: 't',
        nom: 'Température',
        min: 0,
        max: 40,
        valeur: 20,
        action: annoncer,
      },
    ]);
    annoncer(20);
  },
};
```

- `interface` : `1`, `2` ou `3`. La `1` suffit pour un appareil radio, et marche toujours. La `2`
  ajoute les [branchements](#les-branchements) ; elle est nécessaire pour un
  [module Jacdac](#des-modules-jacdac). La `3` ajoute deux contrôles :
  [un bouton à garder appuyé](#un-bouton-à-garder-appuyé) et [des LED](#des-led).
- `nom` : celui de l'appareil dans l'éditeur, 40 caractères au plus.
- `utile`, facultatif : `{ modules: ['bluetooth'], classes: ['Radio'], fonctions: ['gap_scan'] }`.
  Le menu place l'extension en premier pour un programme qui importe un de ces modules, utilise une
  de ces classes de `steami` ou de `jacdac`, ou appelle une de ces fonctions. Pour un module Jacdac,
  donner la classe Python qui s'en sert, comme `classes: ['Servo']` : sans elle, si le site a déjà un
  module pour cette classe, il peut se brancher à côté de celui de l'extension.
  `parObjet: true` s'y ajoute pour [un module par objet du programme](#un-module-par-objet).
- `demarrer({ radio, panneau, programme })` : appelée une fois, quand l'appareil est ajouté.

## Les branchements

Un branchement est ce qui relie l'appareil à la carte. Il y en a deux :

- `radio` : l'appareil est posé à côté de la carte, et lui parle par Bluetooth ;
- `jacdac` : l'appareil est un module branché sur le connecteur Jacdac de la carte.

À partir de `interface: 2`, l'extension dit ceux qu'elle utilise dans `branchements`, et `demarrer`
ne reçoit que ceux-là. Un thermomètre plus simple encore :

```js
export default {
  interface: 2,
  nom: 'Thermomètre',
  branchements: ['radio'],
  demarrer({ radio, panneau }) {
    panneau.decrire([{ type: 'ligne', id: 'etat', texte: 'Il fait 20 °C.' }]);
    radio.annoncerValeur('THERMO', 20);
  },
};
```

Un appareil peut avoir les deux : `branchements: ['radio', 'jacdac']`.

Ce qui change de l'interface 1 à la 2 :

- `branchements` est obligatoire. L'interface 1 ne le lit pas : elle donne toujours la radio, et rien
  d'autre.
- `panneau.changer()` ne montre plus son résultat aussitôt, mais quand la fonction en cours rend la
  main. `service.changer()` fait de même. Voir [Changer le panneau avant un long calcul](#changer-le-panneau-avant-un-long-calcul).

De l'interface 2 à la 3, seuls les contrôles `touche` et `leds` s'ajoutent : le reste ne change pas.
Une extension qui les utilise doit écrire `interface: 3`, sinon elle est arrêtée.

L'éditeur montre un module Jacdac sous la carte, dans « Modules Jacdac », quand le programme importe
`jacdac` (dans l'onglet « Capteurs », s'il y a des onglets). Un appareil radio est dans l'onglet
« Voisins ». Un appareil qui a les deux branchements est sous « Modules Jacdac » si le programme
importe `jacdac`, sinon dans « Voisins ».

## Le dépôt d'une extension

Pour la donner aux élèves, un dépôt **public** contient :

- `extension.mjs` **à la racine** ;
- un `README.md`, qui dit à quoi elle sert.

L'élève colle l'adresse du dépôt dans l'éditeur (« + Ajouter », « Ajouter par une adresse… »). Hôtes
acceptés : github.com, gitlab.com, forge.apps.education.fr et codeberg.org. Un dépôt peut contenir
plusieurs extensions : donner alors l'adresse du dossier, copiée depuis le navigateur, par exemple
`https://github.com/compte/depot/tree/main/thermometre`. Le nom de la branche ne doit pas contenir
de `/`.

Après une modification, « Mettre à jour » charge la dernière version. GitHub peut donner
l'ancienne pendant 5 minutes.

## Le panneau

`panneau.decrire(liste)` décrit les contrôles, une seule fois. Chacun a un `type`, un `id` (lettres
sans accent et chiffres) et un `nom`, qui s'affiche.

```js
panneau.decrire([
  // Un curseur. pas vaut 1 par défaut.
  {
    type: 'curseur',
    id: 't',
    nom: 'Température',
    min: -10,
    max: 40,
    pas: 0.5,
    unite: '°C',
    action: (n) => {},
  },
  // Un nombre à écrire. action n'est appelée que pour un nombre entre min et max.
  { type: 'nombre', id: 'groupe', nom: 'Groupe', min: 0, max: 255, valeur: 1, action: (n) => {} },
  // Un texte. Sans bouton, action est appelée à chaque lettre.
  {
    type: 'champ',
    id: 'nom',
    nom: 'Nom',
    aide: 'Une phrase sous le champ.',
    action: (texte) => {},
  },
  // Avec un bouton, action est appelée à l'envoi, puis le champ se vide.
  { type: 'champ', id: 'message', nom: 'Message', bouton: 'Envoyer', action: (texte) => {} },
  { type: 'bouton', id: 'alerte', nom: 'Alerte', action: () => {} },
  // Interface 3. Un bouton que l'élève garde appuyé : action reçoit true, puis false.
  { type: 'touche', id: 'appui', nom: 'Appuyer', action: (appuye) => {} },
  // Un choix dans une liste, 50 au plus. Sans valeur, rien n'est choisi : ''.
  {
    type: 'choix',
    id: 'lieu',
    nom: 'Lieu',
    liste: [
      { valeur: 'dehors', nom: 'Dehors' },
      { valeur: 'dedans', nom: 'Dans la salle' },
    ],
    valeur: 'dedans',
    action: (valeur) => {},
  },
  // Un cadran à aiguille, de min (à gauche) à max (à droite). L'élève ne le règle pas.
  { type: 'cadran', id: 'bras', nom: 'Bras', min: 0, max: 180, valeur: 90, unite: '°' },
  // Interface 3. Des LED de couleur, en bande ou en anneau. L'élève ne les règle pas.
  { type: 'leds', id: 'anneau', nom: 'Anneau', forme: 'anneau', nombre: 8 },
  // Une valeur affichée, une ligne de texte, une liste de messages (les 50 derniers).
  { type: 'valeur', id: 'lue', nom: 'Température lue', valeur: 21, unite: '°C' },
  { type: 'ligne', id: 'etat', texte: 'En attente' },
  { type: 'journal', id: 'messages', nom: 'Messages', vide: 'Aucun message.' },
  // Des contrôles repliés sous un titre. ouvert vaut false par défaut.
  { type: 'groupe', id: 'plus', nom: 'Plus de réglages', contenu: [{ type: 'ligne', texte: '…' }] },
]);
```

Quand `action` renvoie une phrase, elle s'affiche comme une erreur sous le contrôle, et le champ
garde son texte :

```js
const envoyer = (texte) => (texte === '' ? 'Écrire d’abord un message.' : undefined);
```

Deux boutons qui se suivent, `bouton` ou `touche`, sont sur la même ligne quand il y a la place.

Un champ avec un bouton accepte aussi `nomBouton` (le nom complet du bouton pour un lecteur
d'écran) et `options` (des contrôles placés sous lui, qui précisent ce qui est envoyé).

**`panneau.changer(id, champs)`** change un contrôle. L'état d'un groupe est aussi sa `valeur`.

```js
panneau.changer('lue', { valeur: 22 });
panneau.changer('plus', { valeur: true }); // déplié
```

Avec `visible: false`, un contrôle est caché ; il garde sa valeur. C'est possible dès `decrire`.

```js
panneau.changer('alerte', { visible: false });
```

La `liste` d'un choix peut changer à tout moment. Ce que l'élève a choisi reste choisi, tant que
c'est encore dans la liste.

```js
panneau.changer('lieu', { liste: [{ valeur: 'dedans', nom: 'Dans la salle' }] });
```

Un cadran montre une valeur qui change, comme l'angle d'un moteur ou une vitesse.

```js
panneau.changer('bras', { vitesse: 400 }); // l'aiguille avance de 400 unités par seconde
panneau.changer('bras', { valeur: 45 });
panneau.changer('bras', { repos: true }); // grisé, avec « au repos »
```

- `min` et `max` sont obligatoires. Sans `valeur`, l'aiguille est à `min`. Une valeur hors des bornes
  est ramenée à la plus proche.
- Sans `vitesse`, l'aiguille va d'un coup à sa place. La valeur écrite est toujours celle à atteindre.
- `repos: true` dit que rien ne commande l'aiguille : un moteur éteint, un module débranché.
- Le cadran est toujours un demi-cercle. Pour un moteur de 270°, l'angle dessiné n'est donc pas
  l'angle réel ; la valeur écrite, si.

**`panneau.lire(id)`** donne la valeur d'un contrôle : ce que l'élève a réglé ou écrit en dernier.

```js
const seuil = panneau.lire('t');
```

**`panneau.ajouter(id, message)`** ajoute une ligne à un journal. `de`, facultatif, dit de qui elle
vient ; `envoye: true` la place à droite, comme envoyée par l'appareil.

```js
panneau.ajouter('messages', { de: 'STeaMi-1A2B', texte: 'Bonjour' });
panneau.ajouter('messages', { envoye: true, texte: 'Salut' });
```

Les textes s'affichent tels quels : du HTML n'est pas interprété.

### Un bouton à garder appuyé

Une `touche` est appuyée tant que l'élève la tient, à la souris, au doigt ou au clavier. Elle demande
`interface: 3`.

- `action` reçoit `true` quand l'élève appuie, puis `false` quand le bouton est relâché. Chaque appui
  est suivi de son `false`, même si le doigt sort du bouton, si l'élève change de fenêtre, ou si le
  bouton est caché pendant l'appui.
- `panneau.lire(id)` donne `true` ou `false`, et `false` au départ.
- Sa `valeur` ne se change pas : c'est l'élève qui appuie. Dans `decrire`, elle est ignorée ; dans
  `changer`, c'est une erreur.
- Si `decrire` est appelée de nouveau pendant l'appui, une `touche` de même `id` reste appuyée.
  Sinon, l'ancienne `action` reçoit `false`.

Un bouton Jacdac, l'extension entière :

```js
export default {
  interface: 3,
  nom: 'Bouton',
  branchements: ['jacdac'],
  utile: { modules: ['jacdac'] },
  demarrer({ jacdac, panneau }) {
    const module = jacdac.brancher({ services: ['button'] });
    const bouton = module.services[0];
    let debut = 0; // l'heure de l'appui
    let envoyes = 0; // le nombre de « hold » déjà comptés
    let minuteur = null;

    function montrer(appuye) {
      bouton.changer('pressure', appuye ? 1 : 0);
      bouton.changer('pressed', appuye);
    }

    // Un « hold » toutes les 500 ms d'appui. Après un retard, seulement les 20 derniers.
    function maintenir() {
      const dus = Math.floor((Date.now() - debut) / 500);
      for (let n = Math.max(envoyes, dus - 20) + 1; n <= dus; n = n + 1) {
        bouton.envoyer('hold', n * 500);
      }
      envoyes = dus;
    }

    function appuyer(appuye) {
      if (appuye) {
        debut = Date.now();
        envoyes = 0;
        montrer(true);
        bouton.envoyer('down');
        minuteur = setInterval(maintenir, 100);
      } else {
        clearInterval(minuteur);
        maintenir();
        montrer(false);
        bouton.envoyer('up', Date.now() - debut);
      }
    }

    panneau.decrire([{ type: 'touche', id: 'appui', nom: 'Appuyer', action: appuyer }]);
    module.surBranchement((branche) => {
      if (branche) montrer(panneau.lire('appui'));
    });
  },
};
```

- Un bouton Jacdac envoie `down` à l'appui, `hold` toutes les 500 ms tant qu'il est tenu, et `up` au
  relâchement. `hold` et `up` disent depuis combien de millisecondes il est appuyé.
- **Compter sur l'horloge**, `Date.now()`, pas sur le nombre d'appels du minuteur. Quand la page est
  bloquée ou l'onglet caché, `setInterval` prend du retard : une extension qui enverrait un seul
  `hold` à chaque appel en perdrait. `maintenir` envoie tous ceux qui sont dus, avec leur durée prévue.
- **Limiter le rattrapage** : après une mise en veille d'une heure, 7 200 `hold` seraient dus. Au-delà
  de 300 messages d'un coup, l'extension est arrêtée.

L'éditeur a déjà le bouton du kit A : cet exemple montre comment en faire un autre.

Un programme pour l'essayer :

```python
from time import sleep_ms

from jacdac import KeycapButton

bouton = KeycapButton.choose("Appuyer sur le bouton de l'extension")

while True:
    if bouton.was_pressed():
        print("appuyé")
    if bouton.was_released():
        print("relâché")
    sleep_ms(50)
```

Un programme qui nomme `KeycapButton` branche aussi le bouton du kit A : il y en a alors deux.
`KeycapButton()` peut prendre celui du kit, et ne rien entendre de l'autre. Avec `choose`, c'est le
premier bouton appuyé qui est pris.

### Des LED

Un contrôle `leds` dessine des LED de couleur. Il demande `interface: 3`.

- `nombre` est obligatoire : de 1 à 300 pour une bande, de 1 à 24 pour un anneau.
- `forme` vaut `'bande'` par défaut, ou `'anneau'`. Une bande a 20 LED par ligne. Un anneau commence en
  haut, et tourne dans le sens des aiguilles d'une montre.
- `valeur` est un `Uint8Array`, avec 3 octets par LED : rouge, vert, bleu, de 0 à 255 ; 900 octets au
  plus. Une LED sans octets est éteinte ; les octets en trop ne sont pas dessinés.
- `luminosite` va de 0 à 1, et vaut 1 par défaut. Au-delà, elle est ramenée à la borne.

```js
panneau.changer('anneau', { valeur: Uint8Array.of(255, 0, 0, 0, 0, 255) }); // une rouge, une bleue
panneau.changer('anneau', { luminosite: 0.5 });
```

Modifier le tableau ne suffit pas : le redonner à `changer`.

Pour un anneau Jacdac, le service `led` a le même format :

```js
const [pixels] = jacdac.brancher({
  nom: 'Anneau',
  services: [{ service: 'led', valeurs: { num_pixels: 8 } }],
}).services;
panneau.changer('anneau', { luminosite: pixels.lire('brightness') });
pixels.surEcriture('pixels', (valeur) => panneau.changer('anneau', { valeur }));
pixels.surEcriture('brightness', (luminosite) => panneau.changer('anneau', { luminosite }));
```

De même, un programme qui nomme `RgbRing` branche aussi l'anneau du kit A. Si `RgbRing()` allume
celui du kit, essayer `RgbRing(1)`.

Le contrôle ne fait que dessiner. Une bande de LED du commerce peut suivre un autre service,
`ledstrip` (à confirmer), qui reçoit des commandes et non des couleurs : c'est alors à l'extension
de calculer les octets.

### Changer le panneau avant un long calcul

À partir de `interface: 2`, les changements faits par une fonction partent ensemble, quand elle se termine
ou attend. Pour montrer une phrase avant un long calcul, rendre la main entre les deux :

```js
panneau.changer('etat', { texte: 'Calcul en cours…' });
await new Promise((suite) => setTimeout(suite)); // la phrase s'affiche ici
panneau.changer('etat', { texte: 'Terminé' });
```

Il en va de même pour les [registres](#les-registres) d'un module Jacdac.

## Des valeurs par radio

Un nom et une valeur, comme `radio.advertise()` et `radio.value()` de `steami.Radio` dans le
programme de la carte. C'est le plus simple, et cela suffit à la plupart des appareils.

**`radio.annoncerValeur(nom, valeur)`** annonce une valeur, jusqu'à la suivante ou jusqu'à
**`radio.arreterAnnonce()`**. Le programme la lit avec `radio.value("STATION")`.

```js
radio.annoncerValeur('STATION', 21);
radio.annoncerValeur('STATION', 'pluie');
```

- Un **nombre** est arrondi à l'entier, de -32768 à 32767. Pour des dixièmes, annoncer dix fois la
  valeur (`t * 10`) et diviser par 10 dans le programme.
- Un **texte** est court : 26 octets au plus avec le nom. Une lettre accentuée en prend 2. Avec un
  nombre, le nom a 25 octets au plus.
- Une valeur qui ne convient pas est une erreur, qui arrête l'extension. Pour un texte écrit par
  l'élève, l'attraper et la montrer :

```js
const envoyer = (texte) => {
  try {
    radio.annoncerValeur('STATION', texte);
  } catch (erreur) {
    return erreur.message;
  }
};
```

**`radio.ecouterValeurs(fn)`** appelle `fn` quand une carte ou un appareil annonce une valeur, jusqu'à
**`radio.arreterScan()`**.

```js
radio.ecouterValeurs(({ nom, valeur, rssi, deLaCarte }) => {
  if (deLaCarte) panneau.changer('lue', { valeur });
});
```

- `deLaCarte` vaut `true` pour la carte simulée de l'onglet, `false` pour les autres.
- `valeur` est un nombre ou un texte, ou `null` quand il n'y a qu'un nom.
- `rssi` est la force du signal, en dBm : elle baisse avec la distance.
- `fn` est appelée la première fois, puis quand `nom`, `valeur` ou `rssi` change. Un appareil muet
  pendant 3 secondes est ensuite traité comme un nouveau.

Les deux vont ensemble, sans rien arrêter : la radio annonce et écoute à tour de rôle. Une valeur
peut donc mettre presque une seconde à arriver.

## Des octets par radio

Pour imiter un appareil qui a son propre format, comme le thermomètre Xiaomi.

L'appareil a sa propre radio Bluetooth. Comme sur la carte, elle ne peut pas annoncer et écouter en
même temps : avec `annoncer` et `scanner`, arrêter l'un avant de commencer l'autre. Arrêter aussi les
valeurs avant de passer aux octets, et l'inverse. Les données sont des `Uint8Array`, les adresses
des textes comme `'c0:01:02:03:04:05'`. `annoncer`, `scanner` et les deux fonctions d'arrêt renvoient
une promesse, qui échoue si la radio refuse ; il n'est pas obligatoire de l'attendre.

**`radio.annoncer(donnees, options)`** annonce 31 octets au plus, en boucle, jusqu'à la suivante ou
jusqu'à **`radio.arreterAnnonce()`**. `intervalle` est en millisecondes (100 par défaut, 20 au
moins) ; `reponse` est la réponse au scan, 31 octets au plus.

```js
await radio.annoncer(Uint8Array.of(2, 0x01, 0x06), { intervalle: 200 });
await radio.arreterAnnonce();
```

**`radio.scanner(fn)`** appelle `fn` pour chaque annonce entendue, jusqu'à **`radio.arreterScan()`**.
Avec `{ reponses: true }`, les réponses au scan arrivent aussi, avec `reponse` à `true`.
`connectable` dit si l'appareil qui annonce accepte une connexion.

```js
radio.scanner(({ adresse, donnees, rssi, reponse }) => console.log(adresse, rssi, donnees));
setTimeout(() => radio.arreterScan(), 5000);
```

**`radio.adresse`** est l'adresse de l'appareil, **`radio.nom`** son nom pour les cartes STeaMi
(`STeaMi-1A2B`), **`radio.adresseCarte`** l'adresse de la carte simulée de l'onglet.

```js
radio.scanner(({ adresse }) => {
  if (adresse === radio.adresseCarte) panneau.changer('etat', { texte: 'Carte entendue' });
});
```

## Se connecter

Un programme peut proposer des services Bluetooth, comme `communication/ble-temperature` des
exemples. **`radio.connecter(adresse)`** s'y connecte, et donne un `lien`. Une carte n'accepte une
connexion que pendant qu'elle annonce.

```js
const lien = await radio.connecter(radio.adresseCarte);
const octets = await lien.lire('181a', '2a6e'); // le service, puis la caractéristique
await lien.suivre('181a', '2a6e', (octets) => console.log(octets));
```

Les services et les caractéristiques se désignent par leur UUID, un texte : `'181a'`, ou les 128
bits avec des tirets. Les valeurs sont des `Uint8Array`.

- **`lien.lire(service, caracteristique)`** donne la valeur.
- **`lien.ecrire(service, caracteristique, octets)`** l'écrit, 253 octets au plus.
  `{ reponse: false }`, en plus, écrit sans attendre de réponse, si la caractéristique le permet.
- **`lien.suivre(service, caracteristique, fn)`** appelle `fn(octets)` à chaque changement annoncé.
- **`lien.services`** dit ce que l'autre appareil propose :
  `[{ uuid: '181a', caracteristiques: [{ uuid: '2a6e', lire, ecrire, ecrireSansReponse, suivre }] }]`,
  où les quatre derniers valent `true` ou `false`. **`lien.adresse`** est son adresse.
- **`lien.surDepart(fn)`** appelle `fn` une fois, quand l'autre appareil est parti : son programme
  s'est arrêté, ou son onglet est fermé.
- **`lien.fermer()`** termine la connexion. `surDepart` n'est alors pas appelée.

`connecter` abandonne après 10 secondes, ou le `delai` donné en millisecondes :
`radio.connecter(adresse, { delai: 3000 })`. Elle arrête aussi l'écoute commencée par
`radio.scanner` ; celle de `radio.ecouterValeurs` reprend ensuite. Un appareil a 4 connexions au plus, une par adresse.

Une demande peut échouer : le message de l'erreur est une phrase, qui peut être montrée à l'élève.
Une erreur que l'extension n'attrape pas l'arrête, sauf quand l'autre appareil est parti :
`surDepart` suffit alors.

```js
try {
  await lien.ecrire('181a', '2a6e', Uint8Array.of(1));
} catch (erreur) {
  panneau.changer('etat', { texte: erreur.message });
}
```

## Des modules Jacdac

Un module Jacdac se branche sur la carte avec un câble : un bouton, un capteur, un moteur. Une
extension peut en ajouter un au simulateur. Le programme lui parle avec la bibliothèque `jacdac`,
comme à un vrai module.

Pour un premier module, commencer par le tutoriel : [Créer un module Jacdac](creer-un-module-jacdac.md).

### Un premier module : un thermomètre

L'extension entière :

```js
export default {
  interface: 2,
  nom: 'Thermomètre Jacdac',
  branchements: ['jacdac'],
  utile: { modules: ['jacdac'] },
  demarrer({ jacdac, panneau }) {
    const module = jacdac.brancher({ services: ['temperature'] });
    const capteur = module.services[0];

    function regler(degres) {
      capteur.changer('temperature', degres);
    }

    panneau.decrire([
      {
        type: 'curseur',
        id: 't',
        nom: 'Température',
        min: -10,
        max: 50,
        pas: 0.5,
        valeur: 20,
        unite: '°C',
        action: regler,
      },
    ]);
    regler(20);
    module.surBranchement((branche) => {
      if (branche) regler(panneau.lire('t'));
    });
  },
};
```

Le programme de la carte :

```python
from struct import unpack
from time import sleep_ms

from jacdac import Module, Service


class ServiceTemperature(Service):
    CLASS = 0x1421BAC7


class Thermometre(Module):
    _SERVICES = (ServiceTemperature,)
    _NAME = "Thermometre"

    def temperature(self):
        octets = self._services[0].get(0x101) if self._bind() else None
        if octets is None:
            return None
        return unpack("<i", octets)[0] / 1024


thermometre = Thermometre()

while True:
    print(thermometre.temperature())
    sleep_ms(500)
```

Pour l'essayer : ouvrir <https://python.steami.cc>, choisir « Simulateur », coller le programme et
cliquer sur « Essayer ». Sous la carte, à côté de « Modules Jacdac », choisir « + Ajouter », puis
« Ouvrir un fichier… ». Le programme affiche la valeur du curseur.

- Un module a un ou plusieurs **services**. Un service est une fonction du module : mesurer une
  température, tourner un moteur, jouer un son.
- Un service a des **registres**. Un registre est une case qui contient une valeur. L'extension y met
  la température, le programme la lit.
- La carte simulée répond seule au programme, avec la dernière valeur donnée. L'extension n'a pas à
  répondre à chaque lecture.
- L'élève peut débrancher le module. Rebranché, le module a oublié sa valeur : `surBranchement` lui
  redonne celle du curseur.

La classe `Thermometre` est nécessaire parce que la bibliothèque n'a pas ce module. Elle est
expliquée [plus bas](#la-classe-python-du-programme).

### D'après la norme, pas d'après le module

Les noms, les numéros, les formats et les premières valeurs viennent de la
[norme publique Jacdac](https://github.com/microsoft/jacdac), et **non de mesures faites sur un vrai
module**. Un module du commerce peut ne pas avoir tous les registres facultatifs, répondre plus
lentement, ou s'écarter de la norme. Un programme qui marche au simulateur reste donc à essayer avec
le module.

L'éditeur connaît 106 services. Le fichier [servicesJacdac.json](../outils/servicesJacdac.json) les
donne tous. Chacun est expliqué, en anglais, dans la
[documentation de Jacdac](https://jacdac.github.io/jacdac-docs/services/servo/). Dans le fichier, une
ligne se lit ainsi :

```
["rw", "angle", 2, "i16.16", false]
```

- `rw` : un registre que le programme lit et écrit. `ro` et `const` : il peut seulement le lire.
  `command` : une commande. `event` : un évènement.
- Puis le nom, le numéro, et le [format](#les-formats) de la valeur. Le numéro est en décimal : `257`
  est `0x101`. Python accepte les deux.
- `true` en cinquième : le registre est facultatif. Il n'existe que si `valeurs` le donne.
- Un sixième élément est la première valeur d'un registre qui n'est pas facultatif. Sans lui, c'est
  zéro ou `false`.

### Recevoir ce que le programme écrit : un servomoteur

```js
export default {
  interface: 2,
  nom: 'Servo',
  branchements: ['jacdac'],
  utile: { classes: ['Servo'] },
  demarrer({ jacdac, panneau }) {
    const module = jacdac.brancher({
      services: [{ service: 'servo', valeurs: { min_angle: 0, max_angle: 180 } }],
    });
    const servo = module.services[0];

    panneau.decrire([
      {
        type: 'cadran',
        id: 'bras',
        nom: 'Bras',
        min: 0,
        max: 180,
        unite: '°',
        vitesse: 400,
        repos: true,
      },
    ]);

    function montrer() {
      panneau.changer('bras', { valeur: servo.lire('angle'), repos: !servo.lire('enabled') });
    }
    servo.surEcriture('angle', montrer);
    servo.surEcriture('enabled', montrer);
    module.surBranchement((branche) => {
      if (branche) montrer();
      else panneau.changer('bras', { repos: true });
    });
  },
};
```

Un programme qui fait tourner le bras :

```python
from struct import pack
from time import sleep_ms

from jacdac import Module, Service


class ServiceServo(Service):
    CLASS = 0x12FC9103


class Servo(Module):
    _SERVICES = (ServiceServo,)
    _NAME = "Servo"

    def set_angle(self, angle):
        if self._bind():
            self._services[0].set(0x02, pack("<i", int(angle * 65536)))
            self._services[0].set(0x01, b"\x01")


servo = Servo()

while True:
    for angle in (0, 90, 180, 90):
        servo.set_angle(angle)
        sleep_ms(1000)
```

### Les registres

**`service.changer(nom, valeur)`** donne une valeur à un registre. Le programme la lira quand la
fonction en cours se termine ou attend. D'un registre changé deux fois avant cela, il ne voit que la
dernière valeur ; un évènement envoyé entre les deux les sépare.
**`service.lire(nom)`** donne la valeur que le programme lira : la dernière donnée par `changer`, ou
écrite par le programme.

```js
servo.changer('angle', 90);
assert.equal(servo.lire('angle'), 90);
```

Une valeur est arrondie à ce que son format contient : `lire` peut donner `0.50000763` après
`changer` avec `0.5`. Donner la valeur déjà là ne fait rien.

**`service.surEcriture(nom, fn)`** appelle `fn(valeur)` quand le programme écrit ce registre. Il faut
que le programme puisse l'écrire (`rw`). Une seule fonction par registre : la dernière donnée
remplace la précédente.

```js
servo.surEcriture('angle', (degres) => panneau.changer('bras', { valeur: degres }));
```

**Les registres facultatifs**, et ceux qui contiennent un texte, n'existent que si `valeurs` les
donne, au moment de brancher :

```js
const autre = jacdac.brancher({
  nom: 'Bras de la grue',
  services: [{ service: 'servo', valeurs: { instance_name: 'grue', actual_angle: 0 } }],
});
autre.services[0].changer('actual_angle', 12.5);
```

### Les commandes et les évènements

Une **commande** est un ordre du programme, comme « jouer une note ». Un **évènement** est envoyé par
le module, comme « le bouton est appuyé ».

**`service.surCommande(nom, fn)`** appelle `fn` à chaque commande reçue. `fn` reçoit une seule valeur :
un tableau quand le format en a plusieurs, rien quand il n'en a pas. Une seule fonction par commande.

```js
const [buzzer] = jacdac.brancher({ nom: 'Buzzer', services: ['buzzer'] }).services;
buzzer.surCommande('play_tone', ([periode, actif, duree]) => {
  panneau.changer('etat', { texte: `${Math.round(1000000 / periode)} Hz, ${duree} ms` });
});
```

**`service.envoyer(nom, ...valeurs)`** envoie un évènement, avec ses valeurs l'une après l'autre.

```js
const [bouton] = jacdac.brancher({ nom: 'Bouton', services: ['button'] }).services;
bouton.changer('pressure', 1);
bouton.envoyer('down');
bouton.changer('pressure', 0);
bouton.envoyer('up', 250); // appuyé pendant 250 ms
```

### Décrire le module

`jacdac.brancher` reçoit :

- **`services`** : de 1 à 8. Chacun est un nom, `'servo'`, ou `{ service: 'servo', valeurs: { … } }`
  avec ses premières valeurs ;
- **`nom`**, facultatif : celui que voit l'élève, 40 caractères au plus. Sans lui, c'est celui de
  l'extension ;
- **`produit`**, facultatif : le numéro de produit du vrai module, s'il est connu ;
- **`appareils`**, facultatif : rarement utile. Un module du commerce peut se présenter sur le câble
  comme plusieurs appareils identiques, de 1 à 16.

Une faute de frappe est une erreur, avec les noms possibles :
`service inconnu, « servoo » : servo ?`.

### Débrancher et rebrancher

L'élève a un bouton « Débrancher » pour chaque module. L'extension peut faire de même, avec
**`module.debrancher()`** et **`module.rebrancher()`**.

**`module.surBranchement(fn)`** appelle `fn(false)` quand le module est débranché, et `fn(true)` quand
il est rebranché, par l'élève ou par l'extension.

```js
module.surBranchement((branche) => {
  panneau.changer('etat', { texte: branche ? 'Branché' : 'Débranché' });
});
module.debrancher();
module.rebrancher();
```

- Un module rebranché retrouve ses **premières valeurs**, celles de `jacdac.brancher`. Ce que
  `changer` avait donné depuis est perdu, comme quand un vrai module n'est plus alimenté. Quand
  `fn(true)` est appelée, elles sont en place : y rappeler `changer`, comme le
  [thermomètre](#un-premier-module--un-thermomètre).
- Un module débranché ne reçoit rien, et ses évènements sont perdus.
- `jacdac.brancher` n'appelle pas `fn` : le module est branché dès le départ.
- « Relancer » redonne aux modules leurs premières valeurs. Un module que l'élève a débranché le
  reste : `fn(false)` est alors appelée au départ.

#### Quand un nouveau programme est lancé

Une extension du site arrive seule quand le programme utilise sa classe. À chaque nouveau programme,
ses modules repartent alors de zéro, comme après une coupure de courant :

- `fn(false)` puis `fn(true)` sont appelées, et le module a de nouveau ses premières valeurs : ce que
  le programme d'avant avait écrit est effacé ;
- un module que l'extension avait débranché est rebranché : seule `fn(true)` est appelée ;
- un module que **l'élève** a débranché le reste, et `fn` n'est pas appelée. Il revient avec le bouton
  « Brancher » ;
- le panneau ne change pas : un curseur garde le réglage de l'élève. C'est à l'extension de redonner
  sa valeur au module, dans `fn(true)`.

Une extension que l'élève a ajoutée depuis le menu ne repart pas de zéro : son module garde ses
valeurs d'un programme à l'autre.

### Plusieurs modules

Appeler `jacdac.brancher` une fois par module. Chacun a son nom et son bouton « Débrancher ».

```js
for (const nom of ['Bras gauche', 'Bras droit']) {
  const { services } = jacdac.brancher({ nom, services: ['servo'] });
  services[0].surEcriture('angle', (degres) => console.log(nom, degres));
}
```

Dans le programme, `Servo(0)` est le premier, `Servo(1)` le second, dans l'ordre de
`jacdac.brancher`.

Un seul module peut aussi avoir deux fois le même service : un boîtier avec deux moteurs s'écrit
`services: ['servo', 'servo']`.

### Un module par objet

Une extension du site arrive une seule fois, même si le programme crée deux objets de sa classe.
C'est ce qu'il faut quand un module sert plusieurs objets, comme le Servo et ses deux sorties. Quand
chaque objet a besoin de son module, écrire `parObjet: true` :

```js
export default {
  interface: 2,
  nom: 'Vibreur',
  branchements: ['jacdac'],
  utile: { classes: ['Haptic'], parObjet: true },
  demarrer({ jacdac }) {
    jacdac.brancher({ services: ['vibrationmotor'] });
  },
};
```

Un programme qui crée `Haptic(0)` et `Haptic(1)` reçoit alors deux appareils, deux au plus, chacun
avec ses réglages.

- Seulement pour une extension qui branche **un** module : l'extension entière est ajoutée deux fois.
- `parObjet` vaut `true`, ou n'est pas là : `false` est refusé.

### Un module qui en accompagne d'autres

Un module peut être utile à un programme qui ne le nomme pas. Le module Power alimente un servomoteur ou
un relais : `avec` donne les classes de ces modules.

```js
export default {
  interface: 2,
  nom: 'Alimentation',
  branchements: ['jacdac'],
  utile: { classes: ['PowerModule'], avec: ['Servo', 'Relay', 'RgbStrip'] },
  demarrer({ jacdac }) {
    jacdac.brancher({ services: ['power'] });
  },
};
```

- L'extension du site arrive alors avec eux, une seule fois, et part avec le dernier.
- Elle ne vient pas si une autre extension donne déjà une de ses `classes`.
- Pour une extension d'ailleurs, `avec` la place seulement en premier dans le menu.

### Les formats

Le format d'un registre, d'une commande ou d'un évènement dit quelle valeur il contient, et sur
combien d'octets.

| Format                    | Valeur dans l'extension                                    |
| ------------------------- | ---------------------------------------------------------- |
| `u8`, `u16`, `u32`, `u64` | un entier positif, de 8 à 64 bits                          |
| `i8`, `i16`, `i32`, `i64` | un entier, positif ou négatif                              |
| `i16.16`, `u22.10`…       | un nombre à virgule, avec tant de bits après la virgule    |
| `u0.8`, `u0.16`           | un nombre de 0 à 1                                         |
| `i1.15`                   | un nombre de -1 à 1                                        |
| `f32`, `f64`              | un nombre à virgule                                        |
| `bool`                    | `true` ou `false`                                          |
| `s`, `z`, `s[4]`          | un texte ; `s[4]` : 4 octets au plus                       |
| `b`, `b[2]`               | un `Uint8Array` ; `b[2]` : exactement 2 octets             |
| `u16 u16`                 | plusieurs valeurs : un tableau, `[1, 2]`                   |
| `r: u8 u8`                | une suite qui se répète : un `Uint8Array`, à lire soi-même |

`s` et `b`, sans taille, ne sont possibles qu'à la fin. Un nombre trop grand est une erreur, qui
donne les bornes : `angle : 40000 est hors du format, de -32768 à 32767.9999`.

Les octets sont utiles pour écrire la classe Python :

| Format    | Valeur   | Octets        | Dans le programme              |
| --------- | -------- | ------------- | ------------------------------ |
| `i16.16`  | `90`     | `00 00 5a 00` | `pack("<i", int(90 * 65536))`  |
| `i16.16`  | `-45`    | `00 00 d3 ff` | `pack("<i", int(-45 * 65536))` |
| `u22.10`  | `20.5`   | `00 52 00 00` | `pack("<I", int(20.5 * 1024))` |
| `u0.16`   | `1`      | `ff ff`       | `pack("<H", int(1 * 65535))`   |
| `u0.8`    | `0.4`    | `66`          | `pack("<B", int(0.4 * 255))`   |
| `i1.15`   | `1`      | `ff 7f`       | `pack("<h", int(1 * 32767))`   |
| `bool`    | `true`   | `01`          | `b"\x01"`                      |
| `u8`      | `200`    | `c8`          | `pack("<B", 200)`              |
| `f32`     | `1.5`    | `00 00 c0 3f` | `pack("<f", 1.5)`              |
| `u16 u16` | `[1, 2]` | `01 00 02 00` | `pack("<HH", 1, 2)`            |
| `s`       | `'é'`    | `c3 a9`       | `"é".encode()`                 |

Pour lire, faire l'inverse : `unpack("<H", octets)[0] / 65535` pour `u0.16`.

Une écriture trop courte du programme est complétée par des zéros ; trop longue, elle est coupée.

### La classe Python du programme

La bibliothèque `jacdac` a une classe pour chaque module du kit A, comme `LightSensor`. Pour un autre
module, le programme écrit la sienne, comme `Thermometre` et `Servo` plus haut. Il en faut deux :

1. **Une classe `Service`**, avec `CLASS`, le numéro du service. C'est le premier nombre sous son nom
   dans [servicesJacdac.json](../outils/servicesJacdac.json) : `318542083` pour `servo`, soit
   `0x12FC9103`.
2. **Une classe `Module`**, avec `_SERVICES`, la liste de ses services, et `_NAME`, le nom écrit dans
   le message quand le module n'est pas branché.

Dans ses méthodes :

- `self._bind()` cherche le module, et donne `False` s'il n'est pas branché. L'appeler d'abord ;
- `self._services[0].get(numero)` lit un registre : des octets, ou `None` sans réponse ;
- `self._services[0].set(numero, octets)` écrit un registre ;
- `self._services[0].command(numero, octets)` envoie une commande.

Par exemple, pour jouer un son :

```python
from struct import pack

from jacdac import Module, Service


class ServiceBuzzer(Service):
    CLASS = 0x1B57B1D7


class Buzzer(Module):
    _SERVICES = (ServiceBuzzer,)
    _NAME = "Buzzer"

    def play(self, frequence, duree_ms):
        if self._bind():
            periode = 1000000 // frequence
            octets = pack("<HHH", periode, periode // 2, duree_ms)
            self._services[0].command(0x80, octets)


Buzzer().play(440, 500)
```

La même classe marche avec un vrai module, si le module suit la norme.

Pour recevoir un évènement, voir le programme d'[un service à soi](#un-service-à-soi).

Quand un module a deux fois le même service, la bibliothèque donne deux fois le premier. Ajouter
alors dans la classe du module :

```python
    def _configure(self):
        self._services[1]._index = self._services[0]._index + 1
```

### Un service à soi

Pour un module que la norme ne connaît pas, décrire le service soi-même, avec `classe`, son numéro :

```js
const [station] = jacdac.brancher({
  nom: 'Station de recharge',
  services: [
    {
      classe: 0x1abcdef0,
      registres: {
        niveau: { numero: 0x101, format: 'u0.16', valeur: 0.5 },
        seuil: { numero: 0x80, format: 'u8', valeur: 20, ecriture: true },
      },
      commandes: {
        sonner: { numero: 0x80 },
        clignoter: { numero: 0x81, format: 'u8 u16' },
      },
      evenements: {
        pleine: { numero: 0x01 },
      },
    },
  ],
}).services;

station.surEcriture('seuil', (seuil) => panneau.changer('lue', { valeur: seuil }));
station.surCommande('clignoter', ([fois, duree]) => console.log(fois, duree));
station.changer('niveau', 1);
station.envoyer('pleine');
```

- `registres` est obligatoire, même vide (`{}`). `commandes` et `evenements` sont facultatifs.
- Un registre a un `numero`, de 0 à `0xfff`, et un `format`. Sans `valeur`, il commence à zéro. Avec
  `ecriture: true`, le programme peut l'écrire.
- Une commande a un `numero` de 0 à `0xfff`, un évènement de 0 à 255. Sans `format`, ils n'ont pas de
  valeur.
- `classe` est au choix, mais doit être la même dans le programme. Éviter celles de
  [servicesJacdac.json](../outils/servicesJacdac.json).

Le programme pour cette station :

```python
from struct import pack, unpack
from time import sleep_ms

from jacdac import Module, Service, get_bus


class ServiceStation(Service):
    CLASS = 0x1ABCDEF0


class Station(Module):
    _SERVICES = (ServiceStation,)
    _NAME = "Station"
    pleines = 0

    def _configure(self):
        service = self._services[0]
        get_bus().subscribe(service._device.id, service._index, self._event)

    def _event(self, code, payload):
        if code == 0x01:
            self.pleines += 1

    def set_seuil(self, seuil):
        if self._bind():
            self._services[0].set(0x80, pack("<B", seuil))

    def niveau(self):
        octets = self._services[0].get(0x101) if self._bind() else None
        if octets is None:
            return None
        return unpack("<H", octets)[0] / 65535


station = Station()
station.set_seuil(30)

while True:
    print(station.niveau(), station.pleines)
    sleep_ms(500)
```

- La bibliothèque appelle `_configure` quand `self._bind()` trouve le module, et de nouveau quand il
  est rebranché. `subscribe` y donne la méthode à appeler pour chaque évènement.
- Dans `_event`, `code` est le `numero` de l'évènement, et `payload` ses octets.
- Un exemple plus complet, celui d'un bouton :
  [jacdac_keycapbutton.py](https://github.com/steamicc/micropython-steami-lib/blob/main/lib/jacdac/jacdac_keycapbutton.py).

### Les limites de Jacdac

- Un module a 8 services au plus, un service 40 registres, 40 commandes et 40 évènements, une valeur
  236 octets.
- La carte simulée accepte 16 modules d'extensions en tout, avec ceux des autres extensions.
- **Les écritures arrivent par groupes**, un toutes les 50 ms au plus ; la première arrive aussitôt.
  D'un registre écrit plusieurs fois entre-temps, seule la dernière valeur arrive. L'aiguille d'un
  servo suit donc bien, mais compter les écritures n'est pas possible.
- **Les commandes** arrivent dans les mêmes groupes, dans l'ordre. Aucune n'est perdue.
- **Chaque `service.envoyer` et chaque `panneau.ajouter` est un message**, et il y en a
  [100 par seconde](#ce-qui-est-possible-et-ce-qui-ne-lest-pas) au plus. Une extension qui répond ainsi
  à chaque commande n'en suit que quelques dizaines par seconde ; au-delà, elle est arrêtée.
- `service.changer` et `panneau.changer` coûtent moins : dans un groupe, les changements répétés se
  réunissent, jusqu'à 64 pour tous les registres ensemble, et 64 pour tous les contrôles. Une extension qui change un seul contrôle à chaque
  commande en suit environ 1 300 par seconde ; avec deux contrôles, environ 650.
- 64 évènements au plus attendent que la carte les lise. Au-delà, les plus anciens sont perdus.

## Le programme

Une extension ne voit pas le programme de l'élève. **`programme.suivreAppel(nom, fn)`** lui donne
seulement le nombre écrit dans le premier appel d'une fonction, au début puis à chaque
changement : `4` pour `radio.set_group(4)`, `undefined` sans appel, `null` quand seule l'exécution
peut le dire. Une seule fonction suit chaque nom, 10 noms au plus.

```js
programme.suivreAppel('set_group', (n) => {
  if (n !== null) changerGroupe(n ?? 0);
});
```

## Ce qui est possible, et ce qui ne l'est pas

- Tout le langage JavaScript, `setTimeout` et `setInterval`, `TextEncoder`, `console.log` (dans la
  console du navigateur).
- Ni la page, ni Internet, ni `import` : tout est dans le fichier.
- 256 Ko au plus pour le fichier, 40 contrôles, 100 messages par seconde en moyenne vers l'éditeur
  (`changer`, `ajouter`, `annoncer`, `envoyer`…). À partir de `interface: 2`, les `changer` d'une même
  fonction comptent ensemble. Une carte peut envoyer plus vite que cela : ne pas appeler `ajouter` ou
  `changer` à chaque valeur suivie, mais quelques fois par seconde.
- Une extension qui a une erreur, ou qui ne répond plus pendant quelques secondes (une boucle sans
  fin), est arrêtée. Sa ligne dans l'éditeur donne le message et le numéro de la ligne, avec un
  bouton « Relancer ».

## L'essayer sans l'éditeur

`outils/fausse-api.mjs` de ce dépôt remplace le simulateur dans un essai `node:test` : il joue
l'élève, le programme et les autres cartes. Pour s'en servir ailleurs, copier aussi
`fausse-jacdac.mjs`, `servicesJacdac.json` et `LICENSE-jacdac`, du même dossier.

Il faut [Node.js](https://nodejs.org/fr), version 20 ou plus. Pour la première extension de cette page,
écrire à côté d'`extension.mjs` et de ces copies un fichier `extension.test.mjs` :

```js
import assert from 'node:assert/strict';
import test from 'node:test';
import { creerFausseApi } from './fausse-api.mjs';
import extension from './extension.mjs';

test('le curseur change la valeur annoncée', async () => {
  const api = creerFausseApi(extension);
  extension.demarrer(api);
  await api.essai.agir('t', 25);
  assert.deepEqual(api.essai.valeurs.at(-1), { nom: 'THERMO', valeur: 25 });
});
```

Puis, dans ce dossier :

```sh
node --test
```

- `await api.essai.agir(id, valeur)` joue l'élève : il règle un contrôle. Pour un bouton, sans valeur :
  `agir('alerte')`. Une `touche` s'appuie avec `agir('appui', true)`, et se relâche avec
  `agir('appui', false)`. L'éditeur relâche seul un bouton que l'extension cache pendant l'appui ; dans
  un essai, le faire soi-même avec `agir('appui', false)`.
- `api.essai.controle(id)` donne ce que le panneau montre : `controle('etat').texte`.

`api.essai.entendreValeur('CARTE', 1)` joue la carte qui annonce une valeur, et
`api.essai.annonces` donne les octets annoncés.

`api.essai.poserCarte` ajoute une carte où se connecter :

```js
const carte = api.essai.poserCarte({
  '181a': { '2a6e': { lire: true, suivre: true, valeur: Uint8Array.of(1) } },
});
const lien = await api.radio.connecter(api.radio.adresseCarte);
await lien.suivre('181a', '2a6e', (octets) => console.log(octets));
carte.changer('181a', '2a6e', Uint8Array.of(2)); // fn reçoit [2]
carte.partir(); // surDepart est appelée
```

Pour un module Jacdac, `creerFausseApi(extension)` donne les `branchements` de l'extension. Avec le
servo :

```js
const api = creerFausseApi(extension);
extension.demarrer(api);
api.essai.ecrire(0, 0, 'angle', 90); // le programme écrit : module 0, service 0
assert.equal(api.essai.controle('bras').valeur, 90);
assert.equal(api.essai.lire(0, 0, 'angle'), 90); // ce que le programme lit
api.essai.brancher(0, false); // l'élève débranche le module
assert.equal(api.essai.controle('bras').repos, true);
```

- Les modules et les services se comptent à partir de 0, dans l'ordre de l'extension.
- `api.essai.commander(0, 0, 'play_tone', [2272, 1136, 500])` envoie une commande du programme.
- `api.essai.evenements` donne les évènements envoyés : `[{ module, service, nom, valeur }]`.
- `api.essai.modules` donne les modules : `[{ nom, produit, appareils, branche, services }]`.
- Une valeur lue est arrondie à son format : `0.5` peut donner `0.50000763`. Comparer alors avec une
  marge : `assert.ok(Math.abs(lue - 0.5) < 0.001)`.
- Quand le module est débranché, `lire` donne `null`, comme le `None` du programme.

Ici, chaque écriture arrive seule, aussitôt. Dans l'éditeur, elles viennent par groupes. « Relancer »
et la limite de 100 messages par seconde ne sont pas simulés : une extension trop bavarde passe
l'essai, et s'arrête dans l'éditeur. Un contrôle placé dans un groupe replié ou caché peut être réglé
dans l'essai ; dans l'éditeur, l'élève ne le voit pas.
