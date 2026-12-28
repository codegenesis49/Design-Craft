// What to do, in Python, and in the OCR J277 exam reference language.
export const SHEET: { title: string; rows: [string, string, string][] }[] = [
  {
    title: 'Basics',
    rows: [
      ['Leave a comment', '# a comment', '// a comment'],
      ['Show a message', 'print("Hello")', 'print("Hello")'],
      ['Ask a question', 'name = input("Name? ")', 'name = input("Name? ")'],
      ['Store a value', 'score = 10', 'score = 10'],
      ['Store a value that never changes', 'VAT = 0.2', 'const vat = 0.2'],
      ['Text to whole number', 'int("3")', 'int("3")'],
      ['Text to decimal number', 'float("4.5")', 'real("4.5")'],
      ['Number to text', 'str(345)', 'str(345)'],
      ['Random whole number', 'import random\nn = random.randint(1, 6)', 'n = random(1,6)'],
    ],
  },
  {
    title: 'Operators',
    rows: [
      ['Add, subtract, multiply, divide', '+  -  *  /', '+  -  *  /'],
      ['Whole number division', '7 // 2', '7 DIV 2'],
      ['Remainder', '7 % 2', '7 MOD 2'],
      ['Power', '7 ** 2', '7 ^ 2'],
      ['Equal, not equal', '==  !=', '==  !='],
      ['Bigger, smaller', '>  >=  <  <=', '>  >=  <  <='],
      ['Join conditions', 'and  or  not', 'AND  OR  NOT'],
    ],
  },
  {
    title: 'Decisions',
    rows: [
      ['If, else if, else', 'if mark >= 70:\n    print("Merit")\nelif mark >= 50:\n    print("Pass")\nelse:\n    print("Fail")', 'if mark >= 70 then\n    print("Merit")\nelseif mark >= 50 then\n    print("Pass")\nelse\n    print("Fail")\nendif'],
      ['Choose from a set of values', 'if day == "Sat":\n    print("Saturday")\nelif day == "Sun":\n    print("Sunday")\nelse:\n    print("Weekday")', 'switch day:\n    case "Sat":\n        print("Saturday")\n    case "Sun":\n        print("Sunday")\n    default:\n        print("Weekday")\nendswitch'],
    ],
  },
  {
    title: 'Loops',
    rows: [
      ['Repeat a set number of times', 'for i in range(0, 5):\n    print(i)', 'for i = 0 to 4\n    print(i)\nnext i'],
      ['Count in steps', 'for i in range(2, 11, 2):\n    print(i)', 'for i = 2 to 10 step 2\n    print(i)\nnext i'],
      ['Repeat while something is true', 'while answer != "yes":\n    answer = input("Ready? ")', 'while answer != "yes"\n    answer = input("Ready? ")\nendwhile'],
      ['Check at the end of the loop', 'done = False\nwhile not done:\n    answer = input("Ready? ")\n    done = answer == "yes"', 'do\n    answer = input("Ready? ")\nuntil answer == "yes"'],
    ],
  },
  {
    title: 'Text',
    rows: [
      ['Join text', 'first + " " + last', 'first + " " + last'],
      ['Count the characters', 'len(word)', 'word.length'],
      ['Capital letters', 'word.upper()', 'word.upper'],
      ['Lower case', 'word.lower()', 'word.lower'],
      ['First 3 characters', 'word[0:3]', 'word.left(3)'],
      ['Last 3 characters', 'word[-3:]', 'word.right(3)'],
      ['2 characters, starting at position 3', 'word[3:5]', 'word.substring(3,2)'],
      ['Letter to its code number', 'ord("A")', 'ASC("A")'],
      ['Code number to its letter', 'chr(65)', 'CHR(65)'],
    ],
  },
  {
    title: 'Lists',
    rows: [
      ['Make an empty list of 5', 'names = [""] * 5', 'array names[5]'],
      ['Make a list with items', 'names = ["Ali", "Bea"]', 'array names = ["Ali", "Bea"]'],
      ['Get an item', 'names[0]', 'names[0]'],
      ['Change an item', 'names[1] = "Cai"', 'names[1] = "Cai"'],
      ['Count the items', 'len(names)', 'names.length'],
      ['Get an item from a 2D list', 'grid[0][1]', 'grid[0,1]'],
    ],
  },
  {
    title: 'Functions',
    rows: [
      ['A function gives a value back', 'def double(n):\n    return n * 2', 'function double(n)\n    return n * 2\nendfunction'],
      ['A procedure does not', 'def greet(name):\n    print("Hello " + name)', 'procedure greet(name)\n    print("Hello " + name)\nendprocedure'],
      ['Use them', 'greet("Ali")\nprint(double(4))', 'greet("Ali")\nprint(double(4))'],
    ],
  },
  {
    title: 'Files',
    rows: [
      ['Read one line', 'file = open("fruit.txt", "r")\nline = file.readline()\nfile.close()', 'file = open("fruit.txt")\nline = file.readLine()\nfile.close()'],
      ['Read every line', 'file = open("fruit.txt", "r")\nfor line in file:\n    print(line)\nfile.close()', 'file = open("fruit.txt")\nwhile NOT file.endOfFile()\n    print(file.readLine())\nendwhile\nfile.close()'],
      ['Write a line', 'file = open("fruit.txt", "w")\nfile.write("apple\\n")\nfile.close()', 'file = open("fruit.txt")\nfile.writeLine("apple")\nfile.close()'],
    ],
  },
];
