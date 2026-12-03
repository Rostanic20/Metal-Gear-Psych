// Svi tekstovi igre na jednom mjestu
const CONFIG = {
  imePrijatelja: 'Marin',
  imeVokativ: 'Marine',     // za čestitke: "Sretan rođendan, Marine!"
  imeDjevojke: 'Klara',
  godine: 22,
  nazivIgre: 'METAL GEAR PSYCH',
  podnaslovIgre: 'KONTRATRANSFER', // kao "Sons of Liberty" kod MGS-a: Freud je Klaru zadržao na kauču
  podnaslov: 'Taktička špijunaža nesvjesnog',

  // Asistenti i profesori koji patroliraju u Levelu 1 (dijele se redom stražarima)
  imenaStrazara: [
    'Asistent Pavlović',
    'Doc. Skinnerić',
    'Asistentica Jungić',
    'Prof. Piagetić',
    'Demonstrator Milgram',
    'Asistentica Ainsworth',
    'Doc. Bandurić',
    'Prof. Wundt-Horvat',
    'Dekan osobno',
  ],

  // Što stražar kaže kad te uhvati (nasumično)
  frazeStrazara: [
    '„Indeks na stol, kolega.“',
    '„Vi niste na popisu prisutnih.“',
    '„A kamo mi to idemo?“',
    '„Ovo ide u bilješke.“',
    '„Konzultacije su utorkom!“',
  ],

  // Radio pozivi. "kada" određuje trenutak:
  // start | skripta1..skripta6 | uhvacen (prvi put kad te uhvate) | stenara (ulazak) | alfa (početak borbe) | knjiznica (ulazak u knjižnicu)
  // skinner (početak borbe sa Skinnerom) | laboratorij (ulazak) | pavlov (početak borbe) | boss (ulazak kod Freuda)
  // dugaKosa: true crta portret s dugom kosom, kosa: '#rrggbb' zadaje boju kose (inače ovisi o imenu)
  radioPozivi: [
    { kada: 'start', ime: 'Robert',
      tekst: 'Marine, Robert ovdje. Ispit iz psihoanalize je za deset minuta, a tvoje skripte su razbacane po faksu. Skupi svih šest, a da te asistenti ne vide. Ako zagusti, uvuci se u KUTIJU: nitko nikad ne sumnja u kutiju. I čudno, Klara se od jutra ne javlja...' },
    { kada: 'skripta1', ime: 'Marko',
      tekst: 'Prva skripta! Usput, sretan rođendan, stari. 22 godine, a još se skrivaš u kutijama. Freud bi o tome napisao tri knjige i dvije fusnote.' },
    { kada: 'skripta2', ime: 'Robert',
      tekst: 'Druga! Asistenti hodaju uvijek istom rutom. KUCNI i dotrčat će na zvuk, kao Pavlovljevi psi na zvonce.' },
    { kada: 'skripta3', ime: 'Mama',
      tekst: 'Sine, jesi li jeo? Ne zovem zbog skripti, nego da ti čestitam rođendan! I obuci se toplije, na tom faksu je uvijek propuh.' },
    { kada: 'skripta4', ime: 'Robert',
      tekst: 'Četvrta! Ako ti još koja fali, pogledaj istočno krilo: iza šaltera studentske službe i u arhivu.' },
    { kada: 'skripta5', ime: 'Marko',
      tekst: 'Peta! Znaš da studentska služba radi od deset do jedanaest, a pauza im je od deset do jedanaest? Još jedna i gotov si.' },
    { kada: 'skripta6', ime: 'Marko',
      tekst: 'Imaš svih šest! Prije ispita ti treba kava, a najbliža je u Štenari. Odande kroz knjižnicu i laboratorij do dvorane. Kažu da danas ispituje osobno... ne smijem reći tko.' },
    { kada: 'skripta6', ime: 'Klara', dugaKosa: true, kosa: '#5e3b22',
      tekst: 'Marine?! Konačno! Freud me zaključao u dvoranu za ispit i posjeo na svoj kauč. Kaže da je moja analiza tek počela i da traje sedam godina. Dođi po mene, molim te!' },
    { kada: 'uhvacen', ime: 'Robert',
      tekst: 'Uhvatili su te? Sreća da su te samo upisali na popis prisutnih. Vraćaš se na zadnji checkpoint. Ovaj put manje samopouzdanja, više kartona.' },
    { kada: 'stenara', ime: 'Robert',
      tekst: 'Štenara. Ćukovi ne vole nove face, pa se ovdje više ne skrivaš, ovdje se tučeš. Crveno na podu znači da nešto upravo udara: rollaj kroz to. Isprobaj na lutki kraj aparata.' },
    { kada: 'alfa', ime: 'Marko',
      tekst: 'Alfa ćuko! Stalni gost od otvaranja i vođa čopora. Kad zavija, dozove ekipu, a u drugoj fazi kreće pogo.' },
    { kada: 'knjiznica', ime: 'Robert',
      tekst: 'Knjižnica. Tišina, molim. Negdje iza polica je DSM-5, a Skinner čeka iza magle.' },
    { kada: 'skinner', ime: 'Marko',
      tekst: 'Skinner! Povuci polugu: ispadne hrana koja liječi, ali on svaki put postane brži. Operantno uvjetovanje, a ti si štakor.' },
    { kada: 'laboratorij', ime: 'Robert',
      tekst: 'Laboratorij profesora Pavlova, zadnja prepreka prije dvorane. Ovdje je svatko uvjetovan, možda i ti.' },
    { kada: 'pavlov', ime: 'Marko',
      tekst: 'Pavlov! Dok zvonce zvoni, napad sigurno stiže. Ali kad krene gašenje, zvonce više ništa ne znači. Zdjele s hranom liječe.' },
    { kada: 'boss', ime: 'Marko',
      tekst: 'Unutra je Freud, a Klara je na njegovu kauču. Tri faze, kao tvoje raspoloženje u ispitnom roku. Idi po nju.' },
  ],

  // Kratki savjeti koji se pokažu jednom, kad se nešto prvi put dogodi
  savjeti: {
    kava: 'KAVA liječi. Šalice se pune kod aparata',
    novcici: 'Novčići se troše kod aparata za kavu',
    pssst: 'Ušutkan: par sekundi ne možeš udarati',
    smrt: 'Novčići su ostali na podu i čekaju te, ne gube se',
    odmor: 'Odmor vraća neprijatelje, a s njima i novčiće',
    faza: 'Novčići zarađeni u borbi ostaju tebi i nakon poraza',
    zadrska: 'Drži zamah: rollaj tek kad se crveno napuni',
    jaki: 'Desni klik / K: jaki napad. Drži za nabijeni',
    jakiDodir: 'JAKI: sporiji, jači udarac. Drži za nabijeni',
    slom: 'Na koljenima je! Udari za kritični udarac',
    sline: 'Psi sline na zvonce: sad ih udari!',
    pas: 'Pas spušta glavu: sad će skočiti',
  },

  // Što kažu gosti za šankom Štenare kad im priđeš (redom, ukrug)
  sankStenare: {
    leo: {
      ime: 'Leo',
      recenice: [
        'Marine! Sretan rođendan, stari. Plati pa ćemo ići.',
        'Al\' dobre ove gotičarke.',
        'Hladno ko u Štenari.',
        'Ćukovi vole da zavijaju, pazi se.',
        'Ja sam svratio samo na jednu. Prije tri sata.',
        'Alfa? Pusti ga, on je tu od otvaranja.',
        'Ispit? Sjedni malo, ispit neće pobjeći.',
      ],
    },
    sankerica: {
      ime: 'Šankerica',
      recenice: [
        'Kava je kod aparata. Ja samo perem čaše.',
        'Psi ne plaćaju. Nikad.',
        'Ne gledaj me tako, ova čaša je čista.',
      ],
    },
  },

  // Što Klara viče s kauča tijekom borbe
  klaraPovici: {
    start: 'Marine! Analizira me već tri sata! Spasi me!',
    faza2: 'Sad blokira! Zaobiđi ga s leđa!',
    faza3: 'Superego! Dva udarca pa bježi, ne budi pohlepan!',
    niskiHP: 'Marine, popij kavu! Molim te!',
    pobjeda: 'Moj heroj! Sretan rođendan!',
    ostalo: [
      'Možeš ti to!',
      'Roll, roll, ROLL!',
      'Kad izađemo odavde, ja častim tortu!',
      'Ne slušaj ga, tvoja mama je super!',
      'Pazi, crveno znači bježi!',
    ],
  },

  // Poruke na podu kod Freuda (prvih 5 je u predvorju, ostale u areni)
  porukeNaPodu: [
    'Pokušaj s rollanjem. Ali s osjećajem.',
    'Ispred: Id. Oprez s nagonima.',
    'Ovo je samo obrambeni mehanizam. Udari ga s leđa.',
    'Superego ne voli pohlepu. Dva udarca, pa bježi.',
    'Iza magle je Klara. Hrabro.',
    'Sretan 22. rođendan, legendo!',
    'Hm... kava?',
  ],

  // Freud pada i otkriva tko stoji iza svega
  freudZadnjeRijeci: [
    { ime: 'Freud', uzivo: true, tekst: 'Nisam ja... ja sam samo projekcija. Sve ovo je bio njegov... kontratransfer...' },
  ],
  // Pegla izlazi kroz vrata; {vrijeme} je koliko je trajala borba s Freudom
  peglaUvod: [
    { ime: 'Pegla', uzivo: true, tekst: 'Zapravo, Freuda si srušio za {vrijeme}. Ja bih brže.' },
    { ime: 'Pegla', uzivo: true, tekst: 'Freud je samo postavio dijagnozu. Ja sam Klaru primio na odjel.' },
    { ime: 'Robert', tekst: 'Marine... je li to PEGLA?!' },
    { ime: 'Pegla', uzivo: true, tekst: 'Zvao sam te četrnaest puta. Kad se nisi javio, morao sam biti kreativan.' },
  ],
  peglaZadnjeRijeci: [
    { ime: 'Pegla', uzivo: true, tekst: 'Čekaj... jesmo li sad bar prijatelji?' },
  ],
  klaraPoviciPegla: {
    start: 'PEGLA?! Znala sam da nešto ne valja s njim!',
    niskiHP: 'Marine, popij kavu! Ne daj mu da te ispegla!',
    pobjeda: 'Moj heroj! Tri sata mi je pričao o svojim alergijama!',
  },

  tekstSmrti: 'PAO SI ROK',

  zavrsnaCestitka: 'Sretan ti 22. rođendan! Skupio si skripte, prošao pored svih asistenata (uglavnom), u Štenari preživio Alfa ćuka, u knjižnici nadmudrio Skinnera, u laboratoriju ugasio Pavlovljevo zvonce, na usmenom srušio samog Freuda, a onda i Peglu, i spasio Klaru s kauča. Neka ti ova godina bude bez popravnih rokova, s puno dobre kave i još boljih ljudi oko tebe. Ponosni smo na tebe, čak i kad nas analiziraš.\n\nTvoja ekipa',
};

// Sve brojke za balans igre; tools/balans.html ih mjeri
const TUNING = {
  // --- Level 1: stealth ---
  igracBrzina: 88,          // px/s
  kutijaBrzina: 0.4,        // množitelj brzine u kutiji
  strazarBrzina: 40,        // patrola, px/s
  strazarJurnjava: 76,      // jurnjava, px/s (igrač je brži, ali ne puno)
  vidDomet: 112,            // duljina vidnog konusa, px (1 pločica = 20 px)
  vidKut: 34,               // pola širine konusa, stupnjevi
  vrijemeUocavanja: 0.5,    // s; manje = stražari brže primijete
  odustajanje: 3.0,         // s bez kontakta prije nego jurnjava prestane
  dometKucanja: 140,        // koliko daleko se čuje kucanje (J)

  // --- Štenara: prvi boss Alfa ćuko (ćukovi su u js/stenara-level.js, STEN_ENEMY) ---
  alfaHP: 340,
  alfaOkretanje: 1.8,
  alfaPauza: [0.6, 1.1],

  // --- Knjižnica: mini-boss Skinner (neprijatelji su u js/knjiznica-level.js, LIB_ENEMY) ---
  skinnerHP: 500,
  skinnerOkretanje: 2.2,    // rad/s; više = teže mu doći iza leđa
  skinnerPauza: [0.6, 1.1], // s između napada (dijeli se njegovom brzinom)
  skinnerUbrzanje: 0.15,    // koliko je Skinner brži nakon svakog povlačenja poluge
  peletLijeci: 30,

  // --- Laboratorij: mini-boss Pavlov (psi su u js/laboratorij-level.js, LAB_ENEMY) ---
  pavlovHP: 670,
  pavlovOkretanje: 2.0,
  pavlovPauza: [0.5, 1.0],
  zvonceNajava: 0.5,        // s zvonjave prije napada; u fazi 1 zvonce uvijek najavljuje napad
  gasenjePrazno: 0.35,      // faza 2: udio zvonjava bez napada
  gasenjeBezZvonca: 0.3,    // faza 2: udio napada bez zvonca
  psiSline: 1.4,            // s koliko psi sjede i sline na zvonce
  zdjelaLijeci: 30,
  zdjelaPunjenje: 18,       // s dok se prazna zdjela ponovno napuni

  // --- Freud ---
  bossHP: 970,
  bossSteta: 1.3,           // množitelj štete koju nanose bossovi i neprijatelji u knjižnici
  bossBrzinaNapada: 1.0,    // >1 = kraći wind-up (teže), <1 = duži (lakše)
  bossBrzinaKretanja: 1.0,
  bossOkretanje: 1.5,       // rad/s dok ne napada; više = teže mu doći iza leđa
  bossOkretanjeBlok: 1.2,   // rad/s dok blokira (Ego)
  bossNisanjenje: 5.0,      // rad/s kojim prati igrača tijekom wind-upa
  // Svaka klasa oružja ima svoju prednost: laka i srednja jače kritično i s leđa (preciznost),
  // teška i ogromna brže pune ravnotežu bossa (snaga). Šteta po udarcu je u WEAPON_DEF.
  klaseOruzja: {
    laka: { kriticni: 3.0, sLedja: 1.75, ravnoteza: 0.8 },
    srednja: { kriticni: 2.75, sLedja: 1.6, ravnoteza: 1.0 },
    'teška': { kriticni: 2.2, sLedja: 1.35, ravnoteza: 1.5 },
    ogromna: { kriticni: 2.0, sLedja: 1.3, ravnoteza: 1.8 },
  },

  // --- Souls mehanike svih bossova (js/bossovi.js) ---
  zadrska: { 1: [0, 0, 0.3, 0.55], 2: [0, 0.3, 0.55, 0.8], 3: [0, 0.3, 0.55, 0.8] }, // s koliko boss drži zamah, po fazi
  zadrskaKazna: 0.22,       // udarac u bossa dok drži zamah: zamah krene za ovoliko s
  nizovi: { 1: { 0: 3, 1: 2 }, 2: { 0: 2, 1: 3, 2: 1 }, 3: { 0: 1, 1: 3, 2: 2 } }, // težine za broj napada u nizu
  nizNajava: 0.85,          // napad u nizu ima kraću najavu...
  nizNajavaMin: 0.45,       // ...ali nikad kraću od ovoga (reakcija na mobitelu)
  ravnoteza: 0.3,           // dio max HP-a štete do loma ravnoteže
  slomTraje: 2.0,           // s na koljenima
  // Freud je završni boss: teže gubi ravnotežu, u fazi 1 udara 2 ili 3 puta i češće nastavlja nizom
  freudRavnoteza: 0.45,
  freudUdarci: [2, 3],
  freudNizovi: { 1: { 0: 1, 1: 3, 2: 1 }, 2: { 0: 2, 1: 3, 2: 1 }, 3: { 0: 1, 1: 3, 2: 2 } },

  // --- Pegla, pravi završni boss (js/pegla-level.js) ---
  peglaHP: 1000,
  peglaRavnoteza: 0.4,
  peglaNizovi: { 1: { 0: 1, 1: 3, 2: 1 }, 2: { 0: 1, 1: 3, 2: 2 }, 3: { 0: 1, 1: 3, 2: 2 } },
  peglaDoza: 3,             // toliko uboda špricom i Marin zaspe
  peglaSan: 1.0,          // s spavanja (udarac budi)
  peglaLokva: 0.55,         // množitelj brzine hoda u lokvi pljuvačke
  peglaTablete: 0.025,      // dio max HP-a koji vrati svaka pojedena tableta
  peglaMrak: 7,             // s trajanja KODA PLAVOG
  igracHP: 100,
  igracStamina: 100,
  staminaRegen: 48,         // po sekundi
  igracBrzinaBorba: 92,     // px/s
  rollStamina: 22,
  rollBrzina: 235,          // px/s
  rollIframe: [0.03, 0.34], // od-do sekunde rolla bez štete
  kavaPunjenja: 3,
  kavaLijeci: 45,
  // šteta, brzina i stamina pojedinog oružja su u WEAPON_DEF

  // --- napredak: novčići i nadogradnja kod aparata za kavu ---
  novciciPoSkripti: 10,
  razinaCijena: [60, 30],       // prva razina stoji 60 novčića, svaka iduća 30 više
  oruzjeCijena: [100, 180, 280], // nadogradnja oružja na +1, +2, +3
  hpPoRazini: 12,
  staminaPoRazini: 10,
  snagaPoRazini: 0.07,          // +7 % štete po razini snage
  oruzjePoRazini: 0.15,         // +15 % štete po nadogradnji oružja
  // bez farmanja nagrade bossova do Freuda daju ~700: 4 razine i oružje +2
  novciciAlfa: 60,
  novciciSkinner: 150,          // nagrada za pobjedu nad Skinnerom
  novciciPavlov: 160,
  novciciFreud: 300,            // nagrada za pobjedu nad Freudom
  novciciPegla: 300,
  // plaća se na svakom pokušaju, a izgubljena borba plaća i započetu fazu razmjerno šteti
  novciciFazaAlfa: 25,
  novciciFazaSkinner: 40,
  novciciFazaPavlov: 40,
  novciciFazaFreud: 60,
  novciciFazaPegla: 60,

  // --- New Game+: svaki novi krug množi ove vrijednosti (NG+1 = 1 + x, NG+2 = 1 + 2x ...) ---
  ngBossHP: 0.5,                // +50 % HP-a bossa po krugu
  ngBossSteta: 0.3,             // +30 % štete bossa po krugu
  ngStraze: 0.2,                // asistenti 20 % brže primjećuju i hodaju po krugu
};
