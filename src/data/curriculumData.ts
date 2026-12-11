import { ClassLevelId, SubjectDepartment } from '../types';

export interface RawSubjectSyllabus {
  code: string;
  category: SubjectDepartment;
  description: string;
  topics: string[];
}

export const CLASS_LEVEL_METADATA: {
  id: ClassLevelId;
  label: string;
  tier: 'Junior Secondary (UBE)' | 'Senior Secondary (SSS)';
  description: string;
}[] = [
  {
    id: 'JSS1',
    label: 'JSS 1',
    tier: 'Junior Secondary (UBE)',
    description: 'Junior Secondary Year 1 • Foundation Basic Education Syllabus',
  },
  {
    id: 'JSS2',
    label: 'JSS 2',
    tier: 'Junior Secondary (UBE)',
    description: 'Junior Secondary Year 2 • Intermediate Basic Education Syllabus',
  },
  {
    id: 'JSS3',
    label: 'JSS 3',
    tier: 'Junior Secondary (UBE)',
    description: 'Junior Secondary Year 3 • BECE / Junior WAEC Preparation Syllabus',
  },
  {
    id: 'SS1',
    label: 'SS 1',
    tier: 'Senior Secondary (SSS)',
    description: 'Senior Secondary Year 1 • Core & Departmental Foundation Syllabus',
  },
  {
    id: 'SS2',
    label: 'SS 2',
    tier: 'Senior Secondary (SSS)',
    description: 'Senior Secondary Year 2 • Advanced Departmental Syllabus',
  },
  {
    id: 'SS3',
    label: 'SS 3',
    tier: 'Senior Secondary (SSS)',
    description: 'Senior Secondary Year 3 • WASSCE, NECO & UTME Terminal Syllabus',
  },
];

// Master Junior Secondary Subjects (21 Subjects from NAPPS JSS 1-3 Scheme)
const JSS_SUBJECT_CATALOG: Record<string, RawSubjectSyllabus> = {
  'English Studies': {
    code: 'ENG',
    category: 'Compulsory',
    description: 'Reading comprehension, grammatical accuracy, composition, speech work, and literature.',
    topics: [
      'Reading for Maximum Recall & Main Ideas',
      'Parts of Speech: Common, Collective, Countable & Uncountable Nouns',
      'Listening & Speaking: Long and Short Vowel Sounds',
      'Listening & Speaking: Consonant Sounds & Minimal Pairs',
      'Parts of Speech: Pronouns, Adjectives and Adverbs',
      'Listening & Speaking: Consonant Clusters & Diphthongs',
      'Letter Writing: Formal and Informal Letters',
      'Composition: Narrative, Descriptive and Expository Essays',
      'Grammatical Accuracy: Conjunctions, Prepositions and Adverbials',
      'Grammatical Accuracy: Present, Past and Future Tenses',
      'Grammatical Accuracy: Active and Passive Voice',
      'Listening & Speaking: Question Tags and Weak Forms',
      'Literature: Oral Literature, Folktales, Myths and Legends',
      'Literature: Prose, Poetry and Drama Features & Figures of Speech',
    ],
  },
  Mathematics: {
    code: 'MTH',
    category: 'Compulsory',
    description: 'Number systems, binary operations, basic algebra, plane/solid geometry, and introductory statistics.',
    topics: [
      'Whole Numbers: Millions, Billions, Trillions and Roman Numerals',
      'Four Basic Operations and Place Value',
      'Fractions, Decimals and Percentages Conversions',
      'Factors and Multiples: Prime Factors, HCF and LCM',
      'Estimation, Approximation and Rounding Off Numbers',
      'Number Base 2 (Binary): Counting, Addition, Subtraction and Multiplication',
      'Open Sentences and Simplifying Algebraic Expressions',
      'Simple Linear Equations in One Variable and Word Problems',
      'Directed Numbers and the Number Line',
      'Properties of 3D Solids (Cubes, Cuboids, Cylinders, Cones, Pyramids, Prisms)',
      'Perimeter and Area of Regular and Irregular Plane Shapes',
      'Volumes of Cubes, Cuboids and Triangular Prisms',
      'Angles: Parallel Lines, Triangles and Geometrical Construction',
      'Statistics: Data Collection, Frequency Tables, Bar Charts, Mean, Median and Mode',
    ],
  },
  'Basic Science': {
    code: 'BSC',
    category: 'Sciences',
    description: 'Matter, living and non-living things, human development, family health, energy, force, and space.',
    topics: [
      'Matter: Meaning, Identification, Classification and States of Matter',
      'Living and Non-Living Things: Characteristics of Plants and Animals',
      'Classification of Non-Living Things: Metals and Non-Metals',
      'Human Development: Puberty, Adolescence and Personal Hygiene',
      'Family Health: Sanitation, Nutrition, Balanced Diet and Drug Abuse',
      'Human Reproductive System, Fertilization and Foetal Growth',
      'Environmental Pollution: Air, Soil and Water Pollution & Control',
      'Sexually Transmitted Infections (STIs) and HIV/AIDS Prevention',
      'Energy: Sources, Forms, Transformation, Renewable & Non-Renewable Energy',
      'Force: Contact/Non-Contact Forces, Gravitational Force and Friction',
      'Gravitation, Weightlessness, Space Travel, Earth in Space and Satellites',
    ],
  },
  'Basic Technology': {
    code: 'BTECH',
    category: 'Technical & Vocational',
    description: 'Workshop safety, properties of engineering materials, technical drawing, hand tools, and basic electricity.',
    topics: [
      'Understanding Technology & Technology-Related Professions',
      'Safety Guidelines for Pedestrians, Cyclists and Motorists',
      'Workshop Safety Rules, Accident Prevention and Safety Devices',
      'Properties of Materials: Wood, Metals, Alloys, Ceramics, Glass, Rubber & Plastics',
      'Types of Buildings and Building Materials',
      'Technical Drawing Instruments, Board Practice and Freehand Sketching',
      'Workbench Fittings, Woodwork and Metalwork Hand Tools',
      'Maintenance of Tools and Machines (Preventive, Predictive, Corrective)',
      'Basic Electricity: Electric Circuits, Measuring Instruments and Simple Calculations',
    ],
  },
  'Business Studies': {
    code: 'BUS',
    category: 'Commercial',
    description: 'Office practice, commerce, production, entrepreneurship, bookkeeping, and keyboarding.',
    topics: [
      'Introduction to Business Studies & Career Opportunities',
      'The Office, Clerical Staff Duties, Confidentiality and Devotion to Duty',
      'Departments in an Office or Organization and Their Functions',
      'Introduction to Commerce, Home/Foreign Trade and Aids to Trade',
      'Production and Factors of Production (Land, Labour, Capital, Entrepreneur)',
      'Truthfulness, Fair Play and Ethics in Sourcing Chemicals',
      'Occupation, Entrepreneurship and Forms of Business Organization',
      'Consumer Education, Market and Society',
      'Introduction to Bookkeeping, Source Documents, Journals, Double Entry and Ledgers',
      'Introduction to Keyboarding, The Reception Office and Office Correspondence',
    ],
  },
  'Physical and Health Education': {
    code: 'PHE',
    category: 'Sciences',
    description: 'Physical fitness, body conditioning, community health, athletics, contact/non-contact sports, and ball games.',
    topics: [
      'Meaning, Purpose and Scope of Physical and Health Education',
      'Physical Fitness, Body Conditioning and Safety Precautions',
      'Personal and Community Health: Determinants of Health, Sewage, Refuse and Water Treatment',
      'Contact and Non-Contact Sports',
      'Pathogens, Communicable Diseases and Preventive Measures',
      'Food, Nutrition and Classes of Food Nutrients',
      'Recreation, Leisure and Traditional Dance Activities',
      'Athletics (Track and Field): Shotput and Discus Techniques',
      'Ball Games: Volleyball and Soccer Rules, Skills and Officials',
    ],
  },
  'Computer Studies': {
    code: 'CMP',
    category: 'Sciences',
    description: 'Information ages, history and generations of computers, hardware/software, data processing, and ICT.',
    topics: [
      'Technology of Different Information Ages',
      'Historical Development of Computers & Early Counting Devices',
      'Generations of Computers (First to Fifth Generation)',
      'Basic Computer Concepts: Input, Output and System Unit Components (CPU, ALU, CU)',
      'Data and Information: Sources, Qualities and Information Transmission',
      'ICT Applications in Everyday Life and Society',
      'Computer Ethics and Computer Laboratory Rules',
      'Word Processing and Data Processing Cycle',
      'Computer Keyboard Sections, Screen Pointing Devices and Mouse Techniques',
    ],
  },
  'Social Studies': {
    code: 'SOS',
    category: 'National Values',
    description: 'History of Nigerian social studies, family as a primary social group, culture, socialization, and social problems.',
    topics: [
      'History of Nigerian Social Studies Education',
      'Family as a Primary Social Group & Consequences of Family Size',
      'Meaning, Components and Characteristics of Culture in Nigeria',
      'Cultural Similarities, Differences and Shared Norms and Values',
      'Agents and Processes of Socialization & Road Safety Clubs',
      'Contemporary Social Problems: Examination Malpractice, Cultism and HIV/AIDS',
      'Poverty and Corruption: Causes, Effects and Solutions',
      'Promoting Safety in Schools, Homes and Workplaces',
    ],
  },
  'Civic Education': {
    code: 'CIV',
    category: 'National Values',
    description: 'National values, honesty, cooperation, self-reliance, citizenship, rights/duties, and national consciousness.',
    topics: [
      'Meaning and Importance of Civic Education',
      'National Values: Honesty, Cooperation and Self-Reliance',
      'Identifying and Nurturing Human Talents and Skills',
      'Citizenship: Meaning, Types (Birth, Registration, Naturalization) and Processes',
      'Rights and Duties of Citizens in Nigeria',
      'Objects of National Consciousness: National Symbols, Anthem, Pledge and NYSC',
      'Ways of Promoting National Unity and Constitutional Provisions',
    ],
  },
  'Security Education': {
    code: 'SEC',
    category: 'National Values',
    description: 'Common crimes, causes and effects of crime, crime prevention, and Nigerian security agencies.',
    topics: [
      'Meaning and Types of Common Crimes (Falsehood, Theft, Fraud 419, Fake Drugs)',
      'Causes of Common Crimes in Society',
      'Effects of Common Crimes on National Security',
      'Crime Prevention Measures and Community Policing',
      'Roles and Functions of Security Agencies (Police, Armed Forces, NSCDC, SSS)',
    ],
  },
  'Agricultural Science': {
    code: 'AGR',
    category: 'Pre-Vocational',
    description: 'Importance and branches of agriculture, crop classification, farm animals, factors of production, weeds, and pests.',
    topics: [
      'Meaning, Importance and Forms of Agricultural Practices',
      'Classification of Crops Based on Life-Span, Cotyledons and Uses',
      'Classification, Characteristics and Uses of Farm Animals (Ruminants & Non-Ruminants)',
      'Factors of Agricultural Production (Land, Labour, Capital, Management)',
      'Common Weeds: Characteristics, Uses, Effects and Control Methods',
      'Agricultural Pests: Insect Pest Classification, Crop Damage and Control',
    ],
  },
  'Home Economics': {
    code: 'HEC',
    category: 'Pre-Vocational',
    description: 'Family living, puberty and hygiene, clothing and crafts, homemade cleaning agents, food and nutrition.',
    topics: [
      'Introduction to Home Economics, Areas and Career Opportunities',
      'Puberty, Adolescence, Personal Hygiene and Fundamental Human Rights',
      'Family Needs, Goals, Standards and Resource Management',
      'Personal Clothing, Sewing Tools and Simple Household Articles/Crafts',
      'Production of Homemade Cleaning Agents, Polish and Cosmetics',
      'Healthy Feeding Habits, Table Manners, Food Contaminants and Entertainment',
      'The Family, Functional Areas of the Home and Care of the Family House',
    ],
  },
  'Christian Religious Studies': {
    code: 'CRS',
    category: 'Arts',
    description: 'Biblical creation accounts, marriage, disobedience, repentance, obedience, service, and Christian relationships.',
    topics: [
      'The Creation Story (Genesis 1 and 2) and Sovereignty of God',
      'Marriage: Meaning, Functions and Biblical Principles',
      'Human Disobedience and Its Consequences (Genesis 3)',
      'Call to Repentance: King David, Zacchaeus, Nineveh and John the Baptist',
      'Call to Obedience: Abraham’s Call and the Sacrifice of Isaac',
      'Call to Service: Joseph in Egypt and Ruth’s Service',
      'Relationships in the Family, School, Church and Community',
    ],
  },
  'Islamic Religious Studies': {
    code: 'IRS',
    category: 'Arts',
    description: 'Qur’anic recitation (Suratul Naba’i), Hadith, life of Prophet Muhammad (S.A.W), Pillars of Islam, and Taharah.',
    topics: [
      'Suratul Naba’i (Chapter 78): Recitation, Meaning and Lessons',
      'Definition of Hadith, Sunnah, Reporters and Collectors of Hadith',
      'Early Life and Call to Prophethood of Prophet Muhammad (S.A.W)',
      'Kalimatus Shahada and the Five Pillars of Islam',
      'At-Taharah (Purification), Al-Wudu (Ablution), Tayammum and Al-Ghusl',
      'As-Salat (Prayer) and Description of a Complete Raka’a',
      'The Attributes of Allah (S.W.T) and Peaceful Co-existence',
    ],
  },
  'Cultural and Creative Arts': {
    code: 'CCA',
    category: 'Arts',
    description: 'Visual and non-visual arts, Nigerian crafts, tie and dye, music theory, recorder, drama, choreography, and consumer awareness.',
    topics: [
      'Introduction to Arts: History, Origin, Branches and Nigerian Artworks',
      'Crafts: Tie and Dye, Paper Craft, Collage, Papier-Mâché, Beadwork and Mosaic',
      'Theory and Fundamentals of Music: Pitch, Rhythm, Harmony, Staff and Scales',
      'Playing Musical Instruments (The Recorder) and Uses of Music',
      'Drama and Theatre: Functions, Elements, Playwriting, Costume and Make-Up',
      'Dance, Choreography, Teamwork and Eradication of Fake/Adulterated Goods',
    ],
  },
  History: {
    code: 'HIS',
    category: 'Arts',
    description: 'Meaning and sources of history, historical museums, and early Nigerian civilization centres (Ile-Ife, Benin, Nok, Igbo-Ukwu).',
    topics: [
      'Meaning and Importance of History vs. Storytelling',
      'Sources of History: Primary, Secondary and Tertiary Sources',
      'Accessing Historical Sources: Museums, Libraries, Festivals and Monuments',
      'Historical Sites in Nigeria: Ile-Ife Civilization, Culture and Artifacts',
      'Historical Sites in Nigeria: Benin Empire Culture, Bronzes and Administration',
    ],
  },
  'Yoruba Language': {
    code: 'YOR',
    category: 'Languages',
    description: 'Iro ede Yoruba, onka, akoto, isori oro, aroko, litireso alohun ati apileko, ati asa Yoruba.',
    topics: [
      'Itan Isedale ati Itankale Omo Yoruba & Awon Oba Ile Yoruba',
      'Iro Ede: Alifabeeti, Konsonanti, Faweli ati Fonetiiki',
      'Onka Yoruba (1–150) ati Akoto Ode Oni',
      'Isori Oro (Oro-Oruko, Aropo-Oruko, Oro-Ise, Apejuwe) ati Iseda Oro-Oruko',
      'Aroko Kiko, Leta Gbefe ati Alaigbefe, ati Akaye',
      'Litireso Alohun ati Apileko (Ewi, Itan Aroso, Ere-Onitan)',
      'Asa Yoruba: Ikini, Igbeyawo, Itoju Alaboyun, Ere Idaraya ati Owo Sise',
    ],
  },
  'Hausa Language': {
    code: 'HAU',
    category: 'Languages',
    description: 'Harshe (jimla, furuci, insha’i), Adabi (waka, karin magana, wasan kwaikwayo), da Al’ada.',
    topics: [
      'Harshe: Babbaku da Wasulan Hausa, Sassaukar Jimla da Tsattsaurar Jimla',
      'Harshe: Insha’i, Rubutun Wasika, Furuci da Gabobin Furuci',
      'Harshe: Suna (Noun), Wakilin Suna (Pronoun), Aikatau (Verb) da Alamomin Rubutu',
      'Adabi: Rubutacciyar Waka, Karin Magana, Tatsuniya da Wasan Kwaikwayo',
      'Al’ada: Bukukuwan Gargajiya, Sana’o’i, Kidayar Hausa (1–100) da Tufafin Hausawa',
    ],
  },
  'Igbo Language': {
    code: 'IGB',
    category: 'Languages',
    description: 'Udaasusu na nsoroedide Igbo, onuogugu, ahiriokwu, agumagu odinala na ugbu a, na omenala Ndi Igbo.',
    topics: [
      'Asusu Igbo, Udaasusu, Udaume, Mgbochiume na Akaraedemede',
      'Onuogugu Igbo (1–1,000,000)',
      'Ndi Igbo, Omenala Ha, Ekele, Ezinulo na Oru Di Iche Iche',
      'Ahiriokwu, Nrukorita Oru, Nzisa Ozi na Nchekwa Gburugburu',
      'Agumagu Odinala na Agumagu Ederede (Iduuazi, Ejije na Abu)',
    ],
  },
  French: {
    code: 'FRE',
    category: 'Languages',
    description: 'Physical description, weather and seasons, rural/urban life, sports and leisure, travel, and market negotiation.',
    topics: [
      'Décrire des traits physiques, la taille, les cheveux et le visage',
      'Parler des caractéristiques personnelles (Qualités et Défauts)',
      'Parler du temps, de la météo et des saisons en France et au Nigéria',
      'Décrire la vie rurale, les produits agricoles, la santé et les contes',
      'Parler des loisirs, du sport, des voyages et des moyens de transport',
      'Acheter, vendre et négocier le prix des produits au marché',
    ],
  },
  'Arabic Language': {
    code: 'ARA',
    category: 'Languages',
    description: 'Arabic phonology, sun and moon letters, nouns and verb sentences, numbers, dialogue, and translation.',
    topics: [
      'Al-Ism (Nouns): Singular, Dual and Plural Forms',
      'Al-Huruf Ash-Shamsiyyah wal-Qamariyyah (Sun and Moon Letters)',
      'Arabic Sentence Structure: Subject (Al-Fa’il) and Object (Al-Maf’ul Bihi)',
      'Arabic Numerals, Dictation (Al-Imla’) and Calligraphy (Al-Khatt)',
      'Dialogues (Al-Muhadathah), Short Stories and English-Arabic Translation',
    ],
  },
};

// Master Senior Secondary Subjects (40 Subjects from NAPPS SSS 1-3 Scheme)
const SSS_SUBJECT_CATALOG: Record<string, RawSubjectSyllabus> = {
  'Use of English': {
    code: 'ENG',
    category: 'Compulsory',
    description: 'Lexis and structure, oral forms, emphatic stress, comprehension, summary writing, and continuous writing.',
    topics: [
      'Speech: Consonant Sounds, Clusters, Syllabic Consonants, Word Stress & Emphatic Stress',
      'Speech: Intonation Patterns (Rising and Falling Tones)',
      'Structure: Nouns, Noun Phrases, Articles, Countable/Uncountable Nouns & Nominalization',
      'Structure: Pronouns (Relative, Possessive, Demonstrative) and Determiners',
      'Structure: Regular/Irregular Verbs, Complex Tense Forms, Active & Passive Voice',
      'Structure: Phrases, Clauses (Noun, Adjectival, Adverbial), Phrasal Verbs and Adjuncts',
      'Grammatical Accuracy: Rules of Concord (Subject-Verb Agreement)',
      'Vocabulary Development: Synonyms, Antonyms, Idioms, Registers (Agriculture, Medicine, Law, Stock Exchange, Politics, Religion)',
      'Comprehension & Summary: Contextual Meaning, Writer’s Mood/Tone, Note-Making and Topic Sentences',
      'Continuous Writing: Narrative, Descriptive, Expository, Argumentative Essays, Formal/Informal Letters, Articles & Reports',
    ],
  },
  Mathematics: {
    code: 'MTH',
    category: 'Compulsory',
    description: 'Number bases, modular arithmetic, indices, logarithms, sets, algebra, quadratic equations, mensuration, trigonometry, and statistics.',
    topics: [
      'Number Bases and Modular Arithmetic',
      'Indices, Standard Form and Indicial Equations',
      'Logarithms and Antilogarithms',
      'Sets, Set Notation, Set Operations and Venn Diagrams (Up to 3 Sets)',
      'Change of Subject of Formulae, Linear and Simultaneous Equations',
      'Quadratic Expressions, Factorization and Graphical Solutions',
      'Approximation, Significant Figures and Percentage Error',
      'Logical Reasoning and Truth Tables',
      'Mensuration of Plane Shapes (Arcs, Sectors, Segments) and Solid Shapes (Cones, Cylinders, Pyramids, Frustums)',
      'Geometrical Construction, Locus of Moving Points and Deductive Proofs (Triangles & Polygons)',
      'Trigonometry: Sine, Cosine, Tangent, Special Angles (30°, 45°, 60°) and Trigonometric Graphs',
      'Statistics & Probability: Grouped Data, Histograms, Pie Charts, Frequency Polygons, Mean, Median and Mode',
    ],
  },
  'Civic Education': {
    code: 'CIV',
    category: 'Compulsory',
    description: 'National values, citizenship, youth empowerment, HIV/AIDS, democracy, rule of law, federalism, UDHR, and cultism.',
    topics: [
      'Values: Justice, Selflessness and Community Service',
      'HIV/AIDS: Causes, Symptoms, Prevention and Anti-Stigmatization',
      'Youth Empowerment Skills and Goals of Citizenship Education',
      'Nationalism and Nationalistic Roles of Individuals',
      'Representative Democracy, Rule of Law, Majority Rule and Pillars of Democracy',
      'Federalism: Federal, State and Local Government Tiers',
      'Citizens’ Rights, Duties, Political Parties and Freedom of the Press',
      'Universal Declaration of Human Rights (UDHR) and the Seven Core Freedoms',
      'Cultism, Orderliness and Respect for Constituted Authority',
    ],
  },
  Biology: {
    code: 'BIO',
    category: 'Sciences',
    description: 'Classification of living things, cell biology, nutrition, supporting tissues, ecology, genetics, microorganisms, and habitats.',
    topics: [
      'Recognizing and Classifying Living Things (Monera, Protista, Fungi, Plantae, Animalia)',
      'The Cell: Structure, Functions, Diffusion, Osmosis, Plasmolysis and Haemolysis',
      'Cellular Nutrition, Aerobic/Anaerobic Respiration (Krebs Cycle) and Excretion',
      'Growth (Mitosis), Irritability (Tropic, Nastic, Taxis Responses), Movement and Reproduction (Meiosis)',
      'Tissues and Supporting Systems: Vertebrate Skeleton and Plant Supporting Tissues',
      'Nutrition in Animals: Balanced Diet, Food Tests, Mammalian Dentition and Digestive Enzymes',
      'Basic Ecological Concepts, Nigerian/World Biomes, Population Sampling and Ecological Factors',
      'Functioning Ecosystem: Trophic Levels, Food Chains, Food Webs, Ecological Pyramids and Energy Flow',
      'Relevance of Biology to Agriculture, Pests/Diseases and Food Storage',
      'Micro-Organisms Around Us, Aquatic/Terrestrial Habitats and Digestive Systems',
    ],
  },
  Chemistry: {
    code: 'CHM',
    category: 'Sciences',
    description: 'Separation techniques, atomic structure, chemical bonding, stoichiometry, gas laws, acids/bases/salts, carbon, and hydrocarbons.',
    topics: [
      'Introduction to Chemistry, Scientific Method and Chemical Industries',
      'Standard Separation Techniques for Mixtures and Purity Criteria',
      'Particulate Nature of Matter, Dalton’s Atomic Theory, Atomic Structure and Isotopy',
      'Periodic Table (First 20 Elements), Electronic Configuration and Chemical Bonding (Ionic, Covalent, Dative, Metallic, Hydrogen)',
      'States of Matter and Kinetic Theory of Gases',
      'Chemical Symbols, Empirical/Molecular Formulae and Laws of Chemical Combination',
      'Gas Laws: Boyle’s, Charles’, General Gas, Ideal Gas, Gay-Lussac’s, Avogadro’s, Graham’s Law and Mole Concept',
      'Acids, Bases and Salts: pH Scale, Indicators, Deliquescence, Efflorescence and Hygroscopy',
      'Water: Hardness of Water, Water Treatment and Pollution',
      'Carbon and Its Compounds: Allotropes (Diamond, Graphite), Coal, Coke and Oxides of Carbon',
      'Hydrocarbons and Petroleum: Alkanes, Alkenes, Alkynes, Benzene, Fractional Distillation, Cracking and Octane Rating',
    ],
  },
  Physics: {
    code: 'PHY',
    category: 'Sciences',
    description: 'Mechanics, kinematics, vectors, work/energy/power, thermal physics, electrostatics, current electricity, elasticity, and SHM.',
    topics: [
      'Fundamental and Derived Quantities, Dimensions and Precision Measuring Instruments',
      'Motion, Types of Forces and Solid Friction (Static and Dynamic)',
      'Kinematics: Speed, Velocity, Rectilinear Acceleration and Equations of Uniformly Accelerated Motion',
      'Scalars and Vectors: Addition and Resolution of Vectors',
      'Work, Energy, Power and Conservation of Mechanical Energy',
      'Heat Energy, Thermal Expansivity (Linear, Area, Volume) and Heat Transfer',
      'Electrostatics, Electric Fields, Gravitational Fields and Acceleration Due to Gravity',
      'Current Electricity: Electric Circuits, Ohm’s Law, Electrical Work and Power',
      'Particle Nature of Matter, Crystal Structure, Hooke’s Law, Young’s Modulus, Surface Tension and Viscosity',
      'Equilibrium of Forces (Moments, Centre of Gravity), Archimedes’ Principle and Law of Floatation',
      'Linear Momentum, Newton’s Laws of Motion, Simple Machines, Projectiles, Circular Motion and Simple Harmonic Motion',
    ],
  },
  'Further Mathematics': {
    code: 'FMTH',
    category: 'Sciences',
    description: 'Advanced sets, surds, coordinate geometry, sequences/series, functions, 2D vectors, statistics, inequalities, and binary operations.',
    topics: [
      'Set Theory and 3-Set Venn Diagram Applications',
      'Indices, Indicial Equations and Change of Base of Logarithms',
      'Coordinate Geometry of the Straight Line (Gradient, Midpoint, Distance, Parallel/Perpendicular Lines)',
      'Surds and Rationalization of Denominators',
      'Trigonometric Ratios of Special Angles and Logical Reasoning (Truth Tables)',
      'Sequences and Series: Arithmetic and Geometric Progressions (AP & GP)',
      'Mappings, Functions and Inverse Functions',
      'Vectors in Two Dimensions and Scalar (Dot) Product',
      'Measures of Location (Deciles, Percentiles, Quartiles) and Dispersion (Variance, Standard Deviation)',
      'Linear Inequalities, Operations Research (Linear Programming) and Binary Operations',
    ],
  },
  'Agricultural Science': {
    code: 'AGR',
    category: 'Sciences',
    description: 'Crop husbandry, land use, farm animal anatomy and reproduction, livestock management, rock/soil formation, and farm mechanization.',
    topics: [
      'Meaning, Branches, Importance and Problems of Agriculture in Nigeria',
      'Husbandry of Root/Tubers, Cereals, Oil, Beverage, Latex, Pulse and Fibre Crops',
      'Land Use Systems and Factors Affecting Land Availability',
      'Anatomy and Physiology of Farm Animals (Digestive, Circulatory, Respiratory, Reproductive)',
      'Reproduction in Farm Animals, Egg Formation and Livestock Management',
      'Rock Formation Processes (Igneous, Sedimentary, Metamorphic) and Soil Formation',
      'Sources of Farm Power and Agricultural Mechanization',
      'Agricultural Economics: Factors of Production, Farm Manager Functions and Agricultural Financing',
    ],
  },
  'Physical Education': {
    code: 'PHE',
    category: 'Sciences',
    description: 'Philosophy of PE, recreation, tournaments, traditional/modern sports in West Africa, track/field athletics, and exercise physiology.',
    topics: [
      'Foundations and Ideologies of Physical Education & Concept of the Whole Man',
      'Indoor and Outdoor Recreational Activities',
      'Competitive Sports and Tournament Types (Single/Double Elimination, Round Robin)',
      'Traditional and Modern Sports in Nigeria and West Africa (NUGA, NIPOGA, ECOWAS Games)',
      'Track and Field Athletics: Sprints and Relay Races',
      'Skeletal, Muscular, Circulatory and Respiratory Systems in Exercise',
      'Ball and Racket Games: Soccer, Hockey, Table Tennis and Lawn Tennis',
      'Physical Fitness Testing, Warm-Up and Adapted Physical Education',
    ],
  },
  'Health Education': {
    code: 'HED',
    category: 'Sciences',
    description: 'Health promotion, human anatomy, sense organs, school/community health, nutrition, first aid, drug education, and epidemiology.',
    topics: [
      'Health Education Settings and Health Promotion in Nigeria',
      'Cells, Tissues, Sense Organs (Eye, Ear, Skin Defects) and Skeletal/Muscular Systems',
      'Community Health Services, School Health Programme and Good Housing Criteria',
      'Water Supply, Food Nutrients, Balanced Diet and Feeding Habits',
      'First Aid Treatment, Safety Education and Drug Abuse Rehabilitation',
      'Epidemiology: Communicable and Non-Communicable Diseases',
      'Human Reproduction, Sexuality Education, Emotional Health and Consumer Health',
    ],
  },
  'Computer Studies': {
    code: 'CMP',
    category: 'Sciences',
    description: 'Computer hardware/software, pre-computer to modern computing devices, OS, BASIC programming, ICT networks, and office packages.',
    topics: [
      'Overview of Computer System: Hardware and Software Constituents',
      'Data and Information Differences and Representations',
      'Computing Devices I & II (Abacus, Napier’s Bones, Babbage, ENIAC, UNIVAC, Modern PCs)',
      'Input and Output Devices: Architecture, Monitors and Impact/Non-Impact Printers',
      'System Software (Operating Systems, Translators, Utilities) and Application Packages',
      'Programming Languages (Machine, Low-Level, High-Level) and BASIC Programming',
      'Communication Systems: Broadcasting, Telecommunications and Data Networks (PAN, LAN, WAN, Internet)',
      'Booting Process, Windows Desktop, Word Processing and Presentation Packages',
    ],
  },
  'Financial Accounting': {
    code: 'ACC',
    category: 'Commercial',
    description: 'Accounting principles, double entry, cash books, ledgers, trial balance, bank reconciliation, final accounts, and depreciation.',
    topics: [
      'Introduction to Bookkeeping and Accounting, Ethics and Accounting Equation',
      'Principles of Double Entry, Two-Column, Three-Column and Analytical Petty Cash Books',
      'Subsidiary Books, Source Documents, General Journal and Ledgers',
      'Trial Balance, Correction of Errors and Suspense Account',
      'Classification of Accounts (Personal, Real, Nominal) and Accounting Concepts',
      'Bank Reconciliation Statement and Adjusted Cash Book',
      'Trading, Profit and Loss Account (With End-of-Year Adjustments) and Balance Sheet',
      'Control Accounts and Depreciation of Fixed Assets (Straight-Line & Reducing Balance)',
    ],
  },
  'Office Practice': {
    code: 'OFP',
    category: 'Commercial',
    description: 'Office organization, departmental functions, office personnel, manual/electric office machines, reception, and business documents.',
    topics: [
      'Introduction to Office Practice, Types of Offices and Office Functions',
      'Sections of an Office (Registry, Store, Reception, Mail Room)',
      'Office Organizational Structure and Principles (Span of Control, Unity of Command, Delegation)',
      'Office Personnel and Functions of Organizational Departments',
      'Manual and Electric Office Equipment: Uses, Care and Selection Factors',
      'The Receptionist, Office Procedures and Administrative/Sales/Banking Documents',
    ],
  },
  Insurance: {
    code: 'INS',
    category: 'Commercial',
    description: 'Insurance contracts, classification of risks and hazards, principles of insurance, policy documents, reinsurance, and claims.',
    topics: [
      'Introduction to Insurance Contracts and Historical Development in Nigeria',
      'Classification of Risks (Pure, Speculative, Fundamental, Particular, Insurable/Uninsurable), Perils and Hazards',
      'Primary and Secondary Functions and Benefits of Insurance',
      'Principles of Insurance: Insurable Interest, Utmost Good Faith, Proximate Cause, Indemnity, Subrogation and Contribution',
      'Insurance Documents: Proposal Forms, Cover Notes, Certificates and Policy Documents',
      'Reinsurance (Facultative and Treaty), Renewals, Claims Settlement and Premium Loading',
    ],
  },
  Commerce: {
    code: 'COM',
    category: 'Commercial',
    description: 'Scope of commerce, e-commerce, production, home/foreign trade, warehousing, commodity exchange, business units, and money.',
    topics: [
      'Introduction to Commerce, E-Commerce and History of Commerce in Nigeria',
      'Occupation, Production, Division of Labour and Specialization',
      'Home Trade: Small-Scale and Large-Scale Retailing',
      'Wholesale Trade, Channels of Distribution, Middlemen and Warehousing',
      'Foreign Trade, Balance of Trade, Balance of Payments and Customs & Excise',
      'Commodity Exchange: Tradeable Commodities, Methods and Benefits',
      'Business Organizations: Sole Proprietorship, Partnership, Cooperatives, Public Enterprises and Limited Companies',
      'Trade Associations, Chambers of Commerce, Money, Transportation and Communication',
    ],
  },
  Economics: {
    code: 'ECO',
    category: 'Commercial',
    description: 'Basic economic concepts, economic systems, production, demand and supply, market structures, cost/revenue, money, and banking.',
    topics: [
      'Meaning, Scope and Basic Concepts of Economics (Scarcity, Choice, Scale of Preference, Opportunity Cost)',
      'Economic Systems (Capitalism, Socialism, Mixed Economy) and Basic Economic Problems',
      'Tools of Economic Analysis (Tables, Graphs, Charts, Measures of Central Tendency)',
      'Concept of Demand and Supply, Price Determination and Elasticity',
      'Theory of Production, Division of Labour, Scale of Production and Law of Diminishing Returns',
      'Theory of Cost and Revenue (Fixed, Variable, Total, Average and Marginal Cost/Revenue)',
      'Business Organizations, Population, Labour Market and Agriculture/Mining in Nigeria',
      'Money, Financial Institutions (Central Bank, Commercial Banks), Inflation and Public Finance',
    ],
  },
  'Literature-in-English': {
    code: 'LIT',
    category: 'Arts',
    description: 'Literary genres (Drama, Prose, Poetry), figures of speech, literary appreciation, and prescribed African/Non-African texts.',
    topics: [
      'Introduction to Literature, Functions and Genres of Literature',
      'Dramatic Elements and Professional Terms (Soliloquy, Aside, Flashback, Catharsis, Hamartia)',
      'Prose Narrative Techniques and Poetic Devices (Metre, Rhyme, Stanza, Persona)',
      'Figures of Speech and Literary Appreciation (Theme, Style, Tone, Mood, Symbolism)',
      'African Prose Study: Plot, Themes, Style and Characterization',
      'African Drama Study: Conflict, Dramatic Techniques and Character Analysis',
      'African and Non-African Poetry Analysis',
    ],
  },
  Geography: {
    code: 'GEO',
    category: 'Sciences',
    description: 'Physical geography, solar system, latitudes/longitudes, rocks, weather/climate, Nigerian geography, map reading, and GIS.',
    topics: [
      'Introduction to Geography & Local Area/State Geography',
      'The Solar System, Earth’s Sphericity, Rotation, Revolution and Eclipses',
      'Latitudes, Longitudes, Great Circles and Local Time / Time Zone Calculations',
      'Structure of the Earth, Rock Types (Igneous, Sedimentary, Metamorphic) and Mountain Building',
      'Weather and Climate: Elements, Measuring Instruments and Climatic Factors',
      'Geography of Nigeria: Relief, Drainage, Climate, Vegetation, Population and Mineral Resources',
      'Map Reading and Interpretation: Scales, Map Reduction/Enlargement and Contour Landforms',
      'Geographic Information System (GIS) and External Landform Processes (Rivers, Wind, Glaciers)',
    ],
  },
  Government: {
    code: 'GOV',
    category: 'Arts',
    description: 'Political concepts, ideologies, systems and organs of government, constitutions, rule of law, political parties, and elections.',
    topics: [
      'Meaning of Government and Basic Concepts (Power, Authority, Legitimacy, Sovereignty)',
      'Democracy, Political Culture, Political Socialization and Political Participation',
      'Political Ideologies: Communalism, Feudalism, Capitalism, Socialism, Communism, Fascism',
      'Systems of Government: Unitary, Federal, Confederal, Presidential, Parliamentary and Monarchy',
      'Organs of Government: The Legislature, The Executive and The Judiciary',
      'Constitutions (Written, Unwritten, Rigid, Flexible) and Constitutionalism',
      'Rule of Law, Fundamental Human Rights, Separation of Powers and Checks and Balances',
      'Representative Government, Centralization, Decentralization and Delegated Legislation',
      'Citizenship, Political Parties, Party Systems, Pressure Groups and Public Opinion',
      'Electoral Process: Franchise, Types of Electoral Systems and the Electoral Commission',
    ],
  },
  'Christian Religious Studies': {
    code: 'CRS',
    category: 'Arts',
    description: 'Johannine and Pauline theology, Jesus’ teachings, justification by faith, spiritual gifts, Christian living, and eschatology.',
    topics: [
      'Jesus’ Teaching About Himself (The Lamb, Good Shepherd, Light, True Vine, Living Bread)',
      'God’s Love for Man and Love for One Another',
      'Justification by Faith, New Life in Christ and Sonship',
      'Faith and Works (Paul’s and James’ Epistles)',
      'The Fruit of the Spirit and Spiritual Gifts',
      'Forgiveness, Family Obligations, Humility and Effective Prayer',
      'Christian Witnessing, Civic Responsibility and Attitude Towards Persecution',
      'Impartiality (The Golden Rule), Resurrection and the Second Coming of Christ',
    ],
  },
  'Islamic Religious Studies': {
    code: 'IRS',
    category: 'Arts',
    description: 'Qur’anic exegesis, Hadith sciences, Tawhid, Fiqh (jurisprudence), Islamic history, and moral teachings.',
    topics: [
      'Compilation, Standardization and Preservation of the Glorious Qur’an',
      'Sciences of Hadith (Isnad, Matn, Sahih, Hasan, Da’if) and Selected Hadiths of An-Nawawi',
      'Tawhid (Oneness of Allah), Shirk and Articles of Faith',
      'Fiqh: Purification (Taharah), Salat, Zakat, Sawm and Hajj',
      'Sirah: Prophet Muhammad’s (S.A.W) Mission in Makkah and Madinah & The Rightly Guided Caliphs',
      'Islamic Family Law, Moral Conduct and Economic Principles in Islam',
    ],
  },
  History: {
    code: 'HIS',
    category: 'Arts',
    description: 'Historiography, pre-colonial Nigerian states and empires, trans-Saharan/Atlantic trade, colonial rule, and nationalism.',
    topics: [
      'Historiography, Historical Sources and Archaeology in Nigeria',
      'Early Centres of Civilization in Nigeria (Nok, Igbo-Ukwu, Ife, Benin)',
      'Centralized and Non-Centralized States in Pre-Colonial Nigeria (Hausa States, Kanem-Borno, Oyo, Benin, Igbo)',
      'Trans-Saharan Trade and Islam in Nigeria',
      'European Contact, Trans-Atlantic Slave Trade and Legitimate Commerce',
      'British Conquest, Colonial Administration (Indirect Rule) and Amalgamation of 1914',
      'Nigerian Nationalism, Constitutional Developments and Post-Independence Governance',
    ],
  },
  'Visual Art': {
    code: 'VAR',
    category: 'Arts',
    description: 'Elements and principles of design, drawing, painting, sculpture, graphics, textiles, ceramics, and African art history.',
    topics: [
      'Elements and Principles of Art and Design',
      'Drawing and Shading Techniques (Still Life, Nature, Figure Drawing)',
      'Color Theory, Painting Media and Perspective',
      'Two-Dimensional Design: Graphics, Typography, Poster Design and Printmaking',
      'Textile Design: Dyeing, Batik, Printing and Weaving',
      'Three-Dimensional Art: Sculpture, Ceramics and Pottery',
      'Traditional Nigerian Art Traditions (Nok, Ife, Benin, Igbo-Ukwu, Esie, Tsoede) and Contemporary Nigerian Artists',
    ],
  },
  Music: {
    code: 'MUS',
    category: 'Arts',
    description: 'Music notation, scales, intervals, chords, harmony, cadence, musical forms, Western music history, and African music.',
    topics: [
      'Staff Notation, Clefs, Time Signatures and Rhythmic Values',
      'Major and Minor Scales, Key Signatures and Technical Names of Scale Degrees',
      'Intervals, Triads, Chords and Four-Part Harmony',
      'Cadences (Perfect, Imperfect, Plagal, Interrupted) and Compositional Techniques',
      'Classification of African and Western Musical Instruments',
      'History of Western Music Periods (Baroque, Classical, Romantic) and Nigerian Art Musicians',
    ],
  },
  'French Language': {
    code: 'FRE',
    category: 'Languages',
    description: 'French grammar, conjugation, comprehension, translation, and francophone communicative competencies.',
    topics: [
      'La Grammaire : Les Articles, Les Pronoms, Les Adjectifs et Les Prépositions',
      'La Conjugaison : Présent, Passé Composé, Imparfait, Futur Simple et Conditionnel',
      'La Compréhension Écrite et Orale : Vie Quotidienne, Éducation et Environnement',
      'L’Expression Écrite : Lettres Formelles, Lettres Informelles et Rédaction',
      'La Civilisation Francophone en Afrique de l’Ouest (CEDEAO / ECOWAS)',
    ],
  },
  'Arabic Language': {
    code: 'ARA',
    category: 'Languages',
    description: 'Arabic syntax (Nahw), morphology (Sarf), rhetoric, literature, comprehension, and translation.',
    topics: [
      'An-Nahw (Arabic Syntax): Nominal and Verbal Sentences, Kana and Inna',
      'As-Sarf (Morphology): Verb Measures, Active/Passive Participles',
      'Reading Comprehension and Vocabulary Building',
      'Arabic Composition (Insha’) and Letter Writing',
      'Introduction to Classical and West African Arabic Literature & Translation',
    ],
  },
  'Hausa Language': {
    code: 'HAU',
    category: 'Languages',
    description: 'Advanced Hausa phonology, morphology, syntax, oral and written literature, and socio-cultural institutions.',
    topics: [
      'Tsarin Sauti (Phonology) da Tsarin Kalmomi (Morphology)',
      'Tsarin Jimla (Syntax) da Nau’o’in Jimla',
      'Insha’i, Fassara (Translation) da Fahimtar Karatu',
      'Adabin Gargajiya (Oral Literature) da Rubutaccen Adabi (Prose, Poetry, Drama)',
      'Al’adun Hausawa: Sarauta, Aure, Sana’o’i da Tsarin Zamantakewa',
    ],
  },
  'Igbo Language': {
    code: 'IGB',
    category: 'Languages',
    description: 'Igbo phonology, tonal grammar, morphology, proverb analysis, written literature, and Igbo cultural institutions.',
    topics: [
      'Udaasusu (Phonology), Ndakorita Udaume (Vowel Harmony) na Udaolu (Tone Marking)',
      'Utoasusu (Grammar): Nkejiasusu, Ahiriokwu na Ntighari (Translation)',
      'Edemede (Essay Writing) na Aghotaazaa (Comprehension)',
      'Agumagu Odinala (Ilu, Akuko Ifo, Abu Odinala) na Agumagu Ederede',
      'Omenala na Ewumewu Ndi Igbo (Echichi, Alumdi na Nwunye, Oji Igbo)',
    ],
  },
  'Yoruba Language': {
    code: 'YOR',
    category: 'Languages',
    description: 'Fonoloji, girama, aroko, akaye, ayanogbufo, litireso alohun ati apileko, ati asa Yoruba.',
    topics: [
      'Fonoloji Ede Yoruba: Konsonanti, Faweli ati Ami Ohun (Tones)',
      'Girama: Iseda Oro, Isori Oro, Apola ati Gbolohun Ede Yoruba',
      'Aroko Kiko, Akaye ati Ayanogbufo (Translation)',
      'Litireso Alohun (Ijala, Esa, Ewi) ati Litireso Apileko',
      'Asa ati Ise Yoruba: Eto Iselu Ibile, Oye Jije, Igbeyawo ati Esin Ibile',
    ],
  },
  'Technical Drawing': {
    code: 'TDR',
    category: 'Technical & Vocational',
    description: 'Geometrical construction, loci, tangential arcs, orthographic/isometric projection, sectioning, and building/engineering drawing.',
    topics: [
      'Drawing Studio Practice, Lines, Lettering and Dimensioning Standards',
      'Plane Geometry: Polygons, Circles, Tangency and Scales',
      'Loci: Ellipse, Parabola, Hyperbola, Cycloid and Involute',
      'Orthographic Projection (First and Third Angle Projection)',
      'Isometric, Oblique and Perspective Pictorial Projections',
      'Auxiliary Views, Sectioning, Interpenetration of Solids and Surface Development',
      'Building Drawing Plans, Elevations and Freehand Engineering Sketching',
    ],
  },
  'Basic Electricity': {
    code: 'BEL',
    category: 'Technical & Vocational',
    description: 'Direct and alternating current circuits, electrical measurements, magnetism, transformers, domestic installation, and safety.',
    topics: [
      'Electrical Safety, Workshop Hazards and First Aid for Electric Shock',
      'Structure of Matter, Conductors, Insulators and Semiconductors',
      'DC Circuits: Ohm’s Law, Kirchhoff’s Laws, Series and Parallel Resistors',
      'Cells and Batteries (Primary and Secondary Cells), Work, Energy and Power',
      'Magnetism, Electromagnetism and Electromagnetic Induction',
      'Alternating Current (AC) Theory, Capacitors, Inductors and Transformers',
      'Electrical Measuring Instruments and Domestic Wiring Installations',
    ],
  },
  'Basic Electronics': {
    code: 'ELC',
    category: 'Technical & Vocational',
    description: 'Passive/active electronic components, semiconductor diodes, transistors, power supplies, amplifiers, and digital logic gates.',
    topics: [
      'Passive Electronic Components: Resistors, Capacitors and Inductors (Color Coding & Testing)',
      'Semiconductor Theory: P-Type, N-Type and PN-Junction Diodes',
      'Power Supply Units: Half-Wave, Full-Wave Bridge Rectifiers and Filters',
      'Bipolar Junction Transistors (BJT) and Field Effect Transistors (FET)',
      'Electronic Amplifiers, Oscillators and Transducers',
      'Digital Electronics: Number Systems, Boolean Algebra and Logic Gates (AND, OR, NOT, NAND, NOR)',
      'Electronic Communication Systems and Soldering/PCB Assembly',
    ],
  },
  'Home Management': {
    code: 'HMG',
    category: 'Pre-Vocational',
    description: 'Principles of home management, family resources, housing, interior decoration, consumer education, and family living.',
    topics: [
      'Meaning, Steps and Motivators of Home Management (Values, Goals, Standards)',
      'Decision-Making and Family Resources (Human and Non-Human Resources)',
      'Time, Energy and Money Management (Family Budgeting)',
      'Family Housing, Interior Decoration, Furniture and Lighting',
      'Maintenance and Care of Household Surfaces, Fabrics and Laundry Work',
      'Consumer Education, Family Living, Marriage and Parenting',
    ],
  },
  'Food and Nutrition': {
    code: 'FDN',
    category: 'Pre-Vocational',
    description: 'Human nutrition, food nutrients, kitchen management, food hygiene, cooking methods, food preservation, and meal planning.',
    topics: [
      'Introduction to Food and Nutrition, Nutrients and Deficiency Diseases',
      'Digestion, Absorption and Metabolism of Food Nutrients',
      'Kitchen Planning, Equipment, Safety and Food Hygiene/Sanitation',
      'Methods of Cooking (Moist Heat, Dry Heat, Frying) and Heat Transfer',
      'Food Commodities: Cereals, Legumes, Meat, Fish, Eggs, Milk, Fruits and Vegetables',
      'Food Spoilage, Preservation, Storage and Meal Planning for Different Groups',
      'Flour Cookery, Raising Agents, Beverages and Rechauffe (Leftover Foods)',
    ],
  },
  'Clothing and Textiles': {
    code: 'CLT',
    category: 'Pre-Vocational',
    description: 'Textile fibres and fabrics, sewing equipment, pattern drafting, garment construction, wardrobe planning, and laundry.',
    topics: [
      'Classification and Properties of Textile Fibres (Natural and Man-Made Fibres)',
      'Yarn Construction and Fabric Production Methods (Weaving, Knitting, Crocheting)',
      'Fabric Finishes, Dyeing (Tie & Dye, Batik) and Printing',
      'Sewing Tools, Sewing Machine Parts, Operation and Maintenance',
      'Body Measurements, Basic Stitches, Seams and Fullness Control (Darts, Pleats, Gathers)',
      'Pattern Drafting, Adaptation and Garment Construction Processes',
      'Wardrobe Planning, Good Grooming and Care/Laundry of Clothing',
    ],
  },
  'Data Processing': {
    code: 'DPR',
    category: 'Sciences',
    description: 'History of computing, data models, database management systems (DBMS), relational databases, spreadsheets, and data security.',
    topics: [
      'History of Computing and Digitalization of Data',
      'Data and Information, Data Handling and Data Processing Cycle',
      'Information Transmission, Mediums and Operating Systems',
      'Word Processing, Spreadsheet Packages and Presentation Packages',
      'Database Management Systems (DBMS) and Data Modeling (Hierarchical, Network, Relational)',
      'Normal Forms (1NF, 2NF, 3NF), Entity-Relationship Diagrams and SQL Basics',
      'Computer Ethics, Data Security, Computer Viruses and Maintenance',
    ],
  },
  Fisheries: {
    code: 'FSH',
    category: 'Pre-Vocational',
    description: 'Culturable fish species, pond construction and management, fish nutrition, water quality, harvesting, and fish preservation.',
    topics: [
      'Meaning, Importance and Branches of Fisheries in Nigeria',
      'Classification and Identification of Culturable Fish Species (Tilapia, Clarias/Catfish)',
      'Fish Pond Site Selection, Construction and Pond Preparation',
      'Fish Pond Management, Water Quality Monitoring (pH, Dissolved Oxygen, Turbidity)',
      'Fish Feeds, Feeding Regimes and Fish Diseases/Predators Control',
      'Fishing Gears, Harvesting Methods, Fish Processing, Preservation and Marketing',
    ],
  },
  Marketing: {
    code: 'MKT',
    category: 'Commercial',
    description: 'Marketing concepts, marketing mix (4Ps), consumer behavior, market segmentation, advertising, distribution, and e-marketing.',
    topics: [
      'Introduction to Marketing: Meaning, Functions, History and Marketing Concepts',
      'The Marketing Mix (Product, Price, Place, Promotion) and Marketing Environment',
      'Classification of Products (Consumer and Industrial Goods)',
      'Consumer and Organizational Buying Behaviour',
      'Market Segmentation, Targeting, Positioning and Marketing Research',
      'Pricing Strategies, Channels of Distribution, Transportation and Warehousing',
      'Promotion: Advertising, Sales Promotion, Personal Selling, Merchandising and E-Marketing',
    ],
  },
  'Animal Husbandry': {
    code: 'ANH',
    category: 'Pre-Vocational',
    description: 'Livestock classification, anatomy/physiology, animal reproduction, livestock nutrition, rangeland management, and animal health.',
    topics: [
      'Meaning, Importance and Problems of Animal Husbandry in West Africa',
      'Classification of Farm Animals (Ruminants and Monogastrics) and Breeds',
      'Anatomy and Physiology of Farm Animals (Digestive, Reproductive, Mammary Systems)',
      'Livestock Reproduction, Artificial Insemination and Hatchery Management',
      'Animal Nutrition: Classes of Livestock Feeds, Ration Formulation and Pasture/Rangeland Management',
      'Housing, Routine Management Practices (Culling, Dehorning, Castration, Identification)',
      'Livestock Parasites, Diseases, Prevention and Biosecurity',
    ],
  },
  Bookkeeping: {
    code: 'BKP',
    category: 'Commercial',
    description: 'Business transactions, source documents, books of original entry, double-entry ledger posting, trial balance, and simple final accounts.',
    topics: [
      'Meaning, History, Importance and Ethics of Bookkeeping',
      'Assets, Liabilities, Capital and the Accounting Equation',
      'Source Documents (Invoices, Receipts, Debit/Credit Notes, Vouchers)',
      'Books of Original Entry (Sales, Purchases, Returns Day Books and General Journal)',
      'Double Entry System and Posting to Ledger Accounts',
      'Single, Two-Column, Three-Column and Petty Cash Books',
      'Trial Balance Extraction, Bank Reconciliation and Simple Trading, Profit & Loss Account',
    ],
  },
};

function buildClassCatalog(
  baseCatalog: Record<string, RawSubjectSyllabus>,
  _classLevel: ClassLevelId
): Record<string, RawSubjectSyllabus> {
  const result: Record<string, RawSubjectSyllabus> = {};

  Object.entries(baseCatalog).forEach(([subjectName, syllabus]) => {
    result[subjectName] = {
      ...syllabus,
      topics: syllabus.topics.map((topic) => `${topic}`),
    };
  });

  return result;
}

export const NAPPS_CURRICULUM_SYLLABUS: Record<
  ClassLevelId,
  Record<string, RawSubjectSyllabus>
> = {
  JSS1: buildClassCatalog(JSS_SUBJECT_CATALOG, 'JSS1'),
  JSS2: buildClassCatalog(JSS_SUBJECT_CATALOG, 'JSS2'),
  JSS3: buildClassCatalog(JSS_SUBJECT_CATALOG, 'JSS3'),
  SS1: buildClassCatalog(SSS_SUBJECT_CATALOG, 'SS1'),
  SS2: buildClassCatalog(SSS_SUBJECT_CATALOG, 'SS2'),
  SS3: buildClassCatalog(SSS_SUBJECT_CATALOG, 'SS3'),
};

// Single Source of Truth Helpers derived directly from curriculumData.ts
export const VALID_CLASS_LEVELS: ClassLevelId[] = CLASS_LEVEL_METADATA.map(
  (c) => c.id
);

export function isValidClassLevel(value: string | null): value is ClassLevelId {
  return Boolean(value && VALID_CLASS_LEVELS.includes(value as ClassLevelId));
}

export function getDefaultSubjectForClass(classLevel: ClassLevelId): string {
  const subjects = Object.keys(NAPPS_CURRICULUM_SYLLABUS[classLevel] || {});
  return subjects[0] || '';
}

export function getDefaultMockSubjectsForClass(
  classLevel: ClassLevelId,
  count = 4
): string[] {
  const subjects = Object.keys(NAPPS_CURRICULUM_SYLLABUS[classLevel] || {});
  return subjects.slice(0, Math.min(count, subjects.length));
}

export function getTotalUniqueSyllabusSubjects(): number {
  const uniqueNames = new Set<string>();
  VALID_CLASS_LEVELS.forEach((cls: ClassLevelId) => {
    Object.keys(NAPPS_CURRICULUM_SYLLABUS[cls] || {}).forEach((sub: string) =>
      uniqueNames.add(sub)
    );
  });
  return uniqueNames.size;
}