/* APEX OVERDRIVE — catalogue voitures, circuits, niveaux & sauvegarde */

export type BodyStyle = "coupe65" | "gt" | "proto" | "openwheel" | "drift80" | "jdm" | "classic" | "hyper" | "wedge";

/* Modèles 3D GLB (public/models/cars/) : une clé = une forme de carrosserie.
 * Le moteur charge ces modèles et retombe sur les carrosseries procédurales si un fichier manque.
 * 7 carrosseries réelles (optimisées via Blender) remplacent les modèles CC0 d'origine :
 * Cadillac CTS-V, Camaro SS, Porsche 911 GT3, BMW M6 GT3, Porsche 918 RSR,
 * Lamborghini Aventador SVJ et Lamborghini Terzo Millennio. */
export const CAR_MODELS: Record<string, string> = {
  black: "./models/cars/black-sports-car.glb",
  blue: "./models/cars/cadillac-cts-v.glb",
  cartoon: "./models/cars/cartoon-sports-car.glb",
  gray: "./models/cars/gray-sports-car.glb",
  gtrace: "./models/cars/bmw-m6-gt3.glb",
  rally: "./models/cars/low-poly-rally-car.glb",
  orange: "./models/cars/camaro-ss.glb",
  purple: "./models/cars/purple-sports-car.glb",
  red: "./models/cars/porsche-911-gt3.glb",
  silver: "./models/cars/lamborghini-aventador-svj.glb",
  concept: "./models/cars/lamborghini-terzo-millennio.glb",
  supercar: "./models/cars/porsche-918-rsr.glb",
  white: "./models/cars/white-sports-car.glb",
  yellow: "./models/cars/yellow-sports-car.glb",
  vintage: "./models/cars/vintage-sport-car.glb",
  ss6: "./models/cars/camaro-s6.glb",
  race01: "./models/cars/race-car-01.glb",
  caspita: "./models/cars/jiotto-caspita.glb",
  gt3r: "./models/cars/porsche-992-gt3-r.glb",
  mclaren: "./models/cars/mclaren-f1.glb",
  mx5: "./models/cars/mazda-mx5.glb",
  gt86: "./models/cars/gt86.glb",
  hw13: "./models/cars/hw13.glb",
  xj220: "./models/cars/jaguar-xj220.glb",
  cyberpunk: "./models/cars/cyberpunk.glb",
  hoonicorn: "./models/cars/hoonicorn.glb",
  luxury: "./models/cars/luxury-concept.glb",
};

export const RIVAL_MODELS = ["black", "red", "cartoon", "white", "yellow", "gray", "purple", "supercar", "blue", "gtrace", "orange", "rally", "silver", "concept", "vintage", "ss6", "race01", "caspita", "gt3r", "mclaren", "mx5", "gt86", "hw13", "xj220", "cyberpunk", "hoonicorn", "luxury"] as const;

export interface CarDef {
  id: string;
  name: string;
  style: BodyStyle;
  model: string; // clé dans CAR_MODELS
  painted?: boolean; // true si le joueur a appliqué une peinture personnalisée (teinte du modèle)
  price: number;
  unlockLevel: number;
  topSpeed: number; // m/s
  accel: number; // facteur
  grip: number; // facteur latAccel
  paint: number;
  paintCss: string;
  stripe: number | null;
  number: string;
  desc: string;
}

export const CARS: CarDef[] = [
  {
    id: "gt65", name: "APEX GT-65", style: "coupe65", model: "black", price: 0, unlockLevel: 1,
    topSpeed: 74, accel: 1.0, grip: 1.0,
    paint: 0x1b1c1f, paintCss: "#1b1c1f", stripe: 0xd8a01d, number: "65",
    desc: "La classique. Coupleuse, saine, pardonne beaucoup.",
  },
  {
    id: "mx5", name: "MX-5 SPEED", style: "jdm", model: "mx5", price: 2400, unlockLevel: 14,
    topSpeed: 72, accel: 0.98, grip: 1.16,
    paint: 0xe64aa2, paintCss: "#e64aa2", stripe: 0x1b1c1f, number: "39",
    desc: "Roadster de course léger comme une plume. Il vire à plat, sans jamais surprendre.",
  },
  {
    id: "veloce", name: "VELOCE S2", style: "gt", model: "red", price: 3000, unlockLevel: 20,
    topSpeed: 79, accel: 1.1, grip: 1.06,
    paint: 0xb01218, paintCss: "#d4262c", stripe: 0xf2f0e6, number: "22",
    desc: "GT moderne, châssis affûté, freins mordants.",
  },
  {
    id: "takumi", name: "TAKUMI T86", style: "drift80", model: "orange", price: 1250, unlockLevel: 8,
    topSpeed: 75.5, accel: 1.03, grip: 1.1,
    paint: 0xf1efe8, paintCss: "#f1efe8", stripe: 0x141a3a, number: "86",
    desc: "Coupé compact des années 80, bicolore. Légère, joueuse, faite pour glisser.",
  },
  {
    id: "gt86", name: "GT-86 DRIFT", style: "drift80", model: "gt86", price: 7200, unlockLevel: 34,
    topSpeed: 79, accel: 1.1, grip: 1.12,
    paint: 0xc01018, paintCss: "#d4262c", stripe: 0xf2f0e6, number: "86",
    desc: "Coupé rouge au moteur boxer posé en avant. Né pour glisser proprement.",
  },
  {
    id: "kaiju", name: "KAIJU R", style: "coupe65", model: "white", price: 8500, unlockLevel: 38,
    topSpeed: 84, accel: 1.2, grip: 1.14,
    paint: 0xe8e6dd, paintCss: "#e8e6dd", stripe: 0xd4262c, number: "08",
    desc: "Pony car préparée façon JDM. Vive en sortie de virage.",
  },
  {
    id: "sakura", name: "SAKURA RX", style: "jdm", model: "yellow", price: 4500, unlockLevel: 26,
    topSpeed: 80.5, accel: 1.12, grip: 1.1,
    paint: 0xc4121a, paintCss: "#d4161e", stripe: 0x14171c, number: "07",
    desc: "Coupé sport japonais rouge, phares escamotables. Rapide et très vive.",
  },
  {
    id: "lmx", name: "PROTO LMX", style: "proto", model: "gray", price: 10500, unlockLevel: 44,
    topSpeed: 85.5, accel: 1.22, grip: 1.2,
    paint: 0x9aa6b4, paintCss: "#9aa6b4", stripe: 0x1f4fd8, number: "16",
    desc: "Prototype d'endurance. Appui énorme, vitesse de pointe haute.",
  },
  {
    id: "classica", name: "CLASSICA GT", style: "classic", model: "purple", price: 6000, unlockLevel: 31,
    topSpeed: 80, accel: 1.14, grip: 1.1,
    paint: 0x6b1b24, paintCss: "#7a1e2a", stripe: null, number: "44",
    desc: "GT d'époque bordeaux, chromes et phares ronds. Élégante, noble à piloter.",
  },
  {
    id: "f78", name: "STRADA F-78", style: "gt", model: "gtrace", price: 15000, unlockLevel: 56,
    topSpeed: 89, accel: 1.3, grip: 1.24,
    paint: 0xf2c230, paintCss: "#f2c230", stripe: 0x111318, number: "78",
    desc: "Roues découvertes, zéro inertie. Exige une conduite propre.",
  },
  {
    id: "m427", name: "MUSCLE 427", style: "coupe65", model: "blue", price: 12500, unlockLevel: 50,
    topSpeed: 84, accel: 1.26, grip: 1.1,
    paint: 0x1f4fd8, paintCss: "#2f63ff", stripe: 0xf2f0e6, number: "42",
    desc: "V8 atmosphérique brutal. Glisse si vous la brusquez.",
  },
  {
    id: "hw13", name: "HW-13 STORM", style: "wedge", model: "hw13", price: 15500, unlockLevel: 54,
    topSpeed: 85, accel: 1.24, grip: 1.16,
    paint: 0xb9bdc4, paintCss: "#b9bdc4", stripe: 0x2472e8, number: "13",
    desc: "Prototype signé sur les palettes. Large, basse, aéro brutale du pare-chocs au diffuseur.",
  },
  {
    id: "aurora", name: "AURORA X", style: "hyper", model: "supercar", price: 19000, unlockLevel: 64,
    topSpeed: 90.5, accel: 1.32, grip: 1.22,
    paint: 0xf3f6fa, paintCss: "#f3f6fa", stripe: 0x1f6bff, number: "66",
    desc: "Hypercar futuriste blanche et bleue, bandeaux LED. Appui et vitesse de pointe.",
  },
  {
    id: "xj220", name: "XJ-220 '91", style: "hyper", model: "xj220", price: 21000, unlockLevel: 68,
    topSpeed: 91, accel: 1.3, grip: 1.18,
    paint: 0xdcdcd4, paintCss: "#dcdcd4", stripe: 0x1450a0, number: "220",
    desc: "Jaguar du record. V6 biturbo, pointe de flèche, intérieur cuir vert.",
  },
  {
    id: "v10", name: "HYPER V10", style: "gt", model: "silver", price: 22500, unlockLevel: 70,
    topSpeed: 90, accel: 1.3, grip: 1.2,
    paint: 0x101418, paintCss: "#101418", stripe: 0x2fae76, number: "10",
    desc: "Supercar hurlante. Le haut du panier, presque.",
  },
  {
    id: "vektor", name: "VEKTOR W", style: "wedge", model: "cartoon", price: 27000, unlockLevel: 76,
    topSpeed: 94, accel: 1.38, grip: 1.28,
    paint: 0x6d7076, paintCss: "#6d7076", stripe: 0x14171c, number: "80",
    desc: "Supercar en coin, prises d'air, énorme aileron. Brutale et précise.",
  },
  {
    id: "cyberpunk", name: "CYBER RUNNER", style: "wedge", model: "cyberpunk", price: 29000, unlockLevel: 78,
    topSpeed: 94, accel: 1.36, grip: 1.24,
    paint: 0x101216, paintCss: "#101216", stripe: 0x00e5ff, number: "20",
    desc: "Hypercar des rues de nuit. Carbone noir mat, phares néon, silence de turbine.",
  },
  {
    id: "or65", name: "LÉGENDE 65 OR", style: "coupe65", model: "concept", price: 32500, unlockLevel: 86,
    topSpeed: 95, accel: 1.4, grip: 1.3,
    paint: 0x141416, paintCss: "#141416", stripe: 0xffc02e, number: "65",
    desc: "La GT-65 ultime. Carbone, or, et rien d'autre.",
  },
  {
    id: "vintage", name: "VINTAGE GT", style: "classic", model: "vintage", price: 36000, unlockLevel: 88,
    topSpeed: 96, accel: 1.4, grip: 1.3,
    paint: 0x1e4d2b, paintCss: "#256037", stripe: 0xf2e9d8, number: "27",
    desc: "Sportive d'époque en vert racing, cuir et chrome. Élégance qui pique.",
  },
  {
    id: "ss6", name: "MUSCLE SS-6", style: "drift80", model: "ss6", price: 38000, unlockLevel: 90,
    topSpeed: 96, accel: 1.42, grip: 1.28,
    paint: 0xe05a1e, paintCss: "#e8621e", stripe: 0x15171a, number: "06",
    desc: "Muscle-car de course : gros V8, poison en courbe, volutes en sortie.",
  },
  {
    id: "hoonicorn", name: "HOONICORN 43", style: "coupe65", model: "hoonicorn", price: 39000, unlockLevel: 87,
    topSpeed: 95, accel: 1.46, grip: 1.1,
    paint: 0x14161a, paintCss: "#14161a", stripe: 0x76d20a, number: "43",
    desc: "Mustang 65 à 1400 ch et roues arrière directrices. La gymkhana pure : elle part en fumée.",
  },
  {
    id: "race01", name: "PROTO R-01", style: "gt", model: "race01", price: 40000, unlockLevel: 91,
    topSpeed: 97, accel: 1.42, grip: 1.34,
    paint: 0xe8e8ec, paintCss: "#eceff2", stripe: 0x1f4fd8, number: "01",
    desc: "Prototype de course couvert. Appui monstrueux, pneus chauds en deux virages.",
  },
  {
    id: "caspita", name: "CASPITA '89", style: "hyper", model: "caspita", price: 42000, unlockLevel: 92,
    topSpeed: 98, accel: 1.44, grip: 1.3,
    paint: 0xcfd3d8, paintCss: "#d3d7dc", stripe: 0xd81f2a, number: "89",
    desc: "F1 homologuée route, 1989. Douze cylindres dans une bouteille de champagne.",
  },
  {
    id: "gt3r", name: "911 GT3-R", style: "gt", model: "gt3r", price: 44000, unlockLevel: 94,
    topSpeed: 98, accel: 1.45, grip: 1.35,
    paint: 0x9aa0a8, paintCss: "#a4aab2", stripe: 0xd81f2a, number: "92",
    desc: "La bête des coupes. Freinage au dernier moment, corde parfaite, toujours.",
  },
  {
    id: "mclaren", name: "F1 1993", style: "hyper", model: "mclaren", price: 46000, unlockLevel: 96,
    topSpeed: 100, accel: 1.46, grip: 1.34,
    paint: 0xf2601c, paintCss: "#f2661c", stripe: 0x0f1115, number: "93",
    desc: "Le Graal. V12 central, poste trois places, la plus rapide de sa décennie.",
  },
  {
    id: "luxury", name: "AURA CONCEPT", style: "gt", model: "luxury", price: 58000, unlockLevel: 99,
    topSpeed: 101, accel: 1.48, grip: 1.36,
    paint: 0xc8ccd2, paintCss: "#c8ccd2", stripe: null, number: "01",
    desc: "Le concept ultime. Barre LED pleine largeur, carène d'argent, rien à prouver.",
  },
];

/* ------------------------------ circuits ------------------------------ */

export interface Theme {
  fog: number;
  zenith: number;
  mid: number;
  horizon: number;
  sun: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  label: string;
}

export type Env = "city" | "coast" | "mountain" | "desert" | "forest";

export interface TrackDef {
  id: string;
  name: string;
  style: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
  pts: [number, number][];
  scale: number; // facteur de taille du circuit
  theme: Theme;
  env: Env;
  radars: { at: number; limit: number }[]; // at = fraction du tour
  width?: number; // demi-largeur de piste (m)
  shortcut?: boolean; // des embranchements latéraux discrets existent (gains ou pertes de temps, non signalés)
  layouts?: { name: string; pts: [number, number][] }[]; // multi-parcours : plusieurs tracés de formes différentes sur la même map (grands circuits ≥ 4 km)
  autoStart?: boolean; // le départ est placé sur la plus longue ligne droite
  startAt?: number; // fraction du tour où placer le départ (utilisé quand autoStart est false)
  tunnels?: { a: number; b: number }[]; // portions couvertes (fractions du tour)
  minRadius?: number; // rayon de courbure minimal autorisé (épingles réelles serrées ; défaut 22 m)
  cliffs?: { a: number; b: number; side: 1 | -1 | 0 }[]; // parois rocheuses le long de la piste
  mesh?: string; // GLB du décor réel (circuits invités) : remplace route et décors procéduraux
}

const DUSK: Theme = {
  fog: 0xb98a6a, zenith: 0x3c5f98, mid: 0xc9907a, horizon: 0xffc08a,
  sun: 0xffd29a, sunIntensity: 3.0, hemiSky: 0xa9bce0, hemiGround: 0x6a7a4a, label: "CRÉPUSCULE",
};
const GOLDEN: Theme = {
  fog: 0xd2a870, zenith: 0x4a74b8, mid: 0xe0b078, horizon: 0xffdc98,
  sun: 0xffe2a8, sunIntensity: 3.3, hemiSky: 0xb6c6e6, hemiGround: 0x7a8450, label: "HEURE DORÉE",
};
const OVERCAST: Theme = {
  fog: 0xb4c0c8, zenith: 0x7890a8, mid: 0xa8b8c4, horizon: 0xdbe6ea,
  sun: 0xf0f4f6, sunIntensity: 2.1, hemiSky: 0xc4d0dc, hemiGround: 0x6a7a54, label: "COUVERT",
};
const BLUEHOUR: Theme = {
  fog: 0x4d6590, zenith: 0x1c2c58, mid: 0x4660a0, horizon: 0x7e98cc,
  sun: 0xb4c8f0, sunIntensity: 1.4, hemiSky: 0x8aa0d0, hemiGround: 0x4a5a44, label: "HEURE BLEUE",
};
const DAWN: Theme = {
  fog: 0xc89a92, zenith: 0x4a5a90, mid: 0xd09aa0, horizon: 0xffc8a8,
  sun: 0xffcaa8, sunIntensity: 2.6, hemiSky: 0xb4b4d0, hemiGround: 0x6a7a54, label: "AURORE",
};
const DAY: Theme = {
  fog: 0xbcd4ea, zenith: 0x2f78d0, mid: 0x8ec0ec, horizon: 0xe6f2fc,
  sun: 0xfff4e0, sunIntensity: 3.2, hemiSky: 0xcfe0f5, hemiGround: 0x7b8a58, label: "JOUR",
};

export const TRACKS: TrackDef[] = [
  {
    id: "club", name: "CLUB CIRCUIT", style: "CLASSIQUE", difficulty: 1, theme: DAY, env: "city", scale: 1.65,
    pts: [
      [-150, -70], [-30, -74], [70, -70], [135, -58], [170, -18], [160, 30],
      [118, 52], [78, 40], [58, 78], [96, 108], [84, 142], [40, 150],
      [8, 128], [-40, 146], [-96, 152], [-150, 140], [-182, 104], [-160, 62],
      [-184, 22], [-186, -28], [-170, -58],
    ],
    radars: [{ at: 0.62, limit: 140 }],
  },
  {
    id: "lac", name: "LAC NOIR", style: "TECHNIQUE", difficulty: 2, theme: OVERCAST, env: "coast", scale: 1.75,
    pts: [
      [-160, -60], [-40, -80], [60, -66], [120, -80], [172, -46], [150, 6],
      [96, 10], [70, 52], [120, 84], [104, 132], [44, 140], [10, 106],
      [-36, 140], [-110, 148], [-168, 116], [-150, 66], [-188, 30], [-176, -16],
    ],
    radars: [{ at: 0.3, limit: 130 }, { at: 0.78, limit: 120 }],
  },
  {
    id: "plateau", name: "PLATEAU", style: "RAPIDE", difficulty: 2, theme: GOLDEN, env: "mountain", scale: 1.85,
    pts: [
      [-180, -80], [0, -88], [150, -78], [190, -20], [168, 40], [60, 52],
      [20, 90], [60, 132], [0, 158], [-90, 140], [-140, 158], [-190, 120],
      [-160, 60], [-196, 0],
    ],
    radars: [{ at: 0.12, limit: 170 }],
  },
  {
    id: "epingle", name: "L'ÉPINGLE", style: "SINUEUX", difficulty: 3, theme: BLUEHOUR, env: "city", scale: 1.65,
    pts: [
      [-150, -76], [-20, -70], [80, -82], [150, -56], [140, -4], [86, 8],
      [120, 48], [92, 96], [30, 78], [-6, 118], [40, 150], [-30, 158],
      [-96, 130], [-70, 88], [-130, 80], [-112, 34], [-176, 22], [-186, -34],
    ],
    radars: [{ at: 0.5, limit: 110 }],
  },
  {
    id: "delta", name: "DELTA", style: "CHICANES", difficulty: 3, theme: DAWN, env: "desert", scale: 1.75,
    pts: [
      [-170, -70], [-60, -84], [40, -66], [140, -84], [186, -30], [150, 22],
      [90, 4], [60, 44], [110, 78], [70, 122], [10, 96], [-40, 132],
      [-110, 110], [-90, 62], [-150, 52], [-186, 0], [-160, -34],
    ],
    radars: [{ at: 0.42, limit: 120 }, { at: 0.86, limit: 130 }],
  },
  {
    id: "serpent", name: "LE SERPENT", style: "ENCHAÎNEMENTS", difficulty: 4, theme: DUSK, env: "forest", scale: 1.75,
    pts: [
      [-160, -70], [-50, -84], [30, -60], [110, -84], [178, -52], [158, 4],
      [100, 22], [128, 66], [78, 98], [112, 138], [50, 156], [0, 120],
      [-56, 152], [-120, 128], [-100, 84], [-160, 86], [-150, 40], [-190, 4],
      [-162, -30],
    ],
    radars: [{ at: 0.68, limit: 115 }],
  },
  {
    id: "arene", name: "L'ARÈNE", style: "STADE", difficulty: 4, theme: BLUEHOUR, env: "city", scale: 1.55,
    pts: [
      [-140, -80], [0, -64], [140, -80], [180, -20], [130, 20], [176, 60],
      [140, 116], [70, 90], [40, 140], [-30, 150], [-60, 100], [-130, 128],
      [-176, 78], [-130, 40], [-184, 0], [-150, -40],
    ],
    radars: [{ at: 0.24, limit: 125 }, { at: 0.72, limit: 125 }],
  },
  {
    id: "sud", name: "GRAND SUD", style: "VITESSE", difficulty: 5, theme: GOLDEN, env: "coast", scale: 1.95,
    pts: [
      [-190, -60], [-20, -90], [120, -70], [196, -30], [170, 40], [90, 30],
      [70, 80], [130, 110], [80, 152], [-10, 130], [-70, 158], [-150, 140],
      [-196, 90], [-150, 40], [-198, -6],
    ],
    radars: [{ at: 0.08, limit: 180 }, { at: 0.55, limit: 130 }],
  },
];

/* ------------------------- circuits réels (invités) -------------------------
 * 9 circuits à la géométrie réelle (7 avec GLB optimisé dans public/models/tracks/,
 * Spa et Catalogne tracés procéduralement d'après la géométrie réelle),
 * insérés dans la carrière aux niveaux 14, 28, 42, 56, 70, 84, 92, 95 et 98.
 * pts = ligne de course tracée sur le mesh (mêmes coordonnées que le GLB, y=0 plat). */

export const REAL_TRACKS: TrackDef[] = [
  {
    id: "silverlake", name: "SILVER LAKE", style: "BURNOUT", difficulty: 3, theme: DAY, env: "coast", scale: 1,
    mesh: "./models/tracks/burnout-silver-lake.glb",
    pts: [[148.38,31.49],[136.65,8],[127.17,-15.98],[116.58,-39.77],[102.75,-61.84],[91.6,-85.27],[73.52,-106.37],[59.92,-129.26],[40.01,-148.38],[20.57,-168.23],[2.77,-188.88],[-12.08,-204.23],[-39.83,-199.07],[-62.45,-201.57],[-88.49,-196.82],[-109.92,-211.91],[-123.32,-235.53],[-148.81,-234.75],[-147.3,-206.98],[-165.82,-211.43],[-193.76,-207.16],[-211.74,-188.17],[-193.49,-169.89],[-179.11,-148.85],[-175.73,-122.3],[-177.45,-95.45],[-165.5,-73.01],[-158.01,-46.74],[-163.1,-24.4],[-158.62,1.25],[-151.17,26.28],[-143.55,51.16],[-125.86,72.46],[-105.33,90.37],[-84.85,110.07],[-70.09,130.9],[-59.21,154.63],[-40.74,175.04],[-22.29,196.25],[-13.63,220.85],[2.35,241.79],[21.11,262.74],[48.38,267.04],[74.13,271.85],[94.91,257.38],[104.15,234.45],[100.24,206.93],[91.37,186],[79.83,182.29],[82.91,156.5],[105.16,149.13],[129.93,156.98],[147.69,178.11],[165.86,198.23],[178.68,221.15],[190.72,244.17],[213.5,256.74],[239.29,262.82],[244.42,237.84],[250.67,213.22],[254.92,184.64],[265.67,161.91],[271.35,136.17],[281.23,113.36],[286.75,86.44],[273.2,69.92],[248.98,61.58],[223.92,53.25],[198.78,46.15],[172.72,40.36]],
    radars: [{ at: 0.5, limit: 160 }],
    width: 10,
    autoStart: true,
  },
  {
    id: "mushroom", name: "MUSHROOM CITY", style: "KART", difficulty: 2, theme: DAY, env: "city", scale: 1,
    mesh: "./models/tracks/mushroom-city.glb",
    pts: [[-216.1,-10.4],[-123.6,-8.9],[-24.4,-8.9],[61.4,-8.9],[123.6,-8.9],[172.4,-18.5],[216.1,-34],[264.9,-52.5],[277.5,-42.2],[272.3,-25.9],[253.1,-15.5],[222,-6.7],[185,-3],[153.9,0],[92.5,1.5],[49.6,0],[34,-8.9],[27.4,-37],[24.4,-74],[0,-91],[-49.6,-94],[-98.4,-94],[-135.4,-89.5],[-151,-74],[-156.9,-55.5],[-192.4,-29.6],[-196.1,-7.4],[-188.7,5.9],[-170.2,8.9],[-148,-8.9]],
    radars: [{ at: 0.5, limit: 130 }],
    width: 9,
    autoStart: true,
  },
  {
    id: "bushido", name: "BUSHIDO PEAK", style: "MONTAGNE", difficulty: 4, theme: GOLDEN, env: "mountain", scale: 1,
    mesh: "./models/tracks/burnout-bushido-peak.glb",
    pts: [[-39,-792],[-21,-798],[-6,-804],[12,-807],[30,-813],[45,-822],[63,-828],[78,-837],[96,-843],[114,-843],[132,-840],[150,-840],[168,-843],[186,-846],[204,-846],[219,-840],[228,-822],[234,-807],[240,-789],[255,-777],[270,-771],[288,-768],[306,-765],[324,-765],[342,-765],[360,-768],[372,-783],[378,-789],[372,-771],[369,-753],[360,-738],[357,-720],[354,-702],[351,-684],[348,-666],[348,-648],[345,-630],[345,-612],[345,-594],[342,-576],[345,-558],[345,-540],[345,-522],[348,-504],[354,-489],[357,-471],[348,-477],[336,-486],[321,-498],[309,-510],[297,-525],[294,-543],[294,-561],[288,-576],[273,-582],[255,-585],[237,-582],[219,-576],[210,-561],[201,-546],[186,-534],[171,-522],[162,-510],[153,-492],[144,-477],[129,-468],[111,-462],[93,-462],[87,-474],[93,-492],[96,-510],[96,-528],[90,-546],[84,-561],[78,-579],[72,-597],[66,-612],[60,-630],[51,-645],[36,-654],[18,-663],[0,-666],[-15,-669],[-33,-678],[-45,-690],[-54,-705],[-57,-723],[-54,-741],[-54,-759],[-48,-777]],
    radars: [{ at: 0.4, limit: 150 }],
    width: 5,
    autoStart: true,
  },
  {
    id: "worldrace", name: "WORLD RACE", style: "HOT WHEELS", difficulty: 4, theme: DUSK, env: "desert", scale: 1,
    mesh: "./models/tracks/hot-wheels-world-race.glb",
    pts: [[-230.4,-57.9],[-205.8,-61.6],[-182.1,-66.3],[-155.9,-66.8],[-132.2,-64.2],[-116.5,-49.5],[-109.7,-28.5],[-100.8,-17],[-91.8,-28.5],[-69.4,-58.3],[-74.5,-75.8],[-52.7,-99.7],[-63,-112.5],[-58.8,-122],[-45.6,-126.2],[-32.5,-122],[-19.4,-109.9],[-8.9,-94.1],[0,-75.8],[8.4,-62.6],[14.8,-54.8],[9.6,-47.9],[47.6,-40.2],[42,-36.4],[50.4,-47.4],[64.6,-51.6],[77.8,-45.3],[81.9,-32.7],[73.5,-22.2],[60.9,-17.5],[62,-7.5],[63.6,10.9],[62,31.9],[59.9,50.2],[46.2,54.4],[27.9,55.5],[14.8,55.5],[-6.2,64.9],[-27.2,76.5],[-50.9,87],[-71.9,93.3],[-87.6,98.5],[-96.6,108],[-101.8,118.5],[-108.6,110.6],[-121.8,93.3],[-137.5,84.4],[-158.5,81.7],[-179.5,82.8],[-195.2,85.4],[-210,97.5],[-220.5,111.1],[-222.5,123.7],[-215.2,128],[-208.4,119.5],[-212,105.4],[-220.5,91.2],[-238.8,88.3],[-264,73.7],[-268.9,34.7],[-266.1,24],[-275,5.6],[-278.2,-12.8],[-274,-28.5],[-267.2,-40.1],[-259.3,-47.9],[-253,-53.7],[-258.2,-62.6],[-254,-74.7],[-245.1,-78.9],[-236.2,-74.7],[-231.5,-66.3]],
    radars: [{ at: 0.6, limit: 150 }],
    width: 16,
    autoStart: true,
  },
  {
    id: "rio", name: "RIO DE JANEIRO", style: "URBAIN", difficulty: 3, theme: GOLDEN, env: "city", scale: 1,
    mesh: "./models/tracks/rio-de-janeiro.glb",
    pts: [[-207.6,-5.4],[-196.6,-5.4],[-185.6,-4.8],[-174.8,-3.6],[-163.8,-1.8],[-153.0,-0.8],[-156.6,-1.0],[-167.4,-2.4],[-178.4,-4.0],[-189.4,-4.8],[-200.2,-5.6],[-211.2,-5.0],[-222.0,-2.8],[-232.8,-1.0],[-241.8,-6.0],[-241.0,-15.0],[-232.6,-21.4],[-221.6,-21.8],[-210.6,-21.8],[-199.6,-21.6],[-188.6,-21.2],[-177.6,-20.8],[-166.8,-21.0],[-155.8,-21.4],[-144.8,-22.4],[-133.8,-23.2],[-124.0,-27.4],[-114.0,-31.8],[-103.6,-35.2],[-94.0,-40.2],[-85.2,-46.8],[-76.2,-52.6],[-68.6,-60.4],[-60.2,-67.6],[-50.4,-66.4],[-52.2,-73.8],[-47.8,-83.4],[-44.6,-94.0],[-39.6,-103.6],[-34.0,-112.8],[-28.8,-122.4],[-33.0,-116.0],[-37.6,-106.2],[-41.0,-96.0],[-46.8,-86.6],[-51.8,-77.0],[-47.6,-67.6],[-38.0,-62.6],[-27.0,-62.0],[-16.4,-64.6],[-5.4,-64.4],[3.4,-58.6],[9.0,-49.4],[7.8,-38.6],[3.4,-28.6],[7.0,-18.8],[14.6,-11.0],[5.8,-14.0],[-4.6,-17.4],[-15.2,-19.4],[-26.2,-19.6],[-34.8,-26.2],[-38.6,-36.2],[-38.2,-47.2],[-41.0,-57.6],[-48.4,-65.4],[-58.4,-68.8],[-67.4,-62.6],[-75.8,-55.2],[-84.0,-48.0],[-92.6,-41.2],[-102.8,-37.4],[-112.4,-32.2],[-122.6,-28.2],[-132.2,-23.4],[-143.2,-22.6],[-154.0,-21.6],[-165.0,-21.0],[-176.0,-20.8],[-187.0,-21.2],[-198.0,-21.4],[-209.0,-21.8],[-220.0,-21.8],[-231.0,-21.8],[-240.2,-16.4],[-243.0,-7.2],[-234.4,-1.2],[-223.6,-2.2],[-213.0,-4.8],[-202.0,-5.6],[-191.0,-5.0],[-180.0,-4.4],[-169.2,-2.8],[-158.4,-0.6],[-148.0,3.2],[-138.6,8.6],[-128.6,12.8],[-121.6,21.2],[-113.8,29.0],[-105.8,36.4],[-97.8,44.2],[-97.6,55.0],[-100.4,65.6],[-101.8,76.6],[-104.2,87.0],[-110.0,96.2],[-119.2,102.2],[-127.8,109.0],[-132.8,118.4],[-136.8,128.4],[-137.0,139.4],[-134.4,149.8],[-127.8,158.6],[-119.4,165.8],[-110.4,171.8],[-99.4,172.2],[-89.0,169.2],[-78.0,169.6],[-67.6,172.6],[-56.8,171.6],[-46.0,169.4],[-35.0,168.8],[-24.0,168.8],[-14.4,173.2],[-7.8,181.8],[-5.0,192.2],[0.0,202.0],[4.4,211.4],[13.0,218.4],[23.4,221.0],[34.2,221.4],[33.2,221.2],[22.2,221.0],[12.0,217.8],[3.6,210.6],[-0.4,201.0],[-4.0,190.8],[-8.4,180.8],[-15.4,172.4],[-25.2,168.6],[-36.2,168.8],[-47.2,169.6],[-57.8,172.0],[-68.8,172.6],[-79.2,169.2],[-90.2,169.4],[-100.6,172.4],[-111.4,171.4],[-120.4,165.0],[-128.6,157.6],[-135.0,148.8],[-137.0,138.2],[-136.6,127.2],[-132.2,117.4],[-125.4,108.6],[-117.8,101.2],[-108.6,95.2],[-104.2,85.4],[-104.4,74.4],[-100.8,64.2],[-97.4,53.8],[-98.8,43.2],[-106.8,35.6],[-115.8,29.8],[-123.6,21.8],[-131.8,14.6],[-140.4,7.8],[-150.0,2.6],[-160.4,-1.2],[-171.2,-3.2],[-182.0,-4.6],[-193.0,-5.0]],
    radars: [{ at: 0.35, limit: 140 }],
    width: 10,
    autoStart: true,
  },
  {
    id: "neige", name: "COL ENNEIGÉ", style: "NEIGE", difficulty: 4, theme: OVERCAST, env: "mountain", scale: 1,
    mesh: "./models/tracks/snowy-mountain-road.glb",
    pts: [[87.7,-294.6],[69.3,-300.9],[51.3,-308.2],[33.7,-316.6],[16.3,-326.1],[-0.8,-336.4],[-17.6,-347.6],[-34.3,-359.4],[-50.8,-371.8],[-67.1,-384.5],[-83.5,-397.3],[-85.7,-399.5],[-87.9,-401.6],[-90.0,-403.8],[-92.2,-405.8],[-94.4,-407.9],[-97.5,-411],[-100.4,-414.1],[-103.1,-416.9],[-105.7,-419.4],[-107.8,-421.8],[-110.4,-424.6],[-113.2,-427],[-116.8,-428.9],[-119.8,-429.7],[-123.6,-429.4],[-127.0,-428.1],[-129.3,-425.8],[-130.7,-422.3],[-131.1,-419],[-130.8,-415.4],[-129.2,-412.1],[-127.3,-409.8],[-124.9,-407.8],[-122.0,-405.3],[-119.8,-403.3],[-117.3,-400.8],[-114.6,-397.8],[-111.6,-394.5],[-108.3,-390.8],[-104.9,-386.8],[-101.3,-382.6],[-87.3,-362.8],[-75.8,-345.6],[-64.7,-328.3],[-54.0,-310.9],[-44.1,-293.3],[-34.9,-275.5],[-26.7,-257.6],[-19.5,-239.3],[-13.5,-220.9],[-8.5,-202.1],[-4.8,-183.1],[-2.1,-163.8],[-0.6,-144.3],[-0.1,-124.6],[-0.5,-104.6],[-1.7,-84.4],[-3.7,-64.1],[-6.1,-43.6],[-8.9,-23.1],[-11.9,-2.6],[-12.6,0.4],[-13.4,3.4],[-14.3,6.3],[-14.9,9.3],[-15.6,12.2],[-16.7,16.5],[-17.9,20.5],[-19.0,24.3],[-19.9,27.7],[-20.9,30.8],[-22.0,34.5],[-22.8,38.1],[-22.6,42.1],[-21.7,45.1],[-19.6,48.2],[-16.8,50.6],[-13.6,51.4],[-9.9,50.9],[-6.8,49.6],[-3.9,47.5],[-1.8,44.5],[-0.8,41.6],[-0.3,38.5],[0.5,34.8],[1.1,31.9],[2.0,28.5],[3.3,24.7],[4.6,20.4],[6.2,15.7],[8.0,10.7],[9.8,5.5],[19.9,-16.4],[29.1,-35],[38.5,-53.3],[48.2,-71.3],[58.5,-88.7],[69.3,-105.5],[80.8,-121.6],[93.0,-136.9],[105.9,-151.4],[119.7,-165],[134.3,-177.8],[149.6,-189.7],[165.8,-200.8],[182.6,-211.2],[200.1,-220.8],[218.2,-229.8],[236.8,-238.3],[255.7,-246.4],[274.9,-254.2],[294.2,-261.9],[297.2,-262.8],[300.1,-263.6],[303.1,-264.3],[306.0,-265.3],[308.8,-266.1],[313.1,-267.2],[317.2,-268.2],[321.0,-269.2],[324.5,-270.1],[327.6,-270.8],[331.3,-271.6],[334.8,-272.8],[338.2,-275],[340.4,-277.3],[342.0,-280.7],[342.7,-284.2],[341.8,-287.4],[339.4,-290.4],[336.8,-292.4],[333.5,-293.8],[329.9,-294.1],[326.9,-293.6],[324.0,-292.5],[320.4,-291.3],[317.5,-290.4],[314.1,-289.5],[310.2,-288.7],[305.8,-287.7],[301.0,-286.7],[295.8,-285.8],[290.3,-284.7],[266.3,-282.5],[245.6,-281.1],[225.0,-280.1],[204.6,-279.6],[184.4,-279.8],[164.5,-280.8],[144.8,-282.7],[125.4,-285.6],[106.4,-289.5]],
    radars: [{ at: 0.55, limit: 120 }],
    width: 4,
    minRadius: 8.5,
    autoStart: true,
  },
  {
    id: "spa", name: "SPA-FRANCORCHAMPS", style: "CIRCUIT", difficulty: 5, theme: DAY, env: "forest", scale: 1,
    pts: [[896.2,-884.8],[924.4,-815.9],[937.9,-768.2],[955.4,-670],[979.8,-472],[1006.7,-354],[1012.4,-307.1],[1009.2,-259.8],[977.1,-110.3],[963.3,155.8],[950.3,229.2],[930.2,301.2],[723.1,943.5],[704.8,988.4],[680.4,1026.5],[579.7,1108.1],[509.2,1198],[470.7,1220.3],[425,1230.7],[351,1234.6],[226.3,1235.1],[157.2,1224.8],[124.4,1204.5],[115.4,1190.3],[112.7,1174.8],[116.4,1159.4],[126.3,1145.7],[160.4,1126.7],[252.4,1112.5],[294,1098.2],[325.8,1070.1],[347.7,1030],[395.7,889.3],[482.4,681.9],[497.4,635.5],[503.1,589.2],[500.7,566.8],[494.3,545.3],[470.5,506.6],[435.2,475.6],[392.8,454.3],[346.7,445.1],[299.9,448.8],[232.5,475],[2.1,623.3],[-63.2,649.1],[-105.9,647.9],[-125.9,640.5],[-216.2,574.1],[-257,561.6],[-301.9,565.1],[-440.2,613.5],[-484.6,619.4],[-523.8,608.7],[-540.4,596.3],[-554.7,580],[-576.8,539.1],[-594.6,469.3],[-592.5,423.3],[-586.1,401.6],[-562.5,362.3],[-528.9,329.3],[-461.2,281.8],[-415.7,260.6],[-307.8,237.2],[-208.9,225.9],[-134.4,227.2],[39.5,242.4],[138,235.3],[185.5,222.5],[253.3,192.3],[317.4,153.9],[376.5,109.5],[409.2,74.1],[442.9,10.4],[493.9,-182],[517.3,-253],[602.8,-432],[637.2,-487.6],[630,-477.9],[625.6,-481],[637.5,-525.2],[796,-939.8],[813.5,-971.8],[822.4,-979.6],[841.4,-975.2],[862.7,-947.4]],
    radars: [{ at: 0.2, limit: 290 }, { at: 0.35, limit: 100 }, { at: 0.85, limit: 280 }, { at: 0.95, limit: 100 }],
    width: 7,
    minRadius: 17,
    autoStart: false,
    startAt: 0.9589,
  },
  {
    id: "catalunya", name: "CATALUNYA", style: "CIRCUIT", difficulty: 5, theme: DAY, env: "mountain", scale: 1,
    pts: [[642.4,105.5],[635.7,122.7],[626.6,138.2],[614.9,151.5],[600.9,162.5],[584.8,170.8],[567.2,176.7],[529.1,182.8],[469.5,184.4],[-370.4,180.4],[-410.3,179.8],[-448.8,176.5],[-466.5,172.5],[-482.5,166.2],[-496.3,157.1],[-507.9,145.3],[-535.7,100.5],[-557.8,72.0],[-587.1,49.1],[-636.7,18.8],[-665.2,-6.0],[-676.2,-20.7],[-684.7,-36.9],[-690.1,-54.3],[-692.4,-72.3],[-691.6,-90.5],[-687.6,-108.5],[-680.8,-125.7],[-671.4,-141.8],[-659.6,-156.5],[-630.5,-181.1],[-614.0,-190.9],[-578.8,-205.5],[-560.6,-210.5],[-523.5,-216.6],[-466.0,-219.4],[-346.7,-218.5],[-308.4,-214.4],[-290.9,-209.7],[-275.4,-202.7],[-262.8,-192.9],[-253.8,-180.6],[-249.0,-166.3],[-248.6,-151.0],[-252.7,-135.5],[-260.8,-121.0],[-272.3,-108.1],[-286.5,-97.5],[-302.9,-89.2],[-339.5,-79.2],[-378.7,-75.6],[-457.8,-73.3],[-493.2,-67.1],[-507.3,-61.0],[-517.6,-52.5],[-523.1,-41.9],[-523.4,-29.8],[-518.7,-16.8],[-509.8,-3.8],[-483.0,21.0],[-433.6,53.8],[-398.5,72.1],[-361.7,86.1],[-323.3,94.7],[-284.1,98.3],[-246.3,95.9],[-229.1,91.5],[-213.8,84.4],[-200.8,74.5],[-190.2,61.7],[-181.6,46.6],[-151.2,-23.0],[-131.6,-57.2],[-85.8,-122.4],[-60.0,-151.5],[-45.6,-163.8],[-30.1,-173.9],[-13.5,-181.3],[4.2,-185.9],[22.7,-187.9],[61.1,-185.9],[119.3,-174.6],[156.2,-162.5],[173.1,-154.2],[202.9,-132.2],[241.6,-90.6],[269.3,-64.0],[300.8,-40.7],[420.2,31.2],[453.3,46.4],[468.1,50.2],[480.6,50.1],[490.0,45.8],[495.9,37.3],[497.9,25.1],[496.3,10.3],[491.4,-5.7],[483.8,-21.9],[473.8,-37.3],[424.4,-90.9],[414.8,-104.6],[408.8,-118.9],[407.2,-133.3],[410.3,-147.0],[417.9,-158.8],[429.4,-167.9],[444.0,-173.7],[460.6,-176.0],[478.6,-175.3],[516.0,-167.4],[571.5,-146.9],[604.4,-127.7],[618.1,-115.6],[629.6,-101.7],[638.4,-85.9],[644.8,-68.6],[651.1,-31.0],[651.1,48.3],[646.8,87.1],[642.4,105.5]],
    radars: [{ at: 0.06, limit: 300 }, { at: 0.24, limit: 290 }, { at: 0.72, limit: 290 }, { at: 0.88, limit: 180 }],
    width: 7,
    minRadius: 15,
    autoStart: false,
    startAt: 0.1125,
  },
  {
    id: "apexring", name: "APEX RING", style: "CIRCUIT", difficulty: 2, theme: DAY, env: "forest", scale: 1,
    mesh: "./models/tracks/apex-ring.glb",
    pts: [[0, -100], [100, -100], [100, 100], [-100, 100]],
    radars: [{ at: 0.45, limit: 170 }],
    width: 10,
    autoStart: true,
  },
];

/* niveaux (0-based) de la carrière où les circuits réels remplacent les circuits générés */
export const REAL_LEVELS = [13, 27, 41, 55, 69, 83, 91, 94, 97];

/* ------------------------------ niveaux ------------------------------ */

export const TOTAL_LEVELS = 100;

export interface LevelDef {
  index: number; // 0-based
  track: TrackDef;
  laps: number;
  aiSkill: number;
  aiSpeed: number;
  boss?: boolean; // niveau boss : duel contre un seul adversaire
}

/* ---- circuits générés : courbe polaire (jamais auto-sécante) + épingles + tunnels + falaises ---- */

const THEMES = { DUSK, GOLDEN, OVERCAST, BLUEHOUR, DAWN, DAY };
const SERIES_THEMES: (keyof typeof THEMES)[][] = [
  ["DAY", "GOLDEN"], ["BLUEHOUR", "DAY"], ["DAY", "OVERCAST"], ["OVERCAST", "DAWN"], ["GOLDEN", "DAWN"],
  ["DAY", "DUSK"], ["BLUEHOUR", "BLUEHOUR"], ["DAWN", "OVERCAST"], ["GOLDEN", "BLUEHOUR"], ["BLUEHOUR", "GOLDEN", "DAWN"],
];
const NAMES: Record<Env, string[]> = {
  city: ["PORT-NEUF", "GARE NORD", "QUAI SUD", "ARSENAL", "TOUR ÉCLAIR", "MÉTROPOLE", "VIADUC", "PLACE ROUGE", "BOURSE", "DOCKS"],
  coast: ["CAP FERRAT", "CORNICHE", "PHARE BLEU", "BAIE D'OR", "RIVAGE", "FALAISES", "ÎLE VERTE", "MARINA", "LA JETÉE", "CALANQUES"],
  mountain: ["COL DU VENT", "GRAND TUNNEL", "PIC NOIR", "VALLÉE HAUTE", "LA CORNICHE", "GLACIER", "REFUGE", "CRÊTE", "GORGES", "COL DES ÉCLATS"],
  desert: ["DUNES", "MESA ROUGE", "OASIS", "CANYON", "SALINES", "PISTE OCRE", "MIRAGE", "RELAIS", "CARAVANE", "ERG"],
  forest: ["SOUS-BOIS", "CLAIRIÈRE", "SAPINIÈRE", "RIVIÈRE", "MOUSSE", "LES CHÊNES", "BRUME", "SENTIER", "CASCADE", "TOURBIÈRE"],
};
const ROMAN = ["", " II", " III", " IV", " V", " VI", " VII", " VIII", " IX", " X"];

function mulberry(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const genCache = new Map<number, TrackDef>();

type Pt = [number, number];
type Arche = "L" | "U" | "T" | "ZIG" | "TRI" | "POLY" | "CROSS" | "OVAL" | "BLOB" | "TRAP" | "KITE" | "S" | "DIA" | "HAIR";
const ARCHES: Arche[] = ["L", "U", "T", "ZIG", "TRI", "POLY", "CROSS", "OVAL", "BLOB", "TRAP", "KITE", "S", "DIA", "HAIR"];
const ARCHE_LABEL: Record<Arche, string> = {
  L: "EN L", U: "EN U", T: "EN T", ZIG: "ZIGZAG", TRI: "TRIANGLE", POLY: "POLYGONE", CROSS: "CROISÉ", OVAL: "OVALE",
  BLOB: "SINUEUX", TRAP: "TRAPÈZE", KITE: "CERF-VOLANT", S: "EN S", DIA: "LOSANGE", HAIR: "ÉPINGLES",
};

/** Polygones simples (jamais auto-sécants) : coordonnées normalisées, mises à l'échelle ensuite. */
function polygonFor(arch: Arche, rnd: () => number): { v: Pt[]; round: number[] } {
  const r = (a: number, b: number) => a + (b - a) * rnd();
  let v: Pt[];
  let round: number[] | null = null;
  switch (arch) {
    case "L": {
      const W = r(260, 340), H = r(240, 320), w2 = r(0.4, 0.6) * W, h1 = r(0.38, 0.55) * H;
      v = [[0, 0], [W, 0], [W, h1], [w2, h1], [w2, H], [0, H]];
      break;
    }
    case "U": {
      const W = r(300, 380), H = r(240, 300), a = r(0.3, 0.4) * W, h = r(0.4, 0.6) * H;
      v = [[0, 0], [W, 0], [W, H], [W - a, H], [W - a, h], [a, h], [a, H], [0, H]];
      break;
    }
    case "T": {
      const W = r(320, 400), H = r(260, 320), bar = r(0.34, 0.44) * H, st = r(0.3, 0.4) * W;
      v = [[0, 0], [W, 0], [W, bar], [(W + st) / 2, bar], [(W + st) / 2, H], [(W - st) / 2, H], [(W - st) / 2, bar], [0, bar]];
      break;
    }
    case "ZIG": {
      const u = r(100, 130);
      v = [[0, 0], [3 * u, 0], [3 * u, u * 0.95], [4.2 * u, u * 0.95], [4.2 * u, 2.2 * u], [1.1 * u, 2.2 * u], [1.1 * u, 1.25 * u], [0, 1.25 * u]];
      break;
    }
    case "TRI": {
      v = [[0, 0], [r(330, 420), r(-20, 20)], [r(120, 220), r(240, 330)]];
      round = [0.22, 0.22, 0.22];
      break;
    }
    case "POLY": {
      const n = 5 + Math.floor(rnd() * 3);
      const ang: number[] = [];
      for (let i = 0; i < n; i++) ang.push(((i + rnd() * 0.5) / n) * Math.PI * 2);
      v = ang.map((a) => { const rr = r(150, 240); return [Math.cos(a) * rr, Math.sin(a) * rr * 0.85] as Pt; });
      break;
    }
    case "CROSS": {
      const A = r(110, 140), B = r(55, 75);
      v = [[B, A], [B, B], [A, B], [A, -B], [B, -B], [B, -A], [-B, -A], [-B, -B], [-A, -B], [-A, B], [-B, B], [-B, A]];
      break;
    }
    case "OVAL": {
      const W = r(340, 440), H = r(130, 190);
      v = [[0, 0], [W, 0], [W, H], [0, H]];
      round = [0.42, 0.42, 0.42, 0.42];
      break;
    }
    case "TRAP": {
      const W = r(380, 460), H = r(200, 260), t = r(0.15, 0.3) * W;
      v = [[0, 0], [W, 0], [W - t, H], [t, H]];
      round = [0.2, 0.2, 0.24, 0.24];
      break;
    }
    case "KITE": {
      const W = r(300, 380), H = r(300, 380);
      v = [[0, 0], [W, H * 0.22], [W * 0.5, H], [-W * 0.35, H * 0.45]];
      round = [0.2, 0.24, 0.2, 0.24];
      break;
    }
    case "S": {
      // double hook : deux bras opposés reliés par une traversée centrale
      const W = r(340, 430), H = r(230, 300), a = r(0.28, 0.42) * W, h = r(0.4, 0.6) * H, d = r(0.3, 0.45) * H;
      v = [[0, 0], [W, 0], [W, h], [a, h], [a, h + d], [W - a, h + d], [W - a, H], [0, H]];
      break;
    }
    case "DIA": {
      // losange allongé, un côté pincé pour casser la symétrie
      const W = r(360, 460), H = r(220, 300), p = r(0.55, 0.8);
      v = [[0, H * 0.5], [W * 0.5, H * (1 - p)], [W, H * 0.5], [W * 0.5, H * p * 0.5 + H * 0.25]];
      round = [0.16, 0.3, 0.16, 0.3];
      break;
    }
    case "HAIR": {
      // enchaînement de deux épingles à cheveux face à face
      const W = r(320, 400), H = r(260, 340), a = r(0.24, 0.36) * W, h1 = r(0.55, 0.7) * H, h2 = r(0.2, 0.32) * H;
      v = [[0, 0], [W, 0], [W, h1], [W - a, h1], [W - a, h2], [a, h2], [a, h1], [0, h1]];
      break;
    }
    default:
      v = [[0, 0]];
  }
  if (!round) round = v.map(() => r(0.09, 0.2));
  return { v, round };
}

function blobPoints(rnd: () => number, t: number, nHair: number, attempt: number): Pt[] {
  const a = 1 - attempt * 0.07;
  const R = 230 + rnd() * 50;
  const harm = [2, 3, 4, 5, 7].map((k) => ({ k, amp: ((0.05 + 0.1 * t + rnd() * 0.06) / (k * 0.5)) * a, ph: rnd() * Math.PI * 2 }));
  const hairs = Array.from({ length: nHair }, (_, h) => ({
    th: ((h + 0.3 + rnd() * 0.4) / nHair) * Math.PI * 2,
    H: R * (0.2 + 0.2 * rnd()) * (rnd() < 0.62 ? 1 : -0.7) * a,
    sg: 0.15 - 0.045 * t - rnd() * 0.012,
  }));
  const pts: Pt[] = [];
  const M = 64;
  for (let j = 0; j < M; j++) {
    const th = (j / M) * Math.PI * 2;
    let rr = 1;
    for (const h of harm) rr += h.amp * Math.cos(h.k * th + h.ph);
    rr *= R;
    for (const h of hairs) {
      let d = Math.abs(th - h.th) % (Math.PI * 2);
      if (d > Math.PI) d = Math.PI * 2 - d;
      rr += h.H * Math.exp(-((d / h.sg) ** 2));
    }
    rr = Math.max(80, rr);
    pts.push([rr * Math.cos(th), rr * Math.sin(th) * 0.72]);
  }
  return pts;
}

/** Chanfreine chaque sommet (plus la valeur est petite, plus le virage est serré) et ajoute des
 *  points intermédiaires légèrement courbés sur les longues lignes droites. */
function roundPolygon(v: Pt[], round: number[], rnd: () => number, bow: number): Pt[] {
  const out: Pt[] = [];
  const n = v.length;
  for (let i = 0; i < n; i++) {
    const p = v[(i + n - 1) % n], c = v[i], q = v[(i + 1) % n];
    const k = round[i];
    const a: Pt = [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k];
    const b: Pt = [c[0] + (q[0] - c[0]) * k, c[1] + (q[1] - c[1]) * k];
    out.push(a, b);
    // points intermédiaires sur l'arête c -> q
    const len = Math.hypot(q[0] - c[0], q[1] - c[1]);
    const extra = Math.floor(len / 150);
    for (let e = 1; e <= extra; e++) {
      const f = e / (extra + 1);
      const nx = -(q[1] - c[1]) / len, nz = (q[0] - c[0]) / len;
      const off = (rnd() - 0.5) * 2 * bow;
      out.push([c[0] + (q[0] - c[0]) * f + nx * off, c[1] + (q[1] - c[1]) * f + nz * off]);
    }
  }
  return out;
}

function genTrack(i: number): TrackDef {
  const cached = genCache.get(i);
  if (cached) return cached;
  const si = seriesOfLevel(i);
  const ser = SERIES[si];
  const t = i / (TOTAL_LEVELS - 1);
  const rnd = mulberry(1000 + i * 7919);
  const env: Env = si === 9 ? (["mountain", "coast", "city", "desert", "forest"] as Env[])[i % 5] : ser.env;
  const themeList = SERIES_THEMES[si];
  const theme = THEMES[themeList[Math.floor(rnd() * themeList.length)]];
  const difficulty = Math.max(1, Math.min(5, 1 + Math.floor(t * 5.4))) as 1 | 2 | 3 | 4 | 5;
  const width = env === "mountain" ? 9.2 + rnd() * 1.3 : env === "forest" ? 9.8 + rnd() * 1.5 : 10.5 + rnd() * 2.6;
  const BAR = width + 6;
  const SEP = BAR * 2 + 12; // séparation minimale (m) entre deux portions éloignées du tracé

  /* archétype : permutation propre à chaque bloc de 11 niveaux => deux niveaux voisins ne se ressemblent jamais */
  const block = Math.floor((i - 8) / ARCHES.length);
  const prng = mulberry(777 + block * 131);
  const perm = ARCHES.slice();
  for (let k = perm.length - 1; k > 0; k--) { const j = Math.floor(prng() * (k + 1)); [perm[k], perm[j]] = [perm[j], perm[k]]; }
  const arche = perm[(i - 8) % ARCHES.length];
  const nHair = t < 0.1 ? 0 : t < 0.35 ? 1 : t < 0.65 ? 2 : 3;
  const target = 3300 + rnd() * 800 + t * 1500; // longueur de tour visée (m)
  const shortcut = rnd() < 0.75;

  let pts: Pt[] = [];
  let ok = false;
  for (let attempt = 0; attempt < 24 && !ok; attempt++) {
    let cand: Pt[];
    if (arche === "BLOB") cand = blobPoints(rnd, t, nHair, attempt % 12);
    else {
      const poly = polygonFor(arche, rnd);
      const tight = 1 - Math.min(0.5, t * 0.6 + attempt * 0.0); // + le niveau monte, + les coins se resserrent
      const rr = poly.round.map((k) => Math.max(0.06, k * (0.7 + 0.5 * tight)));
      cand = roundPolygon(poly.v, rr, rnd, 14 + t * 14);
    }
    // miroir + rotation aléatoires
    const ang = rnd() * Math.PI * 2;
    const flip = rnd() < 0.5 ? -1 : 1;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    cand = cand.map(([x, z]) => { const fx = x * flip; return [fx * ca - z * sa, fx * sa + z * ca] as Pt; });
    // longueur brute puis mise à l'échelle sur la longueur visée
    let len = 0;
    for (let k = 0; k < cand.length; k++) len += Math.hypot(cand[(k + 1) % cand.length][0] - cand[k][0], cand[(k + 1) % cand.length][1] - cand[k][1]);
    const S = target / len;
    cand = cand.map(([x, z]) => [Math.round(x * S), Math.round(z * S)] as Pt);
    // validation : portions éloignées (en abscisse curviligne) à plus de SEP l'une de l'autre
    const dense: Pt[] = [];
    for (let k = 0; k < cand.length; k++) {
      const a = cand[k], b = cand[(k + 1) % cand.length];
      const seg = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 12));
      for (let e = 0; e < seg; e++) dense.push([a[0] + ((b[0] - a[0]) * e) / seg, a[1] + ((b[1] - a[1]) * e) / seg]);
    }
    const F = dense.length;
    let good = true;
    for (let p = 0; p < F && good; p++) {
      for (let q = p + 1; q < F; q++) {
        const gap = Math.min(q - p, F - (q - p));
        if (gap < F * 0.1) continue;
        if (Math.hypot(dense[p][0] - dense[q][0], dense[p][1] - dense[q][1]) < SEP) { good = false; break; }
      }
    }
    pts = cand;
    ok = good;
  }
  if (!ok) {
    // repli : forme sinueuse douce, toujours valide
    let cand = blobPoints(mulberry(9000 + i), 0.2, 0, 8);
    let len = 0;
    for (let k = 0; k < cand.length; k++) len += Math.hypot(cand[(k + 1) % cand.length][0] - cand[k][0], cand[(k + 1) % cand.length][1] - cand[k][1]);
    const S = target / len;
    cand = cand.map(([x, z]) => [Math.round(x * S), Math.round(z * S)] as Pt);
    pts = cand;
  }

  const radars: TrackDef["radars"] = [{ at: 0.2 + rnd() * 0.25, limit: 110 + Math.floor(rnd() * 5) * 12 }];
  if (t > 0.3) radars.push({ at: 0.62 + rnd() * 0.25, limit: 110 + Math.floor(rnd() * 5) * 12 });

  const tunnels: { a: number; b: number }[] = [];
  const nTun = env === "mountain" ? 2 : si >= 2 && rnd() < 0.5 ? 1 : 0;
  for (let k = 0; k < nTun; k++) {
    const len = 0.06 + rnd() * 0.05;
    const a0 = ((k + 0.15 + rnd() * 0.5) / Math.max(1, nTun)) * 0.92 + 0.04;
    tunnels.push({ a: a0, b: Math.min(0.98, a0 + len) });
  }
  const cliffs: { a: number; b: number; side: 1 | -1 | 0 }[] = [];
  const nCl = env === "mountain" ? 3 : env === "coast" ? 1 : 0;
  for (let k = 0; k < nCl; k++) {
    const a0 = rnd();
    cliffs.push({ a: a0, b: a0 + 0.1 + rnd() * 0.08, side: rnd() < 0.34 ? 0 : rnd() < 0.5 ? 1 : -1 });
  }
  let nth = 0;
  for (let j = 8; j < i; j++) {
    const sj = seriesOfLevel(j);
    const ej: Env = sj === 9 ? (["mountain", "coast", "city", "desert", "forest"] as Env[])[j % 5] : SERIES[sj].env;
    if (ej === env) nth++;
  }
  const names = NAMES[env];
  const tr: TrackDef = {
    id: `gen${i}`,
    name: names[nth % names.length] + ROMAN[Math.floor(nth / names.length) % ROMAN.length],
    style: ARCHE_LABEL[arche] + (tunnels.length ? " · TUNNEL" : ""),
    difficulty, theme, env, scale: 1, width, pts, radars, autoStart: true, tunnels, cliffs, shortcut,
  };
  genCache.set(i, tr);
  return tr;
}

/* un niveau boss tous les 10 niveaux (10, 20, ... 100) : duel contre 1 seul pilote */
export const isBoss = (i: number): boolean => i % 10 === 9;
export const BOSSES: { name: string; css: string; color: number }[] = [
  { name: "LE CADET", css: "#e8e2d0", color: 0xe8e2d0 }, { name: "MADAME VOLT", css: "#4aa3ff", color: 0x4aa3ff },
  { name: "BARON ROUGE", css: "#c0392b", color: 0xc0392b }, { name: "LA LYNX", css: "#2fc7a0", color: 0x2fc7a0 },
  { name: "SULTAN", css: "#e8a823", color: 0xe8a823 }, { name: "FANTÔME", css: "#9aa4b5", color: 0x9aa4b5 },
  { name: "NÉON KID", css: "#d84bd8", color: 0xd84bd8 }, { name: "TITAN", css: "#5d6b7d", color: 0x5d6b7d },
  { name: "ORAGE", css: "#6a5cf0", color: 0x6a5cf0 }, { name: "LÉGENDE APEX", css: "#ff2b33", color: 0xff2b33 },
];
export const bossOf = (i: number) => BOSSES[Math.min(BOSSES.length - 1, Math.floor(i / 10))];

export function levelDef(i: number): LevelDef {
  /* les 8 premiers circuits dessinés à la main sont agrandis (plus longs, plus larges) et ont un raccourci dès le 4e ;
     9 niveaux de la carrière sont des circuits réels (Spa et Catalogne tracés d'après la géométrie réelle) */
  const realIdx = REAL_LEVELS.indexOf(i);
  const base: TrackDef = realIdx >= 0
    ? REAL_TRACKS[realIdx]
    : i < TRACKS.length
    ? { ...TRACKS[i], scale: TRACKS[i].scale * 1.55, width: 10.5 + (i % 3) * 0.8, shortcut: i >= 3 }
    : genTrack(i);
  /* multi-parcours : sur les grands circuits (≥ 4 km), chaque niveau du même circuit
     emprunte un tracé différent tracé sur la même map (déterministe par niveau) */
  const lay = base.layouts?.[i % base.layouts.length];
  const track: TrackDef = lay
    ? { ...base, name: `${base.name} · ${lay.name}`, pts: lay.pts }
    : base;
  const t = i / (TOTAL_LEVELS - 1);
  const aiSkill = Math.min(0.995, 0.86 + t * 0.15);
  const aiSpeed = 62 + t * 16;
  const laps = i < 20 ? 1 : i < 50 ? 2 : 3; // niveaux 1-20 : 1 tour · 21-50 : 2 tours · 51-100 : 3 tours
  return { index: i, track, laps, aiSkill: isBoss(i) ? Math.min(0.997, aiSkill + 0.03) : aiSkill, aiSpeed, boss: isBoss(i) };
}

export interface RivalDef {
  name: string;
  css: string;
  color: number;
  mult: number; // vitesse relative au joueur
}

export const RIVALS: RivalDef[] = [
  { name: "M. VERNAY", css: "#f0ede2", color: 0xf0ede2, mult: 1.12 },
  { name: "L. COSTA", css: "#ffb020", color: 0xffb020, mult: 1.08 },
  { name: "K. ITO", css: "#2fae76", color: 0x2fae76, mult: 1.05 },
  { name: "S. DUBOIS", css: "#4a9fe8", color: 0x4a9fe8, mult: 1.02 },
  { name: "R. TANAKA", css: "#ff7a2f", color: 0xff7a2f, mult: 0.99 },
  { name: "A. MORETTI", css: "#e04a8a", color: 0xe04a8a, mult: 0.97 },
  { name: "J. KOWALSKI", css: "#38d0c0", color: 0x38d0c0, mult: 0.95 },
];

export const RIVAL_STYLES = ["coupe65", "drift80", "gt", "jdm", "classic", "hyper", "wedge", "proto"] as const;

export const RIVAL_NAMES = RIVALS.map((r) => r.name);
export const RIVAL_CSS = RIVALS.map((r) => r.css);
export const PILOTS = RIVALS.length + 1;

/* ------------------------------ réglages de l'IA ------------------------------
 * L'IA est calée sur LA VOITURE DU JOUEUR (même vitesse de pointe, même accélération) puis
 * progresse du niveau 1 au niveau 40. Tous les curseurs sont ici : (valeur niveau 1 -> niveau 40).
 *  - pace*          : fraction de la vitesse du joueur (0.90 = 10 % moins vite au niveau 1)
 *  - cornerGrip*    : vitesse en virage (m/s²) ; plus c'est haut, plus l'IA freine tard
 *  - assist*        : ajustement dynamique face au joueur (rattrape/lève le pied, max ±assist)
 *  - duelExtraAssist: bonus du rival n°1 (M. VERNAY), qui se bat avec le joueur
 *  - rivalSpread    : écart de rythme entre rivaux (0 = tous identiques, 1 = écart d'origine)
 * Mesuré en simulation (pilote auto) : écart joueur/rivaux ≈ 5 % au niveau 1, ≈ 1 % au niveau 20,
 * ≈ 0 % au niveau 30-40. */
export const AI_TUNING = {
  paceStart: 0.9,
  paceEnd: 1.0,
  cornerGripStart: 24,
  cornerGripEnd: 50,
  assistStart: 0.057,
  assistEnd: 0.012,
  duelExtraAssist: 0.02,
  rivalSpread: 0.35,
} as const;

/* ------------------------------ économie ------------------------------ */

export function starsForRace(pos: number, level: number): number {
  if (isBoss(level)) return pos === 1 ? 3 : 0; // boss : tout ou rien
  return starsForPosition(pos);
}

export const REPLAY_RATE = 0.05; // course déjà validée en 3 étoiles : 5 % du gain
export const DAMAGE_BLOCK = 70; // au-delà, impossible de courir sans réparer

export function starsForPosition(pos: number): number {
  return pos === 1 ? 3 : pos === 2 ? 2 : pos === 3 ? 1 : 0;
}

export function payoutFor(pos: number, level: number): number {
  if (isBoss(level)) return pos === 1 ? (160 + level * 7) * 2 : 28 + level;
  // économie resserrée : chaque victoire compte davantage, les voitures se méritent
  return pos === 1 ? 160 + level * 7 :
    pos === 2 ? 100 + level * 4 :
    pos === 3 ? 60 + level * 3 :
    28 + level;
}

export const RADAR_FINE = 150;

/* ------------------------------ sauvegarde ------------------------------ */

export type TouchMode = "buttons" | "auto" | "gyro";
export type Lang = "fr" | "en" | "es" | "pt";

export interface Settings {
  music: number; // 0..1
  sound: number; // 0..1
  blur: boolean;
  camera: "behind" | "up";
  quality: "medium" | "high";
  lang: Lang;
  tiltSens: number; // sensibilité de l'inclinaison du téléphone, 0.2..1.6
  hudCompact: boolean; // HUD allégé : écart adversaires masqué
  leftHanded: boolean; // commandes tactiles inversées (main gauche)
  colorSafe: boolean; // palette adaptée au daltonisme (vert → bleu)
}

export interface SaveData {
  credits: number;
  stars: number[]; // par niveau, 0..3
  bestPos: number[]; // 0 = non terminé
  unlocked: number; // nombre de niveaux débloqués (1..40)
  owned: string[];
  selected: string;
  touchMode: TouchMode;
  tutorialDone: boolean;
  damage: Record<string, number>; // état 0..100 par voiture
  settings: Settings;
  daily: { last: string; streak: number }; // dernier jour réclamé (AAAA-MM-JJ) et série en cours
  redeemed: string[];
  bestMs: number[]; // meilleur temps total par niveau (0 = aucun)
  upgrades: Record<string, number[]>; // [moteur, pneus, aéro] niveaux 0..5 par voiture
  chapters: string[]; // récompenses de chapitre réclamées, ex. "3:20"
  paints: Record<string, number>; // peinture choisie par voiture (0 = d'origine)
  gems: number; // diamants : monnaie rare, sert à acheter les peintures
  paintsOwned: number[]; // index de peintures déjà achetées (payables une seule fois)
  sig?: string; // empreinte anti-triche des champs d'économie (recalculée à chaque sauvegarde)
}

export function repairCost(damage: number): number {
  return Math.round(damage * 8);
}

const KEY = "apex-trackday-save-v2";

export function defaultSave(): SaveData {
  return {
    credits: 0,
    stars: Array(TOTAL_LEVELS).fill(0),
    bestPos: Array(TOTAL_LEVELS).fill(0),
    unlocked: 1,
    owned: ["gt65", "sakura"],
    selected: "gt65",
    touchMode: "gyro",
    tutorialDone: false,
    damage: {},
    settings: { music: 0.8, sound: 0.9, blur: true, camera: "behind", quality: "high", lang: "fr", tiltSens: 0.6, hudCompact: false, leftHanded: false, colorSafe: false },
    daily: { last: "", streak: 0 },
    redeemed: [],
    bestMs: Array(TOTAL_LEVELS).fill(0),
    upgrades: {},
    chapters: [],
    paints: {},
    gems: 2,
    paintsOwned: [],
  };
}

/* Anti-triche : les champs d'économie sont signés (cyrb53 + sel) à chaque sauvegarde.
   Une sauvegarde éditée à la main dans le localStorage est détectée au chargement
   et son économie est remise à zéro (réglages et préférences conservés). */
const SIG_SALT = "apx.v3!eco#";

function canonical(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return Object.keys(o).sort().map((k) => [k, canonical(o[k])]);
  }
  return v;
}

function economySignature(s: SaveData): string {
  const payload = JSON.stringify([
    s.credits, s.gems, s.stars, s.bestPos, s.bestMs, s.unlocked,
    [...s.owned].sort(), s.selected, s.chapters, s.redeemed,
    canonical(s.paints), [...new Set(s.paintsOwned)].sort((a, b) => a - b), canonical(s.upgrades), canonical(s.damage),
  ]);
  return cyrb53(payload + SIG_SALT).toString(36);
}

const clampN = (v: unknown, lo: number, hi: number, dflt: number): number =>
  typeof v === "number" && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : dflt;
const clampArr = (src: unknown, base: number[], lo: number, hi: number, int = true): number[] =>
  base.map((v, i) => {
    const x = Array.isArray(src) ? src[i] : undefined;
    const n = clampN(x, lo, hi, v);
    return int ? Math.round(n) : n;
  });
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
export const MAX_CREDITS = 9_999_999;

/** Toute donnée lue dans le stockage local est considérée comme non fiable : types et bornes sont revalidés. */
export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultSave();
    const d = JSON.parse(raw) as Partial<SaveData>;
    if (!d || typeof d !== "object") return defaultSave();
    const base = defaultSave();
    const tm = d.touchMode;
    const ids = new Set(CARS.map((c) => c.id));
    const owned = Array.isArray(d.owned) ? d.owned.filter((x) => typeof x === "string" && ids.has(x)) : [];
    if (!owned.includes("gt65")) owned.unshift("gt65");
    if (!owned.includes("sakura")) owned.push("sakura"); // offerte à tous les pilotes depuis la v1.15
    const selected = typeof d.selected === "string" && owned.includes(d.selected) ? d.selected : "gt65";
    const damage: Record<string, number> = {};
    const upgrades: Record<string, number[]> = {};
    for (const id of ids) {
      const dm = d.damage && typeof d.damage === "object" ? (d.damage as Record<string, unknown>)[id] : undefined;
      if (typeof dm === "number") damage[id] = clampN(dm, 0, 100, 0);
      const up = d.upgrades && typeof d.upgrades === "object" ? (d.upgrades as Record<string, unknown>)[id] : undefined;
      if (Array.isArray(up)) upgrades[id] = [0, 1, 2].map((k) => Math.round(clampN(up[k], 0, UPG_MAX, 0)));
    }
    const ds = (d.settings ?? {}) as Partial<Settings>;
    const settings: Settings = {
      music: clampN(ds.music, 0, 1, base.settings.music),
      sound: clampN(ds.sound, 0, 1, base.settings.sound),
      blur: typeof ds.blur === "boolean" ? ds.blur : base.settings.blur,
      camera: ds.camera === "up" ? "up" : "behind",
      quality: ds.quality === "medium" ? "medium" : "high",
      tiltSens: clampN(ds.tiltSens, 0.2, 1.6, base.settings.tiltSens),
      lang: ds.lang === "en" || ds.lang === "es" || ds.lang === "pt" || ds.lang === "fr" ? ds.lang : base.settings.lang,
      hudCompact: typeof ds.hudCompact === "boolean" ? ds.hudCompact : base.settings.hudCompact,
      leftHanded: typeof ds.leftHanded === "boolean" ? ds.leftHanded : base.settings.leftHanded,
      colorSafe: typeof ds.colorSafe === "boolean" ? ds.colorSafe : base.settings.colorSafe,
    };
    const dl = d.daily as { last?: unknown; streak?: unknown } | undefined;
    const daily = dl && typeof dl.last === "string" && (dl.last === "" || DAY_RE.test(dl.last))
      ? { last: dl.last, streak: Math.round(clampN(dl.streak, 0, 100000, 0)) }
      : base.daily;
    const clean: SaveData = {
      credits: Math.round(clampN(d.credits, 0, MAX_CREDITS, 0)),
      stars: clampArr(d.stars, base.stars, 0, 3),
      bestPos: clampArr(d.bestPos, base.bestPos, 0, 8),
      unlocked: Math.round(clampN(d.unlocked, 1, TOTAL_LEVELS, 1)),
      owned,
      selected,
      touchMode: tm === "gyro" || tm === "auto" ? tm : tm === "buttons" || (tm as unknown as string) === "stick" ? "buttons" : base.touchMode,
      tutorialDone: (d as { tutorialV2?: boolean }).tutorialV2 === true, /* le nouveau tutoriel se rejoue une fois */
      damage,
      settings,
      daily,
      redeemed: Array.isArray(d.redeemed) ? d.redeemed.filter((x): x is string => typeof x === "string" && /^[A-Z0-9]{3,20}$/.test(x)).slice(0, 50) : [],
      bestMs: clampArr(d.bestMs, base.bestMs, 0, 3_600_000, false),
      upgrades,
      paints: (() => {
        const out: Record<string, number> = {};
        for (const id of ids) {
          const v = d.paints && typeof d.paints === "object" ? (d.paints as Record<string, unknown>)[id] : undefined;
          if (typeof v === "number") out[id] = Math.round(clampN(v, 0, PAINTS.length, 0));
        }
        return out;
      })(),
      chapters: Array.isArray(d.chapters) ? d.chapters.filter((x): x is string => typeof x === "string" && /^\d{1,2}:(10|20|30)$/.test(x)) : [],
      gems: Math.round(clampN((d as { gems?: unknown }).gems, 0, 999, base.gems)),
      paintsOwned: Array.isArray((d as { paintsOwned?: unknown }).paintsOwned)
        ? [...new Set(((d as { paintsOwned?: unknown[] }).paintsOwned as unknown[])
            .filter((x): x is number => typeof x === "number" && Number.isInteger(x) && x >= 0 && x < PAINTS.length))]
        : [],
    };
    const storedSig = typeof d.sig === "string" ? d.sig : null;
    if (storedSig !== null && storedSig !== economySignature(clean)) {
      const fresh = defaultSave();
      return { ...fresh, settings: clean.settings, touchMode: clean.touchMode, tutorialDone: clean.tutorialDone };
    }
    return clean;
  } catch {
    return defaultSave();
  }
}

export function eraseSave(): void {
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem("apex-gyro-inv");
  } catch {
    /* stockage indisponible */
  }
}

export function persistSave(s: SaveData): void {
  try {
    const out = { ...s, credits: Math.min(Math.max(0, Math.round(s.credits)), MAX_CREDITS), tutorialV2: s.tutorialDone } as SaveData;
    out.sig = economySignature(out);
    localStorage.setItem(KEY, JSON.stringify(out));
  } catch {
    /* stockage indisponible : on continue en mémoire */
  }
}

export function carById(id: string): CarDef {
  return CARS.find((c) => c.id === id) ?? CARS[0];
}


/* ------------------------------ séries de carrière ------------------------------ */

export interface SeriesDef {
  id: string;
  from: number; // premier niveau (0-based)
  to: number; // dernier niveau inclus
  stars: number; // étoiles requises pour entrer
  env: Env;
}

/* 10 séries de 10 courses. Étoiles : 1er = 3, 2e = 2, 3e = 1. Il faut 12 étoiles par série précédente
   (sur 30 possibles) : finir 2e partout en donne 20, finir 3e partout 10 — rejouer pour améliorer. */
const SERIES_IDS: [string, Env][] = [
  ["amateur", "city"], ["urban", "city"], ["coast", "coast"], ["mountain", "mountain"], ["desert", "desert"],
  ["forest", "forest"], ["night", "city"], ["champ", "mountain"], ["elite", "coast"], ["legend", "city"],
];
export const SERIES: SeriesDef[] = SERIES_IDS.map(([id, env], k) => ({ id, env, from: k * 10, to: k * 10 + 9, stars: k * 12 }));

export function seriesOfLevel(level: number): number {
  return Math.max(0, SERIES.findIndex((s) => level >= s.from && level <= s.to));
}

export function seriesOpen(si: number, totalStars: number, unlocked: number): boolean {
  const s = SERIES[si];
  return totalStars >= s.stars && unlocked > s.from;
}

/* ------------------------------ classes de voitures (D C B A S) ------------------------------ */

export const CLASS_LETTERS = ["D", "C", "B", "A", "S"] as const;

export function carScore(c: CarDef): number {
  return Math.round((c.topSpeed - 60) * 6 + (c.accel - 0.9) * 220 + (c.grip - 0.9) * 260);
}

/* Les classes D C B A S sont des paliers fixes de vitesse de pointe de la fiche. */
export const CLASS_BASE = [74, 79, 84, 89, 94] as const; // vitesse de base d'une voiture de la classe
export const CLASS_ACCEL = [1.0, 1.1, 1.2, 1.3, 1.38] as const;
export const CLASS_GRIP = [1.0, 1.08, 1.16, 1.22, 1.28] as const;
export const CLASS_GATE = [1, 20, 38, 56, 76] as const; // niveau à partir duquel la classe est exigée

export function carClass(c: CarDef): number {
  const base = CARS.find((x) => x.id === c.id) ?? c;
  let k = 0;
  for (let i = 0; i < 5; i++) if (base.topSpeed >= CLASS_BASE[i] - 0.5) k = i;
  return k;
}

/** classe de voiture que demande un niveau (0-based) */
export function requiredClass(level: number): number {
  let k = 0;
  for (let i = 0; i < 5; i++) if (level + 1 >= CLASS_GATE[i]) k = i;
  return k;
}

/** voiture « de référence » des adversaires : elle ne dépend PAS de la voiture du joueur */
export function levelRefCar(level: number): { topSpeed: number; accel: number; grip: number } {
  const k = requiredClass(level);
  const from = CLASS_GATE[k];
  const to = k < 4 ? CLASS_GATE[k + 1] : TOTAL_LEVELS + 1;
  const p = Math.max(0, Math.min(1, (level + 1 - from) / (to - from)));
  return { topSpeed: CLASS_BASE[k] + p * 2.5, accel: CLASS_ACCEL[k] + p * 0.05, grip: CLASS_GRIP[k] + p * 0.03 };
}

/* récompenses affichées avant la course */
export function rewardFor(pos: 1 | 2 | 3, level: number): number {
  return payoutFor(pos, level) + starsForPosition(pos) * 20;
}

export const DAILY_REWARDS = [150, 250, 400, 600, 900, 1300, 2500];

export const PAINT_COST_GEMS = 1; // une peinture coûte 1 💎, achetée une seule fois

export function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function dailyState(daily: { last: string; streak: number }): { claimable: boolean; day: number; streak: number } {
  const today = todayKey();
  if (daily.last > today) return { claimable: false, day: Math.max(0, daily.streak - 1) % 7, streak: daily.streak }; // horloge reculée : pas de double récompense
  if (daily.last === today) return { claimable: false, day: Math.max(0, daily.streak - 1) % 7, streak: daily.streak };
  const y = new Date();
  y.setDate(y.getDate() - 1);
  const yk = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, "0")}-${String(y.getDate()).padStart(2, "0")}`;
  const streak = daily.last === yk ? daily.streak : 0;
  return { claimable: true, day: streak % 7, streak };
}

/* Les codes ne sont plus écrits en clair dans le code source : seules leurs empreintes le sont.
   (Protection légère : un jeu 100 % local ne peut pas empêcher un joueur déterminé de tricher.) */
function cyrb53(str: string, seed = 0x9e3779b9): number {
  let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507); h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507); h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}
export const codeHash = (code: string): string => cyrb53("apex|" + code.trim().toUpperCase()).toString(36);
const REDEEM_HASHES: Record<string, number> = { "29vaixy30v1": 2000, "12zq1zw2niz": 1000, "20yirw4p4h1": 1500, "1bbvgkisrtf": 1500 };
export const redeemValue = (code: string): number | undefined => {
  const c = code.trim().toUpperCase();
  if (c.length < 3 || c.length > 20 || !/^[A-Z0-9]+$/.test(c)) return undefined;
  return REDEEM_HASHES[codeHash(c)];
};


/* ------------------------------ améliorations ------------------------------ */

export const UPG_MAX = 5;
export const UPG_KEYS = ["motor", "tires", "aero"] as const;

/* une amélioration ne peut jamais dépasser le palier de la classe suivante : pour passer au niveau supérieur, il faut acheter une voiture plus rapide */
export function upgradedCar(c: CarDef, u?: number[]): CarDef {
  const [m = 0, t = 0, a = 0] = u ?? [];
  const k = carClass(c);
  const capTop = k < 4 ? CLASS_BASE[k + 1] - 1.2 : CLASS_BASE[4] + 4;
  const capAcc = k < 4 ? CLASS_ACCEL[k + 1] - 0.03 : CLASS_ACCEL[4] + 0.1;
  const capGrip = k < 4 ? CLASS_GRIP[k + 1] - 0.02 : CLASS_GRIP[4] + 0.06;
  return {
    ...c,
    topSpeed: Math.min(Math.max(c.topSpeed, capTop), c.topSpeed + m * 0.9 + a * 0.5),
    accel: Math.min(Math.max(c.accel, capAcc), c.accel + m * 0.02),
    grip: Math.min(Math.max(c.grip, capGrip), c.grip + t * 0.03 + a * 0.012),
  };
}

export function upgradeCost(c: CarDef, lvl: number): number {
  return Math.round((300 + c.price * 0.06) * (lvl + 1));
}


/* ------------------------------ récompenses de chapitre ------------------------------ */

export const CHAPTER_MILESTONES = [10, 20, 30] as const;
export function chapterReward(series: number, milestone: number): number {
  return (milestone / 10) * 500 * (series + 1);
}


/* ------------------------------ peintures ------------------------------ */

export const PAINTS: { name: string; hex: number; css: string }[] = [
  { name: "Rouge course", hex: 0xd7262e, css: "#d7262e" },
  { name: "Bleu cobalt", hex: 0x1f56d6, css: "#1f56d6" },
  { name: "Jaune soleil", hex: 0xf2b705, css: "#f2b705" },
  { name: "Vert british", hex: 0x1f8f55, css: "#1f8f55" },
  { name: "Orange lave", hex: 0xf06a14, css: "#f06a14" },
  { name: "Blanc nacré", hex: 0xeceff3, css: "#eceff3" },
  { name: "Gris titane", hex: 0x8a9099, css: "#8a9099" },
  { name: "Violet nuit", hex: 0x6a2fb8, css: "#6a2fb8" },
];

export function paintedCar(c: CarDef, idx?: number): CarDef {
  if (!idx || idx < 1 || idx > PAINTS.length) return c;
  const p = PAINTS[idx - 1];
  return { ...c, paint: p.hex, paintCss: p.css, painted: true };
}
