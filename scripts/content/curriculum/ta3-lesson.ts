// TA3 Data and testing. One story runs through it: Hilltop School is planning a
// trip and needs to collect, check, store and use data about the pupils.
import { activity, check, compare, define, diagram, exam, grid, h, myth, p, remember, section, story, worked, type Page } from './kit';

const no = { nav: false } as const;
const base = { continuous: true, vocab: [], links: [] };

export const pages: Page[] = [
  {
    spec: '3.1', title: 'Information and data',
    body: {
      ...base, intro: 'Data becomes useful when you know what it means.', words: ['data', 'information', 'context'],
      sections: [
        section('data', 'What data is', [
          story('Hilltop School is planning a trip. A teacher finds a note on the desk. It says:\n\n28, 4, 15\n\nWhat do these numbers mean?'),
          define('data'),
          p('Nobody can tell what 28, 4 and 15 mean. They could be ages, prices or dates. They are **data**.\n\nData can also be words, letters, pictures or sounds. “TRUE” and “Red” are data too.'),
          myth('Data is always numbers.', 'A name, a photo and the word “Yes” are also data if nothing tells you what they mean.'),
        ]),
        section('information', 'What information is', [
          define('information'),
          p('The teacher finds the rest of the note:\n\n- 28 pupils are going\n- 4 adults are going\n- The coach leaves on 15 May'),
          p('Now the numbers have a meaning. They are **information**. The teacher can use them to book a coach.'),
          check('ta3-spot-information', 'Which one is information?'),
        ]),
        section('data-to-information', 'How data becomes information', [
          p('Data becomes information when you add **context** or **process** it.'),
          define('context'),
          diagram('data-to-information'),
          p('- **Add context:** give it a heading, a unit or a label. “28” becomes “28 pupils”.\n- **Process it:** sort it, add it up or put it in a chart. A list of payments becomes “£340 has been paid so far”.'),
          grid(['Data', 'What is added', 'Information'],
            ['250', 'The label “Tickets sold on Friday”', '250 tickets were sold on Friday'],
            ['TRUE', 'The question “Has the pupil paid?”', 'The pupil has paid'],
            ['12, 15, 9', 'Added together, with the unit “pounds”', 'The total cost is £36']),
          activity('ta3-data-info-sort', 'Data or information?'),
        ]),
        section('exam-practice', 'Exam-style question', [
          worked('Worked example: explain the difference', 'Question: Explain the difference between data and information. [2]\n\n**Say what data is:** “Data is raw facts with no meaning, such as 28.”\n\n**Say what information is:** “Information is data that has been given meaning, such as 28 pupils are going on the trip.”\n\nWrite about **both** words. An example helps to make each point clear.'),
          remember('Data has no meaning on its own.', 'Information is data with meaning.', 'Add context or process the data to turn it into information.'),
          exam('ta3-exam-greenhouse', 'Readings in a greenhouse'),
        ], no),
      ],
    },
    guidance: { misconceptions: ['Data is always numbers.', 'Information is just a lot of data.'], teaching: ['Write one number on the board with no label. Collect guesses, then add the label.', 'Ask pupils to swap data and add a context for each other.'] },
  },
  {
    spec: '3.2.1', title: 'Data types',
    body: {
      ...base, intro: 'A data type tells the computer what kind of data to expect.', words: ['data-type', 'field', 'alphanumeric', 'boolean', 'integer', 'real', 'currency', 'text-type'],
      sections: [
        section('what', 'Why data types are needed', [
          story('The school makes a form for the trip. One box asks for the pupil’s age.\n\nA pupil types “fifteen”. Another types “15”. The computer cannot sort or compare the ages.'),
          define('data-type'),
          define('field'),
          p('Choosing the right data type means that data is stored in the same way every time. The computer can then sort it, search it and do calculations.'),
        ], no),
        section('text-types', 'Text and alphanumeric', [
          grid(['Data type', 'What it stores', 'Example from the trip'],
            ['Text', 'Letters and other characters', 'Surname: Patel'],
            ['Alphanumeric', 'A **mix** of letters and numbers', 'Postcode: AB1 2CD']),
          myth('A phone number is an integer.', 'You never add phone numbers together. An integer would also lose the 0 at the start. Store a phone number as **text**.'),
          check('ta3-phone-type', 'Which data type for a phone number?'),
        ]),
        section('boolean', 'Boolean', [
          define('boolean'),
          p('Use Boolean when there are only **two** possible answers.\n\nExample: “Has the parent given permission?” The answer is Yes or No.'),
        ], { half: true }),
        section('date', 'Date', [
          p('A date holds a day, a month and a year. The computer can then put dates in order or work out an age.\n\nExample: date of birth, 14/09/2011.'),
        ], { half: true }),
        section('numeric', 'Numeric data types', [
          p('Numeric means numbers. OCR names five kinds.'),
          grid(['Data type', 'What it stores', 'Example from the trip'],
            ['Integer', 'Whole numbers only', 'Number of pupils: 28'],
            ['Real', 'Any number that can have a part after the decimal point', 'Distance: 41.65 miles'],
            ['Decimal', 'A number with a set number of decimal places', 'Average rating: 4.5'],
            ['Currency', 'Money, with a symbol such as £', 'Cost: £12.50'],
            ['Percentage', 'A part out of 100, with a % sign', 'Places filled: 85%']),
          p('**Real** and **decimal** are very close. Both can hold a number such as 4.5. If a question lists only one of them, choose the one that is there.'),
          activity('ta3-types-match', 'Match each field to its data type'),
        ]),
        section('choosing', 'How to justify a data type', [
          p('Ask two questions.\n\n- What will the data **look like**?\n- What will people **do** with it?'),
          worked('Worked example: choose and justify', 'Question: A form asks “Do you need a packed lunch?” Identify the most suitable data type and justify your choice. [2]\n\n**Name it:** “Boolean.”\n\n**Link it to the data:** “The answer can only be Yes or No.”\n\nDo not write “because it is the best one”. Say something about the **data in the question**.'),
          activity('ta3-types-justify', 'Choose a data type and a reason'),
        ], no),
        section('exam-practice', 'Exam-style question', [
          remember('Integer means whole number.', 'Boolean has only two possible values.', 'Alphanumeric is a mix of letters and numbers.', 'Phone numbers are stored as text.'),
          exam('ta3-exam-types', 'A bike hire form'),
        ], no),
      ],
    },
    guidance: { misconceptions: ['A phone number is an integer.', 'Real numbers are whole numbers.', 'Alphanumeric means letters or numbers, but not both.'], teaching: ['Give pupils a real form and ask for the data type of each box.', 'Always ask for a reason that mentions the data.'] },
  },
  {
    spec: '3.2.2', title: 'Validation vs verification',
    body: {
      ...base, intro: 'These two words look alike. They do different jobs.', words: ['validation', 'verification'],
      sections: [
        section('validation', 'The purpose of validation', [
          story('A pupil fills in the trip form. She is 14, but she types 140.\n\nThe form shows a message: “Please enter an age from 11 to 16.”'),
          define('validation'),
          p('The computer checks the data against a **rule**. 140 breaks the rule, so it is rejected.\n\nThe purpose of validation is to stop data that is **not sensible**.'),
        ]),
        section('verification', 'The purpose of verification', [
          story('Next, a member of staff copies a phone number from a paper form. The form says 07700 900123. They type 07700 900132.'),
          define('verification'),
          p('The purpose of verification is to find **copying mistakes**. Staff would compare the screen with the paper form and see that two digits are the wrong way round.'),
        ]),
        section('difference', 'The difference between them', [
          diagram('validation-verification'),
          compare(['', 'Validation', 'Verification'],
            ['The question it asks', 'Does the data follow the rules?', 'Does the data match the original?'],
            ['Who does it', 'The computer', 'A person, or a computer that compares two copies'],
            ['Example', 'Range check', 'Double entry'],
            ['What it cannot do', 'It cannot tell if the data is true', 'It cannot tell if the original was wrong']),
          myth('If data passes validation, it is correct.', 'A pupil who is 14 could type 15. The form accepts it, because 15 follows the rule. The data is **valid**, but it is **wrong**.'),
          check('ta3-valid-wrong', 'Accepted, but wrong'),
          activity('ta3-val-ver-sort', 'Validation or verification?'),
        ], no),
        section('exam-practice', 'Exam-style question', [
          p('To remember which is which:\n\n- Vali**d**ation: does it **d**o what the rules say?\n- Veri**f**ication: is it **f**aithful to the original?'),
          remember('Validation checks rules.', 'Verification checks copying.', 'Use both to find more mistakes.'),
          exam('ta3-exam-both', 'Member numbers at a gym'),
        ], no),
      ],
    },
    guidance: { misconceptions: ['Validation proves that data is correct.', 'Verification and validation mean the same.'], teaching: ['Use a wrong but sensible date of birth to show the limit of validation.', 'Ask pupils to say “rules” or “copying” before they answer.'] },
  },
  {
    spec: '3.2.3', title: 'Validation tools',
    body: {
      ...base, intro: 'A validation tool applies a rule as data is entered. Mistakes are found straight away.', words: ['validation-tool', 'range-check', 'presence-check', 'length-check', 'format-check', 'input-mask', 'lookup', 'limited-choice'],
      sections: [
        section('how', 'How a validation tool reduces errors', [
          story('The first trip form had no checks. One pupil left out their surname. One typed “soon” as their date of birth. One wrote a postcode with only three characters.\n\nThe school had to phone every family. How could the form have stopped this?'),
          define('validation-tool'),
          p('A tool **rejects** data that breaks its rule. It then tells the user what to change. The mistake is fixed before the data is saved.'),
          diagram('validation-form'),
        ], no),
        section('data-type-check', 'Data type check', [
          p('Checks that the **right kind** of data has been entered.\n\nExample: an age must be a number. “Fifteen” is rejected.'),
        ], { half: true }),
        section('presence-check', 'Presence check', [
          p('Checks that a field has **not been left empty**.\n\nExample: every pupil must enter a surname.'),
        ], { half: true }),
        section('range-check', 'Range check', [
          p('Checks that a value is **between a lowest and a highest** value.\n\nExample: an age from 11 to 16.'),
        ], { half: true }),
        section('length-check', 'Length check', [
          p('Checks **how many characters** have been entered.\n\nExample: a password must have at least 8 characters.'),
        ], { half: true }),
        section('format-check', 'Format check', [
          p('Checks that data follows a **set pattern**.\n\nExample: a postcode has letters and numbers in a set order.'),
        ], { half: true }),
        section('input-mask', 'Input mask', [
          p('**Controls what can be typed** in each place.\n\nExample: __/__/____ shows where the day, month and year go.'),
        ], { half: true }),
        section('lookup', 'Lookup', [
          p('Checks that data is in a **stored list**.\n\nExample: a pupil number must be in the school’s list of pupils.'),
        ], { half: true }),
        section('limited-choice', 'Limited choice', [
          define('limited-choice'),
          p('The user cannot make a spelling mistake, because they do not type. OCR names three kinds.'),
          diagram('limited-choice'),
          grid(['Tool', 'Use it when', 'Example from the trip'],
            ['Drop-down list', 'The user picks **one** from a long list', 'Tutor group'],
            ['Radio buttons', 'The user picks **one** from a few choices', 'Lunch: school lunch or packed lunch'],
            ['Tick list', 'The user can pick **more than one**', 'Food allergies']),
          check('ta3-radio-tick', 'Radio buttons or a tick list?'),
        ]),
        section('similar', 'Tools that are easy to mix up', [
          compare(['Compare', 'First tool', 'Second tool'],
            ['Range and length', 'A **range check** looks at the size of a number. 12 is too big for 1 to 10.', 'A **length check** counts characters. 12 has two characters.'],
            ['Format and input mask', 'A **format check** looks at the pattern after typing.', 'An **input mask** controls each character during typing.'],
            ['Data type and format', 'A **data type check** only asks if it is a number, a date or text.', 'A **format check** asks if it is in the right pattern.']),
          activity('ta3-tools-match', 'Match each problem to the tool that stops it'),
        ], no),
        section('exam-practice', 'Exam-style questions', [
          worked('Worked example: choose a tool', 'Question: A form asks how many tickets a family wants. The largest number allowed is 6. Identify a suitable validation tool and explain how it reduces errors. [3]\n\n**Name the tool:** “Range check.”\n\n**Say what rule it uses:** “It only accepts numbers from 1 to 6.”\n\n**Say what happens to a mistake:** “If somebody types 60 by accident, it is rejected and they can correct it.”'),
          remember('Range is about the size of a value. Length is about the number of characters.', 'Radio buttons allow one choice. A tick list allows several.', 'One field can use more than one tool.'),
          exam('ta3-exam-tools-table', 'A swimming lesson form'),
          exam('ta3-exam-lookup', 'Product codes in a shop'),
        ], no),
      ],
    },
    guidance: { misconceptions: ['A length check looks at the size of a number.', 'A tick list only lets you choose one.', 'An input mask is the same as a format check.'], teaching: ['Let pupils try to break an online form, then name the tool that stopped them.', 'Ask “what could go wrong here?” before “which tool?”'] },
  },
  {
    spec: '3.2.4', title: 'Verification tools',
    body: {
      ...base, intro: 'Verification tools find copying and typing mistakes.', words: ['double-entry', 'manual-checking'],
      sections: [
        section('double-entry', 'Double entry', [
          story('A parent makes an account to pay for the trip. The website asks for the same email address twice. Why?'),
          define('double-entry'),
          p('If the two copies are **the same**, the data is accepted.\n\nIf they are **different**, one of them has a mistake. The user is asked to type it again.'),
          compare(['Advantage', 'Disadvantage'],
            ['The computer compares the copies, so it is quick and accurate.', 'Typing everything twice takes longer.'],
            ['It finds most typing mistakes.', 'It misses a mistake if the user types the same mistake twice.']),
        ]),
        section('manual-checking', 'Manual checking', [
          define('manual-checking'),
          p('Example: a member of staff types details from a paper form. They then read the screen and the form side by side. If something is different, they correct it.'),
          compare(['Advantage', 'Disadvantage'],
            ['No special software is needed.', 'It is slow when there are many records.'],
            ['A person may notice something odd, such as a missing page.', 'A tired person can miss a mistake.']),
          check('ta3-verify-which', 'Which verification tool is it?'),
        ]),
        section('exam-practice', 'Exam-style question', [
          remember('The two verification tools are double entry and manual checking.', 'In double entry, the computer compares two copies.', 'In manual checking, a person compares the data with the original.'),
          exam('ta3-exam-double', 'A new password'),
        ], no),
      ],
    },
    guidance: { misconceptions: ['Double entry checks that data is sensible.', 'Copying and pasting an email address is good double entry.'], teaching: ['Have pupils copy a long code, then check each other’s work.', 'Ask what happens if a user copies and pastes the first box into the second.'] },
  },
  {
    spec: '3.3', title: 'Data collection methods',
    body: {
      ...base, intro: 'You can collect new data yourself, or use data that already exists.', words: ['primary-data', 'secondary-data', 'questionnaire'],
      sections: [
        section('primary', 'Primary methods', [
          story('The school wants to know where pupils would like to go. The teacher could ask the pupils. Or the teacher could read about places that other schools visit.\n\nWhich is primary?'),
          define('primary-data'),
          p('Asking the pupils is **primary**. The teacher collects new data for this trip.'),
          grid(['Method', 'What it is for', 'Advantage', 'Disadvantage'],
            ['Email', 'Asking people questions in writing', 'It is quick to send to many people.', 'People may not reply, or it may go to junk mail.'],
            ['Interview', 'Finding out opinions in detail', 'You can ask another question if an answer is not clear.', 'It takes a long time to speak to each person.'],
            ['Online questionnaire and survey', 'Collecting answers from a large group', 'Answers are collected automatically, so they are quick to count.', 'People may rush or not tell the truth.']),
        ]),
        section('secondary', 'Secondary methods', [
          define('secondary-data'),
          p('Reading about other trips is **secondary**. Somebody else collected that data for their own reason.'),
          grid(['Source', 'What it is for', 'Advantage', 'Disadvantage'],
            ['Book', 'Facts and background', 'It was usually checked before it was printed.', 'It can be out of date.'],
            ['Government statistics', 'Numbers about large groups of people', 'They cover many people and are collected carefully.', 'They may not answer your exact question.'],
            ['Magazine', 'News and opinions about one subject', 'It is written by people who know the subject.', 'It may only give one side.'],
            ['Website', 'Finding facts quickly', 'It is quick to search and often free.', 'Anyone can make one, so it may be wrong.']),
          myth('Secondary data is worse than primary data.', 'Secondary means that **somebody else** collected it. It can be very good. A school could not collect data from the whole country, but the government can.'),
          activity('ta3-collect-sort', 'Primary or secondary?'),
        ]),
        section('choosing', 'Choosing a method', [
          p('Ask these questions.\n\n- How **many people** do you need?\n- How much **detail** do you need?\n- How much **time** do you have?\n- Does the data **already exist**?'),
          grid(['What is needed', 'Suitable method', 'Why'],
            ['Quick answers from 200 pupils', 'Online questionnaire', 'It reaches everybody and counts the answers.'],
            ['The feelings of three pupils who missed the last trip', 'Interview', 'The teacher can listen and ask for more detail.'],
            ['Opening times of a museum', 'Website', 'The museum has already published them.']),
          check('ta3-collect-choose', 'Choose a method for a small group'),
        ], no),
        section('exam-practice', 'Exam-style questions', [
          remember('Primary: you collect it yourself.', 'Secondary: somebody else collected it.', 'Primary methods are email, interview, and online questionnaire and survey.', 'Secondary sources are books, government statistics, magazines and websites.'),
          exam('ta3-exam-park', 'Plans for a park'),
          exam('ta3-exam-canteen', 'Changing a school menu'),
        ], no),
      ],
    },
    guidance: { misconceptions: ['Secondary means less useful.', 'Anything online is secondary. An online questionnaire is primary.'], teaching: ['Ask “who collected it, and why?” to sort primary from secondary.', 'Give a number of people and a deadline, then ask for the method.'] },
  },
  {
    spec: '3.4', title: 'Storage of collected data',
    body: {
      ...base, intro: 'Data can be stored online or on a device that you can touch.', words: ['logical-location', 'physical-location', 'cloud-storage', 'hard-disk-drive', 'solid-state-drive', 'nas'],
      sections: [
        section('locations', 'Logical and physical locations', [
          story('The trip forms hold names, addresses and medical details. Where should the school keep them?'),
          diagram('storage-locations'),
          p('- **Logical location:** you reach the data through a network. You do not see the device. OCR names one: the **cloud**.\n- **Physical location:** a device that you can touch. It can be **internal** or **external**.'),
          activity('ta3-storage-sort', 'Logical, internal or external?'),
        ], no),
        section('cloud', 'Cloud storage', [
          define('cloud-storage'),
          p('The files are on computers owned by another company. The school opens them over the internet.'),
          compare(['Advantage', 'Disadvantage'],
            ['Staff can open the files on any device with internet.', 'If the internet fails, they cannot open the files.'],
            ['The files are safe if a school laptop is lost or broken.', 'The school must trust another company to protect the data.'],
            ['More space can be added without buying a device.', 'There may be a cost every month.']),
          myth('Files in the cloud are not stored anywhere real.', 'They are on real computers in a building called a data centre. You just do not see them.'),
        ]),
        section('internal', 'Internal storage', [
          p('OCR lists two internal devices.'),
          grid(['Device', 'What it is', 'Advantage', 'Disadvantage'],
            ['Primary hard drive', 'The main storage inside a computer', 'Always there, and works without a network.', 'If the computer breaks, the files may be lost.'],
            ['Network drive', 'Storage in an organisation’s own network, often in a server', 'Staff can share files, and one team can back them up.', 'It cannot be used if the network is not working.']),
        ]),
        section('external', 'External storage', [
          p('External devices can be moved from one computer or place to another.'),
          grid(['Device', 'What it is like', 'Advantage', 'Disadvantage'],
            ['Portable external HDD', 'Has spinning disks inside', 'Holds a lot of data at a low price.', 'Can break if it is dropped.'],
            ['Portable SSD', 'Has no moving parts', 'Fast, small and hard to damage.', 'Costs more than an HDD of the same size.'],
            ['NAS device', 'A box of drives joined to a network', 'Several people can use it at once.', 'Needs a working network, and somebody to set it up.'],
            ['Portable USB flash drive', 'Very small, and plugs into a USB port', 'Cheap and easy to carry.', 'Easy to lose, so private data could be seen.'],
            ['Portable wireless drive', 'Connects by Wi-Fi, with no cable', 'Phones and tablets can use it easily.', 'It has a battery, which can run out.']),
          myth('A network drive is cloud storage.', 'A network drive is on the **organisation’s own** network. The cloud is reached over the internet and is looked after by **another company**.'),
          check('ta3-storage-choose', 'Choose storage for a film maker'),
        ]),
        section('exam-practice', 'Exam-style questions', [
          worked('Worked example: justify a storage device', 'Question: A reporter saves large videos while travelling. Justify why a portable SSD is suitable. [2]\n\n**Name a feature:** “It has no moving parts.”\n\n**Link it to the reporter:** “It is less likely to break if it is dropped while the reporter is travelling.”'),
          remember('The cloud is a logical location.', 'HDDs have moving parts. SSDs do not.', 'Match the device to the person: how much data, where they are and who needs it.'),
          exam('ta3-exam-coursework', 'Coursework on a USB flash drive'),
          exam('ta3-exam-dentist', 'Records at a dentist'),
        ], no),
      ],
    },
    guidance: { misconceptions: ['The cloud is not a real place.', 'A network drive is cloud storage.', 'SSDs and HDDs are the same.'], teaching: ['Pass round real devices if you have them. Ask what each one is best at.', 'Give a user and ask for two reasons that match them.'] },
  },
  {
    spec: '3.5.1', title: 'Importance and purpose of testing',
    body: {
      ...base, intro: 'Testing finds problems before the users do.', words: ['testing', 'requirement'],
      sections: [
        section('why', 'Why testing is needed', [
          story('The school puts its new trip form online. Nobody has tested it.\n\nThe “Send” button does not work. 200 families fill in the form, and nothing is saved.'),
          define('testing'),
          p('Testing is needed to check that a product:\n\n- **works** without errors\n- **meets its requirements**\n- **suits the people** who will use it'),
          define('requirement'),
          check('qm-test-purpose', 'What is testing for?'),
        ]),
        section('effects', 'The effects of not testing', [
          p('Think about the product, the users and the organisation.'),
          grid(['Who or what', 'What could happen', 'Result'],
            ['The product', 'It crashes, or gives wrong answers.', 'It has to be fixed again after release, which costs more.'],
            ['The users', 'They lose data, time or money.', 'They complain or stop using it.'],
            ['The organisation', 'It gives refunds and gets bad reviews.', 'It loses money and people stop trusting it.']),
          p('In a hospital or a car, a product that does not work could **hurt somebody**.'),
          check('qm-test-effects', 'An online shop with no testing'),
        ]),
        section('advantages-disadvantages', 'Advantages and disadvantages', [
          compare(['Advantage', 'Disadvantage'],
            ['Errors are found early, so they are cheaper to fix.', 'It takes time, so the product may be released later.'],
            ['The product is more likely to do what the client asked for.', 'Testers and equipment cost money.'],
            ['People trust a product that works well.', 'It cannot prove that there are no errors left.']),
          activity('qm-test-advdis', 'Advantage or disadvantage of testing?'),
        ], no),
        section('exam-practice', 'Exam-style question', [
          remember('Testing checks that a product works, meets its requirements and suits its users.', 'Problems found early cost less to fix.', 'Testing takes time and money.'),
          exam('ta3-exam-cinema-test', 'A cinema app with no testing'),
        ], no),
      ],
    },
    guidance: { misconceptions: ['Testing is only done at the end.', 'If the tests pass, there are no errors.'], teaching: ['Ask for the effect, then ask “so what?” until pupils reach money, time or safety.'] },
  },
  {
    spec: '3.5.2', title: 'Test data',
    body: {
      ...base, intro: 'Test data is the data you type in to see how a system behaves.', words: ['test-data', 'valid-data', 'extreme-data', 'invalid-data'],
      sections: [
        section('types', 'Three types of test data', [
          story('The trip form asks for a pupil’s age. It should accept whole numbers from **11 to 16**.\n\nWhich ages would you type in to test it?'),
          define('test-data'),
          diagram('test-data-line'),
        ], no),
        section('valid', 'Valid', [
          define('valid-data'),
          p('**Example:** 13\n\n**Its role:** to check that normal data is **accepted**.'),
        ]),
        section('extreme', 'Extreme', [
          define('extreme-data'),
          p('**Example:** 11 or 16\n\n**Its role:** to check that the lowest and highest values are **accepted**. Mistakes often happen at the edges.'),
          myth('Extreme data should be rejected.', 'Extreme data is the last value that is still allowed. 16 is accepted. 17 is outside the range, so 17 is **invalid**.'),
        ]),
        section('invalid', 'Invalid (erroneous)', [
          define('invalid-data'),
          p('**Example:** 17, 10 or “twelve”\n\n**Its role:** to check that wrong data is **rejected** and that a message appears.'),
          activity('qm-test-data-age', 'Sort the ages'),
          check('qm-test-data-role', 'What is each type for?'),
        ]),
        section('choosing', 'How to choose test data', [
          worked('Worked example: complete a test table', 'Question: A field accepts whole numbers from 1 to 8. Give one example of each type of test data. [3]\n\n**Step 1.** Write down the lowest and the highest value: 1 and 8. These are **extreme**.\n\n**Step 2.** Choose a number in the middle: 5. This is **valid**.\n\n**Step 3.** Choose something that breaks the rule: 9 or “two”. This is **invalid**.\n\nDo not write “a number over 8”. Give an **actual value**.'),
          check('qm-test-table', 'Tickets for a cinema'),
        ], no),
        section('exam-practice', 'Exam-style question', [
          remember('Valid: normal data, accepted.', 'Extreme: on the edge, accepted.', 'Invalid: breaks the rules, rejected.'),
          exam('ta3-exam-testdata', 'Testing a donation box'),
        ], no),
      ],
    },
    guidance: { misconceptions: ['Extreme data should be rejected.', 'Describing a value is enough. OCR asks for an example.'], teaching: ['Draw a number line and place each value on it.', 'Always ask what the system should do with each value.'] },
  },
  {
    spec: '3.5.3', title: 'Types of testing',
    body: {
      ...base, intro: 'A product can work perfectly and still be hard to use. This is why there are two types of testing.', words: ['technical-testing', 'user-testing'],
      sections: [
        section('technical', 'Technical testing', [
          define('technical-testing'),
          p('It asks: **does it work?** It is usually done by the people who made the product.\n\nTests on the trip form:\n\n- Does every link open the right page?\n- How long does the page take to load?\n- Is invalid data rejected?\n- Does it work in different browsers and on phones?'),
        ]),
        section('user', 'User testing', [
          define('user-testing'),
          p('It asks: **can people use it?** It is done by people like the real users.\n\nTests on the trip form:\n\n- Can a parent finish the form without help?\n- Do parents understand the questions?\n- Is the text easy to read?\n- What do they like or dislike?'),
          myth('User testing means that the developer tries the product.', 'The developer already knows how it works. User testing needs people who are **like the real users**.'),
          activity('qm-test-kinds', 'Technical or user testing?'),
          check('qm-test-user-who', 'Who should do the user testing?'),
        ]),
        section('advantages-disadvantages', 'Advantages and disadvantages', [
          compare(['Type', 'Advantage', 'Disadvantage'],
            ['Technical testing', 'It finds faults, and the results can be measured. “The page loads in 2 seconds.”', 'It does not show if people understand the product.'],
            ['User testing', 'It shows what real people find confusing.', 'It takes time to find users, and they may not agree.']),
          check('qm-test-next', 'Which type would have found the problem?'),
        ], no),
        section('exam-practice', 'Exam-style question', [
          remember('Technical testing: does it work?', 'User testing: can people use it?', 'A product needs both.'),
          exam('ta3-exam-both-tests', 'An app for older people'),
        ], no),
      ],
    },
    guidance: { misconceptions: ['User testing means that a developer uses the product.', 'Only one type of testing is needed.'], teaching: ['Watch a pupil use an unfamiliar website and say nothing. Write down where they stop.'] },
  },
];
