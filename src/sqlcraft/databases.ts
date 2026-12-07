const names = (source: string) => source.split('|');
const quote = (value: string | number | null) =>
  value === null
    ? 'NULL'
    : typeof value === 'number'
      ? String(value)
      : "'" + value.replace(/'/g, "''") + "'";
type Value = string | number | null;
type SeedTable = { name: string; fields: string; rows: Value[][] };
const table = (
  name: string,
  fields: string,
  labels: string,
  row: (i: number, title: string) => Value[] = (i, title) => [i, title],
): SeedTable => ({
  name,
  fields,
  rows: names(labels).map((title, i) => row(i + 1, title)),
});

const artists = table(
  'tblArtists',
  'ArtistID INTEGER PRIMARY KEY, Artist TEXT NOT NULL',
  'Nova Echo|June Atlas|The Lanterns|River Bloom|Blue Arcade|Orchid Lane|Paper Orbit|Maple Drive|Velvet Signal|Silver Map|Dune Choir|Hollow Pines|North Tide|Cedar Night|The Daybreaks',
);
const music = table(
  'tblMusic',
  'TrackID INTEGER PRIMARY KEY, Title TEXT NOT NULL, Artist TEXT NOT NULL, Genre TEXT NOT NULL, Streams INTEGER, Grammy BOOLEAN CHECK (Grammy IN (0,1)), ArtistID INTEGER REFERENCES tblArtists(ArtistID)',
  'Hello Horizon|Yellow Kite|City Lights|Faraway Train|Shape of Rain|Slow Motion|After the Storm|Saturn Lights|Coastline|Amber Road|Falling Leaves|Sunbeam|Moonlit Drive|Midnight Radio|First Light|Lost at Sea|Paper Planes|Neon Ferry|Quiet Hours|Wide Awake',
  (i, title) => {
    const artist = artists.rows[(i - 1) % 14];
    return [
      i,
      title,
      artist[1],
      ['Pop', 'Rock', 'Jazz', 'Electronic'][(i - 1) % 4],
      20000 + i * 7300,
      i % 3 === 1 ? 1 : 0,
      artist[0],
    ];
  },
);

const teams = table(
  'tblTeams',
  'TeamID INTEGER PRIMARY KEY, Team TEXT NOT NULL',
  'Harbour Rovers|Northbridge City|Eastbank United|Maple Town|Ironhill FC',
);
const products = table(
  'tblProducts',
  'ProductID INTEGER PRIMARY KEY, Product TEXT, Category TEXT, Price REAL, InStock BOOLEAN CHECK (InStock IN (0,1))',
  'Desk Lamp|A5 Notebook|Drawing Pencils|Cable Tidy|Water Bottle|Lunch Box|Desk Clock|Colour Markers|Backpack|Travel Mug|Mouse Mat|LED Torch|Card Folder|Mini Tripod|Plant Pot',
  (i, title) => [
    i,
    title,
    ['Desk', 'Stationery', 'Travel'][(i - 1) % 3],
    2.95 + i * 1.5,
    i % 4 ? 1 : 0,
  ],
);
const customers = table(
  'tblCustomers',
  'CustomerID INTEGER PRIMARY KEY, Customer TEXT, Region TEXT',
  'Cedar Co|Glasshouse Co|Oak Studio|River Shop|Sky Supplies|Moss Works|Stone Studio|Fern Store',
  (i, title) => [i, title, ['North', 'South', 'West'][(i - 1) % 3]],
);
const books = table(
  'tblBooks',
  'BookID INTEGER PRIMARY KEY, Title TEXT, Genre TEXT, Pages INTEGER',
  'The Last Lighthouse|The Glass Garden|Tracks Across Mars|A Map of Clouds|Learning to Code|Forest at Dawn|The River Atlas|Beneath the Ice|The Inventor’s Shed|Birds of the Coast|The Long Way Home|Music in Motion|The Clockmaker|Pocket Astronomy|The Night Train',
  (i, title) => [
    i,
    title,
    ['Fiction', 'Science', 'Technology'][(i - 1) % 3],
    90 + 14 * i,
  ],
);
const habitats = table(
  'tblHabitats',
  'HabitatID INTEGER PRIMARY KEY, Habitat TEXT',
  'Woodland|Grassland|Freshwater|Coast|Mountain|Desert',
);
const planets = table(
  'tblPlanets',
  'PlanetID INTEGER PRIMARY KEY, Planet TEXT, RadiusKm REAL, Rocky BOOLEAN CHECK (Rocky IN (0,1))',
  'Aster|Nereid|Onyx|Coral|Dawn|Ember|Gale|Halo|Juno|Kite|Lumen|Mica|Nova|Opal|Pyre',
  (i, title) => [i, title, 1500.5 + 823 * i, i % 3 ? 1 : 0],
);

type PracticeDatabase = {
  title: string;
  description: string;
  tables: SeedTable[];
};
export const databases = {
  music: {
    title: 'Music Library',
    description: 'Explore fictional tracks, artists and streaming figures.',
    tables: [artists, music],
  },
  gaming: {
    title: 'Gaming',
    description: 'Compare fictional games and player scores.',
    tables: [
      table(
        'tblGames',
        'GameID INTEGER PRIMARY KEY, Title TEXT, Genre TEXT, Rating REAL',
        'Pixel Quest|Fusion Race|Moon Raiders|Farm Forge|Grid Rally|Deep Signal|Cloud Catcher|Iron Castle|Puzzle Pier|Orbit Camp|Skybound|Maze Mapper|Echo Arena|Harbour Run|Desert Flight',
        (i, title) => [
          i,
          title,
          ['Puzzle', 'Racing', 'Adventure'][(i - 1) % 3],
          3 + i / 10,
        ],
      ),
      table(
        'tblPlayers',
        'PlayerID INTEGER PRIMARY KEY, Player TEXT, GameID INTEGER REFERENCES tblGames(GameID), Score INTEGER',
        'Cobalt|Bramble|Dusk|Quartz|Indigo|Teal|Sage|Moss|Flint|Birch|Aqua|Ivory|Coral|Slate|Saffron',
        (i, title) => [i, title, 1 + (i % 8), 180 + i * 63],
      ),
    ],
  },
  football: {
    title: 'Football League',
    description: 'Investigate fictional teams, players and match results.',
    tables: [
      teams,
      table(
        'tblPlayers',
        'PlayerID INTEGER PRIMARY KEY, Player TEXT, TeamID INTEGER REFERENCES tblTeams(TeamID), Position TEXT, Goals INTEGER',
        'Alex Flint|Sam Reed|Charlie Bay|Robin Hale|Morgan Dove|Jamie Finch|Taylor Moss|Jordan Ash|Casey Gale|Avery Hart|Riley Sky|Drew Dean|Quinn Vale|Cameron Dove|Blake Reed',
        (i, title) => [
          i,
          title,
          1 + (i % 5),
          ['Forward', 'Midfielder', 'Defender'][i % 3],
          i % 8,
        ],
      ),
      table(
        'tblMatches',
        'MatchID INTEGER PRIMARY KEY, Fixture TEXT, HomeTeamID INTEGER REFERENCES tblTeams(TeamID), AwayTeamID INTEGER REFERENCES tblTeams(TeamID), Played DATE, HomeGoals INTEGER, AwayGoals INTEGER',
        'Opening day|River derby|Spring round|Bank holiday|Cup warmup|Harbour night|Midweek round|Town derby|League opener|Saturday cup|Hill derby|Closing round|Community cup|Winter round|League finale',
        (i, title) => [
          i,
          title,
          1 + (i % 5),
          1 + ((i + 2) % 5),
          '2026-03-' + String(i).padStart(2, '0'),
          i % 4,
          i % 3,
        ],
      ),
    ],
  },
  cinema: {
    title: 'Cinema',
    description: 'Browse an invented film catalogue and its featured actors.',
    tables: [
      table(
        'tblMovies',
        'MovieID INTEGER PRIMARY KEY, Title TEXT, Genre TEXT, ReleaseYear INTEGER, Runtime INTEGER',
        'Harbour Lights|Edge of Winter|The Copper Key|Signal Lost|Under the Pier|Paper City|Moon Archive|Snow Letter|The Garden Gate|Silent Orbit|North Window|A Day in June|Crater Road|Wrong Platform|The Last Tram',
        (i, title) => [
          i,
          title,
          ['Drama', 'Mystery', 'Sci-fi'][(i - 1) % 3],
          2006 + i,
          83 + 3 * i,
        ],
      ),
      table(
        'tblActors',
        'ActorID INTEGER PRIMARY KEY, Actor TEXT, MovieID INTEGER REFERENCES tblMovies(MovieID)',
        'Iris Vale|Eli March|Maya West|Milo Frost|Zoe Hill|Ivo Crane|Nina Stone|Luca Wells|Ada North|Otis Webb|Rae Holt|Kit Field|Lyra Park|Jude Brook|Noa Sands',
        (i, title) => [i, title, 1 + (i % 12)],
      ),
    ],
  },
  shop: {
    title: 'Online Shop',
    description:
      'A fictional retailer’s products, business customers and orders.',
    tables: [
      products,
      customers,
      table(
        'tblOrders',
        'OrderID INTEGER PRIMARY KEY, Reference TEXT, CustomerID INTEGER REFERENCES tblCustomers(CustomerID), ProductID INTEGER REFERENCES tblProducts(ProductID), Quantity INTEGER, Ordered DATE',
        'OR-4201|OR-4202|OR-4203|OR-4204|OR-4205|OR-4206|OR-4207|OR-4208|OR-4209|OR-4210|OR-4211|OR-4212|OR-4213|OR-4214|OR-4215',
        (i, title) => [
          i,
          title,
          1 + (i % 7),
          1 + (i % 12),
          1 + (i % 5),
          '2026-05-' + String(i).padStart(2, '0'),
        ],
      ),
    ],
  },
  library: {
    title: 'School Library',
    description:
      'Explore a fictional catalogue and anonymous demonstration loans.',
    tables: [
      books,
      table(
        'tblBorrowers',
        'BorrowerID INTEGER PRIMARY KEY, Code TEXT',
        'Card A|Card B|Card C|Card D|Card E|Card F|Card G|Card H',
      ),
      table(
        'tblLoans',
        'LoanID INTEGER PRIMARY KEY, Reference TEXT, BookID INTEGER REFERENCES tblBooks(BookID), BorrowerID INTEGER REFERENCES tblBorrowers(BorrowerID), Due DATE, Returned BOOLEAN CHECK (Returned IN (0,1))',
        'LN-5201|LN-5202|LN-5203|LN-5204|LN-5205|LN-5206|LN-5207|LN-5208|LN-5209|LN-5210|LN-5211|LN-5212|LN-5213|LN-5214|LN-5215',
        (i, title) => [
          i,
          title,
          1 + (i % 12),
          1 + (i % 7),
          '2026-06-' + String(i).padStart(2, '0'),
          i % 4 ? 1 : 0,
        ],
      ),
    ],
  },
  wildlife: {
    title: 'Wildlife Discovery',
    description:
      'Classify animal species and their habitats using example observations.',
    tables: [
      habitats,
      table(
        'tblAnimals',
        'AnimalID INTEGER PRIMARY KEY, Animal TEXT, HabitatID INTEGER REFERENCES tblHabitats(HabitatID), MassKg REAL, Nocturnal BOOLEAN CHECK (Nocturnal IN (0,1))',
        'Red Fox|Brown Hare|River Otter|Grey Seal|Alpine Ibex|Fennec Fox|Tawny Owl|Meadow Pipit|Kingfisher|Puffin|Mountain Hare|Desert Hedgehog|Badger|Skylark|Common Frog',
        (i, title) => [
          i,
          title,
          1 + ((i - 1) % 6),
          [
            5.4, 3.5, 9.2, 170, 82, 1.1, 0.5, 0.02, 0.04, 0.48, 2.8, 0.46, 10.7,
            0.04, 0.03,
          ][i - 1],
          [1, 6, 7, 12, 13].includes(i) ? 1 : 0,
        ],
      ),
    ],
  },
  space: {
    title: 'Space Exploration',
    description: 'Investigate fictional planets and missions.',
    tables: [
      planets,
      table(
        'tblMissions',
        'MissionID INTEGER PRIMARY KEY, Mission TEXT, PlanetID INTEGER REFERENCES tblPlanets(PlanetID), Launch DATE, Successful BOOLEAN CHECK (Successful IN (0,1))',
        'Beacon|Starling|Pathlight|Solstice|Drift|Atlas|Seeker|Horizon|Mariner|Tern|Nightwatch|Compass|Surveyor|Meridian|Venture',
        (i, title) => [
          i,
          title,
          1 + (i % 12),
          '2025-09-' + String(i).padStart(2, '0'),
          i % 5 ? 1 : 0,
        ],
      ),
    ],
  },
} satisfies Record<string, PracticeDatabase>;

export type DatabaseId = keyof typeof databases;
export function practiceSeed(id: DatabaseId, alternate = false) {
  const { tables } = databases[id];
  const seed = tables
    .map(
      ({ name, fields, rows }) =>
        `CREATE TABLE ${name} (${fields}); INSERT INTO ${name} VALUES ${rows.map((row) => '(' + row.map(quote).join(', ') + ')').join(', ')};`,
    )
    .join('\n');
  const variant: Partial<Record<DatabaseId, string>> = {
    music:
      "UPDATE tblMusic SET Streams = Streams + 50000; INSERT INTO tblMusic VALUES (21,'Lantern Bay','Nova Echo','Pop',29000,0,1);",
    gaming:
      "UPDATE tblGames SET Rating = Rating - 0.3; UPDATE tblPlayers SET Score = Score + 90; INSERT INTO tblGames VALUES (16, 'Pocket Rally', 'Racing', 4.7);",
    shop: "UPDATE tblProducts SET Price = Price + 2.2; INSERT INTO tblProducts VALUES (16,'Sketch Pad','Stationery',7.25,1); INSERT INTO tblOrders VALUES (16, 'OR-4216', 8, 15, 5, '2026-05-16');",
  };
  return seed + (alternate ? (variant[id] ?? '') : '');
}
