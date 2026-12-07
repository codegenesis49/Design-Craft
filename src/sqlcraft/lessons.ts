import type { DatabaseId } from './databases';

type Lesson = {
  id: string;
  title: string;
  database: DatabaseId;
  table: string;
  objective: string;
  vocabulary: string;
  syntax: string;
  example: string;
  explanation: string;
  mistake: string;
  guided: string;
  independent: string;
  question: string;
  answer: string;
};

export const lessons: Lesson[] = [
  {
    id: 'select',
    title: 'SELECT and FROM',
    database: 'music',
    table: 'tblMusic',
    objective: 'Choose the table and return only the fields you need.',
    vocabulary: 'Field, record, table, wildcard, clause',
    syntax: 'SELECT field1, field2 FROM table;',
    example: 'SELECT Title, Artist FROM tblMusic;',
    explanation:
      'FROM locates tblMusic. SELECT returns the two named fields for each record.',
    mistake:
      'A wildcard (*) returns every field. It does not limit the number of records.',
    guided: 'Change the example to return Title and Genre.',
    independent: 'Write a query that shows every field.',
    question: 'What changes when you replace Title and Artist with *?',
    answer: 'The output includes all fields, with the same set of records.',
  },
  {
    id: 'where',
    title: 'WHERE and comparisons',
    database: 'music',
    table: 'tblMusic',
    objective: 'Filter records using text, numbers and Boolean values.',
    vocabulary: 'Comparison operator, condition, string literal',
    syntax: 'SELECT field FROM table WHERE field operator value;',
    example: "SELECT Title FROM tblMusic WHERE Genre = 'Pop';",
    explanation:
      'FROM supplies the records. WHERE keeps records whose Genre equals Pop. SELECT returns their titles.',
    mistake:
      'Use single quotes for text. SQLite commonly represents Boolean false as 0 and true as 1.',
    guided: 'Change Pop to Rock and compare the results.',
    independent: 'Find the titles with more than 100,000 streams.',
    question:
      'Does Streams > 100000 include a record with exactly 100,000 streams?',
    answer: 'No. Use >= to include the boundary.',
  },
  {
    id: 'conditions',
    title: 'Combining conditions',
    database: 'gaming',
    table: 'tblGames',
    objective: 'Combine conditions with AND, OR and NOT.',
    vocabulary: 'Boolean expression, precedence, parentheses',
    syntax: 'WHERE (condition1 OR condition2) AND condition3',
    example:
      "SELECT Title FROM tblGames WHERE (Genre = 'Puzzle' OR Genre = 'Adventure') AND Rating > 3.6;",
    explanation:
      'The parentheses group the alternatives. AND applies the rating requirement to both genres.',
    mistake:
      'AND binds more tightly than OR. Without the parentheses the rating would only apply to Adventure.',
    guided: 'Increase the rating threshold.',
    independent: 'Find games that are neither Puzzle nor Racing.',
    question: 'When is A OR B true?',
    answer: 'When either condition is true, including when both are true.',
  },
  {
    id: 'sort',
    title: 'ORDER BY and DISTINCT',
    database: 'gaming',
    table: 'tblGames',
    objective: 'Sort results and remove duplicate output records.',
    vocabulary: 'Ascending, descending, distinct',
    syntax: 'SELECT DISTINCT field FROM table ORDER BY field DESC;',
    example: 'SELECT DISTINCT Genre FROM tblGames ORDER BY Genre ASC;',
    explanation:
      'SELECT chooses Genre, DISTINCT removes repeated genres, and ORDER BY sorts the remaining results.',
    mistake:
      'DISTINCT applies to the complete output record. Selecting more fields can produce more distinct combinations.',
    guided: 'Reverse the sort order.',
    independent: 'List all titles from Z to A without suppressing duplicates.',
    question: 'What is the default direction for ORDER BY?',
    answer: 'Ascending (ASC).',
  },
  {
    id: 'patterns',
    title: 'LIKE, BETWEEN and IN',
    database: 'gaming',
    table: 'tblGames',
    objective: 'Use patterns, inclusive ranges and sets of allowed values.',
    vocabulary: 'Pattern, range, membership',
    syntax:
      "WHERE field LIKE 'P%' | field BETWEEN low AND high | field IN (value1, value2)",
    example: "SELECT Title FROM tblGames WHERE Title LIKE 'P%';",
    explanation:
      'LIKE checks a pattern. The percent wildcard matches zero or more characters after P.',
    mistake:
      'BETWEEN includes both boundaries. Use explicit > and < when the boundaries must be excluded.',
    guided: 'Find titles that end in the letter e.',
    independent: 'Use IN to return Racing and Puzzle games.',
    question: 'Which range matches BETWEEN 10 AND 20?',
    answer: '10 through 20, including 10 and 20.',
  },
  {
    id: 'aggregate',
    title: 'Aggregates and groups',
    database: 'shop',
    table: 'tblProducts',
    objective: 'Summarise data with COUNT, SUM, AVG, MIN and MAX.',
    vocabulary: 'Aggregate, alias, group, HAVING',
    syntax:
      'SELECT field, COUNT(*) AS Total FROM table GROUP BY field HAVING COUNT(*) > 1;',
    example:
      'SELECT Category, AVG(Price) AS AveragePrice FROM tblProducts GROUP BY Category;',
    explanation:
      'GROUP BY makes one group per category. AVG calculates a value for each group. AS labels the result field.',
    mistake:
      'WHERE filters input records. HAVING filters groups after aggregation.',
    guided: 'Replace AVG with MAX and rename the result.',
    independent:
      'Count products in each category and keep groups with at least five products.',
    question: 'What does COUNT(*) count?',
    answer:
      'All records in the group, including records with NULL values in some fields.',
  },
  {
    id: 'joins',
    title: 'INNER JOIN and LEFT JOIN',
    database: 'shop',
    table: 'tblCustomers',
    objective: 'Connect related records using primary and foreign keys.',
    vocabulary: 'Primary key, foreign key, join, NULL',
    syntax: 'FROM parent LEFT JOIN child ON parent.id = child.parentId',
    example:
      'SELECT Customer, Reference FROM tblCustomers LEFT JOIN tblOrders ON tblCustomers.CustomerID = tblOrders.CustomerID;',
    explanation:
      'ON matches customer IDs. LEFT JOIN keeps every customer and returns NULL when no order matches.',
    mistake:
      'Joining on a name can produce incorrect matches. Use the key relationship defined in the schema.',
    guided: 'Change LEFT JOIN to INNER JOIN and compare the results.',
    independent: 'Join orders to products to return Reference and Product.',
    question: 'What happens to a customer with no orders in an INNER JOIN?',
    answer: 'The customer does not appear in the result.',
  },
  {
    id: 'subquery',
    title: 'Subqueries',
    database: 'shop',
    table: 'tblProducts',
    objective: 'Use an inner query as a value or list for another query.',
    vocabulary: 'Subquery, scalar, membership',
    syntax: 'WHERE field > (SELECT AVG(field) FROM table)',
    example:
      'SELECT Product, Price FROM tblProducts WHERE Price > (SELECT AVG(Price) FROM tblProducts);',
    explanation:
      'The expression in parentheses produces the overall average. WHERE compares each product price with that result.',
    mistake:
      'A scalar subquery should return a single value. Use IN when comparing against a set.',
    guided: 'Change the comparison to find prices below the average.',
    independent: 'Find products whose IDs are absent from tblOrders.',
    question: 'Which part computes the average in the example?',
    answer: 'The inner SELECT AVG(Price) FROM tblProducts.',
  },
];

export const glossary = [
  ['Database', 'An organised collection of related data.'],
  [
    'DBMS',
    'A database management system is software that stores, retrieves and manages data. SQLite is one example.',
  ],
  ['Table', 'Related data arranged into fields and records.'],
  ['Field', 'A named column that stores one kind of information.'],
  ['Record', 'A row containing the field values for one item.'],
  [
    'Primary key',
    'A field or set of fields that uniquely identifies each record.',
  ],
  [
    'Foreign key',
    'A field or set of fields that refers to a key in another table.',
  ],
  ['Data type', 'The kind of value, such as text, integer or real number.'],
  ['Query', 'An instruction requesting data or an operation from the DBMS.'],
  ['Syntax', 'The rules for writing a valid instruction.'],
  ['Keyword', 'A word with a defined meaning in SQL, such as SELECT.'],
  [
    'Clause',
    'A part of a statement that performs a particular job, such as WHERE.',
  ],
  ['Operator', 'A symbol or word that operates on values, such as > or AND.'],
  [
    'Wildcard',
    'A symbol that stands for other values. SELECT * requests all fields. LIKE uses % and _.',
  ],
  ['Identifier', 'The name of a database object such as tblMusic or Title.'],
  [
    'String literal',
    "A fixed text value written in single quotes, such as 'Pop'.",
  ],
];
