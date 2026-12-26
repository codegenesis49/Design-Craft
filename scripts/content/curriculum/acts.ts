// What a pupil may type for each Act: the full name, a short form that is still
// clear, the initials, and spellings that are too far away for the marker's own
// check. The marker already ignores capitals, commas and "the", and forgives
// one or two wrong letters.
const act = (name: string, year: number, ...more: string[]) => [name, `${name} ${year}`, name.replace(/ Act$/, ''), ...more];

export const acts = {
  misuse: act('Computer Misuse Act', 1990, 'CMA', 'Misuse of Computers Act'),
  copyright: act('Copyright, Designs and Patents Act', 1988, 'CDPA', 'Copyright Act', 'Copyrights', 'Copywrite Act', 'Copyrite Act', 'Copy right Act',
    'Copywrite, Designs and Patents Act', 'Copyrite, Designs and Patents Act', 'Copy right, Designs and Patents Act', 'Copyright, Patents and Designs Act', 'Copyright and Patents Act', 'Copyright and Designs Act'),
  data: act('Data Protection Act', 2018, 'DPA', 'GDPR', 'UK GDPR', 'General Data Protection Regulation'),
  freedom: act('Freedom of Information Act', 2000, 'FOI', 'FOIA', 'FOI Act', 'Freedom of Info Act'),
  safety: act('Health and Safety at Work Act', 1974, 'HSWA', 'HASAWA', 'Health and Safety Act', 'Health and Safety', 'Health and Safety at Work etc Act', 'Health and Safety at Work etc Act 1974', 'Health and Safety in the Workplace Act'),
};
