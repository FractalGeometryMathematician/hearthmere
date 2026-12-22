'use strict';
/* Static data: palettes, civilisations, technologies, traits, buildings and the shape of the Atlantic world. */

// ---------- palettes ----------
const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
const PAL = [
  { grass: [92, 168, 72], hill: [104, 146, 84] },
  { grass: [80, 158, 62], hill: [98, 138, 76] },
  { grass: [74, 150, 66], hill: [92, 132, 78] },
  { grass: [136, 156, 80], hill: [128, 136, 90] },
];
const SKIN = [[246, 214, 182], [228, 182, 142], [192, 138, 98], [170, 120, 80], [142, 98, 68], [106, 72, 52]];
const HOOD = [[110, 90, 70], [80, 100, 70], [140, 60, 50], [90, 90, 110], [200, 190, 160]];
const AZTEC_TUNIC = [[236, 228, 206], [226, 216, 190], [214, 120, 60], [60, 140, 130], [236, 228, 206], [180, 60, 60]];
const PIRATE_TUNIC = [[150, 40, 40], [60, 60, 70], [220, 210, 190], [40, 70, 110], [120, 90, 60]];

// ---------- civilisations ----------
// first-name lists alternate male, female. tone: [mean, spread] of skin tone, 0 palest to 1 darkest.
const EURO_HAIR = [[62, 42, 30], [32, 28, 26], [152, 92, 42], [216, 186, 114], [126, 62, 40], [44, 34, 30], [96, 66, 42]];
const DARK_HAIR = [[30, 26, 24], [24, 20, 20], [44, 34, 30]];
const CIV = {
  spanish: {
    adj: 'Spanish', folk: 'Spanish', crown: 'the Crown of Castile', flag: 'spain', banner: [196, 32, 40], banner2: [244, 196, 40], style: 'stucco', keep: 'fort', stone: [214, 192, 146], crop: 'wheat', european: true, tone: [.24, .07], hair: EURO_HAIR,
    roofs: [[188, 88, 58], [198, 106, 66], [170, 78, 54]], walls: [[240, 232, 214], [232, 206, 150], [236, 222, 196]],
    soldier: 'soldado', look: { body: [170, 172, 180], sash: [196, 32, 40], helm: 'morion' },
    towns: ['Sevilla', 'Santo Domingo', 'La Habana', 'San Juan', 'Santiago', 'Cartagena', 'Veracruz', 'San Agustín', 'Portobelo', 'Caracas', 'Campeche', 'Trujillo', 'Cumaná', 'Baracoa'],
    first: ['Diego', 'Isabel', 'Juan', 'María', 'Pedro', 'Catalina', 'Alonso', 'Lucía', 'Rodrigo', 'Inés', 'Francisco', 'Beatriz', 'Gonzalo', 'Leonor', 'Hernando', 'Teresa'],
    last: ['de la Vega', 'García', 'Morales', 'Herrera', 'Castillo', 'Navarro', 'Ortega', 'Ruiz', 'Delgado', 'Ramos', 'Colón', 'Pinzón'],
    ships: ['Santa María', 'Pinta', 'Niña', 'San Felipe', 'Santa Ana', 'Nuestra Señora', 'San Mateo', 'Santísima Trinidad', 'San José', 'La Concepción', 'Santa Rosa', 'San Pedro'],
    tunic: [[176, 60, 50], [226, 206, 160], [120, 70, 50], [60, 60, 70], [196, 150, 70], [236, 230, 214]],
  },
  portuguese: {
    adj: 'Portuguese', folk: 'Portuguese', crown: 'the Crown of Portugal', flag: 'portugal', banner: [30, 120, 60], banner2: [200, 30, 40], style: 'stucco', keep: 'fort', stone: [232, 222, 200], crop: 'wheat', european: true, tone: [.27, .07], hair: EURO_HAIR,
    roofs: [[196, 96, 60], [180, 84, 56]], walls: [[244, 240, 230], [226, 214, 180], [236, 200, 120]],
    soldier: 'besteiro', look: { body: [176, 178, 186], sash: [30, 120, 60], helm: 'morion' },
    towns: ['Lisboa', 'São Jorge da Mina', 'Salvador', 'Olinda', 'Luanda', 'São Tomé', 'Recife', 'Porto Seguro', 'Cacheu', 'Belém', 'Natal', 'Ilhéus', 'Axim'],
    first: ['João', 'Maria', 'Afonso', 'Inês', 'Duarte', 'Beatriz', 'Vasco', 'Leonor', 'Bartolomeu', 'Catarina', 'Pedro', 'Isabel', 'Fernão', 'Joana'],
    last: ['da Gama', 'Dias', 'Cabral', 'Pereira', 'Teixeira', 'Fernandes', 'Gonçalves', 'Correia', 'Barros', 'Lopes'],
    ships: ['São Gabriel', 'São Rafael', 'Bérrio', 'Santo António', 'São Cristóvão', 'Flor de la Mar', 'Santa Catarina', 'São Jorge', 'Madre de Deus', 'Espírito Santo'],
    tunic: [[60, 110, 80], [226, 210, 170], [140, 70, 50], [70, 70, 80], [190, 150, 80], [236, 230, 214]],
  },
  british: {
    adj: 'English', folk: 'English', crown: 'the English Crown', flag: 'england', banner: [200, 30, 40], banner2: [244, 244, 240], style: 'timber', keep: 'castle', stone: [158, 154, 148], crop: 'wheat', european: true, tone: [.08, .05], hair: EURO_HAIR,
    roofs: [[200, 164, 96], [84, 96, 116], [170, 78, 62]], walls: [[236, 224, 196]],
    soldier: 'redcoat', look: { body: [184, 40, 40], sash: [236, 230, 214], helm: 'tricorn' },
    towns: ['London', 'Jamestown', 'Plymouth', 'Boston', 'Bridgetown', 'Charles Town', 'Port Royal', 'Kingston', 'Nassau', "St. John's", 'Hamilton', 'Providence', 'Savannah'],
    first: ['Thomas', 'Mary', 'William', 'Anne', 'John', 'Elizabeth', 'Henry', 'Margaret', 'Edward', 'Alice', 'Richard', 'Jane', 'George', 'Sarah'],
    last: ['Smith', 'Fletcher', 'Hawkins', 'Cooper', 'Turner', 'Wright', 'Mercer', 'Ashby', 'Carter', 'Thatcher', 'Drake', 'Raleigh'],
    ships: ['Matthew', 'Swallow', 'Resolution', 'Dauntless', 'Endeavour', 'Merlin', 'Lion', 'Unity', 'Hart', 'Falcon', 'Mayflower', 'Golden Hind'],
    tunic: [[150, 86, 60], [96, 120, 80], [120, 104, 150], [176, 150, 96], [110, 130, 150], [96, 96, 92]],
  },
  french: {
    adj: 'French', folk: 'French', crown: 'the French Crown', flag: 'france', banner: [36, 64, 150], banner2: [236, 200, 70], style: 'french', keep: 'chateau', stone: [204, 200, 188], crop: 'wheat', european: true, tone: [.13, .06], hair: EURO_HAIR,
    roofs: [[76, 86, 106], [90, 100, 120], [70, 78, 96]], walls: [[242, 238, 228], [236, 228, 206]],
    soldier: 'fusilier', look: { body: [44, 70, 160], sash: [236, 230, 214], helm: 'tricorn' },
    towns: ['Paris', 'Québec', 'Montréal', 'Port-Royal', 'Saint-Louis', 'Cap-Français', 'Fort-Royal', 'Cayenne', 'Nouvelle-Orléans', 'Basse-Terre', 'Gorée', 'Louisbourg', 'Trois-Rivières'],
    first: ['Jean', 'Marie', 'Louis', 'Marguerite', 'Pierre', 'Jeanne', 'Antoine', 'Claire', 'Étienne', 'Madeleine', 'Henri', 'Sophie', 'Jacques', 'Anne'],
    last: ['Dubois', 'Laurent', 'Moreau', 'Lefèvre', 'Girard', 'Fontaine', 'Rousseau', 'Leclerc', 'Marchand', 'Bonnet', 'Cartier', 'Champlain'],
    ships: ['La Belle', 'Grande Hermine', 'Fortuné', 'Le Soleil', "L'Aigle", 'La Licorne', 'Le Triomphe', 'La Dauphine', 'Le Brave', 'La Sirène', 'Le Zéphyr'],
    tunic: [[110, 130, 170], [226, 216, 190], [150, 90, 70], [90, 110, 80], [180, 160, 120], [140, 60, 70]],
  },
  dutch: {
    adj: 'Dutch', folk: 'Dutch', crown: 'the Estates of Holland', flag: 'dutch', banner: [222, 110, 30], banner2: [36, 72, 150], style: 'dutch', keep: 'brickfort', stone: [172, 98, 72], crop: 'wheat', european: true, tone: [.07, .05], hair: EURO_HAIR,
    roofs: [[150, 70, 50], [120, 60, 46], [80, 80, 90]], walls: [[172, 86, 64], [150, 76, 58], [186, 104, 76]],
    soldier: 'schutter', look: { body: [52, 52, 60], sash: [222, 110, 30], helm: 'brim' },
    towns: ['Amsterdam', 'Nieuw Amsterdam', 'Willemstad', 'Paramaribo', 'Fort Oranje', 'Nieuw Holland', 'Fort Nassau', 'Oranjestad', 'Kralendijk', 'Philipsburg', 'Beverwijck', 'Zeelandia'],
    first: ['Jan', 'Maria', 'Pieter', 'Anna', 'Willem', 'Grietje', 'Hendrik', 'Neeltje', 'Cornelis', 'Aaltje', 'Joost', 'Geertruida'],
    last: ['van Dijk', 'de Vries', 'Bakker', 'Visser', 'Jansen', 'de Groot', 'Smit', 'Mulder', 'van der Berg', 'Kuiper'],
    ships: ['Halve Maen', 'Zeeleeuw', 'Hollandia', 'Gouden Leeuw', 'Eendracht', 'Walvis', 'Zeehond', 'Oranje', 'Vergulde Draeck', 'Amsterdam'],
    tunic: [[60, 60, 66], [226, 220, 204], [150, 110, 70], [90, 100, 130], [200, 120, 50], [110, 70, 60]],
  },
  aztec: {
    adj: 'Aztec', folk: 'Aztecs', crown: 'the Mexica', flag: 'aztec', banner: [30, 150, 140], banner2: [236, 190, 50], style: 'adobe', keep: 'pyramid', stone: [200, 182, 146], crop: 'maize', european: false, tone: [.5, .05], hair: DARK_HAIR, dress: 'meso', helm: 'feathers',
    roofs: [[170, 140, 90], [190, 120, 80], [150, 120, 80]], walls: [[218, 186, 140], [226, 200, 160], [206, 170, 126]],
    soldier: 'jaguar warrior', look: { body: [214, 168, 60], sash: [30, 150, 140], helm: 'feathers' },
    towns: ['Tenochtitlan', 'Cempoala', 'Tlacopan', 'Texcoco', 'Xicalango', 'Cholula', 'Huexotla', 'Coatlán', 'Tochtepec', 'Cuauhnáhuac'],
    first: ['Cuauhtli', 'Citlali', 'Tenoch', 'Xochitl', 'Yaotl', 'Itzel', 'Necalli', 'Coaxoch', 'Mazatl', 'Yaretzi', 'Ollin', 'Quiahuitl', 'Tlacotl', 'Nochtli', 'Tototl', 'Atl'],
    last: [''], ships: ['Quetzal', 'Ehecatl', 'Xiuhcoatl', 'Cipactli', 'Atlacatl', 'Coatl'],
    tunic: AZTEC_TUNIC,
  },
  maya: {
    adj: 'Maya', folk: 'Maya', crown: 'the Maya lords', flag: 'maya', banner: [150, 40, 120], banner2: [80, 180, 120], style: 'adobe', keep: 'pyramid', stone: [210, 200, 176], crop: 'maize', european: false, tone: [.52, .05], hair: DARK_HAIR, dress: 'meso', helm: 'feathers',
    roofs: [[176, 150, 96], [160, 130, 84]], walls: [[232, 220, 190], [220, 204, 170], [236, 226, 200]],
    soldier: 'holkan', look: { body: [210, 200, 170], sash: [150, 40, 120], helm: 'feathers' },
    towns: ["Ti'ho", 'Chetumal', 'Tulum', 'Champotón', 'Cozumel', 'Tayasal', 'Utatlán', 'Iximché', 'Zací', 'Chakan'],
    first: ['Balam', 'Ixchel', 'Kukul', 'Sak', 'Chak', 'Ix Kanul', 'Itzam', 'Nikte', 'Kan', 'Yatzil', 'Ahau', 'Kinich'],
    last: [''], ships: ['Kukulkan', 'Chaak', 'Itzamna', 'Ek Chuah'],
    tunic: [[236, 228, 206], [214, 200, 170], [150, 40, 120], [60, 140, 110], [226, 216, 190]],
  },
  taino: {
    adj: 'Taíno', folk: 'Taíno', crown: 'the caciques', flag: 'taino', banner: [220, 140, 40], banner2: [40, 40, 40], style: 'hut', keep: 'palisade', stone: [150, 120, 80], crop: 'maize', european: false, tone: [.47, .05], hair: DARK_HAIR, dress: 'bare', helm: 'headband',
    roofs: [[196, 164, 98]], walls: [[200, 168, 120]],
    soldier: 'naboría warrior', look: { body: [200, 140, 70], sash: [220, 140, 40], helm: 'headband' },
    towns: ['Maguá', 'Jaragua', 'Higüey', 'Marién', 'Boriquén', 'Cubanacán', 'Xaymaca', 'Bainoa', 'Guaccayarima'],
    first: ['Guacanagarí', 'Anacaona', 'Caonabo', 'Higuamota', 'Hatuey', 'Yuisa', 'Cotubanamá', 'Guaybana', 'Agüeybaná', 'Iguanamá', 'Mayobanex', 'Casiguaya'],
    last: [''], ships: ['canoe'],
    tunic: [[200, 168, 120], [226, 210, 170], [180, 120, 70]],
  },
  iroquois: {
    adj: 'Haudenosaunee', folk: 'Haudenosaunee', crown: 'the Great Law of Peace', flag: 'iroquois', banner: [110, 60, 150], banner2: [236, 232, 220], style: 'hut', keep: 'palisade', stone: [150, 130, 100], crop: 'maize', european: false, tone: [.42, .05], hair: DARK_HAIR, dress: 'buck', helm: 'feathers',
    roofs: [[150, 120, 90]], walls: [[150, 120, 90]],
    soldier: 'warrior', look: { body: [150, 110, 76], sash: [110, 60, 150], helm: 'feathers' },
    towns: ['Onondaga', 'Ganondagan', 'Kanatsiohareke', 'Oneida', 'Cayuga', 'Hochelaga', 'Stadacona', 'Kanesatake', 'Tionontoguen'],
    first: ['Hiawatha', 'Jigonsaseh', 'Deganawida', 'Aliquipiso', 'Tadodaho', 'Kahente', 'Ayenwatha', 'Gaiwiio', 'Sagoyewatha', 'Kateri', 'Karonhiaktatie', 'Tsiohkwa'],
    last: [''], ships: ['canoe'],
    tunic: [[150, 110, 76], [170, 130, 90], [130, 96, 66]],
  },
  muskogee: {
    adj: 'Muscogee', folk: 'Muscogee', crown: 'the mico of Coosa', flag: 'muskogee', banner: [200, 80, 40], banner2: [240, 230, 210], style: 'hut', keep: 'mound', stone: [150, 110, 80], crop: 'maize', european: false, tone: [.45, .05], hair: DARK_HAIR, dress: 'buck', helm: 'feathers',
    roofs: [[186, 156, 96]], walls: [[170, 130, 90]],
    soldier: 'warrior', look: { body: [170, 120, 80], sash: [200, 80, 40], helm: 'feathers' },
    towns: ['Coosa', 'Cofitachequi', 'Etowah', 'Tascalusa', 'Apalachee', 'Tuckabatchee', 'Ocmulgee', 'Chiaha'],
    first: ['Tuskaloosa', 'Hopoie', 'Chitto', 'Sehoy', 'Hadjo', 'Mvskoke', 'Fixico', 'Lvste', 'Emathla', 'Hokte', 'Yaholo', 'Cvto'],
    last: [''], ships: ['canoe'],
    tunic: [[170, 130, 90], [190, 150, 100], [140, 100, 70]],
  },
  tupi: {
    adj: 'Tupinambá', folk: 'Tupinambá', crown: 'the morubixaba', flag: 'tupi', banner: [230, 190, 30], banner2: [200, 40, 40], style: 'hut', keep: 'palisade', stone: [150, 130, 90], crop: 'maize', european: false, tone: [.5, .05], hair: DARK_HAIR, dress: 'bare', helm: 'feathers',
    roofs: [[196, 170, 104]], walls: [[180, 150, 100]],
    soldier: 'warrior', look: { body: [200, 60, 40], sash: [230, 190, 30], helm: 'feathers' },
    towns: ['Kirymurê', 'Itaparica', 'Paraguaçu', 'Jaguaribe', 'Piratininga', 'Potiguara', 'Tabajara', 'Caeté'],
    first: ['Cunhambebe', 'Iracema', 'Araribóia', 'Moema', 'Tibiriçá', 'Paraguaçu', 'Aimberê', 'Jaci', 'Piquerobi', 'Potira', 'Jaguaré', 'Iara'],
    last: [''], ships: ['canoe'],
    tunic: [[200, 150, 100], [180, 130, 90]],
  },
  kongo: {
    adj: 'Kongo', folk: 'Bakongo', crown: 'the Manikongo', flag: 'kongo', banner: [200, 40, 40], banner2: [240, 220, 120], style: 'hut', keep: 'palace', stone: [176, 120, 80], crop: 'millet', european: false, tone: [.87, .05], hair: DARK_HAIR, dress: 'wrap', helm: null,
    roofs: [[190, 160, 96]], walls: [[176, 120, 80]],
    soldier: 'warrior', look: { body: [200, 60, 50], sash: [240, 220, 120], helm: 'band' },
    towns: ['Mbanza Kongo', 'Mpinda', 'Soyo', 'Mbamba', 'Nsundi', 'Mpemba', 'Loango', 'Ndongo'],
    first: ['Nzinga', 'Nzinga', 'Mvemba', 'Kimpa', 'Nkuwu', 'Mpanzu', 'Ndofunsu', 'Leonor', 'Ndambi', 'Mafuta', 'Lukeni', 'Kiluanji'],
    last: [''], ships: ['canoe'],
    tunic: [[200, 60, 50], [230, 200, 140], [180, 130, 70], [100, 60, 120], [240, 220, 120]],
  },
  benin: {
    adj: 'Edo', folk: 'Edo', crown: 'the Oba of Benin', flag: 'benin', banner: [170, 30, 40], banner2: [220, 180, 60], style: 'adobe', keep: 'palace', stone: [168, 92, 60], crop: 'yam', european: false, tone: [.88, .05], hair: DARK_HAIR, dress: 'wrap', helm: null,
    roofs: [[170, 140, 90]], walls: [[176, 100, 66], [160, 90, 60], [186, 112, 76]],
    soldier: 'Ekpo warrior', look: { body: [200, 180, 120], sash: [170, 30, 40], helm: 'band' },
    towns: ['Edo', 'Ughoton', 'Eko', 'Ijebu', 'Owo', 'Akure', 'Warri', 'Udo'],
    first: ['Ewuare', 'Idia', 'Ozolua', 'Iden', 'Esigie', 'Emotan', 'Ohen', 'Orhue', 'Ehengbuda', 'Osaro', 'Uwaifo', 'Imade'],
    last: [''], ships: ['canoe'],
    tunic: [[236, 228, 206], [200, 60, 50], [220, 180, 60], [140, 90, 60]],
  },
  akan: {
    adj: 'Akan', folk: 'Akan', crown: 'the Bono kings', flag: 'akan', banner: [230, 180, 20], banner2: [30, 110, 60], style: 'adobe', keep: 'palace', stone: [180, 120, 70], crop: 'yam', european: false, tone: [.86, .05], hair: DARK_HAIR, dress: 'wrap', helm: null,
    roofs: [[180, 150, 92]], walls: [[190, 130, 84], [176, 116, 76]],
    soldier: 'asafo', look: { body: [230, 180, 20], sash: [30, 110, 60], helm: 'band' },
    towns: ['Bono Manso', 'Mankessim', 'Begho', 'Denkyira', 'Akwamu', 'Fetu', 'Abrem', 'Komenda'],
    first: ['Kwame', 'Ama', 'Kofi', 'Akosua', 'Kwaku', 'Adwoa', 'Yaw', 'Abena', 'Kwabena', 'Akua', 'Kwasi', 'Yaa'],
    last: [''], ships: ['canoe'],
    tunic: [[230, 180, 20], [30, 110, 60], [200, 60, 40], [236, 220, 180]],
  },
  jolof: {
    adj: 'Wolof', folk: 'Wolof', crown: 'the Buurba Jolof', flag: 'jolof', banner: [40, 120, 160], banner2: [240, 230, 200], style: 'hut', keep: 'palace', stone: [190, 150, 100], crop: 'millet', european: false, tone: [.9, .04], hair: DARK_HAIR, dress: 'robe', helm: 'band',
    roofs: [[200, 176, 110]], walls: [[196, 160, 110]],
    soldier: 'ceddo', look: { body: [60, 90, 140], sash: [240, 230, 200], helm: 'band' },
    towns: ['Yang-Yang', 'Kajoor', 'Waalo', 'Bawol', 'Siin', 'Saalum', 'Rufisque', 'Joal'],
    first: ['Ndiadiane', 'Yacine', 'Lat Dior', 'Ndatté', 'Birayamb', 'Fatim', 'Bourba', 'Awa', 'Amari', 'Khady', 'Samba', 'Ndeye'],
    last: [''], ships: ['canoe'],
    tunic: [[60, 90, 140], [236, 230, 210], [120, 150, 190], [200, 170, 110]],
  },
  songhai: {
    adj: 'Songhai', folk: 'Songhai', crown: 'the Askia of Gao', flag: 'songhai', banner: [120, 80, 40], banner2: [230, 220, 190], style: 'adobe', keep: 'palace', stone: [196, 150, 100], crop: 'millet', european: false, tone: [.84, .05], hair: DARK_HAIR, dress: 'robe', helm: 'band',
    roofs: [[196, 160, 110]], walls: [[200, 150, 100], [190, 140, 92], [210, 164, 112]],
    soldier: 'cavalryman', look: { body: [230, 220, 190], sash: [120, 80, 40], helm: 'band' },
    towns: ['Gao', 'Timbuktu', 'Djenné', 'Kukiya', 'Tendirma', 'Walata', 'Kabara', 'Dendi'],
    first: ['Sonni Ali', 'Kassaye', 'Askia', 'Fatima', 'Mahmud', 'Aïssata', 'Daoud', 'Hawa', 'Ishaq', 'Kadidia', 'Bakar', 'Mariama'],
    last: [''], ships: ['canoe'],
    tunic: [[230, 220, 190], [100, 130, 170], [196, 150, 100], [236, 230, 214]],
  },
  kalmar: {
    adj: 'Danish', folk: 'Danes', crown: 'the Kalmar Union', flag: 'kalmar', banner: [196, 30, 46], banner2: [244, 244, 240], style: 'timber', keep: 'castle', stone: [150, 140, 132], crop: 'wheat', european: true, landPower: true, tone: [.05, .04], hair: EURO_HAIR,
    roofs: [[170, 60, 48], [150, 54, 44], [90, 96, 104]], walls: [[236, 226, 200]],
    soldier: 'knekt', look: { body: [176, 36, 44], sash: [244, 244, 240], helm: 'kettle' },
    towns: ['København', 'Stockholm', 'Oslo', 'Bergen', 'Lund', 'Kalmar', 'Aarhus', 'Uppsala', 'Visby', 'Odense', 'Ribe', 'Stavanger', 'Linköping', 'Aalborg'],
    first: ['Hans', 'Karen', 'Niels', 'Kirsten', 'Erik', 'Margrete', 'Olaf', 'Ingrid', 'Sten', 'Birgitta', 'Knud', 'Sigrid', 'Peder', 'Anne'],
    last: ['Jensen', 'Nielsen', 'Hansen', 'Eriksson', 'Olsen', 'Sture', 'Bille', 'Rosenkrantz', 'Trolle', 'Gyldenstierne', 'Andersson', 'Brahe'],
    ships: ['Gribshunden', 'Maria', 'Engelen', 'Sankt Erik', 'Svanen', 'Elefanten', 'Hannibal', 'Tre Kroner', 'Løven', 'Morian'],
    tunic: [[150, 60, 56], [110, 120, 140], [200, 190, 160], [90, 100, 80], [130, 100, 70], [80, 80, 90]],
  },
  austrian: {
    adj: 'Austrian', folk: 'Austrians', crown: 'the House of Habsburg', flag: 'austria', banner: [210, 40, 46], banner2: [244, 244, 240], style: 'timber', keep: 'castle', stone: [180, 172, 160], crop: 'wheat', european: true, landPower: true, tone: [.1, .05], hair: EURO_HAIR,
    roofs: [[60, 70, 84], [150, 70, 52], [96, 110, 90]], walls: [[240, 232, 210]],
    soldier: 'landsknecht', look: { body: [210, 50, 50], sash: [244, 236, 200], helm: 'plume' },
    towns: ['Wien', 'Graz', 'Linz', 'Innsbruck', 'Klagenfurt', 'Laibach', 'Triest', 'Wiener Neustadt', 'Krems', 'Bozen', 'Feldkirch', 'Steyr', 'Villach', 'Cilli'],
    first: ['Maximilian', 'Anna', 'Georg', 'Barbara', 'Leopold', 'Margarethe', 'Friedrich', 'Katharina', 'Sigmund', 'Elisabeth', 'Ulrich', 'Agnes', 'Johann', 'Kunigunde'],
    last: ['Gruber', 'Huber', 'Bauer', 'Wagner', 'Pichler', 'Steiner', 'Moser', 'von Liechtenstein', 'Hofer', 'Eder', 'Schwarz', 'Fugger'],
    ships: ['Sankt Georg', 'Adler', 'Donau', 'Habsburg', 'Austria', 'Löwe'],
    tunic: [[160, 60, 50], [226, 220, 200], [90, 110, 80], [120, 110, 150], [180, 150, 90], [70, 70, 80]],
  },
  polish: {
    adj: 'Polish-Lithuanian', folk: 'Poles and Lithuanians', crown: 'the Jagiellonian Crown', flag: 'poland', banner: [200, 26, 50], banner2: [244, 244, 240], style: 'timber', keep: 'castle', stone: [190, 110, 80], crop: 'wheat', european: true, landPower: true, tone: [.08, .05], hair: EURO_HAIR,
    roofs: [[176, 76, 52], [150, 64, 46], [80, 90, 70]], walls: [[234, 222, 196]],
    soldier: 'hussar', look: { body: [190, 34, 52], sash: [236, 200, 70], helm: 'fur' },
    towns: ['Kraków', 'Warszawa', 'Wilno', 'Poznań', 'Lwów', 'Gdańsk', 'Toruń', 'Lublin', 'Grodno', 'Kijów', 'Mińsk', 'Połock', 'Smoleńsk', 'Kamieniec'],
    first: ['Jan', 'Katarzyna', 'Kazimierz', 'Jadwiga', 'Aleksander', 'Barbara', 'Zygmunt', 'Elżbieta', 'Mikołaj', 'Zofia', 'Stanisław', 'Anna', 'Vytautas', 'Ona'],
    last: ['Kowalski', 'Nowak', 'Zamoyski', 'Radziwiłł', 'Tarnowski', 'Wiśniewski', 'Ostrogski', 'Sapieha', 'Lubomirski', 'Kmita', 'Chodkiewicz', 'Gasztołd'],
    ships: ['Smok', 'Orzeł', 'Wisła', 'Biały Lew', 'Panna Wodna', 'Gdańsk'],
    tunic: [[176, 40, 56], [90, 110, 150], [210, 196, 150], [110, 90, 60], [70, 110, 80], [150, 130, 100]],
  },
  ottoman: {
    adj: 'Ottoman', folk: 'Ottomans', crown: 'the Sublime Porte', flag: 'ottoman', banner: [200, 20, 30], banner2: [244, 244, 240], style: 'stucco', keep: 'fort', stone: [226, 216, 196], crop: 'wheat', european: true, landPower: true, tone: [.3, .07], hair: DARK_HAIR,
    roofs: [[180, 86, 56], [164, 76, 50], [120, 130, 140]], walls: [[242, 236, 222], [232, 220, 196]],
    soldier: 'janissary', look: { body: [44, 70, 140], sash: [210, 40, 40], helm: 'bork' },
    towns: ['Konstantiniyye', 'Edirne', 'Selanik', 'Bursa', 'Sofya', 'Filibe', 'Üsküb', 'İzmir', 'Ankara', 'Konya', 'Saraybosna', 'Semendire', 'Niş', 'Atina'],
    first: ['Mehmed', 'Ayşe', 'Bayezid', 'Fatma', 'Selim', 'Hatice', 'Mustafa', 'Gülbahar', 'Ahmed', 'Emine', 'Hasan', 'Zeynep', 'Murad', 'Mihrimah'],
    last: ['Pasha', 'Bey', 'Reis', 'Efendi', 'Ağa', 'Çelebi', 'Hayreddin', 'Kemal', 'Sinan', 'Yusuf', 'Davud', 'Piri'],
    ships: ['Göke', 'Kadırga', 'Bastarda', 'Mahone', 'Kalyon', 'Barça', 'Hilal', 'Şimşek', 'Yıldırım', 'Deniz Kartalı'],
    tunic: [[180, 50, 50], [236, 226, 200], [60, 90, 150], [200, 160, 70], [80, 120, 90], [110, 60, 90]],
  },
  papal: {
    adj: 'Papal', folk: 'Romans', crown: 'the Holy See', flag: 'papal', banner: [236, 196, 60], banner2: [244, 244, 240], style: 'stucco', keep: 'fort', stone: [226, 214, 190], crop: 'wheat', european: true, landPower: true, tone: [.12, .05], hair: EURO_HAIR,
    roofs: [[196, 96, 60], [180, 84, 52], [206, 116, 72]], walls: [[240, 224, 190], [232, 206, 164], [244, 236, 214]],
    soldier: 'papal guard', look: { body: [236, 196, 60], sash: [200, 40, 40], helm: 'morion' },
    towns: ['Roma', 'Bologna', 'Perugia', 'Ancona', 'Ravenna', 'Viterbo', 'Urbino', 'Rimini', 'Ferrara', 'Spoleto', 'Orvieto', 'Civitavecchia', 'Ascoli', 'Forlì'],
    first: ['Rodrigo', 'Giulia', 'Cesare', 'Lucrezia', 'Giovanni', 'Vannozza', 'Alessandro', 'Adriana', 'Giuliano', 'Felice', 'Ascanio', 'Costanza', 'Paolo', 'Vittoria'],
    last: ['Borgia', 'Orsini', 'Colonna', 'della Rovere', 'Farnese', 'Savelli', 'Caetani', 'Conti', 'Bentivoglio', 'Malatesta', 'Montefeltro', 'Cybo'],
    ships: ['San Pietro', 'Santa Croce', 'Chiavi', 'San Paolo'],
    tunic: [[160, 60, 50], [90, 110, 150], [210, 196, 150], [110, 90, 60], [70, 110, 80], [150, 120, 90]],
  },
  hre: {
    adj: 'Imperial', folk: 'Germans', crown: 'the Holy Roman Empire', flag: 'hre', banner: [236, 196, 40], banner2: [30, 30, 34], style: 'timber', keep: 'castle', stone: [170, 150, 130], crop: 'wheat', european: true, landPower: true, tone: [.12, .05], hair: EURO_HAIR,
    roofs: [[150, 64, 48], [120, 60, 48], [80, 86, 96]], walls: [[236, 226, 200]],
    soldier: 'landsknecht', look: { body: [38, 36, 42], sash: [236, 196, 40], helm: 'plume' },   // the Empire's black and gold, unlike the papal yellow
    towns: ['Frankfurt', 'Köln', 'Nürnberg', 'Augsburg', 'Lübeck', 'Hamburg', 'Prag', 'Mainz', 'Regensburg', 'Straßburg', 'Ulm', 'Bremen', 'Leipzig', 'Breslau'],
    first: ['Heinrich', 'Margarete', 'Konrad', 'Anna', 'Albrecht', 'Elisabeth', 'Friedrich', 'Katharina', 'Jakob', 'Ursula', 'Ulrich', 'Barbara', 'Wilhelm', 'Agnes'],
    last: ['Fugger', 'Welser', 'Müller', 'Schmidt', 'Schneider', 'Wittelsbach', 'Hohenzollern', 'Wettin', 'Dürer', 'Behaim', 'Imhoff', 'Tucher'],
    ships: ['Adler von Lübeck', 'Peter von Danzig', 'Hanse', 'Jesus von Lübeck', 'Roter Löwe', 'Kaiser'],
    tunic: [[160, 60, 50], [90, 110, 150], [210, 196, 150], [110, 90, 60], [70, 110, 80], [150, 120, 90]],
  },
  mamluk: {
    adj: 'Mamluk', folk: 'Egyptians', crown: 'the Mamluk Sultan', flag: 'mamluk', banner: [214, 168, 40], banner2: [40, 40, 44], style: 'stucco', keep: 'fort', stone: [222, 200, 156], crop: 'wheat', european: true, landPower: true, tone: [.38, .07], hair: DARK_HAIR,
    roofs: [[200, 176, 130], [186, 160, 116], [150, 130, 100]], walls: [[236, 220, 184], [226, 206, 166], [240, 230, 206]],
    soldier: 'mamluk', look: { body: [214, 168, 40], sash: [40, 40, 44], helm: 'bork' },
    towns: ['al-Qahira', 'al-Iskandariya', 'Dimyat', 'Rashid', 'Asyut', 'Qus', 'al-Mansura', 'Bilbays', 'al-Fayyum', 'Aswan', 'Tanta', 'Akhmim'],
    first: ['Qaytbay', 'Fatima', 'Qansuh', 'Khadija', 'Tumanbay', 'Aisha', 'Barsbay', 'Zaynab', 'Jaqmaq', 'Maryam', 'Inal', 'Sitt al-Mulk'],
    last: ['al-Ghawri', 'al-Ashraf', 'al-Zahir', 'ibn Iyas', 'al-Suyuti', 'al-Nasiri', 'al-Jarkasi', 'Yashbak', 'Azbak', 'Khayrbak'],
    ships: ['Ghurab', 'Burtusa', 'Shini', 'al-Nasr', 'Hilal al-Nil', 'Sa\'ada'],
    tunic: [[214, 168, 40], [236, 226, 200], [150, 60, 40], [60, 90, 120], [200, 190, 160], [110, 80, 60]],
  },
  hafsid: {
    adj: 'Hafsid', folk: 'Tunisians', crown: 'the Hafsid Caliph', flag: 'hafsid', banner: [60, 130, 84], banner2: [240, 236, 220], style: 'stucco', keep: 'fort', stone: [230, 222, 200], crop: 'wheat', european: true, landPower: true, tone: [.34, .07], hair: DARK_HAIR,
    roofs: [[236, 232, 220], [210, 200, 180], [80, 130, 170]], walls: [[246, 242, 232], [236, 230, 214]],
    soldier: 'Zuwawa guard', look: { body: [240, 236, 220], sash: [60, 130, 84], helm: 'bork' },
    towns: ['Tunis', 'Qustantina', 'Bijaya', 'Annaba', 'Susa', 'Sfax', 'al-Mahdiya', 'Qayrawan', 'Bizerte', 'Qabis', 'Tarabulus', 'Jarba'],
    first: ['Abu Abdallah', 'Fatima', 'Uthman', 'Aisha', 'Hasan', 'Khadija', 'Yahya', 'Zaynab', 'Ahmad', 'Umm Hani', 'Muhammad', 'Rabia'],
    last: ['ibn Khaldun', 'al-Hafsi', 'al-Tunisi', 'al-Qurashi', 'ibn Arafa', 'al-Wazzan', 'al-Mursi', 'al-Bijai'],
    ships: ['Ghurab', 'Shini', 'Tarida', 'al-Fath', 'Sa\'iqa'],
    tunic: [[240, 236, 220], [60, 130, 84], [200, 60, 50], [70, 100, 150], [210, 190, 140]],
  },
  wattasid: {
    adj: 'Moroccan', folk: 'Moroccans', crown: 'the Wattasid Sultan', flag: 'wattasid', banner: [160, 36, 56], banner2: [40, 120, 70], style: 'stucco', keep: 'fort', stone: [214, 160, 120], crop: 'wheat', european: true, landPower: true, tone: [.4, .07], hair: DARK_HAIR,
    roofs: [[190, 120, 80], [60, 120, 90], [176, 110, 74]], walls: [[226, 176, 136], [214, 160, 120], [236, 200, 164]],
    soldier: 'Berber horseman', look: { body: [160, 36, 56], sash: [40, 120, 70], helm: 'bork' },
    towns: ['Fas', 'Miknas', 'Marrakush', 'Sala', 'Titwan', 'Taza', 'Safi', 'Azammur', 'Tilimsan', 'Agadir', 'Sabta', 'Shafshawan'],
    first: ['Muhammad', 'Lalla Aisha', 'Ahmad', 'Fatima', 'Abu Hassun', 'Zahra', 'Ali', 'Khadija', 'Yahya', 'Sayyida', 'Idris', 'Mariam'],
    last: ['al-Wattasi', 'al-Fasi', 'al-Wazzan', 'al-Sanhaji', 'al-Zayyani', 'ibn Battuta', 'al-Marini', 'al-Hintati'],
    ships: ['Ghurab', 'Shini', 'Asad al-Bahr', 'Sala'],
    tunic: [[160, 36, 56], [236, 226, 200], [40, 120, 70], [180, 140, 90], [90, 70, 110]],
  },
  pirate: {
    adj: 'Pirate', folk: 'Brethren of the Coast', crown: 'the Brethren of the Coast', flag: 'pirate', banner: [34, 30, 34], banner2: [236, 232, 220], style: 'timber', keep: 'palisade', stone: [150, 130, 110], crop: 'yam', european: true, tone: [.3, .2], hair: DARK_HAIR,
    roofs: [[150, 120, 80], [120, 96, 70], [170, 140, 96]], walls: [[200, 180, 150], [180, 160, 130]],
    soldier: 'buccaneer', look: { body: [60, 50, 50], sash: [180, 30, 40], helm: 'morion' },
    towns: ['Tortuga', 'Nassau', 'Île-à-Vache', 'Isla de Pinos', 'Roatán', 'Barataria', 'Saba', 'Cayo Hueso', 'Ocracoke', 'Libertalia', 'Port Royal', 'Petit-Goâve'],
    first: ['Henry', 'Anne', 'Bartholomew', 'Mary', 'Edward', 'Jacquotte', 'François', 'Charlotte', 'Laurens', 'Grace', 'Jean', 'Rachel', 'Samuel', 'Elise'],
    last: ['Morgan', 'Bonny', 'Roberts', 'Read', 'Teach', 'Delahaye', "l'Olonnais", 'de Graaf', 'Vane', 'Bellamy', 'Le Vasseur', 'Kidd', 'Avery', 'Rackham'],
    ships: ['Revenge', 'Fancy', 'Whydah', 'Queen Anne\'s Revenge', 'Royal Fortune', 'Black Gull', 'Sea Wolf', 'Kraken', 'Adventure', 'Ranger'],
    tunic: [[150, 40, 40], [60, 60, 80], [200, 190, 160], [40, 40, 44], [120, 90, 60]],
  },
  maroon: {
    adj: 'Maroon', folk: 'Maroons', crown: 'their own council', flag: 'maroon', banner: [40, 100, 50], banner2: [220, 200, 60], style: 'hut', keep: 'palisade', stone: [150, 120, 80], crop: 'yam', european: false, tone: [.85, .06], hair: DARK_HAIR, dress: 'wrap', helm: 'band',
    roofs: [[190, 160, 96]], walls: [[170, 130, 90]],
    soldier: 'maroon fighter', look: { body: [90, 110, 70], sash: [220, 200, 60], helm: 'band' },
    towns: ['Palmares', 'Nanny Town', 'Accompong', 'San Basilio', 'Bas du Fleuve', 'Cudjoe Town', 'Moore Town', 'Ganga Zumba'],
    first: ['Zumbi', 'Nanny', 'Cudjoe', 'Dandara', 'Benkos', 'Queen Ana', 'Ganga', 'Akua', 'Quao', 'Abena', 'Kofi', 'Ama'],
    last: [''], ships: ['canoe'],
    tunic: [[170, 140, 100], [120, 110, 80], [200, 180, 140]],
  },
};
// colonial names, placed where the real settlements stood (lon, lat): a new colony takes the nearest unused one
const PLACES = {
  spanish: { 'Santo Domingo': [-69.9, 18.5], 'La Habana': [-82.4, 23.1], 'San Juan': [-66.1, 18.4], 'Santiago de Cuba': [-75.8, 20], 'Cartagena': [-75.5, 10.4], 'Veracruz': [-96.1, 19.2], 'San Agustín': [-81.3, 29.9], 'Portobelo': [-79.6, 9.5], 'Caracas': [-66.9, 10.5], 'Campeche': [-90.5, 19.8], 'Trujillo': [-86, 15.9], 'Cumaná': [-64.2, 10.4], 'Baracoa': [-74.5, 20.3], 'Pensacola': [-87.2, 30.4], 'Las Palmas': [-15.4, 28.1], 'Santa Marta': [-74.2, 11.2], 'Mérida': [-89.6, 21] },
  portuguese: { 'Salvador': [-38.5, -13], 'Olinda': [-34.9, -8], 'Luanda': [13.2, -8.8], 'São Tomé': [6.7, .3], 'Porto Seguro': [-39, -16.4], 'Cacheu': [-16.2, 12.3], 'Belém': [-48.5, -1.45], 'Natal': [-35.2, -5.8], 'Ilhéus': [-39, -14.8], 'Axim': [-2.2, 4.9], 'Funchal': [-16.9, 32.7], 'Ponta Delgada': [-25.7, 37.7], 'Ribeira Grande': [-23.6, 15], 'São Luís': [-44.3, -2.5], 'Fortaleza': [-38.5, -3.7] },
  british: { 'Jamestown': [-76.8, 37.2], 'Plymouth': [-70.7, 41.95], 'Boston': [-71, 42.36], 'Bridgetown': [-59.6, 13.1], 'Charles Town': [-79.9, 32.8], 'Port Royal': [-76.8, 17.9], 'Nassau': [-77.3, 25.1], "St. John's": [-52.7, 47.6], 'Hamilton': [-64.8, 32.3], 'Providence': [-71.4, 41.8], 'Savannah': [-81.1, 32.1], 'Philadelphia': [-75.2, 39.95], 'Belize': [-88.2, 17.5], 'Georgetown': [-58.2, 6.8], 'James Fort': [-16, 13.3], 'Halifax': [-63.6, 44.6] },
  french: { 'Québec': [-71.2, 46.8], 'Montréal': [-73.6, 45.5], 'Port-Royal': [-65.5, 44.7], 'Saint-Louis': [-16.5, 16], 'Cap-Français': [-72.2, 19.8], 'Fort-Royal': [-61.1, 14.6], 'Cayenne': [-52.3, 4.9], 'Nouvelle-Orléans': [-90.1, 29.95], 'Basse-Terre': [-61.7, 16], 'Gorée': [-17.4, 14.7], 'Louisbourg': [-60, 45.9], 'Trois-Rivières': [-72.5, 46.3], 'Biloxi': [-88.9, 30.4], 'Détroit': [-83, 42.3], 'Port-au-Prince': [-72.3, 18.5] },
  dutch: { 'Nieuw Amsterdam': [-74, 40.7], 'Willemstad': [-68.9, 12.1], 'Paramaribo': [-55.2, 5.85], 'Fort Oranje': [-73.75, 42.65], 'Mauritsstad': [-34.9, -8.1], 'Fort Nassau': [-1.1, 5.15], 'Oranjestad': [-70, 12.5], 'Kralendijk': [-68.3, 12.15], 'Philipsburg': [-63.05, 18.03], 'Nieuw Middelburg': [-57, 6.3], 'Fort Zeelandia': [-55.15, 5.8], 'Luanda': [13.2, -8.8] },
  kalmar: { 'Stockholm': [18.07, 59.33], 'Oslo': [10.75, 59.91], 'Bergen': [5.32, 60.39], 'Lund': [13.19, 55.7], 'Kalmar': [16.36, 56.66], 'Aarhus': [10.2, 56.16], 'Uppsala': [17.64, 59.86], 'Visby': [18.3, 57.64], 'Odense': [10.39, 55.4], 'Ribe': [8.76, 55.33], 'Stavanger': [5.73, 58.97], 'Linköping': [15.62, 58.41], 'Jönköping': [14.16, 57.78], 'Lödöse': [12.15, 58.03], 'Helsingborg': [12.69, 56.05], 'Aalborg': [9.92, 57.05], 'Schleswig': [9.57, 54.52], 'Kiel': [10.13, 54.32], 'Västerås': [16.54, 59.61], 'Örebro': [15.2, 59.27], 'Tønsberg': [10.4, 59.27] },
  austrian: { 'Graz': [15.44, 47.07], 'Linz': [14.29, 48.31], 'Innsbruck': [11.4, 47.27], 'Klagenfurt': [14.31, 46.62], 'Laibach': [14.51, 46.05], 'Triest': [13.77, 45.65], 'Wiener Neustadt': [16.24, 47.81], 'Krems': [15.6, 48.41], 'Bozen': [11.35, 46.5], 'Feldkirch': [9.6, 47.24], 'Steyr': [14.42, 48.04], 'Villach': [13.85, 46.61], 'Cilli': [15.26, 46.23], 'Freiburg': [7.85, 47.99] },
  polish: { 'Warszawa': [21.01, 52.23], 'Poznań': [16.93, 52.41], 'Lwów': [24.03, 49.84], 'Wilno': [25.28, 54.69], 'Gdańsk': [18.65, 54.35], 'Toruń': [18.6, 53.01], 'Lublin': [22.57, 51.25], 'Grodno': [23.83, 53.68], 'Kowno': [23.9, 54.9], 'Brześć': [23.7, 52.1], 'Kijów': [30.52, 50.45], 'Mińsk': [27.56, 53.9], 'Połock': [28.79, 55.49], 'Witebsk': [30.2, 55.19], 'Smoleńsk': [32.05, 54.78], 'Łuck': [25.33, 50.75], 'Kamieniec': [26.58, 48.68], 'Sandomierz': [21.75, 50.68], 'Płock': [19.7, 52.55], 'Gniezno': [17.6, 52.53], 'Kalisz': [18.09, 51.76], 'Elbląg': [19.4, 54.16], 'Czerkasy': [32.06, 49.44], 'Mohylew': [30.33, 53.9], 'Pińsk': [26.1, 52.1], 'Żytomierz': [28.66, 50.25], 'Bracław': [28.6, 48.8] },
  mamluk: { 'al-Iskandariya': [29.92, 31.2], 'Dimyat': [31.81, 31.42], 'Rashid': [30.42, 31.4], 'Asyut': [31.18, 27.18], 'Qus': [32.76, 25.91], 'al-Mansura': [31.38, 31.04], 'Bilbays': [31.56, 30.42], 'al-Fayyum': [30.84, 29.31], 'Aswan': [32.9, 24.09], 'Akhmim': [31.75, 26.56], 'Barqa': [20.9, 32.5], 'Siwa': [25.52, 29.2] },
  hafsid: { 'Qustantina': [6.61, 36.37], 'Bijaya': [5.08, 36.75], 'Annaba': [7.77, 36.9], 'Susa': [10.64, 35.83], 'Sfax': [10.76, 34.74], 'al-Mahdiya': [11.06, 35.5], 'Qayrawan': [10.1, 35.68], 'Bizerte': [9.87, 37.27], 'Qabis': [10.1, 33.88], 'Tarabulus': [13.18, 32.89], 'Jarba': [10.86, 33.8] },
  wattasid: { 'Miknas': [-5.55, 33.9], 'Marrakush': [-7.99, 31.63], 'Sala': [-6.8, 34.04], 'Titwan': [-5.37, 35.57], 'Taza': [-4.01, 34.21], 'Safi': [-9.24, 32.3], 'Azammur': [-8.33, 33.29], 'Tilimsan': [-1.32, 34.88], 'Agadir': [-9.6, 30.42], 'Shafshawan': [-5.27, 35.17] },
  ottoman: { 'Cezayir': [3.06, 36.75], 'Trablusgarp': [13.18, 32.9], 'Tunus': [10.17, 36.8], 'İskenderiye': [29.92, 31.2], 'Kahire': [31.24, 30.04], 'Bingazi': [20.07, 32.12], 'Cerbe': [10.86, 33.8], 'Vehran': [-0.64, 35.7], 'Bone': [7.77, 36.9], 'Dimyat': [31.81, 31.42], 'Edirne': [26.56, 41.68], 'Selanik': [22.94, 40.64], 'Sofya': [23.32, 42.7], 'Filibe': [24.75, 42.14], 'Üsküb': [21.43, 42.0], 'Bursa': [29.06, 40.19], 'İzmir': [27.14, 38.42], 'Ankara': [32.86, 39.93], 'Konya': [32.49, 37.87], 'Saraybosna': [18.41, 43.86], 'Semendire': [20.93, 44.66], 'Niş': [21.9, 43.32], 'Atina': [23.73, 37.98], 'Vidin': [22.88, 43.99], 'Tırnova': [25.63, 43.08], 'Varna': [27.91, 43.2], 'Gelibolu': [26.67, 40.41], 'Manisa': [27.43, 38.61], 'Kütahya': [29.98, 39.42], 'Antalya': [30.71, 36.9], 'Kastamonu': [33.78, 41.38], 'Eskişehir': [30.52, 39.78], 'Yanya': [20.85, 39.67], 'Mistra': [22.37, 37.07], 'Tirhala': [21.77, 39.55], 'Mostar': [17.81, 43.34], 'Akkerman': [30.35, 46.2], 'Kili': [29.27, 45.43], 'Silistre': [27.27, 44.12], 'İznik': [29.72, 40.43], 'Aydın': [27.84, 37.85] },
  papal: { 'Perugia': [12.39, 43.11], 'Ancona': [13.52, 43.62], 'Ravenna': [12.2, 44.42], 'Viterbo': [12.1, 42.42], 'Urbino': [12.64, 43.73], 'Rimini': [12.57, 44.06], 'Spoleto': [12.74, 42.73], 'Orvieto': [12.11, 42.72], 'Civitavecchia': [11.8, 42.09], 'Ascoli': [13.58, 42.85], 'Forlì': [12.04, 44.22] },
  hre: { 'Nürnberg': [11.08, 49.45], 'Hamburg': [9.99, 53.55], 'Mainz': [8.27, 50.0], 'Regensburg': [12.1, 49.01], 'Straßburg': [7.75, 48.58], 'Ulm': [9.99, 48.4], 'Bremen': [8.8, 53.08], 'Leipzig': [12.37, 51.34], 'Breslau': [17.04, 51.11], 'München': [11.58, 48.14], 'Dresden': [13.74, 51.05], 'Magdeburg': [11.63, 52.13], 'Erfurt': [11.03, 50.98], 'Trier': [6.64, 49.75], 'Münster': [7.63, 51.96], 'Stettin': [14.55, 53.43], 'Berlin': [13.4, 52.52], 'Würzburg': [9.93, 49.79], 'Basel': [7.59, 47.56], 'Zürich': [8.54, 47.37], 'Bern': [7.45, 46.95], 'Brünn': [16.61, 49.2], 'Konstanz': [9.18, 47.66], 'Heidelberg': [8.69, 49.4], 'Braunschweig': [10.52, 52.27], 'Kassel': [9.48, 51.31], 'Lüneburg': [10.41, 53.25], 'Goslar': [10.43, 51.91] },
};
const CIV_ORDER = ['spanish', 'portuguese', 'british', 'french', 'dutch', 'kalmar', 'austrian', 'polish', 'ottoman', 'papal', 'hre', 'mamluk', 'hafsid', 'wattasid', 'aztec', 'maya', 'taino', 'iroquois', 'muskogee', 'tupi', 'jolof', 'songhai', 'akan', 'benin', 'kongo'];
// where each civilisation first settles (longitude, latitude) and how many they begin with
// the real seats of power in 1492 (lon, lat)
const ANCHORS = { spanish: [-5.99, 37.39], portuguese: [-9.14, 38.72], british: [-0.13, 51.5], french: [2.35, 48.86], dutch: [4.9, 52.37], kalmar: [12.57, 55.68], austrian: [16.37, 48.21], polish: [19.94, 50.06], ottoman: [28.9, 41.05], mamluk: [31.24, 30.04], hafsid: [10.17, 36.8], wattasid: [-5.0, 34.03], papal: [12.48, 41.9], hre: [8.68, 50.11], aztec: [-99.13, 19.43], maya: [-89.62, 20.97], taino: [-70.52, 19.22], iroquois: [-76.15, 42.98], muskogee: [-84.8, 34.55], tupi: [-38.75, -12.75], jolof: [-15.3, 15.4], songhai: [-0.04, 16.27], akan: [-1.95, 7.75], benin: [5.62, 6.34], kongo: [14.24, -6.27] };
const START_POP = { spanish: 80, portuguese: 62, british: 64, french: 84, dutch: 52, kalmar: 58, austrian: 66, polish: 74, ottoman: 96, mamluk: 84, hafsid: 56, wattasid: 54, papal: 56, hre: 78, aztec: 96, maya: 60, taino: 44, iroquois: 46, muskogee: 44, tupi: 44, jolof: 46, songhai: 60, akan: 52, benin: 64, kongo: 64 };
// small outposts present in 1492: the Portuguese castle at Elmina
// the outposts and the great second cities each crown already held in 1492
const OUTPOSTS = [{ civ: 'portuguese', at: [-1.35, 5.08], pop: 18, name: 'São Jorge da Mina' },
  { civ: 'spanish', at: [2.17, 41.39], pop: 26, name: 'Barcelona' }, { civ: 'spanish', at: [-4.02, 39.86], pop: 24, name: 'Toledo' }, { civ: 'portuguese', at: [-8.61, 41.15], pop: 20, name: 'Porto' },
  { civ: 'british', at: [-1.08, 53.96], pop: 20, name: 'York' }, { civ: 'french', at: [4.83, 45.76], pop: 26, name: 'Lyon' }, { civ: 'french', at: [-0.58, 44.84], pop: 22, name: 'Bordeaux' },
  { civ: 'kalmar', at: [18.07, 59.33], pop: 24, name: 'Stockholm' },
  { civ: 'polish', at: [25.28, 54.69], pop: 26, name: 'Wilno' }, { civ: 'polish', at: [18.65, 54.35], pop: 22, name: 'Gdańsk' },
  { civ: 'ottoman', at: [22.94, 40.64], pop: 24, name: 'Selanik' }, { civ: 'ottoman', at: [32.86, 39.93], pop: 20, name: 'Ankara' },
  { civ: 'papal', at: [11.34, 44.49], pop: 20, name: 'Bologna' },
  { civ: 'hafsid', at: [6.61, 36.37], pop: 18, name: 'Qustantina' }, { civ: 'hafsid', at: [13.18, 32.89], pop: 16, name: 'Tarabulus' },
  { civ: 'wattasid', at: [-7.99, 31.63], pop: 18, name: 'Marrakush' }, { civ: 'portuguese', at: [-5.31, 35.89], pop: 12, name: 'Ceuta' },
  { civ: 'hre', at: [14.42, 50.08], pop: 22, name: 'Prag' }, { civ: 'hre', at: [10.69, 53.87], pop: 20, name: 'Lübeck' }, { civ: 'hre', at: [10.9, 48.37], pop: 20, name: 'Augsburg' }];
const MUSLIM = new Set(['ottoman', 'mamluk', 'hafsid', 'wattasid']);
const AFRICAN = new Set(['kongo', 'benin', 'akan', 'jolof', 'songhai']);
// how readily two crowns come to blows (symmetric)
const RIVAL = { 'british|spanish': 2.5, 'british|french': 3, 'dutch|spanish': 2.5, 'french|spanish': 2, 'portuguese|spanish': 1.5, 'british|dutch': 1.5, 'dutch|portuguese': 2, 'aztec|maya': 1.8, 'iroquois|muskogee': 1, 'benin|akan': 1.2, 'jolof|songhai': 1.6, 'kongo|benin': .5,
  'austrian|ottoman': 3.5, 'ottoman|polish': 2.5, 'kalmar|polish': 1.4, 'austrian|french': 2.5, 'austrian|polish': 1.3, 'dutch|kalmar': 1.6, 'british|kalmar': 1.3,
  'ottoman|spanish': 2.6, 'mamluk|ottoman': 3.2, 'hafsid|ottoman': 2, 'ottoman|wattasid': 1, 'hafsid|spanish': 2.6, 'portuguese|wattasid': 3, 'spanish|wattasid': 2.2, 'hafsid|wattasid': 1.5, 'hafsid|mamluk': .7, 'mamluk|portuguese': 1.4, 'hafsid|papal': 1.3, 'ottoman|portuguese': 1.6, 'french|ottoman': .6, 'austrian|spanish': .4, 'austrian|dutch': .4,
 
  'french|hre': 2, 'hre|polish': 1.2, 'hre|kalmar': 1.5, 'dutch|hre': .6, 'austrian|hre': .3 };
const rivalry = (a, b) => a === b ? 0.15 : (RIVAL[[a, b].sort().join('|')] || 1);
const LABELS = {
  aztec: { house: 'house', chapel: 'temple', mill: 'granary', barracks: 'warrior house', college: 'calmecac', smithy: 'obsidian workshop', tower: 'lookout', market: 'tianguis', dock: 'canoe landing', well: 'cistern' },
  native: { house: 'house', chapel: 'shrine', mill: 'granary', barracks: 'warrior lodge', college: "elders' lodge", smithy: 'workshop', tower: 'lookout', market: 'market', dock: 'canoe landing', well: 'well' },
  african: { house: 'compound', chapel: 'shrine', mill: 'granary', barracks: 'war camp', college: 'school', smithy: 'forge', tower: 'lookout', market: 'market', dock: 'canoe landing', well: 'well' },
  maghreb: { house: 'house', chapel: 'mosque', mill: 'windmill', barracks: 'kasbah', college: 'madrasa', smithy: 'smithy', tower: 'watchtower', market: 'souk', dock: 'arsenal', well: 'fountain' },
  ottoman: { house: 'house', chapel: 'mosque', mill: 'windmill', barracks: 'janissary barracks', college: 'medrese', smithy: 'smithy', tower: 'watchtower', market: 'bazaar', dock: 'tersane', well: 'fountain' },
  european: { house: 'house', chapel: 'church', mill: 'windmill', barracks: 'barracks', college: 'college', smithy: 'smithy', tower: 'watchtower', market: 'market', dock: 'shipyard', well: 'well' },
};
// trade goods of the Atlantic world: base price in gold
const GOODS = { sugar: { base: 6, name: 'sugar', unit: 'casks' }, tobacco: { base: 5, name: 'tobacco', unit: 'hogsheads' }, furs: { base: 7, name: 'furs', unit: 'bales' }, cloth: { base: 3, name: 'cloth', unit: 'bolts' }, guns: { base: 7, name: 'guns', unit: 'muskets' } };

// ---------- technologies ----------
const TECHS = [
  { id: 'agri', name: 'Crop Rotation', cost: 30, req: [], note: 'fields yield more' },
  { id: 'masonry', name: 'Masonry', cost: 40, req: [], note: 'stone houses' },
  { id: 'ships', name: 'Shipbuilding', cost: 45, req: [], note: 'shipyards and fishing boats' },
  { id: 'nav', name: 'Navigation', cost: 70, req: ['ships'], note: 'merchant ships, warships and colonies overseas' },
  { id: 'gun', name: 'Gunpowder', cost: 90, req: ['masonry'], note: 'muskets and cannon' },
  { id: 'press', name: 'Printing Press', cost: 80, req: [], note: 'faster learning' },
  { id: 'steel', name: 'Steel', cost: 100, req: ['masonry'], note: 'better arms' },
  { id: 'med', name: 'Medicine', cost: 100, req: ['press'], note: 'longer lives, more births' },
  { id: 'fort', name: 'Fortification', cost: 120, req: ['gun'], note: 'cannon towers' },
  { id: 'galleon', name: 'Galleons', cost: 140, req: ['nav'], note: 'great warships' },
  { id: 'bank', name: 'Banking', cost: 130, req: ['press'], note: 'richer trade' },
  { id: 'astro', name: 'Astronomy', cost: 160, req: ['nav', 'press'], note: 'swifter ships, faster learning' },
];
const TECH = Object.fromEntries(TECHS.map(t => [t.id, t]));
const EURO_TECH = ['masonry', 'ships', 'nav', 'gun', 'steel'];
const START_TECH = { spanish: EURO_TECH, portuguese: [...EURO_TECH, 'astro'], british: EURO_TECH, french: EURO_TECH, dutch: [...EURO_TECH, 'bank'], kalmar: EURO_TECH, austrian: ['masonry', 'gun', 'steel', 'press'], polish: ['masonry', 'agri', 'steel', 'gun'], ottoman: ['masonry', 'agri', 'gun', 'steel', 'ships', 'nav', 'fort'], mamluk: ['masonry', 'agri', 'steel', 'ships', 'press'], hafsid: ['masonry', 'agri', 'steel', 'ships'], wattasid: ['masonry', 'agri', 'steel', 'ships'], papal: ['masonry', 'agri', 'steel', 'press'], hre: ['masonry', 'agri', 'gun', 'steel', 'press'], aztec: ['agri', 'masonry'], maya: ['agri', 'masonry', 'press'], taino: ['agri'], iroquois: ['agri'], muskogee: ['agri'], tupi: [], jolof: ['agri'], songhai: ['agri', 'masonry', 'press'], akan: ['agri', 'steel'], benin: ['agri', 'masonry', 'steel'], kongo: ['agri', 'steel'], maroon: ['agri'] };

// ---------- traits ----------
const TRAITS = ['Brave', 'Craven', 'Strong', 'Diligent', 'Lazy', 'Curious', 'Devout', 'Seafaring', 'Cheerful', 'Gloomy', 'Greedy', 'Kind', 'Clumsy', 'Hardy', 'Gifted', 'Wanderer'];
const OPPOSED = { Brave: 'Craven', Craven: 'Brave', Diligent: 'Lazy', Lazy: 'Diligent', Cheerful: 'Gloomy', Gloomy: 'Cheerful' };

// ---------- buildings & ships ----------
const BT = {
  house: { w: 2, h: 2, wood: 14, stone: 6, work: 70, hp: 40 },
  smithy: { w: 2, h: 2, wood: 16, stone: 14, work: 90, hp: 50 },
  barracks: { w: 2, h: 2, wood: 22, stone: 12, work: 100, hp: 60 },
  chapel: { w: 2, h: 2, wood: 14, stone: 24, work: 120, hp: 70 },
  mill: { w: 2, h: 2, wood: 22, stone: 8, work: 90, hp: 45 },
  tower: { w: 1, h: 1, wood: 14, stone: 6, work: 60, hp: 40 },
  market: { w: 2, h: 2, wood: 18, stone: 4, work: 70, hp: 40 },
  well: { w: 1, h: 1, wood: 4, stone: 10, work: 40, hp: 60 },
  college: { w: 2, h: 2, wood: 24, stone: 30, work: 130, hp: 60 },
  dock: { w: 2, h: 2, wood: 26, stone: 6, work: 90, hp: 50 },
  workshop: { w: 2, h: 2, wood: 22, stone: 10, work: 90, hp: 50 },
  fort: { w: 3, h: 3, wood: 60, stone: 45, work: 400, hp: 420 },
  fortress: { w: 5, h: 5, wood: 90, stone: 120, work: 2000, hp: 1400 },
};
const SHIP = {
  fisher: { wood: 10, gold: 0, work: 40, hp: 3, speed: 10 },
  merchant: { wood: 22, gold: 6, work: 70, hp: 5, speed: 13 },
  warship: { wood: 36, gold: 14, work: 120, hp: 9, speed: 12 },
  transport: { hp: 10, speed: 13 },
  pirate: { hp: 12, speed: 15 },
  settlers: { hp: 5, speed: 13 },
  slaver: { hp: 6, speed: 13 },
};

// ---------- flavour ----------
const FLAVOR_BEACH = ['found a conch shell on the shore.', 'skipped stones across the shallows.', 'watched the sails on the horizon.', 'pocketed a piece of green sea glass.', 'found a bottle with a faded letter inside.', 'collected coconuts beneath the palms.'];
const FLAVOR_IDLE = ['sang an old song from home.', 'carved a little wooden boat.', 'traded gossip in the square.', 'paused to watch the pelicans dive.', 'napped in the shade of a palm.', 'picked hibiscus flowers for the windowsill.', 'practised a few steps of a dance.', 'told a tall tale about a sea serpent.'];
const FLAVOR_GUARD = ['polished a breastplate until it gleamed.', 'swore they saw a pirate sail. It was a pelican.', 'walked the bounds of the realm.', 'taught a child to march in step.'];
const FLAVOR_TRAIT = { Cheerful: ['whistled all the way to work.', 'made the whole square laugh.'], Gloomy: ['stared out to sea for a long while.', 'complained about the heat.'], Greedy: ['counted their coins twice.', 'haggled a merchant down to half price.'], Kind: ['shared their supper with a stranger.', 'mended a neighbour\'s roof for free.'], Devout: ['lit a candle at dawn.', 'prayed for calm seas.'], Curious: ['spent the afternoon sketching birds.', 'took apart a clock to see how it worked.'], Wanderer: ['walked to the far shore just to see it.', 'talked of sailing beyond the horizon.'], Lazy: ['dozed off against a barrel.', 'took a very long lunch.'] };

// ---------- the soldiers of the age ----------
// English and French infantry changed out of all knowing between 1492 and 1700: the English billman in the white coat
// and red cross of St George became the redcoat of the New Model Army (1645); the French franc-archer gave way to the
// arquebusier, then to the fusilier (1670s). The tricorn hat came in only in the 1690s.
const gameYear = () => 1492 + Math.floor(((typeof S !== 'undefined' && S) ? S.t : 0) / (SEASON_DAYS * 4));
const ERA_TROOPS = {
  british: [[1645, 'billman', { body: [226, 222, 208], sash: [200, 30, 40], helm: 'kettle' }],
            [1690, 'redcoat', { body: [184, 40, 40], sash: [236, 230, 214], helm: 'brim' }],
            [1e9, 'redcoat', { body: [184, 40, 40], sash: [236, 230, 214], helm: 'tricorn' }]],
  french: [[1535, 'franc-archer', { body: [226, 222, 208], sash: [36, 64, 150], helm: 'kettle' }],
           [1670, 'arquebusier', { body: [44, 70, 160], sash: [236, 230, 214], helm: 'morion' }],
           [1690, 'fusilier', { body: [44, 70, 160], sash: [236, 230, 214], helm: 'brim' }],
           [1e9, 'fusilier', { body: [44, 70, 160], sash: [236, 230, 214], helm: 'tricorn' }]],
};
for (const civ in ERA_TROOPS) {
  const eras = ERA_TROOPS[civ], now = () => { const y = gameYear(); return eras.find(e => y < e[0]); };
  Object.defineProperty(CIV[civ], 'soldier', { get: () => now()[1], configurable: true });
  Object.defineProperty(CIV[civ], 'look', { get: () => now()[2], configurable: true });
}
