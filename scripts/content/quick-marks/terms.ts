// Shared definitions for R050, in plain English for Key Stage 4. One change in
// Content Management corrects a definition everywhere it is used.
// id | term | aliases (;) | definition | example | specification points (;)
const list = `
mind-map|Mind map|mind maps|A diagram that organises ideas around a central theme and shows how they connect.|Planning the topics for a school website.|1.1
central-idea|Central idea|central node;central theme|The main topic of a mind map, placed where every branch begins.|“School trip app”|1.1
main-node|Main node|main nodes|A key idea joined directly to the central idea of a mind map.|“Travel” on a mind map about a school trip.|1.1
sub-node|Sub-node|sub-nodes;sub node|A smaller idea that adds detail to a main node.|“Coach times” under “Travel”.|1.1
flowchart|Flowchart|flow chart;flowcharts;flow charts|A diagram that uses standard symbols and arrows to show the steps of a process in order.|The steps for borrowing a library book.|1.1
decision-symbol|Decision||A diamond on a flowchart that asks a question and has a labelled route for each answer.|“Is the password correct?”|1.1
process-symbol|Process||A rectangle on a flowchart that shows an action.|“Take payment”|1.1
visualisation|Visualisation diagram|visualisation diagrams;visualisation|A rough drawing of how a finished product will look, with notes about the design.|A sketch of a poster with notes about its fonts and colours.|1.1
wireframe|Wireframe|wireframes|A simple outline that shows where each part of a screen or page will go.|A plan of an app screen, with boxes for pictures.|1.1
annotation|Annotation|annotations|A note on a design that explains a choice, such as a font, size, colour or position.|“Heading: Verdana bold, 48 pt, white.”|1.1
placeholder|Placeholder|placeholders|A simple shape on a wireframe that marks where content will go later.|A box with a cross in it where a picture will go.|1.1
navigation-bar|Navigation bar||A set of links that lets users move between the main pages of a website or app.|Home, New, Sale, Help|1.1
layout|Layout||How the parts of a page or screen are arranged.||1.1
component|Component|components|One of the parts that makes up a design, a product or a system.|A heading is part of a poster.|1.1
static|Static||Does not move or change when somebody uses it.|A printed poster.|1.1
hci|Human Computer Interface|HCI;human–computer interface|Everything a person uses to give instructions to a device and get information back.|The screen and keypad of a cash machine.|2.1;2.4
interface|Interface|user interface|The part of a device or program that a person sees and uses.|The menu on a TV.|2.1
application-area|Application area|application areas|A part of everyday life where technology is used for a particular purpose.|Banking or fitness.|2.1;6.2
embedded-system|Embedded system|embedded systems|A small computer built into a larger device to do a particular job.|The computer that controls a car’s brakes.|2.1
retail|Retail||Selling goods to the public.|A supermarket or an online shop.|2.1
home-appliance|Home appliance|home appliances|A machine that does a job around the home.|A fridge or a washing machine.|2.1
display|Display|displays;display type|The part of a device that shows information to the user.|A phone screen.|2.2
display-size|Display size||How large a screen is, usually measured from corner to corner in inches.|A 6-inch phone screen.|2.2
resolution|Resolution|high-resolution|The number of pixels a screen shows. More pixels give a sharper picture.|1920 by 1080 pixels.|2.2
memory|Memory|RAM|Where a device holds the programs and data it is using now.|Open apps on a tablet.|2.2
processing-power|Processing power||How quickly a device can carry out instructions.|A games console needs a lot, to draw moving scenes.|2.2
resources|Resources||The memory and processing power a device has available.||2.2
operating-system|Operating system|operating systems|Software that controls a device and lets other programs run on it.|Windows, macOS, Android or iOS.|2.3
digital-platform|Digital platform|digital platforms|The type of software through which people use a digital product.|A mobile app or a website.|2.3
database|Database|databases|An organised store of data that can be searched and sorted.|A library’s list of books.|2.3
spreadsheet|Spreadsheet|spreadsheets|Software that arranges data in rows and columns and can do calculations.|A budget for a school event.|2.3
mobile-app|Mobile app|mobile apps|A program designed to run on a phone or tablet.|A bus timetable app.|2.3;5.4.1
interaction-method|Interaction method|interaction methods;user interaction method|A way in which a person controls a device.|Typing, tapping or speaking.|2.4
gesture|Gesture|gestures|A movement of the hand or body that a device recognises as an instruction.|Waving a hand to turn on a tap.|2.4
touch|Touch|touch screen;touchscreen|Controlling a device by pressing or swiping its screen.|Tapping an icon.|2.4
voice|Voice|voice control;voice command|Controlling a device by speaking to it.|“Turn on the light.”|2.4
data|Data||Raw facts and figures that have no meaning until they are given context.|16, 21, 18|3.1
information|Information||Data that has been given meaning by adding context or processing it.|The temperatures at noon were 16, 21 and 18 °C.|3.1
context|Context||The details that explain what data is about.|A heading and a unit, such as “Height in cm”.|3.1
data-type|Data type|data types|The kind of data a field can hold.|Date or integer.|3.2.1
alphanumeric|Alphanumeric||A data type for a mix of letters and numbers.|A product code such as AB12.|3.2.1
boolean|Boolean||A data type with only two possible values.|TRUE or FALSE, Yes or No.|3.2.1
integer|Integer||A data type for whole numbers.|The number of pupils in a class, 28.|3.2.1
real|Real|decimal|A data type for numbers with a decimal part.|A height of 1.65 metres.|3.2.1
currency|Currency||A data type for money, with a symbol and two decimal places.|£4.50|3.2.1
text-type|Text||A data type for words and other characters that are not used in calculations.|A person’s surname.|3.2.1
field|Field|fields|One piece of data stored about each item.|“Date of birth” on a form.|3.2.1;3.2.3
validation|Validation|data validation|An automatic check that data is sensible and follows the rules. It cannot check that data is true.|Rejecting an age of 200.|3.2.2;3.2.3
verification|Verification|data verification|A check that data has been copied or entered accurately, by comparing it with the original.|Typing an email address twice.|3.2.2;3.2.4
validation-tool|Validation tool|validation tools;data validation tool|A rule that a computer applies to data as it is entered.|Checking that a box has not been left empty.|3.2.3
range-check|Range check||A check that a number or date is between a lowest and a highest value.|A test mark from 0 to 60.|3.2.3
presence-check|Presence check||A check that a field has not been left empty.|A surname must be entered.|3.2.3
length-check|Length check||A check on how many characters have been entered.|A password with at least 8 characters.|3.2.3
format-check|Format check||A check that data follows a set pattern.|A postcode such as AB1 2CD.|3.2.3
input-mask|Input mask||A pattern in a field that controls which characters can be typed in each place.|__/__/____ for a date.|3.2.3
lookup|Lookup||A check that data matches an entry in a stored list.|A product code that must be in the stock table.|3.2.3
limited-choice|Limited choice||A method that only lets the user pick from options that are provided.|Choosing a T-shirt size from S, M or L.|3.2.3
double-entry|Double entry||Entering the same data twice so that a computer can compare the two copies.|Typing a new password twice.|3.2.4
manual-checking|Manual checking||A person reads the data and compares it with the original.|Checking a typed address against a paper form.|3.2.4
primary-data|Primary data|primary;primary data collection|New data that you collect yourself for a particular purpose.|Answers to your own survey.|3.3
secondary-data|Secondary data|secondary;secondary data source|Data that somebody else has already collected.|Figures from a government website.|3.3
questionnaire|Questionnaire|survey;online questionnaire|A set of questions given to a group of people to collect their answers.||3.3
cloud-storage|Cloud storage|cloud|Saving files on remote servers that are reached over the internet.|Opening your homework at school and at home.|3.4;5.4.1
physical-location|Physical location||A device you can touch where data is stored.|A USB flash drive.|3.4
logical-location|Logical location||A place where data is stored that you reach through a network, without needing the device itself.|Cloud storage.|3.4
hard-disk-drive|Hard disk drive|HDD;hard drive|A storage device that saves data on spinning magnetic disks.||3.4
solid-state-drive|Solid-state drive|SSD|A storage device with no moving parts, so it is fast and hard to damage by dropping.||3.4
nas|Network-attached storage|NAS|A storage device joined to a network so that several people can share files.|A shared drive in a small office.|3.4
testing|Testing|testing process|Checking that a product works, meets its requirements and suits its users.||3.5.1
requirement|Requirement|requirements|Something a product must do or have.|“The page must load in under 3 seconds.”|3.5.1
test-data|Test data|type of test data|Values chosen to check how a system behaves.|13, 16 and “twelve” in an age field.|3.5.2
valid-data|Valid|valid data|Sensible data that follows the rules and should be accepted.|13 for an age from 11 to 16.|3.5.2
invalid-data|Invalid|invalid data;erroneous;erroneous data;invalid test data|Data that breaks the rules and should be rejected.|“twelve” in a field that needs a number.|3.5.2
extreme-data|Extreme|extreme data;boundary data|Data at the very edge of what is allowed. It should still be accepted.|11 and 16 for an age from 11 to 16.|3.5.2
technical-testing|Technical testing|technical test|Checks whether a product functions as intended and meets its technical requirements.||3.5.3
user-testing|User testing|user test|Representative users test a product to determine whether it meets their needs and is suitable for its intended purpose.||3.5.3
threat|Threat|threats;cyber-security threat|Something that could harm a computer system or its data.||4.1
cyber-security|Cyber-security|cyber security|Protecting computers, networks and data from attack or damage.||4.1
dos|Denial of service|DoS;denial of service attack;DoS attack|An attack that floods a system with requests so that real users cannot use it.||4.1;4.2
hacking|Hacking|hacker;hackers|Getting into a computer system without permission.||4.1
black-hat|Black hat|black hat hacker|A hacker who breaks in without permission to cause harm or make money.||4.1
grey-hat|Grey hat|grey hat hacker|A hacker who breaks in without permission but does not mean to cause harm.||4.1
white-hat|White hat|white hat hacker|A hacker who has permission to test a system and find its weaknesses.||4.1
malware|Malware|malicious software|Software written to damage a device, steal data or spy on users.||4.1
adware|Adware||Software that shows unwanted adverts.||4.1
botnet|Botnet||A group of infected devices that an attacker controls together.||4.1
ransomware|Ransomware||Malware that locks files and demands money to unlock them.||4.1
spyware|Spyware||Malware that secretly records what a user does.||4.1
trojan|Trojan horse|trojan|Malware that is disguised as useful software.||4.1
virus|Virus|computer virus|Malware that attaches itself to files and spreads when they are opened or shared.||4.1
worm|Worm||Malware that copies itself across a network without needing a user to open a file.||4.1
social-engineering|Social engineering||Tricking people into giving away information or access.||4.1
phishing|Phishing||Fake messages that seem to come from a trusted sender, sent to steal details.||4.1
baiting|Baiting||Leaving something tempting, such as a USB stick, so that somebody uses it and lets malware in.||4.1
pretexting|Pretexting||Inventing a story or pretending to be somebody else to get information.||4.1
quid-pro-quo|Quid pro quo||Offering a service or gift in return for information.||4.1
scareware|Scareware||Messages that frighten users into buying or downloading something they do not need.||4.1
shoulder-surfing|Shoulder surfing||Watching somebody enter private details, such as a PIN.||4.1
impact|Impact|impacts|The effect that an event has on people or an organisation.||4.2
data-manipulation|Data manipulation||Changing or rearranging data to mislead people or gain an advantage.||4.2
identity-theft|Identity theft||Using somebody else’s personal details to pretend to be them.||4.2
in-transit|In transit|data in transit|Moving from one place to another, for example across a network.||4.2
at-rest|At rest|data at rest|Saved on a device and not being sent anywhere.||4.2
prevention-measure|Prevention measure|prevention measures|Something done to stop an attack or make it less likely to succeed.||4.3
physical-measure|Physical||Protection you can touch, or that controls access to a place or device.|A keypad on a door.|4.3
logical-measure|Logical||Protection provided by software and settings.|User passwords.|4.3
biometric|Biometric device|biometric devices;biometrics|A device that recognises a part of the body to check who somebody is.|A fingerprint scanner.|4.3
firewall|Firewall|firewalls|Checks data entering and leaving a network and blocks anything that breaks its rules.||4.3
encryption|Encryption|encrypted|Scrambling data so that only somebody with the key can read it.||4.3
two-factor|Two-factor authentication|2FA|Checking who somebody is in two different ways.|A password and a code sent to a phone.|4.3
access-rights|Access rights|permissions;access rights and permissions|Settings that control which files each user can open or change.||4.3
rfid|RFID|radio-frequency identification|A tag that sends its details by radio to a reader close by.|A staff card that opens a door.|4.3
backup|Backup|backups;secure backups|A copy of data kept somewhere safe in case the original is lost.||4.3
data-sanitation|Data sanitation|data sanitisation|Removing data from a device so completely that it cannot be recovered.||4.3
legislation|Legislation||Laws made by Parliament.||4.4
computer-misuse|Computer Misuse Act||The law that makes it illegal to access or change computer systems without permission.||4.4
copyright-act|Copyright, Designs and Patents Act||The law that protects creative work, such as music and images, from being copied without permission.||4.4
data-protection|Data Protection Act||The law that controls how organisations collect, use and store personal data.||4.4
freedom-of-information|Freedom of Information Act||The law that lets people ask public organisations for the information they hold.||4.4
health-safety-act|Health and Safety at Work Act||The law that says employers must keep their staff safe at work.|Providing adjustable chairs and regular breaks.|4.4
digital-communication|Digital communication|digital communications|Sharing information by using digital technology.||5.1
infographic|Infographic|infographics|A picture that explains information with icons, charts and a few words.||5.1
collaboration-tool|Collaboration tool|collaboration tools|Software that lets people work together on the same task from different places.||5.1
voip|VoIP|voice over internet protocol|Making voice or video calls over the internet.||5.1;5.4.1
dtp|Desktop publishing|DTP;desktop publishing software|Software that arranges text and pictures exactly on a page.|Making a magazine or leaflet.|5.2
office-applications|Standard office applications|office applications|Everyday programs such as a word processor, spreadsheet and presentation software.||5.2
smartboard|Smartboard|smart board|A large touch screen used to show and write on work in front of a group.||5.3
distribution-channel|Distribution channel|distribution channels|The way in which a digital communication reaches its audience.|Email or a website.|5.4.1
multimedia|Multimedia||Text, images, sound and video used together.||5.4.1
connectivity|Connectivity|connectivity method|The way in which a device connects to a network or to another device.||5.4.2
bluetooth|Bluetooth||A wireless connection between devices that are close together.|Headphones and a phone.|5.4.2
hotspot|Mobile Wi-Fi hotspot|wi-fi hotspot;mobile wi-fi hotspots|Sharing a phone’s mobile internet connection with other devices.||5.4.2
demographics|Audience demographics|demographics;demographic|Facts about a group of people, such as their age and location.||5.5
accessibility|Accessibility||Making a product easy to use for everyone, including disabled people.|Adding captions to a video.|5.5
ioe|Internet of Everything|IoE|People, processes, data and things working together through the internet.||6.1
four-pillars|Four pillars|pillars|The parts of the Internet of Everything: people, process, data and things.||6.1
tailored|Tailored||Changed to suit the needs of a particular person.|Making the text larger on a phone.|6.1
smart-device|Smart device|smart devices|A device that connects to a network and can share data or be controlled from far away.|A heating control that you set from your phone.|6.2
sensor|Sensor|sensors|A device that measures something, such as temperature or movement.||6.2
`;
export const terms = list.trim().split('\n').map((l) => {
  const [id, term, aliases, definition, example, specs] = l.split('|');
  if (!specs) throw new Error('Term line is not complete: ' + l);
  return { id, term, aliases: aliases ? aliases.split(';') : [], definition, example: example || null, specs: specs.split(';') };
});
