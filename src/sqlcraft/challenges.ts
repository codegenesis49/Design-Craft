import type { DatabaseId } from './databases';
import type { Result } from './model';

// GCSE is listed first so classes start with SELECT, FROM and WHERE.
// Intermediate and Advanced go beyond the GCSE specifications.
export const levels = ['GCSE', 'Beginner', 'Intermediate', 'Advanced'] as const;
export const levelNotes: Record<Level, string> = {
  GCSE: 'SELECT, FROM and WHERE (with AND, OR and LIKE) across different tables. The last two questions add ORDER BY, which AQA GCSE includes.',
  Beginner: 'More SELECT, FROM and WHERE practice using the Music Library.',
  Intermediate:
    'Goes beyond GCSE: NOT, DISTINCT, BETWEEN and IN, alongside AND, OR, ORDER BY and LIKE.',
  Advanced: 'Beyond GCSE: aggregate functions, GROUP BY, joins and subqueries.',
};
export type Level = (typeof levels)[number];
type Task = [
  title: string,
  output: string,
  concept: string,
  solution: string,
  partial: string,
  ordered?: boolean,
  starter?: string,
];
export type Challenge = {
  id: number;
  level: Level;
  database: DatabaseId;
  title: string;
  output: string;
  concept: string;
  solution: string;
  partial: string;
  ordered: boolean;
  starter: string;
  /** The table or tables the learner needs, shown with the question. */
  tables: string[];
};
const groups: [Level, DatabaseId, Task[]][] = [
  [
    'Beginner',
    'music',
    [
      [
        'The complete catalogue',
        'Show every field and record in tblMusic.',
        'Wildcard (*)',
        'SELECT * FROM tblMusic',
        'SELECT ___ FROM tblMusic',
      ],
      [
        'A list of titles',
        'Show only the Title field from tblMusic.',
        'SELECT field',
        'SELECT Title FROM tblMusic',
        'SELECT ___ FROM tblMusic',
      ],
      [
        'Playlist credits',
        'Return Title followed by Artist for every track.',
        'Field list',
        'SELECT Title, Artist FROM tblMusic',
        'SELECT Title, ___ FROM tblMusic',
      ],
      [
        'Pop playlist',
        'Show all fields for tracks in the Pop genre.',
        'WHERE for text',
        "SELECT * FROM tblMusic WHERE Genre = 'Pop'",
        'SELECT * FROM tblMusic WHERE ___',
      ],
      [
        'Streaming highlights',
        'Return Title and Streams for tracks with more than 50,000 streams.',
        'Comparison operators',
        'SELECT Title, Streams FROM tblMusic WHERE Streams > 50000',
        'SELECT Title, Streams FROM tblMusic WHERE Streams ___ 50000',
      ],
      [
        'Award winners',
        'Return Title for tracks that won a Grammy. Grammy stores Yes or No.',
        'Text values',
        "SELECT Title FROM tblMusic WHERE Grammy = 'Yes'",
        'SELECT Title FROM tblMusic WHERE Grammy = ___',
      ],
      [
        'Artist spotlight',
        'Return Title and Artist for the artist Stormzy.',
        'String literals',
        "SELECT Title, Artist FROM tblMusic WHERE Artist = 'Stormzy'",
        'SELECT Title, Artist FROM tblMusic WHERE Artist = ___',
      ],
      [
        'Hidden gems',
        'Show Title and Streams for tracks with fewer than 50,000 streams.',
        'Less than',
        'SELECT Title, Streams FROM tblMusic WHERE Streams < 50000',
        'SELECT Title, Streams FROM tblMusic WHERE Streams ___ 50000',
      ],
      [
        'Repair the request',
        'Fix the query to return the Genre field for every track.',
        'SQL keyword spelling',
        'SELECT Genre FROM tblMusic',
        '___ Genre FROM tblMusic',
        false,
        'SELEC Genre FROM tblMusic;',
      ],
      [
        'Independent retrieval',
        'Return Title, Genre and Streams for tracks with exactly 41,000 streams.',
        'Projection and equality',
        'SELECT Title, Genre, Streams FROM tblMusic WHERE Streams = 41000',
        'SELECT Title, Genre, ___ FROM tblMusic WHERE ___',
      ],
    ],
  ],
  [
    'Intermediate',
    'gaming',
    [
      [
        'Racing favourites',
        'Return Title for Racing games with a Rating above 3.5.',
        'AND',
        "SELECT Title FROM tblGames WHERE Genre = 'Racing' AND Rating > 3.5",
        'SELECT Title FROM tblGames WHERE ___ AND ___',
      ],
      [
        'Two genres',
        'Return Title and Genre for Puzzle or Adventure games.',
        'OR',
        "SELECT Title, Genre FROM tblGames WHERE Genre = 'Puzzle' OR Genre = 'Adventure'",
        'SELECT Title, Genre FROM tblGames WHERE ___ OR ___',
      ],
      [
        'Something different',
        'Return Title for every game outside the Racing genre.',
        'NOT',
        "SELECT Title FROM tblGames WHERE NOT Genre = 'Racing'",
        'SELECT Title FROM tblGames WHERE NOT ___',
      ],
      [
        'A to Z',
        'Return Title in ascending alphabetical order.',
        'ORDER BY ASC',
        'SELECT Title FROM tblGames ORDER BY Title ASC',
        'SELECT Title FROM tblGames ORDER BY ___ ASC',
        true,
      ],
      [
        'Leaderboard',
        'Return Player and Score from highest to lowest score.',
        'ORDER BY DESC',
        'SELECT Player, Score FROM tblPlayers ORDER BY Score DESC',
        'SELECT Player, Score FROM tblPlayers ORDER BY ___ DESC',
        true,
      ],
      [
        'Filter menu',
        'Return each Genre once.',
        'DISTINCT',
        'SELECT DISTINCT Genre FROM tblGames',
        'SELECT ___ Genre FROM tblGames',
      ],
      [
        'Find a title',
        'Return Title for games beginning with the letter P.',
        'LIKE and %',
        "SELECT Title FROM tblGames WHERE Title LIKE 'P%'",
        'SELECT Title FROM tblGames WHERE Title LIKE ___',
      ],
      [
        'Mid-table scores',
        'Return Player and Score for scores from 500 through 1000 inclusive.',
        'BETWEEN',
        'SELECT Player, Score FROM tblPlayers WHERE Score BETWEEN 500 AND 1000',
        'SELECT Player, Score FROM tblPlayers WHERE Score BETWEEN ___ AND ___',
      ],
      [
        'Selected games',
        'Return Player and GameID for GameIDs 2, 4 or 6.',
        'IN',
        'SELECT Player, GameID FROM tblPlayers WHERE GameID IN (2, 4, 6)',
        'SELECT Player, GameID FROM tblPlayers WHERE GameID IN (___)',
      ],
      [
        'Recommendations',
        'Return Title for Puzzle or Adventure games rated above 3.6.',
        'Parentheses',
        "SELECT Title FROM tblGames WHERE (Genre = 'Puzzle' OR Genre = 'Adventure') AND Rating > 3.6",
        'SELECT Title FROM tblGames WHERE (___ OR ___) AND ___',
      ],
    ],
  ],
  [
    'Advanced',
    'shop',
    [
      [
        'Catalogue size',
        'Return one field called ProductCount with the number of products.',
        'COUNT and AS',
        'SELECT COUNT(*) AS ProductCount FROM tblProducts',
        'SELECT COUNT(___) AS ProductCount FROM tblProducts',
      ],
      [
        'Items ordered',
        'Return the total number of units ordered as Units.',
        'SUM',
        'SELECT SUM(Quantity) AS Units FROM tblOrders',
        'SELECT SUM(___) AS Units FROM tblOrders',
      ],
      [
        'Typical price',
        'Return the average product price as AveragePrice.',
        'AVG',
        'SELECT AVG(Price) AS AveragePrice FROM tblProducts',
        'SELECT AVG(___) AS AveragePrice FROM tblProducts',
      ],
      [
        'Price range',
        'Return the lowest and highest prices as LowPrice and HighPrice.',
        'MIN and MAX',
        'SELECT MIN(Price) AS LowPrice, MAX(Price) AS HighPrice FROM tblProducts',
        'SELECT MIN(___) AS LowPrice, MAX(___) AS HighPrice FROM tblProducts',
      ],
      [
        'Category totals',
        'Return Category and ProductCount for each category.',
        'GROUP BY',
        'SELECT Category, COUNT(*) AS ProductCount FROM tblProducts GROUP BY Category',
        'SELECT Category, COUNT(*) AS ProductCount FROM tblProducts GROUP BY ___',
      ],
      [
        'Repeat orders',
        'Return CustomerID and OrderCount for customers with more than two orders.',
        'HAVING',
        'SELECT CustomerID, COUNT(*) AS OrderCount FROM tblOrders GROUP BY CustomerID HAVING COUNT(*) > 2',
        'SELECT CustomerID, COUNT(*) AS OrderCount FROM tblOrders GROUP BY CustomerID HAVING ___',
      ],
      [
        'Order details',
        'Return Reference and Product for all orders with matching products.',
        'INNER JOIN',
        'SELECT Reference, Product FROM tblOrders INNER JOIN tblProducts ON tblOrders.ProductID = tblProducts.ProductID',
        'SELECT Reference, Product FROM tblOrders INNER JOIN tblProducts ON ___',
      ],
      [
        'Include inactive customers',
        'Return Customer and Reference for every customer. Include customers without orders.',
        'LEFT JOIN',
        'SELECT Customer, Reference FROM tblCustomers LEFT JOIN tblOrders ON tblCustomers.CustomerID = tblOrders.CustomerID',
        'SELECT Customer, Reference FROM tblCustomers LEFT JOIN tblOrders ON ___',
      ],
      [
        'Above-average prices',
        'Return Product and Price for products priced above the overall average.',
        'Scalar subquery',
        'SELECT Product, Price FROM tblProducts WHERE Price > (SELECT AVG(Price) FROM tblProducts)',
        'SELECT Product, Price FROM tblProducts WHERE Price > (SELECT ___ FROM tblProducts)',
      ],
      [
        'Catalogue gaps',
        'Return Product for products that have never been ordered.',
        'Subquery with NOT IN',
        'SELECT Product FROM tblProducts WHERE ProductID NOT IN (SELECT ProductID FROM tblOrders)',
        'SELECT Product FROM tblProducts WHERE ProductID NOT IN (SELECT ___ FROM tblOrders)',
      ],
    ],
  ],
];

// GCSE track: one table per question, drawn from different practice
// databases, so learners read a new table and its field names each time.
// Ids continue after the original 30 so saved progress and teacher
// assignments keep working.
type GcseTask = [
  database: DatabaseId,
  table: string,
  title: string,
  output: string,
  concept: string,
  solution: string,
  partial: string,
  hint: string,
  scenario: string,
  ordered?: boolean,
];
const gcse: GcseTask[] = [
  [
    'music',
    'tblArtists',
    'Meet the artists',
    'Show every field and every record in tblArtists.',
    'SELECT * FROM',
    'SELECT * FROM tblArtists',
    'SELECT * FROM ___',
    'The Music Library has two tables. Use the wildcard * with the artists table after FROM.',
    'A music website needs a full list of its artists.',
  ],
  [
    'gaming',
    'tblGames',
    'Game catalogue',
    'Show the Title and Genre of every game in tblGames.',
    'SELECT fields FROM',
    'SELECT Title, Genre FROM tblGames',
    'SELECT ___, ___ FROM tblGames',
    'List the two field names after SELECT, separated by a comma.',
    'A games shop is printing its catalogue.',
  ],
  [
    'gaming',
    'tblPlayers',
    'High scorers',
    'Show the Player and Score of every player in tblPlayers with a Score greater than 800.',
    'WHERE with >',
    'SELECT Player, Score FROM tblPlayers WHERE Score > 800',
    'SELECT Player, Score FROM tblPlayers WHERE ___',
    'Use the greater-than operator. Numbers do not need quotation marks.',
    'A tournament only invites players who scored more than 800.',
  ],
  [
    'library',
    'tblBooks',
    'Science shelf',
    "Show the Title and Pages of books in tblBooks where the Genre is 'Science'.",
    'WHERE with text',
    "SELECT Title, Pages FROM tblBooks WHERE Genre = 'Science'",
    'SELECT Title, Pages FROM tblBooks WHERE Genre = ___',
    'Text values go inside single quotation marks.',
    'The school librarian is restocking the science shelf.',
  ],
  [
    'cinema',
    'tblMovies',
    'Older films',
    'Show the Title and ReleaseYear of movies in tblMovies released before 2010.',
    'WHERE with <',
    'SELECT Title, ReleaseYear FROM tblMovies WHERE ReleaseYear < 2010',
    'SELECT Title, ReleaseYear FROM tblMovies WHERE ReleaseYear ___ 2010',
    '“Before 2010” means less than 2010.',
    'A film club is planning a classics night.',
  ],
  [
    'wildlife',
    'tblAnimals',
    'Night watch',
    'Show the Animal field for nocturnal animals in tblAnimals. Nocturnal stores 1 for yes and 0 for no.',
    'WHERE with =',
    'SELECT Animal FROM tblAnimals WHERE Nocturnal = 1',
    'SELECT Animal FROM tblAnimals WHERE Nocturnal = ___',
    'Compare Nocturnal with the number 1.',
    'A ranger is planning a night-time wildlife walk.',
  ],
  [
    'space',
    'tblPlanets',
    'Giant planets',
    'Show the Planet and RadiusKm of planets in tblPlanets with a RadiusKm of 10000 or more.',
    'WHERE with >=',
    'SELECT Planet, RadiusKm FROM tblPlanets WHERE RadiusKm >= 10000',
    'SELECT Planet, RadiusKm FROM tblPlanets WHERE RadiusKm ___ 10000',
    '“10000 or more” includes 10000 itself, so use >=.',
    'A space agency is listing its largest planets.',
  ],
  [
    'shop',
    'tblProducts',
    'Travel bargains',
    "Show the Product and Price of products in tblProducts where the Category is 'Travel' AND the Price is less than 15.",
    'WHERE with AND',
    "SELECT Product, Price FROM tblProducts WHERE Category = 'Travel' AND Price < 15",
    "SELECT Product, Price FROM tblProducts WHERE Category = 'Travel' AND ___",
    'Both conditions must be true, so join two complete comparisons with AND.',
    'An online shop is promoting cheap travel items.',
  ],
  [
    'shop',
    'tblCustomers',
    'Regional mailing',
    "Show the Customer field for customers in tblCustomers whose Region is 'North' OR 'West'.",
    'WHERE with OR',
    "SELECT Customer FROM tblCustomers WHERE Region = 'North' OR Region = 'West'",
    "SELECT Customer FROM tblCustomers WHERE Region = 'North' OR ___",
    'Write a full comparison on each side of OR: Region = ... OR Region = ...',
    'The shop is sending a mailing to two regions.',
  ],
  [
    'football',
    'tblPlayers',
    'Goal-scoring forwards',
    "Show the Player and Goals of players in tblPlayers whose Position is 'Forward' AND who scored more than 3 goals.",
    'WHERE with AND',
    "SELECT Player, Goals FROM tblPlayers WHERE Position = 'Forward' AND Goals > 3",
    "SELECT Player, Goals FROM tblPlayers WHERE Position = 'Forward' AND ___",
    'One comparison uses text in quotation marks and the other uses a number.',
    'A football coach is choosing strikers for the next match.',
  ],
  [
    'library',
    'tblBooks',
    'Titles starting with The',
    "Show the Title of every book in tblBooks whose title starts with 'The '.",
    'LIKE with %',
    "SELECT Title FROM tblBooks WHERE Title LIKE 'The %'",
    'SELECT Title FROM tblBooks WHERE Title LIKE ___',
    "Use LIKE with a pattern. % stands for any characters, so 'The %' means “starts with The”.",
    'The librarian is checking how many titles begin with “The”.',
  ],
  [
    'music',
    'tblMusic',
    'Pop without a Grammy',
    "Show the Title and Artist of tracks in tblMusic where the Genre is 'Pop' AND Grammy is 'No'.",
    'WHERE with AND',
    "SELECT Title, Artist FROM tblMusic WHERE Genre = 'Pop' AND Grammy = 'No'",
    "SELECT Title, Artist FROM tblMusic WHERE Genre = 'Pop' AND ___",
    "Grammy stores the text Yes or No, so 'No' needs quotation marks.",
    'A radio show is featuring pop songs that missed out on awards.',
  ],
  [
    'library',
    'tblLoans',
    'Overdue check',
    'Show the Reference and Due date of loans in tblLoans that have not been returned. Returned stores 1 for yes and 0 for no.',
    'WHERE with =',
    'SELECT Reference, Due FROM tblLoans WHERE Returned = 0',
    'SELECT Reference, Due FROM tblLoans WHERE Returned = ___',
    'Not returned means Returned is 0.',
    'The library needs to chase books that are still out.',
  ],
  [
    'space',
    'tblMissions',
    'Failed missions',
    'Show the Mission and Launch date of missions in tblMissions that were not successful. Successful stores 1 for yes and 0 for no.',
    'WHERE with =',
    'SELECT Mission, Launch FROM tblMissions WHERE Successful = 0',
    'SELECT Mission, Launch FROM tblMissions WHERE ___',
    'Compare the Successful field with 0.',
    'Engineers are reviewing missions that went wrong.',
  ],
  [
    'cinema',
    'tblMovies',
    'Longest films first',
    'Show the Title and Runtime of every movie in tblMovies, with the longest Runtime first.',
    'ORDER BY DESC',
    'SELECT Title, Runtime FROM tblMovies ORDER BY Runtime DESC',
    'SELECT Title, Runtime FROM tblMovies ORDER BY ___ DESC',
    'ORDER BY goes after FROM. DESC sorts from largest to smallest.',
    'A cinema wants to schedule its longest films in the evening.',
    true,
  ],
  [
    'wildlife',
    'tblAnimals',
    'Heavy animals, lightest first',
    'Show the Animal and MassKg of animals in tblAnimals heavier than 5 kg, from lightest to heaviest.',
    'WHERE and ORDER BY ASC',
    'SELECT Animal, MassKg FROM tblAnimals WHERE MassKg > 5 ORDER BY MassKg ASC',
    'SELECT Animal, MassKg FROM tblAnimals WHERE ___ ORDER BY ___ ASC',
    'Filter with WHERE first, then sort with ORDER BY. ASC sorts from smallest to largest.',
    'A vet is ordering scales for the heavier animals.',
    true,
  ],
];

const tableName = /\btbl\w+/g;
const original: Challenge[] = groups.flatMap(
  ([level, database, tasks], group) =>
    tasks.map(
      (
        [
          title,
          output,
          concept,
          solution,
          partial,
          ordered = false,
          starter = '',
        ],
        index,
      ) => ({
        id: group * 10 + index + 1,
        level,
        database,
        title,
        output,
        concept,
        solution: solution + ';',
        partial: partial + ';',
        ordered,
        starter,
        tables: [...new Set(solution.match(tableName))],
      }),
    ),
);

export const challenges: Challenge[] = [
  ...original,
  ...gcse.map(
    (
      [
        database,
        table,
        title,
        output,
        concept,
        solution,
        partial,
        ,
        ,
        ordered = false,
      ],
      index,
    ): Challenge => ({
      id: original.length + index + 1,
      level: 'GCSE',
      database,
      title,
      output,
      concept,
      solution: solution + ';',
      partial: partial + ';',
      ordered,
      starter: '',
      tables: [table],
    }),
  ),
];

/** Challenges in the order learners meet them: GCSE first. */
export const pathway: Challenge[] = levels.flatMap((level) =>
  challenges.filter((task) => task.level === level),
);

export function compareResults(
  actual: Result,
  expected: Result,
  ordered: boolean,
): string | null {
  if (actual.columns.length !== expected.columns.length)
    return `Your query returned ${actual.columns.length} fields. The task requires ${expected.columns.length}.`;
  if (
    actual.columns.some(
      (name, i) => name.toLowerCase() !== expected.columns[i].toLowerCase(),
    )
  )
    return `Check the output fields and their order. Expected: ${expected.columns.join(', ')}.`;
  if (actual.values.length !== expected.values.length)
    return `Your query returned ${actual.values.length} records. The expected result has ${expected.values.length}.`;
  const equalRow = (a: Result['values'][number], b: Result['values'][number]) =>
    a.every((value, i) => {
      const other = b[i];
      if (typeof value === 'number' && typeof other === 'number')
        return (
          Math.abs(value - other) <=
          Number.EPSILON * 16 * Math.max(1, Math.abs(value), Math.abs(other))
        );
      if (value instanceof Uint8Array && other instanceof Uint8Array)
        return (
          value.length === other.length &&
          value.every((byte, j) => byte === other[j])
        );
      return value === other;
    });
  const remaining = [...expected.values];
  for (const row of actual.values) {
    const index = remaining.findIndex((candidate) => equalRow(row, candidate));
    if (index === -1)
      return 'The field names and record count match, but some values differ. Check which records your query selects.';
    remaining.splice(index, 1);
  }
  if (
    ordered &&
    actual.values.some((row, i) => !equalRow(row, expected.values[i]))
  )
    return 'Your query returned the correct records in a different order. Check ORDER BY.';
  return null;
}

export const applicationHints = [
  'Use the wildcard in place of a field list and give FROM the table name.',
  'Put only Title between SELECT and FROM.',
  'Separate Title and Artist with a comma and keep them in the requested order.',
  'Compare Genre with the single-quoted text Pop.',
  'Use the greater-than operator on Streams and leave the number unquoted.',
  'Compare Grammy with the single-quoted text Yes.',
  'Use equality on Artist and put the artist name in single quotes.',
  'Use the less-than operator on Streams and leave the number unquoted.',
  'Read the first keyword carefully. It should tell SQLite which fields to return.',
  'Select the three requested fields, then compare Streams to 41000 using equality.',
  'Both tests must be true: the genre must be Racing and the rating above the threshold.',
  'Write a complete Genre comparison on each side of OR.',
  'Use NOT to reverse the test for Genre equal to Racing.',
  'Put the sort after FROM and sort on Title.',
  'Apply the descending sort direction to Score.',
  'Apply DISTINCT immediately after SELECT and keep Genre as the only output field.',
  'Use a pattern that starts with P and ends with %, so any text can follow P.',
  'Put the lower and upper score limits on either side of AND inside BETWEEN.',
  'Put the three allowed numeric GameIDs in a comma-separated list inside parentheses.',
  'Group the alternatives for Genre together before applying the rating requirement.',
  'Count all records using the wildcard inside COUNT, then name the result with AS.',
  'Add the Quantity field across all input records.',
  'Average the numeric Price field across the products table.',
  'Apply MIN and MAX to the same price field and give each result its own alias.',
  'Make one group per Category before counting records in each group.',
  'Build one group per CustomerID and apply the count condition after grouping.',
  'Match the ProductID in tblOrders to the ProductID in tblProducts.',
  'Start with tblCustomers so customers without matching orders remain in the result.',
  'Calculate the overall average inside the parentheses, then compare each Price with it.',
  'Use the inner query to build a list of ProductIDs present in tblOrders.',
  ...gcse.map((task) => task[7]),
];

export const scenarios = [
  'A music librarian wants to review the entire track catalogue.',
  'A playlist designer needs a title-only list for a compact display.',
  'A producer is preparing the credits for a listening session.',
  'A radio host is building a playlist for a pop music programme.',
  'A label is compiling a report on its most-streamed tracks.',
  'An awards editor is checking which tracks should appear in a winners feature.',
  'A DJ is preparing a spotlight on Stormzy.',
  'A presenter wants to introduce listeners to less-streamed tracks.',
  'A catalogue assistant wrote a query that SQLite cannot read.',
  'A data editor is verifying a track mentioned in a streaming report.',
  'An arcade owner wants well-rated racing games for a tournament.',
  'A games club is picking puzzle and adventure games for its next meeting.',
  'A games club already has a racing shortlist and needs other options.',
  'A shop needs an alphabetical game catalogue for its customers.',
  'A tournament organiser wants a leaderboard with the highest score first.',
  'A designer needs unique choices for a genre filter.',
  'A player remembers that a game title begins with P.',
  'A coach is grouping players with scores in a specified range.',
  'A tournament shortlist includes three specific games.',
  'A game reviewer only wants higher-rated entries in two genres.',
  'A shop manager needs the current number of catalogue products.',
  'A warehouse team is checking how many units the orders represent.',
  'A buyer wants one figure to summarise the typical product price.',
  'A shop assistant needs the two endpoints for a price filter.',
  'A shop manager is comparing the sizes of product categories.',
  'A customer service lead wants to identify customers with repeat orders.',
  'A fulfilment team wants item names alongside order references.',
  'A shop wants a customer list that also shows people with no orders.',
  'A buyer wants to review products that cost more than the catalogue average.',
  'A stock planner needs to identify products that have never sold.',
  ...gcse.map((task) => task[8]),
];
