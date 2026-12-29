import { useState } from 'react';
import { Link } from 'react-router-dom';
import { setUsageOptOut, usageEnabled, usageOptedOut } from '../shared/usage';

const CONTACT_EMAIL = 'support@itcraftlab.uk';
const LAST_UPDATED = '26 December 2026';

const sections = [
  ['who', 'Who we are'],
  ['collect', 'Information we collect'],
  ['device', 'Information kept on your device'],
  ['use', 'How we use information'],
  ['basis', 'Our lawful basis'],
  ['share', 'Service providers'],
  ['retention', 'How long we keep information'],
  ['pupils', 'Pupils and schools'],
  ['security', 'Security'],
  ['rights', 'Your rights'],
  ['changes', 'Changes to this notice'],
] as const;

// Appears only on a site built with usage counts switched on.
function UsageCounts() {
  const [off, setOff] = useState(usageOptedOut);
  return (
    <>
      <p>
        We count visits so that we can improve the site: how many pages are
        viewed, which tools are opened, and whether a browser is visiting for
        the first time that day, week or month. The counts are totals. They do
        not include your name, your account, your answers or any identifier,
        and we cannot trace a count back to you. To do this we keep the date
        of your last visit in your browser.
      </p>
      <p>
        <label>
          <input
            type="checkbox"
            checked={!off}
            onChange={(e) => {
              setUsageOptOut(!e.target.checked);
              setOff(usageOptedOut());
            }}
          />{' '}
          Include my visits in these counts
        </label>
      </p>
      <p>
        We do not use advertising or tracking cookies, and we do not sell
        personal information.
      </p>
    </>
  );
}

export default function PrivacyNotice() {
  return (
    <article className="privacy">
      <header>
        <h1>Privacy notice</h1>
        <p className="privacy-meta">Last updated {LAST_UPDATED}</p>
        <p className="privacy-lead">
          This notice explains what personal information ITCraft Lab collects
          when you use itcraftlab.uk, why we collect it, how long we keep it
          and the rights you have under UK data protection law (the UK GDPR
          and the Data Protection Act 2018).
        </p>
      </header>

      <nav className="privacy-contents" aria-label="On this page">
        <h2>On this page</h2>
        <ol>
          {sections.map(([id, title]) => (
            <li key={id}>
              <a href={'#' + id}>{title}</a>
            </li>
          ))}
        </ol>
      </nav>

      <section id="who">
        <h2>1. Who we are</h2>
        <p>
          ITCraft Lab is an online learning platform for computing and IT. It
          is the data controller for the information described in this
          notice, which means it decides how and why that information is
          used.
        </p>
        <dl className="privacy-details">
          <dt>Contact</dt>
          <dd>
            <a href={'mailto:' + CONTACT_EMAIL}>{CONTACT_EMAIL}</a>
          </dd>
        </dl>
      </section>

      <section id="collect">
        <h2>2. Information we collect</h2>
        <p>
          You can use most of ITCraft Lab as a guest without giving us any
          personal information. We only store information on our servers when
          you create an account or take part in a class activity.
        </p>
        <table className="privacy-table">
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col">What we store</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">You create an account</th>
              <td>
                Email address, first and last name (pupils) or display name
                (teachers), account type (learner or teacher) and your password, which is stored only in hashed
                form by our authentication provider.
              </td>
            </tr>
            <tr>
              <th scope="row">You join a class without an email address</th>
              <td>
                First and last name, a login ID we make for you, the class you
                asked to join, and your password in hashed form. We do not ask
                for an email address, date of birth or anything else. Your
                teacher sees your name, login ID and whether you are approved.
                We also keep a dated record of joining, approval and password
                resets, without names or passwords in it.
              </td>
            </tr>
            <tr>
              <th scope="row">You join a class or do homework</th>
              <td>
                The classes you belong to, and for homework and assignments:
                your name, answers, marks, teacher comments and when you
                started and handed in. Your teacher sees these with your first
                and last name.
              </td>
            </tr>
            <tr>
              <th scope="row">You ask for teacher access</th>
              <td>
                The school name and note you give us, and whether the request
                was approved.
              </td>
            </tr>
            <tr>
              <th scope="row">You use ExamPrep while signed in</th>
              <td>
                Flashcard progress and your Quick Marks tests: the questions,
                your answers, marks, times and any help you opened. We also keep
                the marks you get for each question and full paper. If you join
                a class, your teacher can see your marks, tests and papers with
                your first and last name. Classmates may see your first name,
                the first letter of your last name and your total marks on a
                class leaderboard. Your teacher can switch it off, and you can
                hide your name. For exams set by a teacher: your display name,
                answers, marks, start and submission times and any extra time
                allowed.
              </td>
            </tr>
            <tr>
              <th scope="row">You join a Digital Whiteboard session</th>
              <td>
                The display name you enter, your answers and drawings, and
                feedback from your teacher. Teachers’ session details (title,
                class, subject and topic) are also stored. If you join while
                signed in, the session is linked to your account so that you
                can see it on your dashboard.
              </td>
            </tr>
            <tr>
              <th scope="row">You join an ITCraft Live game</th>
              <td>The nickname you enter and your answers and scores.</td>
            </tr>
            <tr>
              <th scope="row">You visit the site</th>
              <td>
                Our hosting and database providers automatically process
                technical information such as your IP address, browser type
                and request times, to deliver the site and protect it from
                abuse.
              </td>
            </tr>
          </tbody>
        </table>
        {usageEnabled ? (
          <UsageCounts />
        ) : (
          <p>
            We do not use advertising, we do not use analytics or tracking
            cookies, and we do not sell personal information.
          </p>
        )}
      </section>

      <section id="device">
        <h2>3. Information kept on your device</h2>
        <p>
          Some work is saved only in your web browser’s local storage, on the
          device you are using. This includes DesignCraft projects, SQLCraft
          databases, the answers you give in topic practice and display
          preferences such as the colour theme. It is not sent to us, apart
          from the ExamPrep marks described above if you are signed in, and it
          is also how you stay signed in. This is strictly necessary storage, so we do not ask for
          consent to it.
        </p>
        <p>
          Because this information stays in the browser, anyone else who uses
          the same browser profile may be able to see it. On a shared or
          school computer, sign out when you finish and clear the browser’s
          site data if you do not want your work to remain on that device.
        </p>
      </section>

      <section id="use">
        <h2>4. How we use information</h2>
        <ul>
          <li>To create your account, sign you in and keep it secure.</li>
          <li>
            To run the learning activities you use, save your progress and
            show your answers and results to you and, for class activities,
            to your teacher.
          </li>
          <li>To check and approve requests for teacher access.</li>
          <li>
            To send emails needed for your account, such as confirming your
            address or resetting your password.
          </li>
          <li>To keep the service working and to prevent misuse.</li>
        </ul>
      </section>

      <section id="basis">
        <h2>5. Our lawful basis</h2>
        <p>
          We use account and learning information because it is necessary to
          provide the service you have asked to use. We use technical and
          security information on the basis of our legitimate interest in
          running a safe and reliable service.
        </p>
      </section>

      <section id="share">
        <h2>6. Service providers</h2>
        <p>
          We use trusted providers to run ITCraft Lab. They process
          information on our behalf and only under our instructions.
        </p>
        <ul>
          <li>
            <strong>Hosting and database providers</strong> run the website,
            account sign-in and the database that stores the information
            described above. Our database is hosted in the European Union
            (Ireland).
          </li>
          <li>
            <strong>Email delivery</strong> is used to send account emails,
            such as address confirmation and password resets.
          </li>
        </ul>
        <p>
          Where a provider processes information outside the UK, it does so
          under data protection terms that include safeguards recognised under
          UK law. We do not share personal information with anyone else unless
          the law requires us to. You can ask us for the names of the
          providers we use at{' '}
          <a href={'mailto:' + CONTACT_EMAIL}>{CONTACT_EMAIL}</a>.
        </p>
      </section>

      <section id="retention">
        <h2>7. How long we keep information</h2>
        <ul>
          <li>
            <strong>Accounts</strong> are kept until you ask us to delete
            them. Deleting an account also deletes the learning information
            linked to it.
          </li>
          <li>
            <strong>Digital Whiteboard sessions</strong>, including every
            pupil answer, are deleted automatically when the retention period
            chosen by the teacher ends. This is 30 days unless the teacher
            chooses otherwise, and 1 day for quick whiteboards.
          </li>
          <li>
            <strong>ITCraft Live games</strong>, including players’ nicknames
            and answers, are deleted automatically 30 days after the game is
            created, once it has finished.
          </li>
          <li>
            <strong>Homework and assignments</strong>, including answers and
            marks, are kept for one year after the homework link expires, or
            until the teacher deletes them.
          </li>
          <li>
            <strong>ExamPrep marks</strong> for each question and full paper
            are deleted automatically after two years.
          </li>
          <li>
            <strong>Teacher-set exams</strong> are kept while the teacher’s
            account is active, and teachers can ask us to delete them at any
            time.
          </li>
          <li>
            <strong>Information in your browser</strong> stays until you
            delete it or clear your browser’s site data.
          </li>
        </ul>
      </section>

      <section id="pupils">
        <h2>8. Pupils and schools</h2>
        <p>
          ITCraft Lab is designed for use in secondary school computing and IT
          lessons. Pupils can join whiteboards and games with a code and a
          display name, without creating an account. We recommend using a
          first name or nickname rather than a full name when joining this
          way. Homework and assigned work need a pupil account with a first and
          last name, so that the teacher knows whose work it is. Pupils can
          create one with a class code and a password. No email address is
          needed.
        </p>
        <p>
          If a teacher uses ITCraft Lab with a class, their school may also be
          responsible for how pupils’ information is used. Pupils and parents
          can contact the school or us with any questions.
        </p>
      </section>

      <section id="security">
        <h2>9. Security</h2>
        <p>
          All connections to ITCraft Lab are encrypted. Our database applies
          access rules so that each person can reach only their own
          information, and teachers can see only the activities they run.
          Join codes for class activities are short-lived and teachers can
          lock or end a session at any time.
        </p>
      </section>

      <section id="rights">
        <h2>10. Your rights</h2>
        <p>Under UK data protection law you have the right to:</p>
        <ul>
          <li>ask for a copy of the personal information we hold about you;</li>
          <li>ask us to correct information that is wrong or incomplete;</li>
          <li>ask us to delete your information;</li>
          <li>ask us to restrict or stop using your information;</li>
          <li>
            ask for information you gave us in a format you can reuse
            elsewhere.
          </li>
        </ul>
        <p>
          To make a request, email{' '}
          <a href={'mailto:' + CONTACT_EMAIL}>{CONTACT_EMAIL}</a>. We will
          respond within one month. If you are unhappy with how we have
          handled your information, you can complain to the Information
          Commissioner’s Office at{' '}
          <a href="https://ico.org.uk/make-a-complaint/" rel="noreferrer">
            ico.org.uk
          </a>
          .
        </p>
      </section>

      <section id="changes">
        <h2>11. Changes to this notice</h2>
        <p>
          We will update this notice when the information we collect or the
          way we use it changes, and show the date of the latest version at
          the top of this page. See also <Link to="/about">About ITCraft Lab</Link>.
        </p>
      </section>
    </article>
  );
}
