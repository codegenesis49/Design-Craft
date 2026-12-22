import type { Item } from '../../../src/examprep/types';

// Original R050 Topic Area 2 practice. IDs are stable across reordering.
export const hciPractice: Item[] = [
  {
    "id": "r050-hci-meaning",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.1",
    "subtopic": "ta2-purpose",
    "source": "ITCraft Lab original practice",
    "kind": "short",
    "format": "F04",
    "section": "A",
    "prompt": "What does HCI stand for in R050?",
    "marks": 1,
    "command": "identify",
    "style": "knowledge",
    "difficulty": 1,
    "answers": 1,
    "accept": [
      [
        "human computer interface",
        "human-computer interface",
        "human–computer interface"
      ]
    ],
    "why": "The interface lets a person give instructions to a system and receive information from it.",
    "strict": true
  },
  {
    "id": "r050-hci-purpose",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.1",
    "subtopic": "ta2-purpose",
    "source": "ITCraft Lab original practice",
    "kind": "choice",
    "format": "F01",
    "section": "A",
    "prompt": "Which statement describes the purpose of an HCI?",
    "marks": 1,
    "command": "identify",
    "style": "knowledge",
    "difficulty": 1,
    "options": [
      "It keeps a spare copy of the data.",
      "It lets a person control a system and receive feedback.",
      "It transfers files between networks.",
      "It supplies power to the processor."
    ],
    "answer": 1,
    "why": "A person uses controls to give instructions and feedback to see what happened."
  },
  {
    "id": "r050-hci-feedback",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.1",
    "subtopic": "ta2-purpose",
    "source": "ITCraft Lab original practice",
    "kind": "multi",
    "format": "F02",
    "section": "A",
    "prompt": "A customer orders a drink at a kiosk. Which two examples give the customer feedback? Select two answers.",
    "marks": 2,
    "command": "identify",
    "style": "knowledge",
    "difficulty": 2,
    "options": [
      "Tapping Large",
      "Showing an order number",
      "Scanning a loyalty card",
      "Sounding a tone when payment succeeds",
      "Entering a PIN"
    ],
    "answers": [
      1,
      3
    ],
    "why": "The number and tone are outputs from the kiosk. The other actions provide inputs."
  },
  {
    "id": "r050-hci-uses",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.1",
    "subtopic": "ta2-purpose",
    "source": "ITCraft Lab original practice",
    "kind": "match",
    "format": "F03",
    "section": "A",
    "prompt": "Match each task to the application area it serves. Use each option once.",
    "marks": 4,
    "command": "identify",
    "style": "guided",
    "difficulty": 2,
    "left": [
      "Freeze a lost debit card",
      "Set a target running pace",
      "Apply a discount at the till",
      "Choose subtitles for a film"
    ],
    "right": [
      "Retail",
      "Entertainment",
      "Banking",
      "Fitness"
    ],
    "pairs": [
      2,
      3,
      0,
      1
    ],
    "why": "Classify the task by its purpose. One phone could perform all four tasks."
  },
  {
    "id": "r050-hci-embedded",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.1",
    "subtopic": "ta2-purpose",
    "source": "ITCraft Lab original practice",
    "kind": "choice",
    "format": "F01",
    "section": "A",
    "prompt": "A lift has an embedded controller. Which feature tells a passenger that the lift has registered their request before it moves?",
    "marks": 1,
    "command": "identify",
    "style": "knowledge",
    "difficulty": 1,
    "options": [
      "A printed floor plan",
      "A label beside each button",
      "A light that comes on in the selected button",
      "A sensor that measures the load"
    ],
    "answer": 2,
    "why": "The light changes in response to the press, confirming that the floor has been selected."
  },
  {
    "id": "r050-hci-oven",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.1",
    "subtopic": "ta2-purpose",
    "source": "ITCraft Lab original practice",
    "kind": "choice",
    "format": "F01",
    "section": "A",
    "prompt": "An oven displays both the target temperature and the current temperature. Why label them separately?",
    "marks": 1,
    "command": "identify",
    "style": "knowledge",
    "difficulty": 1,
    "options": [
      "To make the oven heat faster",
      "To reduce the memory used by the display",
      "To stop the oven losing heat",
      "To help the cook tell whether preheating is complete"
    ],
    "answer": 3,
    "why": "The target is the setting. The current reading shows how hot the oven is now."
  },
  {
    "id": "r050-hci-bank",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.1",
    "subtopic": "ta2-purpose",
    "source": "ITCraft Lab original practice",
    "kind": "written",
    "format": "F12",
    "section": "B",
    "prompt": "A banking app shows the recipient and amount before a transfer. Explain one advantage and one disadvantage of requiring a separate confirmation tap.",
    "marks": 4,
    "command": "explain",
    "style": "exam",
    "difficulty": 3,
    "lines": 6,
    "points": [
      {
        "id": "p1",
        "text": "Identify a check the customer can make",
        "tag": "point"
      },
      {
        "id": "p2",
        "text": "Link it to preventing a payment error",
        "tag": "development"
      },
      {
        "id": "p3",
        "text": "Identify an extra step",
        "tag": "point"
      },
      {
        "id": "p4",
        "text": "Explain the effect on repeated transfers",
        "tag": "development"
      }
    ],
    "model": "[[The customer can check who will receive the money.|Point]] [[They can cancel a payment to the wrong account before it leaves their account.|Developed]] [[Each transfer needs another action.|Point]] [[A customer paying several people takes longer to finish.|Developed]]"
  },
  {
    "id": "r050-hci-parking",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.1",
    "subtopic": "ta2-purpose",
    "source": "ITCraft Lab original practice",
    "kind": "written",
    "format": "F12",
    "section": "B",
    "prompt": "A car has a built-in parking system. As it reverses, the beeps get faster near an obstacle. Explain one advantage and one limitation of this feedback.",
    "marks": 4,
    "command": "explain",
    "style": "exam",
    "difficulty": 3,
    "lines": 6,
    "points": [
      {
        "id": "p1",
        "text": "Identify a benefit of sound",
        "tag": "point"
      },
      {
        "id": "p2",
        "text": "Link this to watching the road or obstacle",
        "tag": "development"
      },
      {
        "id": "p3",
        "text": "Identify a barrier to hearing the alert",
        "tag": "point"
      },
      {
        "id": "p4",
        "text": "Explain the consequence for parking",
        "tag": "development"
      }
    ],
    "model": "[[The driver can hear the gap closing without looking at a display.|Point]] [[They can keep watching the space behind the car.|Developed]] [[A driver with hearing loss may miss the warning.|Point]] [[They may continue reversing into the obstacle.|Developed]]"
  },
  {
    "id": "r050-hci-film",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.1",
    "subtopic": "ta2-purpose",
    "source": "ITCraft Lab original practice",
    "kind": "written",
    "format": "F12",
    "section": "B",
    "prompt": "A family watches films on a TV several metres away. Explain one advantage and one disadvantage of using larger text in the film menu.",
    "marks": 4,
    "command": "explain",
    "style": "exam",
    "difficulty": 3,
    "lines": 6,
    "points": [
      {
        "id": "p1",
        "text": "Identify improved readability",
        "tag": "point"
      },
      {
        "id": "p2",
        "text": "Link to viewing distance",
        "tag": "development"
      },
      {
        "id": "p3",
        "text": "Identify lost screen space",
        "tag": "point"
      },
      {
        "id": "p4",
        "text": "Link to finding a film",
        "tag": "development"
      }
    ],
    "model": "[[Titles are easier to read from the sofa.|Point]] [[Viewers can choose a film without moving closer.|Developed]] [[Fewer titles fit on each screen.|Point]] [[Viewers may need to scroll further to find a film.|Developed]]"
  },
  {
    "id": "r050-hci-running",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.1",
    "subtopic": "ta2-purpose",
    "source": "ITCraft Lab original practice",
    "kind": "written",
    "format": "F12",
    "section": "B",
    "prompt": "A treadmill replaces its raised speed buttons with a flat touch panel. Explain one advantage and one disadvantage for a runner.",
    "marks": 4,
    "command": "explain",
    "style": "exam",
    "difficulty": 3,
    "lines": 6,
    "points": [
      {
        "id": "p1",
        "text": "Identify a possible benefit of touch controls",
        "tag": "point"
      },
      {
        "id": "p2",
        "text": "Explain how it helps change speed",
        "tag": "development"
      },
      {
        "id": "p3",
        "text": "Identify loss of tactile feedback or another limitation",
        "tag": "point"
      },
      {
        "id": "p4",
        "text": "Explain the effect while running",
        "tag": "development"
      }
    ],
    "model": "[[The panel can show preset speeds.|Point]] [[A runner can jump to a chosen speed with one tap.|Developed]] [[The runner cannot feel the edges of the buttons.|Point]] [[They may have to look down while running to find the right control.|Developed]]"
  },
  {
    "id": "r050-hci-wash",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.1",
    "subtopic": "ta2-purpose",
    "source": "ITCraft Lab original practice",
    "kind": "written",
    "format": "F12",
    "section": "B",
    "prompt": "A washing machine lets users save a favourite programme. Explain one advantage and one disadvantage when several people share the machine.",
    "marks": 4,
    "command": "explain",
    "style": "exam",
    "difficulty": 3,
    "lines": 6,
    "points": [
      {
        "id": "p1",
        "text": "Identify reuse of settings",
        "tag": "point"
      },
      {
        "id": "p2",
        "text": "Explain the time saved",
        "tag": "development"
      },
      {
        "id": "p3",
        "text": "Identify a problem caused by sharing",
        "tag": "point"
      },
      {
        "id": "p4",
        "text": "Link it to the effect on a wash",
        "tag": "development"
      }
    ],
    "model": "[[A user can recall all their settings at once.|Point]] [[They can start a regular wash without re-entering the temperature and spin speed.|Developed]] [[Someone else may change the saved programme.|Point]] [[A user could wash delicate clothing at the wrong temperature.|Developed]]"
  },
  {
    "id": "r050-hci-bakery",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.1",
    "subtopic": "ta2-purpose",
    "source": "ITCraft Lab original practice",
    "kind": "written",
    "format": "F12",
    "section": "B",
    "prompt": "A supermarket checkout shows photos of loose bread rolls for customers to select. Explain one advantage and one disadvantage of using photos alone.",
    "marks": 4,
    "command": "explain",
    "style": "exam",
    "difficulty": 3,
    "lines": 6,
    "points": [
      {
        "id": "p1",
        "text": "Identify visual recognition",
        "tag": "point"
      },
      {
        "id": "p2",
        "text": "Explain how it helps an unfamiliar customer",
        "tag": "development"
      },
      {
        "id": "p3",
        "text": "Identify a possible ambiguity",
        "tag": "point"
      },
      {
        "id": "p4",
        "text": "Link to a purchase error",
        "tag": "development"
      }
    ],
    "model": "[[Customers can recognise a roll by its appearance.|Point]] [[They can select it even if they do not know its name.|Developed]] [[Different rolls can look alike.|Point]] [[A customer may select the wrong roll and pay the wrong price.|Developed]]"
  },
  {
    "id": "r050-hci-pause",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.1",
    "subtopic": "ta2-purpose",
    "source": "ITCraft Lab original practice",
    "kind": "written",
    "format": "F11",
    "section": "B",
    "prompt": "A games console shows a pause symbol when the player pauses a game. Explain why this feedback is useful.",
    "marks": 2,
    "command": "explain",
    "style": "guided",
    "difficulty": 2,
    "lines": 3,
    "points": [
      {
        "id": "p1",
        "text": "State what the symbol confirms",
        "tag": "point"
      },
      {
        "id": "p2",
        "text": "Explain what the player can safely do next",
        "tag": "development"
      }
    ],
    "model": "[[The symbol confirms that the game has stopped temporarily.|Point]] [[The player can leave the controls without worrying that the game is still running.|Developed]]",
    "hint": "What might the player be unsure about after pressing the button?"
  },
  {
    "id": "r050-hci-receipt",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.1",
    "subtopic": "ta2-purpose",
    "source": "ITCraft Lab original practice",
    "kind": "written",
    "format": "F11",
    "section": "B",
    "prompt": "A cash machine offers a receipt on a screen that disappears after three seconds. Explain one problem for a slow reader.",
    "marks": 2,
    "command": "explain",
    "style": "independent",
    "difficulty": 2,
    "lines": 3,
    "points": [
      {
        "id": "p1",
        "text": "Identify a problem with the time limit",
        "tag": "point"
      },
      {
        "id": "p2",
        "text": "Connect it to obtaining a receipt",
        "tag": "development"
      }
    ],
    "model": "[[The options may disappear before the customer finishes reading them.|Point]] [[They may miss the chance to get a printed record of the withdrawal.|Developed]]"
  },
  {
    "id": "r050-hci-ram",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.2",
    "subtopic": "ta2-hardware",
    "source": "ITCraft Lab original practice",
    "kind": "choice",
    "format": "F01",
    "section": "A",
    "prompt": "A map app keeps several detailed maps open. Which resource holds the maps currently being used?",
    "marks": 1,
    "command": "identify",
    "style": "knowledge",
    "difficulty": 1,
    "options": [
      "RAM",
      "Screen size",
      "Processor clock speed",
      "Screen brightness"
    ],
    "answer": 0,
    "why": "RAM holds working data. Storage holds saved files even when the device is off."
  },
  {
    "id": "r050-hci-processor",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.2",
    "subtopic": "ta2-hardware",
    "source": "ITCraft Lab original practice",
    "kind": "choice",
    "format": "F01",
    "section": "A",
    "prompt": "An interactive model takes several seconds to calculate each new view. There is enough RAM. Which change most directly addresses the delay?",
    "marks": 1,
    "command": "identify",
    "style": "knowledge",
    "difficulty": 1,
    "options": [
      "A physically larger screen",
      "Extra file storage",
      "More processing power",
      "A brighter backlight"
    ],
    "answer": 2,
    "why": "More processing power can reduce the time needed to calculate each view."
  },
  {
    "id": "r050-hci-screen",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.2",
    "subtopic": "ta2-hardware",
    "source": "ITCraft Lab original practice",
    "kind": "multi",
    "format": "F02",
    "section": "A",
    "prompt": "Which two changes help keep a ticket form usable on a much smaller display? Select two answers.",
    "marks": 2,
    "command": "identify",
    "style": "knowledge",
    "difficulty": 2,
    "options": [
      "Shrink every label to fit",
      "Split the form into short steps",
      "Keep the full desktop width",
      "Put fields in one column",
      "Remove every field label"
    ],
    "answers": [
      1,
      3
    ],
    "why": "A single column and short steps preserve readable labels without sideways scrolling."
  },
  {
    "id": "r050-hci-lcd",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.2",
    "subtopic": "ta2-hardware",
    "source": "ITCraft Lab original practice",
    "kind": "short",
    "format": "F04",
    "section": "A",
    "prompt": "Identify the display type abbreviated to LCD.",
    "marks": 1,
    "command": "identify",
    "style": "knowledge",
    "difficulty": 1,
    "answers": 1,
    "accept": [
      [
        "liquid crystal display",
        "liquid-crystal display"
      ]
    ],
    "why": "An LCD uses liquid crystals to control light and produce an image.",
    "strict": true
  },
  {
    "id": "r050-hci-limits",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.2",
    "subtopic": "ta2-hardware",
    "source": "ITCraft Lab original practice",
    "kind": "match",
    "format": "F03",
    "section": "A",
    "prompt": "Match each hardware limitation to the design change that addresses it most directly. Use each option once.",
    "marks": 4,
    "command": "identify",
    "style": "guided",
    "difficulty": 2,
    "left": [
      "Little RAM for images",
      "Slow processor for 3D graphics",
      "Narrow display",
      "Display with no colour"
    ],
    "right": [
      "Replace a rotating model with a still image",
      "Use symbols alongside colour coding",
      "Keep only visible photos in memory",
      "Stack controls vertically"
    ],
    "pairs": [
      2,
      0,
      3,
      1
    ],
    "why": "Memory limits how much can be held at once. Processing power affects how quickly the device can perform calculations."
  },
  {
    "id": "r050-hci-epaper",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.2",
    "subtopic": "ta2-hardware",
    "source": "ITCraft Lab original practice",
    "kind": "written",
    "format": "F12",
    "section": "B",
    "prompt": "An electronic paper display keeps a static image visible using very little power but refreshes slowly. Explain one advantage and one disadvantage for a battery-powered bus stop showing a timetable and a live countdown.",
    "marks": 4,
    "command": "explain",
    "style": "exam",
    "difficulty": 3,
    "lines": 6,
    "points": [
      {
        "id": "p1",
        "text": "Identify the low power requirement",
        "tag": "point"
      },
      {
        "id": "p2",
        "text": "Link it to battery life",
        "tag": "development"
      },
      {
        "id": "p3",
        "text": "Identify the slow refresh",
        "tag": "point"
      },
      {
        "id": "p4",
        "text": "Link it to changing information",
        "tag": "development"
      }
    ],
    "model": "[[A timetable can stay on screen with little power.|Point]] [[The battery can last longer between changes.|Developed]] [[The display takes time to update.|Point]] [[A countdown changing every second may show an out-of-date time.|Developed]]"
  },
  {
    "id": "r050-hci-size",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.2",
    "subtopic": "ta2-hardware",
    "source": "ITCraft Lab original practice",
    "kind": "written",
    "format": "F12",
    "section": "B",
    "prompt": "A café uses a large wall display for orders. Explain one advantage and one disadvantage of replacing it with a smaller display while keeping the same text size.",
    "marks": 4,
    "command": "explain",
    "style": "exam",
    "difficulty": 3,
    "lines": 6,
    "points": [
      {
        "id": "p1",
        "text": "Identify a benefit of smaller hardware",
        "tag": "point"
      },
      {
        "id": "p2",
        "text": "Apply it to the café",
        "tag": "development"
      },
      {
        "id": "p3",
        "text": "Identify the reduced visible content",
        "tag": "point"
      },
      {
        "id": "p4",
        "text": "Explain the effect on customers",
        "tag": "development"
      }
    ],
    "model": "[[The smaller unit needs less wall space.|Point]] [[The café can fit it above a narrow serving hatch.|Developed]] [[Fewer orders are visible at once.|Point]] [[Customers may have to wait for the screen to cycle to their number.|Developed]]"
  },
  {
    "id": "r050-hci-thumb",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.2",
    "subtopic": "ta2-hardware",
    "source": "ITCraft Lab original practice",
    "kind": "written",
    "format": "F11",
    "section": "B",
    "prompt": "A photo gallery runs out of RAM when it opens 100 full-size images together. Explain one change to the HCI that could prevent this.",
    "marks": 2,
    "command": "explain",
    "style": "guided",
    "difficulty": 2,
    "lines": 3,
    "points": [
      {
        "id": "p1",
        "text": "Suggest a suitable change to image loading",
        "tag": "point"
      },
      {
        "id": "p2",
        "text": "Link it to lower working memory use",
        "tag": "development"
      }
    ],
    "model": "[[Show small thumbnails and load a full image only when selected.|Point]] [[Less image data is held in RAM at once, so the gallery can open without running out of memory.|Developed]]",
    "hint": "Consider what the user needs to see before choosing a photo."
  },
  {
    "id": "r050-hci-weather",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.2",
    "subtopic": "ta2-hardware",
    "source": "ITCraft Lab original practice",
    "kind": "written",
    "format": "F11",
    "section": "B",
    "prompt": "A weather station has very little processing power. Explain why a changing numerical wind speed may be more suitable than a detailed animated wind map.",
    "marks": 2,
    "command": "explain",
    "style": "independent",
    "difficulty": 2,
    "lines": 3,
    "points": [
      {
        "id": "p1",
        "text": "Compare the processing demands",
        "tag": "point"
      },
      {
        "id": "p2",
        "text": "Link to timely feedback",
        "tag": "development"
      }
    ],
    "model": "[[Updating one number requires fewer calculations than drawing a moving map.|Point]] [[The station can display the new reading promptly.|Developed]]"
  },
  {
    "id": "r050-hci-mono",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.2",
    "subtopic": "ta2-hardware",
    "source": "ITCraft Lab original practice",
    "kind": "written",
    "format": "F11",
    "section": "B",
    "prompt": "A freezer has a monochrome display. Its previous colour screen used only red and green to indicate temperature warnings. Explain one change needed to the HCI.",
    "marks": 2,
    "command": "explain",
    "style": "independent",
    "difficulty": 2,
    "lines": 3,
    "points": [
      {
        "id": "p1",
        "text": "Suggest a non-colour indicator",
        "tag": "point"
      },
      {
        "id": "p2",
        "text": "Link it to identifying the warning",
        "tag": "development"
      }
    ],
    "model": "[[Show the words Too warm when the temperature rises above the limit.|Point]] [[The user can identify the warning even though the screen cannot distinguish red from green.|Developed]]"
  },
  {
    "id": "r050-hci-display",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.2",
    "subtopic": "ta2-hardware",
    "source": "ITCraft Lab original practice",
    "kind": "choice",
    "format": "F01",
    "section": "A",
    "prompt": "An outdoor route sign looks washed out at midday. Which display feature should the designer test first?",
    "marks": 1,
    "command": "identify",
    "style": "knowledge",
    "difficulty": 1,
    "options": [
      "Storage capacity",
      "Readability in direct sunlight",
      "Number of processor cores",
      "Touch response time"
    ],
    "answer": 1,
    "why": "Sunlight can make the difference between the lettering and its background harder to see."
  },
  {
    "id": "r050-hci-gloves",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.2",
    "subtopic": "ta2-hardware",
    "source": "ITCraft Lab original practice",
    "kind": "written",
    "format": "F11",
    "section": "B",
    "prompt": "A factory screen responds to pressure from a gloved finger. A replacement screen only responds to bare fingers. Explain one effect of the change on staff who must wear protective gloves.",
    "marks": 2,
    "command": "explain",
    "style": "independent",
    "difficulty": 2,
    "lines": 3,
    "points": [
      {
        "id": "p1",
        "text": "Identify the incompatibility",
        "tag": "point"
      },
      {
        "id": "p2",
        "text": "Explain its effect on confirming orders safely",
        "tag": "development"
      }
    ],
    "model": "[[The new screen will ignore taps through the gloves.|Point]] [[Staff will need another input device to confirm orders while keeping their gloves on.|Developed]]"
  },
  {
    "id": "r050-hci-os",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.3",
    "subtopic": "ta2-software",
    "source": "ITCraft Lab original practice",
    "kind": "choice",
    "format": "F01",
    "section": "A",
    "prompt": "Which is an operating system rather than a digital platform for creating a booking form?",
    "marks": 1,
    "command": "identify",
    "style": "knowledge",
    "difficulty": 1,
    "options": [
      "Spreadsheet",
      "Database",
      "Android",
      "Website"
    ],
    "answer": 2,
    "why": "Android manages the device and runs apps. The other options are platforms on which a booking form could be built."
  },
  {
    "id": "r050-hci-desktop",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.3",
    "subtopic": "ta2-software",
    "source": "ITCraft Lab original practice",
    "kind": "multi",
    "format": "F02",
    "section": "A",
    "prompt": "Which two are desktop operating systems? Select two answers.",
    "marks": 2,
    "command": "identify",
    "style": "knowledge",
    "difficulty": 2,
    "options": [
      "Ubuntu",
      "Safari",
      "Excel",
      "macOS",
      "Firefox"
    ],
    "answers": [
      0,
      3
    ],
    "why": "Ubuntu is a Linux distribution. macOS runs on Apple Mac computers. Safari and Firefox are browsers."
  },
  {
    "id": "r050-hci-apple",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.3",
    "subtopic": "ta2-software",
    "source": "ITCraft Lab original practice",
    "kind": "short",
    "format": "F04",
    "section": "A",
    "prompt": "Name the operating system used on an Apple iPhone.",
    "marks": 1,
    "command": "identify",
    "style": "knowledge",
    "difficulty": 1,
    "answers": 1,
    "accept": [
      [
        "iOS",
        "Apple iOS"
      ]
    ],
    "why": "iPhones use iOS. Apple uses macOS on Mac computers.",
    "strict": true
  },
  {
    "id": "r050-hci-platform",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.3",
    "subtopic": "ta2-software",
    "source": "ITCraft Lab original practice",
    "kind": "match",
    "format": "F03",
    "section": "A",
    "prompt": "Match each interface feature to the digital platform it most clearly describes. Use each option once.",
    "marks": 4,
    "command": "identify",
    "style": "guided",
    "difficulty": 2,
    "left": [
      "A record form linked to related tables",
      "Cells that recalculate a total",
      "Pages opened using a browser address",
      "An installed phone tool opened from its app icon"
    ],
    "right": [
      "Mobile app",
      "Website",
      "Database",
      "Spreadsheet"
    ],
    "pairs": [
      2,
      3,
      1,
      0
    ],
    "why": "Consider which platform directly provides the main feature in each task."
  },
  {
    "id": "r050-hci-chrome",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.3",
    "subtopic": "ta2-software",
    "source": "ITCraft Lab original practice",
    "kind": "choice",
    "format": "F01",
    "section": "A",
    "prompt": "Pupils use managed ChromeOS laptops. They may open a browser but cannot install software. Which option lets the whole class use a new revision tool?",
    "marks": 1,
    "command": "identify",
    "style": "knowledge",
    "difficulty": 1,
    "options": [
      "An iOS-only app",
      "A website tested in the school browser",
      "A Windows installer",
      "A macOS installer"
    ],
    "answer": 1,
    "why": "A compatible website runs in the permitted browser without installing a separate application."
  },
  {
    "id": "r050-hci-windows",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.3",
    "subtopic": "ta2-software",
    "source": "ITCraft Lab original practice",
    "kind": "written",
    "format": "F11",
    "section": "B",
    "prompt": "A Windows program uses Ctrl+S to save. The Mac version uses Command+S. Explain why the shortcut shown in the Help menu should depend on the operating system.",
    "marks": 2,
    "command": "explain",
    "style": "guided",
    "difficulty": 2,
    "lines": 3,
    "points": [
      {
        "id": "p1",
        "text": "Identify the platform-specific shortcut",
        "tag": "point"
      },
      {
        "id": "p2",
        "text": "Link to a successful save",
        "tag": "development"
      }
    ],
    "model": "[[The Help menu will show the key combination that works on that computer.|Point]] [[A Mac user following the instructions can save their work on the first attempt.|Developed]]",
    "hint": "Which keys would a Mac user press if they followed the Windows instructions?"
  },
  {
    "id": "r050-hci-terminal",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.3",
    "subtopic": "ta2-software",
    "source": "ITCraft Lab original practice",
    "kind": "written",
    "format": "F11",
    "section": "B",
    "prompt": "A stock tool runs in a text-only terminal on Linux and Unix computers. Its designer proposes a toolbar that requires a mouse. Explain one change needed.",
    "marks": 2,
    "command": "explain",
    "style": "independent",
    "difficulty": 2,
    "lines": 3,
    "points": [
      {
        "id": "p1",
        "text": "Suggest a text-based alternative",
        "tag": "point"
      },
      {
        "id": "p2",
        "text": "Explain why it works in the specified terminal",
        "tag": "development"
      }
    ],
    "model": "[[Provide numbered options that staff can select with the keyboard.|Point]] [[They can choose a stock task without clicking icons that the terminal cannot display.|Developed]]"
  },
  {
    "id": "r050-hci-zoom",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.3",
    "subtopic": "ta2-software",
    "source": "ITCraft Lab original practice",
    "kind": "written",
    "format": "F11",
    "section": "B",
    "prompt": "An Android app and an iOS app allow users to enlarge text. Explain why a fixed-height button can cause a problem when this setting changes.",
    "marks": 2,
    "command": "explain",
    "style": "independent",
    "difficulty": 2,
    "lines": 3,
    "points": [
      {
        "id": "p1",
        "text": "Identify clipping or overlap",
        "tag": "point"
      },
      {
        "id": "p2",
        "text": "Explain how it affects a user action",
        "tag": "development"
      }
    ],
    "model": "[[The enlarged label may be cut off.|Point]] [[A user may be unable to tell whether a button confirms or cancels a booking.|Developed]]"
  },
  {
    "id": "r050-hci-db",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.3",
    "subtopic": "ta2-software",
    "source": "ITCraft Lab original practice",
    "kind": "written",
    "format": "F11",
    "section": "B",
    "prompt": "A library database form asks staff to enter the same borrower details for every loan. Explain one benefit of letting staff select an existing borrower record instead.",
    "marks": 2,
    "command": "explain",
    "style": "independent",
    "difficulty": 2,
    "lines": 3,
    "points": [
      {
        "id": "p1",
        "text": "Identify reuse of a record",
        "tag": "point"
      },
      {
        "id": "p2",
        "text": "Link to fewer entry errors or faster entry",
        "tag": "development"
      }
    ],
    "model": "[[Staff can retrieve the saved details using the borrower number.|Point]] [[They avoid retyping the address, reducing the risk of an incorrect address being entered.|Developed]]"
  },
  {
    "id": "r050-hci-sheet",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.3",
    "subtopic": "ta2-software",
    "source": "ITCraft Lab original practice",
    "kind": "written",
    "format": "F11",
    "section": "B",
    "prompt": "A school trip spreadsheet has editable cost cells and formula cells. Explain why the designer should lock only the formula cells.",
    "marks": 2,
    "command": "explain",
    "style": "independent",
    "difficulty": 2,
    "lines": 3,
    "points": [
      {
        "id": "p1",
        "text": "Distinguish inputs from calculations",
        "tag": "point"
      },
      {
        "id": "p2",
        "text": "Explain the effect on the total",
        "tag": "development"
      }
    ],
    "model": "[[Staff can change costs without overwriting the calculations.|Point]] [[The total will still update correctly when a coach price changes.|Developed]]"
  },
  {
    "id": "r050-hci-site",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.3",
    "subtopic": "ta2-software",
    "source": "ITCraft Lab original practice",
    "kind": "written",
    "format": "F12",
    "section": "B",
    "prompt": "A theatre website changes from a full navigation bar to a menu button on narrow screens. Explain one advantage and one disadvantage of this design.",
    "marks": 4,
    "command": "explain",
    "style": "exam",
    "difficulty": 3,
    "lines": 6,
    "points": [
      {
        "id": "p1",
        "text": "Identify space saved",
        "tag": "point"
      },
      {
        "id": "p2",
        "text": "Link to displayed content",
        "tag": "development"
      },
      {
        "id": "p3",
        "text": "Identify reduced visibility or an extra step",
        "tag": "point"
      },
      {
        "id": "p4",
        "text": "Explain the effect on booking",
        "tag": "development"
      }
    ],
    "model": "[[The button takes up less space.|Point]] [[More of the seating plan can stay visible.|Developed]] [[The booking links are hidden until the menu opens.|Point]] [[A new visitor may struggle to find the ticket page.|Developed]]"
  },
  {
    "id": "r050-hci-app",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.3",
    "subtopic": "ta2-software",
    "source": "ITCraft Lab original practice",
    "kind": "written",
    "format": "F12",
    "section": "B",
    "prompt": "A travel company offers an installed mobile app that stores tickets offline. Its website needs an internet connection to display tickets. Explain one advantage and one disadvantage of using the app instead of the website.",
    "marks": 4,
    "command": "explain",
    "style": "exam",
    "difficulty": 3,
    "lines": 6,
    "points": [
      {
        "id": "p1",
        "text": "Identify offline access",
        "tag": "point"
      },
      {
        "id": "p2",
        "text": "Link to presenting a ticket",
        "tag": "development"
      },
      {
        "id": "p3",
        "text": "Identify an installation requirement",
        "tag": "point"
      },
      {
        "id": "p4",
        "text": "Explain how this can prevent use",
        "tag": "development"
      }
    ],
    "model": "[[The app can display a saved ticket without a connection.|Point]] [[A passenger can show it in an underground station with no signal.|Developed]] [[The passenger must install the app.|Point]] [[A phone with little free storage may not have room for it.|Developed]]"
  },
  {
    "id": "r050-hci-inputs",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.4",
    "subtopic": "ta2-interaction",
    "source": "ITCraft Lab original practice",
    "kind": "match",
    "format": "F03",
    "section": "A",
    "prompt": "Match each action to its interaction method. Use each option once.",
    "marks": 5,
    "command": "identify",
    "style": "guided",
    "difficulty": 2,
    "left": [
      "Wave at a camera",
      "Tap a screen once",
      "Type a postcode on physical keys",
      "Speak a destination",
      "Move a pointer with a handheld device and click"
    ],
    "right": [
      "Keyboard",
      "Voice",
      "Mouse",
      "Gesture",
      "Touch"
    ],
    "pairs": [
      3,
      4,
      0,
      1,
      2
    ],
    "why": "A camera can recognise a gesture without contact. A tap requires contact with the screen."
  },
  {
    "id": "r050-hci-gesture",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.4",
    "subtopic": "ta2-interaction",
    "source": "ITCraft Lab original practice",
    "kind": "short",
    "format": "F04",
    "section": "A",
    "prompt": "A camera recognises a hand wave to turn a page without touching a screen. Name this interaction method.",
    "marks": 1,
    "command": "identify",
    "style": "knowledge",
    "difficulty": 1,
    "answers": 1,
    "accept": [
      [
        "gesture",
        "gestures",
        "gesture input",
        "gesture control",
        "gesture recognition"
      ]
    ],
    "why": "The system interprets the movement of the hand as a command.",
    "strict": true
  },
  {
    "id": "r050-hci-hands",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.4",
    "subtopic": "ta2-interaction",
    "source": "ITCraft Lab original practice",
    "kind": "multi",
    "format": "F02",
    "section": "A",
    "prompt": "Which two methods could operate a display without touching any equipment? Select two answers.",
    "marks": 2,
    "command": "identify",
    "style": "knowledge",
    "difficulty": 2,
    "options": [
      "Physical keyboard",
      "Voice command",
      "Mouse click",
      "Hand movement detected by a camera",
      "Touchscreen tap"
    ],
    "answers": [
      1,
      3
    ],
    "why": "A microphone detects speech and a camera can detect a hand movement at a distance."
  },
  {
    "id": "r050-hci-mouse",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.4",
    "subtopic": "ta2-interaction",
    "source": "ITCraft Lab original practice",
    "kind": "choice",
    "format": "F01",
    "section": "A",
    "prompt": "A designer needs to select a tiny point on a desktop drawing. Which feature of a mouse is most helpful?",
    "marks": 1,
    "command": "identify",
    "style": "knowledge",
    "difficulty": 1,
    "options": [
      "It recognises spoken coordinates.",
      "It automatically enlarges the display.",
      "It moves a pointer without a finger covering the point.",
      "It converts handwriting into text."
    ],
    "answer": 2,
    "why": "The pointer can be placed precisely while the designer can still see the point."
  },
  {
    "id": "r050-hci-keyboard",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.4",
    "subtopic": "ta2-interaction",
    "source": "ITCraft Lab original practice",
    "kind": "written",
    "format": "F12",
    "section": "B",
    "prompt": "A receptionist enters long delivery addresses using a physical keyboard at a busy desk. Explain one advantage and one disadvantage of this method.",
    "marks": 4,
    "command": "explain",
    "style": "exam",
    "difficulty": 3,
    "lines": 6,
    "points": [
      {
        "id": "p1",
        "text": "Identify a benefit of typing",
        "tag": "point"
      },
      {
        "id": "p2",
        "text": "Link it to customer service",
        "tag": "development"
      },
      {
        "id": "p3",
        "text": "Identify a typing limitation",
        "tag": "point"
      },
      {
        "id": "p4",
        "text": "Link it to delivery",
        "tag": "development"
      }
    ],
    "model": "[[A trained typist can enter long addresses quickly.|Point]] [[The next customer spends less time waiting.|Developed]] [[A nearby key can be pressed by mistake.|Point]] [[A wrong postcode could send the parcel to another area.|Developed]]"
  },
  {
    "id": "r050-hci-pointer",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.4",
    "subtopic": "ta2-interaction",
    "source": "ITCraft Lab original practice",
    "kind": "written",
    "format": "F12",
    "section": "B",
    "prompt": "A designer uses a mouse to position labels on a map while travelling on a train. Explain one advantage and one disadvantage.",
    "marks": 4,
    "command": "explain",
    "style": "exam",
    "difficulty": 3,
    "lines": 6,
    "points": [
      {
        "id": "p1",
        "text": "Identify precise movement",
        "tag": "point"
      },
      {
        "id": "p2",
        "text": "Apply it to map labels",
        "tag": "development"
      },
      {
        "id": "p3",
        "text": "Identify a physical requirement",
        "tag": "point"
      },
      {
        "id": "p4",
        "text": "Relate it to the train table",
        "tag": "development"
      }
    ],
    "model": "[[A mouse allows fine control of the pointer.|Point]] [[Labels can be positioned beside small landmarks accurately.|Developed]] [[The mouse needs space to move.|Point]] [[A small train table may leave too little room beside the laptop.|Developed]]"
  },
  {
    "id": "r050-hci-touch",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.4",
    "subtopic": "ta2-interaction",
    "source": "ITCraft Lab original practice",
    "kind": "written",
    "format": "F12",
    "section": "B",
    "prompt": "A café lets customers tap pictures of drinks on a shared touchscreen. Explain one advantage and one disadvantage of touch input here.",
    "marks": 4,
    "command": "explain",
    "style": "exam",
    "difficulty": 3,
    "lines": 6,
    "points": [
      {
        "id": "p1",
        "text": "Identify direct selection",
        "tag": "point"
      },
      {
        "id": "p2",
        "text": "Explain how this helps ordering",
        "tag": "development"
      },
      {
        "id": "p3",
        "text": "Identify a touch limitation",
        "tag": "point"
      },
      {
        "id": "p4",
        "text": "Link to an order error",
        "tag": "development"
      }
    ],
    "model": "[[Customers can select a drink directly.|Point]] [[They need not type an unfamiliar drink name.|Developed]] [[Fingers can cover closely spaced buttons.|Point]] [[A customer may tap the wrong size and pay more than intended.|Developed]]"
  },
  {
    "id": "r050-hci-voice",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.4",
    "subtopic": "ta2-interaction",
    "source": "ITCraft Lab original practice",
    "kind": "written",
    "format": "F12",
    "section": "B",
    "prompt": "A driver can speak a destination to a navigation system. Explain one advantage and one disadvantage while travelling in a noisy vehicle.",
    "marks": 4,
    "command": "explain",
    "style": "exam",
    "difficulty": 3,
    "lines": 6,
    "points": [
      {
        "id": "p1",
        "text": "Identify hands-free input",
        "tag": "point"
      },
      {
        "id": "p2",
        "text": "Apply it to driving",
        "tag": "development"
      },
      {
        "id": "p3",
        "text": "Identify interference with recognition",
        "tag": "point"
      },
      {
        "id": "p4",
        "text": "Explain the effect on navigation",
        "tag": "development"
      }
    ],
    "model": "[[The driver can give the destination without typing.|Point]] [[They can keep both hands on the wheel.|Developed]] [[Road noise can interfere with speech recognition.|Point]] [[The system may set a route to the wrong place.|Developed]]"
  },
  {
    "id": "r050-hci-wave",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.4",
    "subtopic": "ta2-interaction",
    "source": "ITCraft Lab original practice",
    "kind": "written",
    "format": "F12",
    "section": "B",
    "prompt": "A surgeon can wave to change the image on a display during an operation. Explain one advantage and one disadvantage of gesture input.",
    "marks": 4,
    "command": "explain",
    "style": "exam",
    "difficulty": 3,
    "lines": 6,
    "points": [
      {
        "id": "p1",
        "text": "Identify contact-free control",
        "tag": "point"
      },
      {
        "id": "p2",
        "text": "Apply it to sterile working",
        "tag": "development"
      },
      {
        "id": "p3",
        "text": "Identify unintended recognition",
        "tag": "point"
      },
      {
        "id": "p4",
        "text": "Link to viewing the wrong image",
        "tag": "development"
      }
    ],
    "model": "[[The surgeon can change the image without touching the display.|Point]] [[This reduces the chance of contaminating sterile gloves.|Developed]] [[The camera may mistake another movement for a command.|Point]] [[The display could switch away from the image the surgeon needs.|Developed]]"
  },
  {
    "id": "r050-hci-focus",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.4",
    "subtopic": "ta2-interaction",
    "source": "ITCraft Lab original practice",
    "kind": "written",
    "format": "F11",
    "section": "B",
    "prompt": "A pupil uses only a keyboard to complete a form. Explain why the current field should have a visible outline when the pupil presses Tab.",
    "marks": 2,
    "command": "explain",
    "style": "guided",
    "difficulty": 2,
    "lines": 3,
    "points": [
      {
        "id": "p1",
        "text": "Identify the selected field",
        "tag": "point"
      },
      {
        "id": "p2",
        "text": "Explain how this prevents an entry error",
        "tag": "development"
      }
    ],
    "model": "[[The outline shows which field has keyboard focus.|Point]] [[The pupil can check where their answer will appear before typing.|Developed]]",
    "hint": "What happens to the cursor when the pupil presses Tab?"
  },
  {
    "id": "r050-hci-private",
    "qualification": "j836-r050",
    "topic": "r050-ta2",
    "spec": "2.4",
    "subtopic": "ta2-interaction",
    "source": "ITCraft Lab original practice",
    "kind": "written",
    "format": "F11",
    "section": "B",
    "prompt": "A passenger must enter a private booking reference in a crowded station. Explain one reason to offer a keypad as an alternative to voice input.",
    "marks": 2,
    "command": "explain",
    "style": "independent",
    "difficulty": 2,
    "lines": 3,
    "points": [
      {
        "id": "p1",
        "text": "Identify silent input",
        "tag": "point"
      },
      {
        "id": "p2",
        "text": "Link to protecting the booking reference",
        "tag": "development"
      }
    ],
    "model": "[[The passenger can enter the reference silently.|Point]] [[People nearby are less likely to overhear the code and use it to retrieve the booking.|Developed]]"
  }
];
