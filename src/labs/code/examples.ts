// Small programs pupils can open in the Python Editor and change.
export const EXAMPLES: { name: string; code: string; /** What the test types in. */ inputs: string[] }[] = [
  {
    name: 'Quiz with a score',
    inputs: ['Paris', '5'],
    code: 'score = 0\n\nanswer = input("What is the capital of France? ")\nif answer.lower() == "paris":\n    print("Correct!")\n    score = score + 1\nelse:\n    print("It is Paris.")\n\nanswer = input("How many sides does a pentagon have? ")\nif answer == "5":\n    print("Correct!")\n    score = score + 1\nelse:\n    print("It has 5 sides.")\n\nprint("You scored", score, "out of 2")\n',
  },
  {
    name: 'Rock, paper, scissors',
    inputs: ['rock'],
    code: 'import random\n\nchoices = ["rock", "paper", "scissors"]\nplayer = input("rock, paper or scissors? ").lower()\ncomputer = random.choice(choices)\nprint("The computer chose", computer)\n\nif player not in choices:\n    print("That is not one of the choices")\nelif player == computer:\n    print("It is a draw")\nelif (player == "rock" and computer == "scissors") or (player == "paper" and computer == "rock") or (player == "scissors" and computer == "paper"):\n    print("You win!")\nelse:\n    print("The computer wins")\n',
  },
  {
    name: 'Guessing game',
    inputs: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'],
    code: 'import random\n\nsecret = random.randint(1, 10)\nguess = 0\nwhile guess != secret:\n    guess = int(input("Guess a number from 1 to 10: "))\n    if guess > secret:\n        print("Too high")\n    elif guess < secret:\n        print("Too low")\nprint("You got it!")\n',
  },
  {
    name: 'Star pattern',
    inputs: [],
    code: 'rows = 5\nfor i in range(1, rows + 1):\n    print(" " * (rows - i) + "*" * (2 * i - 1))\n',
  },
  {
    name: 'Shopping list',
    inputs: ['milk', 'eggs', 'done'],
    code: 'shopping = []\nitem = input("Item to buy, or done: ")\nwhile item != "done":\n    shopping.append(item)\n    item = input("Item to buy, or done: ")\n\nprint("You need", len(shopping), "things:")\nfor item in shopping:\n    print("-", item)\n',
  },
];
