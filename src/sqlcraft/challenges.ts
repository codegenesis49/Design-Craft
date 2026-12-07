import type { DatabaseId } from './databases';
import type { Result } from './model';

export const levels = ['Beginner', 'Intermediate', 'Advanced'] as const;
type Level = (typeof levels)[number];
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
        'Return Title and Streams for tracks with more than 100,000 streams.',
        'Comparison operators',
        'SELECT Title, Streams FROM tblMusic WHERE Streams > 100000',
        'SELECT Title, Streams FROM tblMusic WHERE Streams ___ 100000',
      ],
      [
        'Award winners',
        'Return Title for tracks that won a Grammy. SQLite stores true as 1.',
        'Boolean values',
        'SELECT Title FROM tblMusic WHERE Grammy = 1',
        'SELECT Title FROM tblMusic WHERE Grammy = ___',
      ],
      [
        'Artist spotlight',
        'Return Title and Artist for the artist Nova Echo.',
        'String literals',
        "SELECT Title, Artist FROM tblMusic WHERE Artist = 'Nova Echo'",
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
        'Return Title, Genre and Streams for tracks with exactly 71,100 streams.',
        'Projection and equality',
        'SELECT Title, Genre, Streams FROM tblMusic WHERE Streams = 71100',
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

export const challenges: Challenge[] = groups.flatMap(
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
      }),
    ),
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
  'Compare Grammy with the integer 1, the usual SQLite representation of true.',
  'Use equality on Artist and put the artist name in single quotes.',
  'Use the less-than operator on Streams and leave the number unquoted.',
  'Read the first keyword carefully. It should tell SQLite which fields to return.',
  'Select the three requested fields, then compare Streams to 71100 using equality.',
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
];

export const scenarios = [
  'A music librarian wants to review the entire track catalogue.',
  'A playlist designer needs a title-only list for a compact display.',
  'A producer is preparing the credits for a listening session.',
  'A radio host is building a playlist for a pop music programme.',
  'A label is compiling a report on its most-streamed tracks.',
  'An awards editor is checking which tracks should appear in a winners feature.',
  'A DJ is preparing a spotlight on Nova Echo.',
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
];
