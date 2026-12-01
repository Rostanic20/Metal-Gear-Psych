/* =====================================================================
   1) CONFIG: svi osobni tekstovi na jednom mjestu
   ===================================================================== */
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
  // start | skripta1..skripta6 | uhvacen (prvi put kad te uhvate) | knjiznica (ulazak u knjižnicu)
  // skinner (početak borbe sa Skinnerom) | laboratorij (ulazak) | pavlov (početak borbe) | boss (ulazak kod Freuda)
  // dugaKosa: true crta portret s dugom kosom, kosa: '#rrggbb' zadaje boju kose (inače ovisi o imenu)
  radioPozivi: [
    { kada: 'start', ime: 'Robert',
      tekst: 'Marine, Robert ovdje, čuješ li me? Ispit iz psihoanalize počinje za deset minuta, a tvoje skripte su razbacane po cijelom faksu. Skupi svih šest, a da te asistenti ne vide. Ako zagusti, pritisni KUTIJA (na tipkovnici E) i uvuci se u kartonsku kutiju. Nitko nikad ne sumnja u kutiju. I čudno, Klara se od jutra ne javlja...' },
    { kada: 'skripta1', ime: 'Marko',
      tekst: 'Prva skripta! Usput, sretan rođendan, stari. 22 godine, a još se skrivaš u kutijama. Freud bi o tome napisao tri knjige i dvije fusnote.' },
    { kada: 'skripta2', ime: 'Robert',
      tekst: 'Druga! Jesi primijetio da asistenti hodaju uvijek istom rutom? Ako ti treba odvući pažnju, KUCNI (J) lupi o zid: na zvuk dotrče kao Pavlovljevi psi na zvonce. Klasično uvjetovanje.' },
    { kada: 'skripta3', ime: 'Mama',
      tekst: 'Sine, jesi li jeo? Ne zovem zbog skripti, nego da ti čestitam rođendan! I obuci se toplije, na tom faksu je uvijek propuh.' },
    { kada: 'skripta4', ime: 'Robert',
      tekst: 'Četvrta! Ako ti još koja fali, pogledaj istočno krilo: studentsku službu iza šaltera i arhiv. U arhivu te asistent između polica vidi tek kad izađeš u njegov red, zato pričekaj da prođe pa pretrči.' },
    { kada: 'skripta5', ime: 'Marko',
      tekst: 'Peta! Znaš da studentska služba radi od deset do jedanaest, a pauza im je od deset do jedanaest? Još jedna i gotov si.' },
    { kada: 'skripta6', ime: 'Marko',
      tekst: 'Imaš svih šest! Vrata dvorane gore u predvorju su otvorena, a do dvorane za ispit ide se kroz knjižnicu i laboratorij. Kažu da danas ispituje osobno... ne, ne smijem reći tko. Samo ponesi kavu. Puno kave.' },
    { kada: 'skripta6', ime: 'Klara', dugaKosa: true, kosa: '#5e3b22',
      tekst: 'Marine?! Konačno! Freud me zaključao u dvoranu za ispit i posjeo na svoj kauč. Kaže da je moja analiza tek počela i da traje sedam godina. Dođi po mene, molim te!' },
    { kada: 'uhvacen', ime: 'Robert',
      tekst: 'Uhvatili su te? Sreća da su te samo upisali na popis prisutnih. Vraćaš se na zadnji checkpoint. Ovaj put manje samopouzdanja, više kartona.' },
    { kada: 'knjiznica', ime: 'Robert',
      tekst: 'Marine, do dvorane za ispit, gdje Freud drži Klaru, ide se samo kroz knjižnicu i laboratorij. Ovdje se više ne skrivaš, ovdje se tučeš. NAPAD (J) udara, a s leđa udaraš jače. ROLL (Space) te provede kroz napad bez štete. KAVA (E) liječi, imaš tri šalice. Crveno na podu znači da nešto upravo udara. Kraj aparata je lutka za vježbu, isprobaj roll na njoj. I nema protrčavanja: prolaz u iduću prostoriju otvori se tek kad srušiš sve u ovoj.' },
    { kada: 'knjiznica', ime: 'Robert',
      tekst: 'Sve što srušiš ispusti novčiće. Trošiš ih kod aparata za kavu na ulazu: više HP-a, stamine, snage i jače oružje. Aparat ti je i checkpoint. Ako padneš, novčići ostaju gdje si pao (u borbi s bossom ispred magle), pa se vrati po njih prije nego opet padneš. Kad knjižničarka kaže "pssst", par sekundi ne možeš udarati. Negdje iza polica je DSM-5, a Skinner čeka iza magle.' },
    { kada: 'skinner', ime: 'Marko',
      tekst: 'Skinner! Vidiš onu polugu? Povuci je tipkom KAVA (E): ispadne kuglica hrane, pokupi je i dobiješ heal. Ali svaki put kad je povučeš, on postaje brži. Operantno uvjetovanje, samo što si ovaj put ti štakor.' },
    { kada: 'skinner', ime: 'Robert',
      tekst: 'I pazi: bossovi ponekad zadrže zamah. Ne rollaj odmah, čekaj da se crveno počne puniti. Udariš li ga dok drži, odmah ga pusti. Žuta traka ispod njegova zdravlja je ravnoteža: kad se napuni, padne na koljena i tvoj sljedeći udarac je kritičan.' },
    { kada: 'laboratorij', ime: 'Robert',
      tekst: 'Laboratorij profesora Pavlova, zadnja prepreka prije dvorane. Psi su brzi: kad spuste glavu i podignu rep, sad će skočiti, pa rollaj u stranu. I čuvaj se zvonca. Ovdje je svatko uvjetovan, možda i ti.' },
    { kada: 'pavlov', ime: 'Marko',
      tekst: 'Pavlov! Dok zvonce zvoni, sigurno slijedi napad, a psi na zvuk sjednu i sline, pa ih tad lako srušiš. Ali kad mu padne pola zdravlja, kreće gašenje: zvonce više ništa ne znači. Gledaj njega, ne zvonce. Zdjele s hranom liječe.' },
    { kada: 'boss', ime: 'Marko',
      tekst: 'Ispred dvorane je još jedan aparat za kavu, potroši novčiće dok možeš. Unutra je Freud, Gospodar Nesvjesnog, a Klara je zarobljena na njegovu kauču. Tri faze, kao tvoje raspoloženje u ispitnom roku. Kad mu se zavrte zvjezdice oko glave, otvoren je: udri. Idi po nju.' },
  ],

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

  tekstSmrti: 'PAO SI ROK',

  zavrsnaCestitka: 'Sretan ti 22. rođendan! Skupio si skripte, prošao pored svih asistenata (uglavnom), u knjižnici nadmudrio Skinnera, u laboratoriju ugasio Pavlovljevo zvonce, na usmenom srušio samog Freuda i spasio Klaru s njegova kauča. Neka ti ova godina bude bez popravnih rokova, s puno dobre kave i još boljih ljudi oko tebe. Ponosni smo na tebe, čak i kad nas analiziraš.\n\nTvoja ekipa',
};

/* =====================================================================
   2) TEŽINA: sve brojke za balans igre
   ===================================================================== */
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
  udaracSLedja: 1.5,        // množitelj štete za udarac s leđa

  // --- Souls mehanike svih bossova (js/bossovi.js) ---
  zadrska: { 1: [0, 0, 0.3, 0.55], 2: [0, 0.3, 0.55, 0.8], 3: [0, 0.3, 0.55, 0.8] }, // s koliko boss drži zamah, po fazi
  zadrskaKazna: 0.22,       // udarac u bossa dok drži zamah: zamah krene za ovoliko s
  nizovi: { 1: { 0: 3, 1: 2 }, 2: { 0: 2, 1: 3, 2: 1 }, 3: { 0: 1, 1: 3, 2: 2 } }, // težine za broj napada u nizu
  nizNajava: 0.85,          // napad u nizu ima kraću najavu...
  nizNajavaMin: 0.45,       // ...ali nikad kraću od ovoga (reakcija na mobitelu)
  ravnoteza: 0.3,           // dio max HP-a štete do loma ravnoteže
  slomTraje: 2.0,           // s na koljenima
  kriticni: 2.5,            // množitelj kritičnog udarca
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
  novciciSkinner: 80,           // nagrada za pobjedu nad Skinnerom
  novciciPavlov: 80,
  novciciFreud: 300,            // nagrada za pobjedu nad Freudom
  // za svaku fazu bossa koju srušiš: i neuspjeli pokušaj ostavi nešto za nadogradnju kod aparata
  novciciFazaSkinner: 20,
  novciciFazaPavlov: 20,
  novciciFazaFreud: 40,

  // --- New Game+: svaki novi krug množi ove vrijednosti (NG+1 = 1 + x, NG+2 = 1 + 2x ...) ---
  ngBossHP: 0.5,                // +50 % HP-a bossa po krugu
  ngBossSteta: 0.3,             // +30 % štete bossa po krugu
  ngStraze: 0.2,                // asistenti 20 % brže primjećuju i hodaju po krugu
};
