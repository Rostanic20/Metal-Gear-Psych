# Metal Gear Psych: Kontratransfer

Mala rođendanska igra u pregledniku: stealth na faksu u stilu Metal Gear Solida, pa soulslike borbe s
B. F. Skinnerom u knjižnici, Pavlovom u laboratoriju i Freudom na usmenom ispitu. Sva grafika je pixel art nacrtan u kodu kao
tekstualne mreže, bez slika i bez vanjskih biblioteka.

**Igraj:** https://rostanic20.github.io/Metal-Gear-Psych/

## Instalacija na mobitel

Igra radi u pregledniku, a može se dodati i na početni zaslon pa se otvara kao aplikacija, na cijelom
zaslonu i bez interneta nakon prvog pokretanja.

- **Android** (Chrome, Brave, Samsung Internet): izbornik → *Instaliraj aplikaciju* ili *Dodaj na početni zaslon*
- **iPhone** (Safari): *Dijeli* → *Dodaj na početni zaslon*

## Kontrole

| | Tipkovnica i miš | Dodir |
|---|---|---|
| Kretanje | WASD / strelice | joystick lijevo |
| Napad (teško oružje: drži za nabijeni udarac) | lijevi klik / J | NAPAD |
| Roll (kratko nepobjediv) | Space | ROLL |
| Kutija na faksu / kava i aparat u borbi | E | KUTIJA / KAVA |
| Kucanje (odvlači asistente) | lijevi klik / J na faksu | KUCNI |
| Pauza / zvuk | P / M | tipke gore desno |

## Tijek igre

1. **Fakultet:** skupi 6 skripti, a da te asistenti ne vide.
2. **Knjižnica:** leteće knjige, knjižničarke koje ušutkaju i hrpe bilježaka, a na kraju Skinner sa svojom polugom. Prolaz u iduću prostoriju otvori se tek kad je ova očišćena.
3. **Laboratorij:** psi koji se pritaje pa skoče, a na kraju Pavlov sa zvoncem. U prvoj fazi zvonce uvijek najavljuje napad i psi na njega sjednu i sline; u drugoj (gašenje) zvonce više ništa ne znači.
4. **Dvorana za ispit:** Freud u tri faze (Id, Ego, Superego).

Bossovi ponekad zadrže zamah (crvena zona se puni tek kad udarac stvarno krene), napadaju u nizovima, a žuta traka
ravnoteže ispod njihova zdravlja obori ih na koljena kad se napuni: tada je sljedeći udarac kritičan.

Neprijatelji i bossevi daju novčiće koji se kod aparata za kavu troše na HP, staminu, snagu i jača oružja.
Nakon pobjede postoji New Game+.

## Sprite-ovi

Svaka sličica je tekstualna mreža u `js/art/`: jedno slovo je jedna boja iz palete, točka je prozirno.
Listove ispod crta `tools/sprites.html` istim kodom kao igra (uvećano 4x, bez zrcalnih sličica).

### Likovi
![Likovi](sprites/likovi.png)

### Faks
![Faks](sprites/faks.png)

### Knjižnica i Skinner
![Knjižnica](sprites/knjiznica.png)

### Laboratorij i Pavlov
![Laboratorij](sprites/laboratorij.png)

### Freud
![Freud](sprites/freud.png)

### Freudova dvorana i rekviziti
![Dvorana](sprites/arena.png)

### Oružja
![Oružja](sprites/oruzja.png)

### Radio portreti
![Portreti](sprites/portreti.png)

## Struktura

```
index.html               ljuska: canvas, kontrole na dodir, učitavanje skripti
js/config.js             CONFIG (svi tekstovi) i TUNING (sva težina)
js/igra.js               motor, faks, Freud, junak, izbornik, scene
js/borba-level.js        zajednička osnova borbenih levela (sobe, vrata, aparat, neprijatelji, kamera)
js/knjiznica-level.js    knjižnica i Skinner
js/laboratorij-level.js  laboratorij i Pavlov
js/glazba.js             glazba izbornika i borbe s bossom (Web Audio, bez datoteka)
js/art/*.js              pixel art kao tekstualne mreže (slovo = boja iz palete)
sw.js, manifest.webmanifest, icons/   instalacija na početni zaslon
tools/balans.html        mjerenje borbe botom
tools/sprites.html       listovi svih sprite-ova; PNG-ovi u sprites/ su njihove snimke
```

## Prilagodba

Sve što se mijenja bez diranja koda je u `js/config.js`:

- `CONFIG`: ime slavljenika, radio pozivi, kratki savjeti (pokažu se jednom, kad se nešto prvi put dogodi), povici, poruke na podu, čestitka
- `TUNING`: HP bossova (`skinnerHP`, `pavlovHP`, `bossHP`), šteta i brzina, roll, kava, cijene nadogradnji i nagrade u novčićima

Nakon izmjene težine otvori `tools/balans.html` (preko servera, vidi dolje) i pritisni *Pokreni*: izmjeri oružja,
napade bossova, ekonomiju novčića i pusti bota na Skinnera, Pavlova i Freuda s raznim buildovima. Spremljeni napredak ne dira.

## Lokalno pokretanje

Igra nema build korak i radi i kad se `index.html` otvori izravno. Instalacija i rad bez interneta trebaju
server:

```
python -m http.server 8000
```

pa otvori http://localhost:8000/
