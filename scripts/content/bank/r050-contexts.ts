import type { Context } from '../../../src/examprep/types';

export const contexts: Record<string, Context> = {
  'community-centre': {
    id: 'community-centre',
    title: 'Community centre tool loans',
    paragraphs: [
      'A local community centre lends tools such as drills, hammers and saws to residents.',
      'Volunteers issue tools, receive returned equipment and maintain stock records.',
      'The tools are stored on shelves in a large storeroom. Volunteers use tablets connected to the centre’s network through Wi-Fi to check tool availability and update stock records while moving around the storeroom.',
    ],
    facts: [
      [
        'People',
        'Residents who borrow tools; volunteers who run the storeroom',
      ],
      ['Technology', 'Tablets connected to the centre’s network by Wi-Fi'],
      ['Purpose', 'Keep stock records accurate while volunteers move around'],
    ],
  },
  'tool-library': {
    id: 'tool-library',
    title: 'The community tool library',
    paragraphs: [
      'A community tool library lends equipment to residents.',
      'Residents reserve tools online and collect them from volunteers or from secure smart lockers.',
    ],
    facts: [
      ['People', 'Residents, volunteers'],
      [
        'Technology',
        'Online booking on phones, volunteer tablets, smart lockers',
      ],
      ['Purpose', 'Lend tools fairly and keep them safe'],
    ],
  },
  riverside: {
    id: 'riverside',
    title: 'Riverside Leisure Centre',
    paragraphs: [
      'Riverside Leisure Centre is developing a mobile app that members will use to book fitness classes.',
      'It will also print a poster to advertise its new spin classes. The design team has produced four planning documents, shown as Figures A to D.',
    ],
  },
  studentwell: {
    id: 'studentwell',
    title: 'StudentWell',
    paragraphs: [
      'StudentWell is a company that works with secondary schools to help monitor and improve student welfare.',
      'It collects information about students’ wellbeing, attendance and experiences at school. Students complete surveys using a mobile app, a website or a touchscreen kiosk in school.',
      'StudentWell analyses the data and sends reports to schools. It communicates with students, parents and school staff using different digital communication methods.',
    ],
    facts: [
      ['People', 'Students, parents, school staff, StudentWell analysts'],
      ['Technology', 'Mobile app, website, touchscreen kiosk'],
      ['Purpose', 'Monitor and improve student welfare'],
    ],
  },
  cinema: {
    id: 'cinema',
    title: 'Cinema bookings',
    paragraphs: [
      'A cinema uses an online system to book tickets. A customer can book between 1 and 8 tickets.',
    ],
  },
  gym: {
    id: 'gym',
    title: 'The gym',
    paragraphs: [
      'A gym has a mobile app and a website. Staff also use a database and a spreadsheet to run the business.',
    ],
  },
  festival: {
    id: 'festival',
    title: 'Music festival',
    paragraphs: [
      'A music festival is held in a large field. There is no Wi-Fi in the field, but there is a good mobile signal.',
    ],
  },
  'smart-fridge': {
    id: 'smart-fridge',
    title: 'The smart fridge',
    paragraphs: [
      'A family uses a smart fridge that can reorder food automatically. A parent checks the shopping list on an app.',
    ],
  },
  brightsmile: {
    id: 'brightsmile',
    title: 'Brightsmile dental practice',
    paragraphs: [
      'Brightsmile is a small dental practice. It stores patient records on a network in the practice.',
      'Last month, staff received phishing emails and a worm was found on one of the computers.',
    ],
    facts: [
      ['People', 'Dentists, receptionists, patients'],
      ['Technology', 'Networked computers storing patient records'],
      ['Purpose', 'Book appointments and keep medical records safe'],
    ],
  },
  'school-laptops': {
    id: 'school-laptops',
    title: 'School laptops',
    paragraphs: [
      'A school is replacing its old laptops. The hard drives store students’ personal data.',
    ],
  },
};
