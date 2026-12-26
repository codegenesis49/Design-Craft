// Two repairs to questions that were already in the bank.
//
// context: many questions were written for a paper, where a scenario is shown
// first. On their own, in Quick Marks, they named an organisation without
// saying what it is. Each gets one or two sentences in front of its prompt.
//
// families: questions that ask nearly the same thing. Quick Marks never asks
// two from one family in the same test while there is something else to ask.

const lines = (list: string, cut: string) => list.trim().split('\n').map((l) => { const i = l.indexOf(cut); return [l.slice(0, i).trim(), l.slice(i + cut.length).trim()] as const; });

export const context: Record<string, string> = Object.fromEntries(lines(`
gep1-13a: StudentWell is a company that asks students about their wellbeing.
sr-14a: ReadWell is an app that helps primary school pupils to read more.
hw-2e: A gym lets its members see class times and book classes online.
gep1-13b: StudentWell is a company that asks students about their wellbeing. Students answer on a kiosk with a touchscreen in school.
gep1-13c: StudentWell is a company that asks students about their wellbeing. Students can use a mobile app or a touchscreen kiosk.
gep1-13d: StudentWell is a company that asks students about their wellbeing. Students can use a smartphone app or a large touchscreen kiosk in school.
gep1-13e: StudentWell is a company that asks students about their wellbeing. Students can answer in its mobile app.
sr-14b: ReadWell helps pupils to read more. Pupils record their books on a kiosk in the school library.
sr-14c: ReadWell is an app that helps primary school pupils to read more. Pupils use it to record the books that they read.
sr-14d: ReadWell is an app that helps primary school pupils to read more. Pupils use it to record books and take quizzes.
sr-14e: ReadWell helps primary school pupils to read more. It sends reports about their reading to teachers.
nm-13a: Northgate Museum is opening a gallery about Roman Britain. It will have touchscreens that visitors use to explore.
nm-13b: Northgate Museum has an audio guide app. Visitors use it on their own phones to learn about the objects.
nm-19: Northgate Museum has a gallery about Roman Britain. Visitors include families and school groups. It has made an audio guide app that visitors use on their own phones.
gc-11a: Greenacre Garden Centre is adding a kiosk where customers can search for a plant.
gc-11b: Greenacre Garden Centre is adding an outdoor kiosk where customers can search for a plant. Many customers wear gardening gloves.
os-13a: Oakfield Community Sports Centre has a kiosk with a touchscreen at its entrance.
os-13b: Oakfield Community Sports Centre has a touchscreen kiosk at its entrance. Members aged 8 to 80 use it to book classes.
fm-14b: FreshMart is a supermarket. Many of its customers are over 65 and some have poor eyesight.
fm-19: FreshMart is a supermarket. Many of its customers are over 65 and some have poor eyesight.
hw-2d: A gym uses four digital platforms to run its business.
tl-b02: A community tool library lends equipment such as drills to residents.
gep1-10a: StudentWell is a company that helps secondary schools to look after their students.
gep1-10c: StudentWell is a company that asks students about their experiences at school.
gep1-11: StudentWell is a company that asks students about their wellbeing and attendance.
gep1-12a: Students must sign up before they use a school wellbeing app.
gep1-12c: StudentWell is an app that asks students aged 11 to 18 about their wellbeing.
gep1-16: StudentWell is a company that helps secondary schools to look after their students. It works with many schools.
og-3.2.2-both: StudentWell is an app that asks students about their wellbeing. It sends each student a link by email.
sr-11a: ReadWell is a company that helps primary school pupils to read more.
sr-11c: ReadWell is an app that helps primary school pupils to read more.
sr-12: ReadWell is an app that helps primary school pupils to read more. Pupils use it to record their books.
sr-13a: A primary school is adding its pupils to a reading app.
sr-13b: A teacher adds pupils to a reading app by filling in an online form.
sr-13c: ReadWell is an app that helps pupils to read more. Pupils type how many minutes they read each day.
sr-17: ReadWell is a company that helps primary school pupils to read more. It stores pupils’ names and reading records for many schools.
bl-11b: BusLine is a bus company. Its app shows passengers where each bus is.
bl-11d: BusLine is a bus company. A tracker on each bus sends its location, and an app shows passengers when the bus will arrive.
hw-3a: A cinema lets customers book tickets online. A customer can book from 1 to 8 tickets.
hw-3c: A cinema checks the data that customers type into its online booking form.
hw-3d: A cinema’s online booking form asks each customer whether they are a member.
rev-6: Greenfield Academy is making an online form for a school trip. Students aged 11 to 16 can go on the trip.
tl-b01: A community tool library lends equipment to residents. Residents reserve a tool online, but some never collect it.
tl-b03: A community tool library has made a website where residents reserve equipment.
tl-b04: A community tool library lends equipment to residents. Residents reserve a tool online.
tl-b05: A community tool library lends equipment to residents. An online form asks how many days they want to borrow it for.
og-3.2.3-explain: A gym has an app that members use to join and to book classes.
og-3.5.1-discuss: A community tool library lends equipment to residents. It has made an app for reserving tools.
fm-15a: FreshMart is a supermarket. It stores data about its products, sales and customers.
fm-15b: FreshMart is a supermarket with many stores. Customers use a loyalty card, and FreshMart stores what they buy.
fm-15c: FreshMart is a supermarket. It wants a second copy of its sales data in case something goes wrong.
fm-16a: FreshMart is a supermarket. Its database holds details of every product that it sells.
fm-16b: FreshMart is a supermarket. Staff type how many of each product are in stock.
cn-20a: Elm Tree Surgery is a doctors’ surgery. Patients book appointments on a website called ClinicNow.
cn-20b: Elm Tree Surgery is a doctors’ surgery. The receptionist adds new patients to its booking system.
pp-16a: ParcelPoint has parcel lockers at train stations. Customers type a code to open a locker.
pp-16b: ParcelPoint has parcel lockers at train stations. Customers type a six-digit code to open a locker.
os-17b: Oakfield is a sports centre. Some of its members are cancelling, and the manager wants to know why.
se-12d: Hillside Academy is a school. Families book tickets for its concerts and plays online.
gc-12a: Greenacre Garden Centre sells plants, tools and garden furniture.
gc-12b: Greenacre Garden Centre keeps a database of the plants that it sells.
gc-12c: Greenacre Garden Centre keeps a database of its plants. Staff type how many of each plant are in stock.
nm-14a: Northgate Museum has a gallery about Roman Britain. Teachers can bring their classes.
nm-14b: Northgate Museum lets schools book group visits with an online form. The form asks how many people are coming.
gep1-4: A school is replacing its old laptops. The hard drives hold students’ personal data.
hw-11: A school is replacing its old laptops. The hard drives hold students’ personal data.
gep1-15a: StudentWell is a company that asks students about their wellbeing. Some of the answers are very personal.
gep1-15b: StudentWell is a company that must protect private information about students.
tl-b06: A community tool library lends equipment to residents. Volunteers use tablets that show each borrower’s name and address.
og-impacts: Brightsmile is a small dental practice. It stores patients’ records on its network. A worm was found on one of its computers.
og-4.2-explain: Brightsmile is a small dental practice. It stores its patients’ names, addresses and medical records on its network.
hw-15: Brightsmile is a small dental practice. It stores patients’ records on its network. Last month its staff received phishing emails and a worm was found on one computer.
ta4hw-8a: Harbour View is a leisure centre. Reception staff use computers that hold members’ names, addresses and payment details.
ta4hw-8b: A caller rings the reception of a leisure centre. They say that they are from IT support and need the password to fix a fault. The story is not true.
ta4hw-9a: Harbour View is a leisure centre. Members book classes on its website.
ta4hw-9c: Harbour View is a leisure centre. Attackers sent millions of requests to its booking website, and members could not use it.
ta4hw-10a: Harbour View is a leisure centre. Its staff use computers that are joined to one network.
ta4hw-11a: Harbour View is a leisure centre. It stores its members’ names, addresses and payment details.
ta4hw-11b: Harbour View is a leisure centre. It stores its members’ names, addresses and payment details.
ta4hw-12: Harbour View is a leisure centre. Reception staff answer the phone, read emails and use computers that hold members’ payment details.
fm-20a: FreshMart is a supermarket. Customers log in to its app to pay and to collect offers.
fm-20b: FreshMart is a supermarket. Customers log in to its app with a username and password. The app stores their address and payment details.
fm-18a: FreshMart is a supermarket. It employs many staff and stores its customers’ details.
fm-18b: FreshMart is a supermarket. Customers who join its loyalty scheme give their name, address and email address.
pp-18a: ParcelPoint has parcel lockers at busy train stations. A customer types a code on a screen to open a locker.
pp-18b: ParcelPoint has parcel lockers at busy train stations. A customer types a code to open a locker, and other people could be watching.
os-14a: Oakfield is a sports centre. It stores its members’ details on computers at reception.
os-14b: Oakfield is a sports centre. Reception staff use its membership database all day to check who can enter and to book classes.
os-15a: Oakfield is a sports centre. Several members of staff share the computers at reception, and the computers hold members’ details.
os-15b: Oakfield is a sports centre. It is throwing away old office computers that hold members’ details.
os-16b: Oakfield is a sports centre. Its reception staff sit at a desk and use a computer for the whole day.
ax-10a: Axis is a factory. Its robots, sensors and computers are all joined to one network. A worm on one laptop stopped the factory for a day.
ax-10b: Axis is a factory. Its robots and computers are joined to one network. Visitors walk through the factory, and engineers bring USB sticks from home.
ax-10d: Axis is a factory. Its robots, sensors and computers are all joined to one network.
cn-19a: Two organisations hold information. Elm Tree Surgery is an NHS surgery, which is a public organisation. ParcelPoint is a private company that runs parcel lockers.
cn-19b: Elm Tree Surgery is an NHS doctors’ surgery. ParcelPoint is a private company that runs parcel lockers. A newspaper asks the surgery how much it spent on its website. A customer asks ParcelPoint how much money it made last year.
cn-22: Elm Tree Surgery is a doctors’ surgery. It stores its patients’ names, dates of birth, phone numbers and appointment notes.
se-12a: Hillside Academy is a state school. Families book tickets for its concerts, plays and summer fair on the school’s website.
og-4.4-cdpa: The organisers of a music festival are making a website to advertise it.
gc-13a: Greenacre is a garden centre. Its staff use email and a stock database at work.
gc-13b: Greenacre is a garden centre. Customers who join its loyalty scheme give their name, address and email address.
gc-14: Greenacre is a garden centre. Customers who join its loyalty scheme give their name, address and email address.
nm-15a: Northgate Museum keeps details of school visits in a bookings database.
nm-15b: Northgate Museum keeps details of school visits in a bookings database. An attacker tricked a receptionist into giving them the password.
nm-15c: Northgate Museum has computers in its office. They hold a database of school visits. Many visitors walk past the office each day.
nm-16: Northgate Museum is making a video to advertise its new gallery.
sr-16a: ReadWell is a company that helps primary school pupils to read more. It stores their names and reading records.
sr-16b: ReadWell is a company that must protect private information about pupils.
gep1-14a: StudentWell is a company that works with students, parents and schools.
gep1-14b: StudentWell is a company that helps schools to look after their students. It writes a detailed report for each school.
og-5.1-explain: A gym has bought a new rowing machine. Members can be hurt if they use it in the wrong way.
rev-14c: A school is planning a trip. It needs to work out what the trip will cost and how much each pupil must pay.
rev-5b: A school needs somewhere to store its pupils’ coursework files.
og-5.4.1-explain: A music festival has made posters. Its volunteers live in different towns and will print the posters themselves.
og-5.5-discuss: A music festival is held in a large field. There is no Wi-Fi in the field, but there is a good mobile signal.
hw-12b: A music festival is held in a large field. There is no Wi-Fi in the field, but there is a good mobile signal.
hw-12c: A music festival has an office with computers that stay on desks. Staff send large files to printers and bands.
pp-17b: ParcelPoint has parcel lockers at train stations. A customer needs a code to open a locker. SMS means a text message.
fm-21a: FreshMart is a supermarket. Customers can join its loyalty scheme.
fm-21b: FreshMart is a supermarket. Customers can use an app on their phone to scan products as they put them in the trolley.
bl-11c: BusLine is a bus company. A tracker on each bus sends its location to the office, and an app shows passengers where the bus is.
os-20: Oakfield is a sports centre that runs classes and events.
se-12b: Hillside Academy is a school. Families book tickets for its concerts and plays online.
sr-15a: ReadWell is a company that works with pupils, parents and teachers to help children read more.
sr-15b: ReadWell is an app that records how much primary school pupils read. It sends parents an update each month.
gc-15a: Greenacre is a garden centre. It wants to give customers advice on its website.
gc-15b: Greenacre is a garden centre. It has the email addresses of customers who joined its loyalty scheme.
nm-17a: Northgate Museum has filmed several short clips to advertise its new gallery.
nm-17b: Northgate Museum has made a video to advertise its new gallery about Roman Britain.
nm-17c: Northgate Museum has made a video to advertise its new gallery. A person speaks in the video.
`, ': '));

type Family = { id: string; spec: string; title: string; questions: string[] };
export const families: Family[] = lines(`
2.1 hci-areas Match an HCI to its application area = og-2.1-link og-2.1-tick r050-hci-uses qm-hci-areas
2.1 hci-embedded Embedded systems = qm-hci-embedded r050-hci-embedded og-2.1-embedded
2.1 hci-purpose What an HCI is for = r050-hci-purpose qm-hci-purpose
2.1 hci-feedback Why feedback helps the user = r050-hci-feedback r050-hci-pause ta2-exam-parking
2.1 hci-cash-machine A clear HCI on a cash machine = og-2.1-explain qm-hci-importance
2.1 hci-checkout Self-checkouts = qm-hci-advdis ta2-exam-checkout r050-hci-bakery
2.2 hci-small-display Designing for a small display = tl-a08 hw-2b gep1-13d tl-b02 r050-hci-screen sr-14d qm-hci-fitness-display
2.2 hci-outdoor-display Displays used outdoors = os-13b gc-11a r050-hci-display ta2-exam-kiosk
2.2 hci-memory Effect of too little memory = r050-hci-ram r050-hci-thumb qm-hci-memory ta2-exam-memory
2.2 hci-processing Effect of processing power = r050-hci-processor r050-hci-weather qm-hci-processing
2.3 hci-os-names Name an operating system = gep1-13e r050-hci-os r050-hci-desktop r050-hci-apple sr-14e nm-06 ta2-os-or-platform
2.3 hci-os-style Follow the style of the operating system = og-2.3-os r050-hci-windows qm-hci-os-impact
2.3 hci-platform-match Match a digital platform to its use = hw-2d og-2.3-platforms r050-hci-platform qm-hci-platforms
2.3 hci-app-website App or website = hw-2e r050-hci-site r050-hci-app ta2-exam-app-web
2.4 hci-method-match Match each interaction method = hw-2a r050-hci-inputs qm-hci-methods
2.4 hci-method-names Name interaction methods for a device = gep1-13a os-13a sr-14a
2.4 hci-gesture-find Recognise gesture = tl-a05 r050-hci-gesture r050-hci-hands qm-hci-gesture ta2-gesture-touch
2.4 hci-gesture-advdis Gesture: advantages and disadvantages = og-2.4-adv r050-hci-wave
2.4 hci-voice-advdis Voice: advantages and disadvantages = r050-hci-voice gc-11b qm-hci-voice ta2-exam-warehouse
2.4 hci-voice-find Recognise voice = og-2.4-tick fm-14a
2.4 hci-touch-advdis Touch: advantages and disadvantages = fm-14b r050-hci-touch
3.1 data-or-information Data or information = og-info1 og-3.1-sort og-3.1-tick ta3-spot-information ta3-data-info-sort
3.1 data-information-difference Difference between data and information = og-3.1-diff bl-11d og-3.1-tick2
3.1 data-add-context Turn data into information = og-3.1-example qr-data-to-information ta3-exam-greenhouse
3.2.1 data-types-table Choose a data type for each field = gep1-11 hw-3a rev-6 r3-lm-datatypes fm-16a cn-20a sr-12 gc-12a qr-data-type-link qr-data-type-table qr-data-type-shop ta3-types-match ta3-types-justify ta3-exam-types
3.2.1 data-type-boolean Boolean = tl-a10 hw-3d
3.2.1 data-type-codes Codes and phone numbers = tl-a09 nm-02 qr-alphanumeric ta3-phone-type tl-b04
3.2.2 validation-or-verification Validation or verification = og-valver og-3.2.2-sort r3-lm-checks ms-4 ta3-val-ver-sort
3.2.2 validation-and-verification Why both checks are used = og-3.2.2-diff og-3.2.2-both ta3-exam-both
3.2.2 valid-but-wrong Data that is valid but wrong = og-3.2.2-tick cn-20b ta3-valid-wrong
3.2.3 validation-tool-match Match a rule to a validation tool = hw-3c og-3.2.3-link gc-12b nm-14a qr-validation-link qr-validation-table ta3-tools-match ta3-exam-tools-table
3.2.3 validation-range Range check = tl-a11 tl-b05 fm-16b se-12d
3.2.3 validation-limited-choice Limited choice = qr-limited-choice ta3-radio-tick
3.2.4 verification-names Name the verification tools = hw-3e og-3.2.4-two qr-verification-tools
3.2.4 verification-double Double entry = gep1-12a gep1-12b og-3.2.4-tick ta3-exam-double
3.2.4 verification-manual Manual checking = og-3.2.4-describe sr-13a ta3-verify-which
3.3 collect-primary-secondary Primary or secondary = tl-a12 gep1-10a r3-cls-collect sr-11a nm-04 qr-primary-secondary ta3-collect-sort
3.3 collect-name-primary Name a primary method = gep1-10b os-17a sr-11b qr-primary-methods
3.3 collect-questionnaire Online questionnaires = gep1-10c gep1-16 ta3-exam-park
3.3 collect-interview Interviews = tl-b01 sr-11c ta3-collect-choose
3.4 storage-sort Logical, internal and external storage = rev-5c r3-cls-storage-all r3-cls-storage-two fm-15a ms-5 ta3-storage-sort
3.4 storage-logical Recognise logical storage = og-store1 rev-5a nm-11
3.4 storage-physical Name a physical device = gep1-7 rev-5b fm-15c qr-external-storage
3.4 storage-cloud-advantage Why use the cloud = rev-5d fm-15b
3.4 storage-cloud-discuss Should an organisation move to the cloud = os-19 sr-17 ta3-exam-dentist
3.4 storage-choose Choose a storage device = qr-storage-table ta3-storage-choose sr-7
3.5.1 testing-why Why products are tested = og-3.5.1-why og-3.5.1-tick og-3.5.1-sort qm-test-purpose
3.5.1 testing-effects Effects of not testing = og-3.5.1-state qm-test-effects ta3-exam-cinema-test
3.5.2 test-data-table Valid, extreme and invalid values = gep1-12c hw-3b rev-7 pp-16a sr-13c gc-12c nm-14b ms-6 qr-test-data-link qm-test-table qm-test-data-age ta3-exam-testdata
3.5.3 testing-names Name the types of testing = hw-3f qr-testing-types
3.5.3 testing-sort Technical or user testing = og-3.5.3-sort qm-test-kinds qm-test-kind-advdis
3.5.3 testing-user What user testing is = tl-a07 og-3.5.3-tick2 nm-09 qr-user-testing qm-test-user-who qm-test-next
3.5.3 testing-both Why both types are needed = bl-11b ta3-exam-both-tests
4.1 threat-groups Sort threats into groups = r3-cls-threats os-14a qr-threat-sort rev-11 ta4-threat-groups
4.1 hacker-types Types of hacker = gep1-2 hw-7a ta4hw-1 ta4hw-11a ms-1 sr-2 r3-lm-hats qr-hackers ta4-hats
4.1 malware-match Match malware to what it does = hw-4 r3-lm-malware qr-malware-link ta4-malware-match
4.1 malware-name Name a type of malware = gep1-9 ta4hw-3 ta4hw-4 sr-9 nm-01 ms-2 qr-malware
4.1 virus-worm Virus and worm = hw-5a hw-5b ta4hw-6 ta4hw-10b ax-10a ta4-exam-worm
4.1 social-names Types of social engineering = hw-6a ta4hw-2 qr-social-engineering ta4-social-match
4.1 phishing Phishing = tl-a13 gep1-6 fm-20a gc-13a
4.1 pretexting Pretexting = hw-6b ta4hw-8a nm-15a ta4-exam-pretexting
4.1 dos-attack Denial of service = ta4hw-5 ta4hw-9a ta4-dos
4.1 shoulder-surfing Shoulder surfing = pp-18a qr-shoulder-surfing
4.2 impact-match Match an incident to its impact = og-4.2-link qr-impact-link ta4-impact-match
4.2 transit-or-rest In transit or at rest = sr-3 gep1-3 hw-10 ta4-transit-rest
4.2 impact-stolen Impacts of stolen data = og-4.2-tick og-4.2-explain ta4-exam-college
4.2 impact-changed Impacts of changed or deleted data = og-impacts nm-15b og-4.2-describe
4.3 measure-match Choose a measure for each risk = gep1-15a rev-9 r3-lm-measures os-15a ax-10b sr-16a qr-prevention-table ta4-measure-match
4.3 measure-groups Physical or logical = gep1-15b r3-cls-prevent sr-16b nm-10 qr-physical-logical ta4-physical-logical
4.3 destroy-data Secure destruction of data = gep1-4 hw-11 os-15b ms-7 ax-10c sr-4 qr-destruction ta4-destroy
4.3 measure-lost-tablet Protect a lost device = tl-b06 ta4-exam-tablet
4.3 measure-logical Logical measures = hw-8 fm-20b gc-13b qr-logical
4.4 which-act Which Act applies = hw-9 rev-10a r3-law-purpose r3-law-table r3-law-incidents r3-law-sar-foi fm-18a cn-19a os-16a ms-8 se-12a qr-law-link ta4-law-match
4.4 type-computer-misuse Type the name: Computer Misuse Act = qr-misuse ta4-type-misuse
4.4 type-copyright Type the name: Copyright, Designs and Patents Act = ta4-type-copyright
4.4 type-data-protection Type the name: Data Protection Act = ta4-type-data
4.4 type-freedom Type the name: Freedom of Information Act = ta4-type-freedom
4.4 type-safety Type the name: Health and Safety at Work Act = ta4-type-safety
4.4 type-several Type the names of several Acts = qr-laws ta4-type-three
4.4 right-to-information The right to ask for information = gep1-5 og-4.4-tick nm-07 cn-19b ta4-exam-hotel
4.4 data-protection-duties Duties under the Data Protection Act = rev-10b r3-law-dpa-duties fm-18b cn-22 gc-14 ta4-dpa-duties
4.4 copyright Using somebody else’s work = og-4.4-cdpa sr-5 nm-16 ta4-exam-photo
4.4 safe-working Safe work at a computer = og-4.4-hsw r3-law-hswa os-16b
5.1 communication-names Name types of digital communication = hw-13a og-5.1-tick og-5.1-two qr-communications
5.1 communication-match Match a task to a type = og-5.1-link ta5-types-match
5.1 communication-video Why a video is suitable = og-5.1-explain gc-15a ta5-choose-type
5.1 communication-infographic Infographics = og-5.1-compare sr-15b qr-infographic ta5-infographic ta5-exam-recycling
5.2 software-match Match a task to the software = rev-14a hw-13b og-5.2-link qr-software-link ta5-software-match og-5.2-tick
5.2 software-dtp Why DTP software is suitable = og-5.2-dtp rev-14b ta5-poster-software ta5-exam-dtp
5.3 device-match Match a task to a device = og-5.3-link ta5-devices-table
5.3 device-names Name devices for viewing = og-5.3-two qr-devices
5.3 device-smartphone When a smartphone is suitable = og-devices og-5.3-tick
5.3 device-compare Compare two devices = og-5.3-explain ta5-exam-reporter
5.4.1 channel-match Match a task to a channel = hw-13c gep1-14a og-5.4.1-link sr-15a ta5-channels-match
5.4.1 channel-names Name a distribution channel = gep1-14c fm-21a nm-17b qr-channels
5.4.1 channel-cloud Sharing files with the cloud = og-5.4.1-explain ta5-large-file
5.4.2 connection-match Match a task to a connection = hw-12a hw-12b r3-lm-connect pp-17a qr-connection-table ta5-connect-match
5.4.2 connection-names Name a type of connectivity = nm-03 qr-connectivity bl-11c
5.4.2 connection-hotspot Mobile Wi-Fi hotspots = qr-hotspot ta5-exam-hotspot
5.5 audience-factors Audience demographics = og-5.5-tick og-5.5-three qr-demographics
5.5 audience-access Changes that help each user = og-5.5-explain og-5.5-link nm-17c ta5-access-match
5.5 audience-location Reaching people with slow internet = qr-location ta5-location ta5-exam-gp
5.5 audience-discuss Choosing channels for a mixed audience = og-5.5-discuss ta5-exam-council
`, ' = ').map(([head, ids]) => {
  const [spec, id, ...title] = head.split(' ');
  return { id: 'r050.' + id, spec, title: title.join(' '), questions: ids.split(' ') };
});

/** Questions edited since version 1: the wording is replaced only while it is exactly this. */
export const reworded: [id: string, from: string, to: string][] = [
  ['gep1-10b', 'StudentWell wants to find out how Year 11 students feel about their workload.', 'StudentWell is a company that helps secondary schools to look after their students. It wants to find out how Year 11 students feel about their workload.'],
  ['sr-11b', 'ReadWell wants to find out what parents think of the app.', 'ReadWell is an app that helps primary school pupils to read more. The company wants to find out what parents think of it.'],
  ['os-17a', 'Oakfield wants to find out why members cancel their membership.', 'Oakfield is a sports centre. It wants to find out why members cancel their membership.'],
  ['os-19', 'Oakfield is deciding whether', 'Oakfield is a sports centre. It is deciding whether'],
  ['os-16a', 'Draw a line to link each Act', 'Oakfield is a sports centre that is run by the local council. It employs reception staff and stores its members’ details.\n\nDraw a line to link each Act'],
  ['gep1-14c', 'Identify one other digital communication method StudentWell could use.', 'StudentWell is a company that helps schools to look after their students. It already uses email, instant messaging and video conferencing.\n\nIdentify one other way that StudentWell could share digital information.'],
  ['ax-10c', 'Axis is replacing 40', 'Axis is a factory. It is replacing 40'],
  ['og-5.5-three', 'three different audience factors listed in R050 section 5.5 that', 'three different facts about the audience that'],
  ['qr-demographics', 'three audience factors from R050 section 5.5 that', 'three facts about its audience that'],
  ['r050-hci-meaning', 'What does HCI stand for in R050?', 'A designer is planning the HCI for a ticket machine. What does HCI stand for?'],
];

/** Wrong wording, answers or marking. Each line changes nothing if its old text has already gone. */
export const corrections = `
-- The model answer talked about orders, which are not in the question.
update qbank.questions set model_answer = replace(model_answer, 'to confirm orders while keeping their gloves on', 'to use the screen while they keep their gloves on'),
  marking_points = replace(marking_points::text, 'Explain its effect on confirming orders safely', 'Explain its effect on staff who need to use the screen')::jsonb
 where id = 'r050-hci-gloves' and model_answer like '%confirm orders%';
-- Nobody uses a mouse at these touchscreen kiosks.
update qbank.questions set accepted = (select jsonb_agg(g) from jsonb_array_elements(accepted) g where not g ? 'mouse')
 where id in ('os-13a', 'sr-14a') and exists (select 1 from jsonb_array_elements(accepted) g where g ? 'mouse');
update qbank.questions set answer = jsonb_set(answer, '{why}', '"The kiosk has a touchscreen, so touch is one answer. It could also use voice, gesture or a keyboard."')
 where id in ('os-13a', 'sr-14a') and answer ->> 'why' in ('Any two interaction methods from the specification.', 'The five methods are gesture, keyboard, mouse, touch and voice.');
update qbank.questions set prompt = replace(prompt, 'a kiosk in the school library', 'a touchscreen kiosk in the school library') where id = 'sr-14a' and prompt not like '%touchscreen%';
-- The question is about race times, but the example was about a classroom.
update qbank.questions set model_answer = replace(replace(model_answer, 'for example 23.', 'for example 12.8.'), '“23 °C in the classroom”', '“Amira ran 100 m in 12.8 seconds”')
 where id = 'og-3.1-diff' and model_answer like '%23 °C%';
-- OCR lists scareware as social engineering, not malware.
update qbank.questions set accepted = (select jsonb_agg(g) from jsonb_array_elements(accepted) g where not g ? 'scareware'),
  answer = jsonb_set(jsonb_set(answer, '{why}', '"For example a worm. Phishing and scareware are social engineering, not malware."'), '{reject}', (answer -> 'reject') || '["scareware"]')
 where id = 'gep1-9' and exists (select 1 from jsonb_array_elements(accepted) g where g ? 'scareware');
-- Manipulation means changing data to mislead people.
update qbank.questions set prompt = 'A company tests a new medicine. Somebody changes the results in its database without permission, so that the medicine looks safer than it is.\n\nDescribe what data manipulation means in this situation.',
  model_answer = '[[Data is changed without permission|Point]] [[so that it misleads people, for example the medicine looks safer than it is|Developed]].',
  marking_points = replace(marking_points::text, 'So it is no longer accurate / is used to deceive', 'So that it misleads people / the medicine looks safer than it is')::jsonb
 where id = 'og-4.2-describe' and prompt = 'A school discovers that exam results in its database no longer match the originals. Describe what data manipulation means in this context.';
-- Access rights do not stop somebody who has the password.
update qbank.questions set answer = replace(answer::text, '["Two-factor authentication", "Access rights and permissions"]', '["Two-factor authentication"]')::jsonb
 where id = 'rev-9' and answer::text like '%["Two-factor authentication", "Access rights and permissions"]%';
-- It asked for two connections, but the specification has only one that fits.
update qbank.questions set kind = 'written', format = 'F11', command_word = 'explain', accepted = '[]',
  prompt = replace(prompt, 'Identify two types of connectivity a bus’s tracker could use to send its location while it travels between towns.', 'Identify the type of connectivity that the tracker should use while the bus travels between towns. Give one reason for your choice.'),
  content = '{"lines": 4, "element": "4G / 5G"}', answer = '{}',
  model_answer = '[[The tracker should use 4G or 5G|Point]] [[because it works in most places while the bus is moving, but Wi-Fi and Bluetooth only work over a short distance|Development]].',
  marking_points = '[{"id": "p1", "tag": "point", "text": "4G / 5G / mobile data"}, {"id": "d1", "tag": "development", "text": "Reason, e.g. it works over a long distance while the bus moves"}]'
 where id = 'bl-11c' and kind = 'short' and prompt like '%Identify two types of connectivity%';
-- Email is a distribution channel in the specification.
update qbank.questions set prompt = replace(replace(prompt, 'StudentWell uses different methods to communicate.', 'It shares information in different ways.'), 'digital communication method', 'distribution channel'),
  content = jsonb_set(content, '{columns}', '["Situation", "Distribution channel"]')
 where id = 'gep1-14a' and prompt like '%digital communication method%';
update qbank.questions set prompt = 'Changing the hardware of a device changes what the user notices.\n\nSort each effect by the hardware that causes it.'
 where id = 'qm-hci-hardware-sort' and prompt = 'Sort each hardware consideration by what it affects most.';
-- Old names and common spellings of the Acts.
update qbank.questions set prompt = 'A company trains new staff to use its computers safely and legally.\n\nType the names of three laws about using IT systems.',
  accepted = LAWS where id = 'qr-laws' and version = 1;
update qbank.questions set prompt = 'A pupil finds a teacher’s password on a piece of paper and uses it to log in.\n\nWhich law has the pupil broken? Type the name of the Act.',
  accepted = jsonb_build_array(LAWS -> 0) where id = 'qr-misuse' and version = 1;
-- Filed under the wrong specification point.
update qbank.questions q set topic_id = x.topic, subtopic_id = x.sub, spec_ref = x.spec
  from (values ('rev-14a', '2.3', 'r050-ta5', 'ta5-software', '5.2'), ('rev-14c', '2.3', 'r050-ta5', 'ta5-software', '5.2'), ('tl-a06', '2.4', 'r050-ta5', 'ta5-audience', '5.5'),
    ('tl-b03', '3.5.2', 'r050-ta3', 'ta3-testing', '3.5.3'), ('hw-7b', '4.3', 'r050-ta4', 'ta4-threats', '4.1'), ('gep1-3', '4.3', 'r050-ta4', 'ta4-impacts', '4.2'), ('hw-10', '4.3', 'r050-ta4', 'ta4-impacts', '4.2'),
    ('pp-17b', '5.1', 'r050-ta5', 'ta5-channels', '5.4.1'), ('se-12b', '5.1', 'r050-ta5', 'ta5-channels', '5.4.1')) x(id, was, topic, sub, spec)
 where q.id = x.id and q.spec_ref = x.was;
`;
