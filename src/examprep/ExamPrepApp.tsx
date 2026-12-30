// ExamPrep: question-bank practice, mocks, technique and revision for OCR
// J836 R050. Everything here runs on the shared item bank in ./bank.
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import '@fontsource/lexend/400.css';
import '@fontsource/lexend/500.css';
import '@fontsource/lexend/600.css';
import '@fontsource/lexend/700.css';
import '@fontsource/nunito/400.css';
import '@fontsource/nunito/700.css';
import './examprep.css';
import { useExamState, type Store } from './store';
import { Shell } from './ui/Shell';
import { SpecHome, SpecList, SpecTopic } from './ui/Specs';
import { TopicDetail } from './ui/Topics';
import { Practice, PracticalList } from './ui/Practice';
import { Extended, TechniqueHome, TechniqueWord } from './ui/Technique';
import { MockList, MockResults, MockSit, MockStart } from './ui/Mocks';
import { Progress, Revision } from './ui/Progress';
import { FlashHome, FlashStudy } from './ui/Flashcards';
import { ComputerScience } from './ui/ComputerScience';
import { useEffect } from 'react';
import { getPaper, getTopic, openAccess } from './bank';
import { NEEDS_ACCOUNT, SignInPrompt, useMember } from './content/load';
import { useLearning } from '../learning/session';
import { useFlashcardCatalogue } from './catalogue';
import { useQuestionBank } from './content/remote';
import { useQuickStore, type QuickStore } from './quick/store';
import { QuickPlay, QuickResults, QuickReview, QuickSetup } from './quick/pages';
import { SecurePaper } from './ui/Secure';
import { useResultsSync } from './results/sync';

// Full-screen pages: the question player hides the top bar so learners focus.
const FOCUS = [
  /^\/examprep\/spec\/j277\/flashcards\/study\/?$/,
  /^\/examprep\/practice\/?$/,
  /^\/examprep\/quick\/[^/]+(\/review)?\/?$/,
  /^\/examprep\/mocks\/[^/]+\/sit\/?$/,
  /^\/examprep\/flashcards\/study\/?$/,
  /^\/examprep\/secure\/[^/]+\/?$/,
];

function NotFound() {
  return (
    <div className="ep-empty">
      <h1>Page not found</h1>
      <p>This ExamPrep page does not exist.</p>
      <a className="ep-btn primary" href="#/examprep">
        ExamPrep home
      </a>
    </div>
  );
}

function Pages({ store, quick }: { store: Store; quick: QuickStore }) {
  const chosen = store.state.qualification;
  return (
    <Routes>
      <Route path="/examprep" element={<SpecList store={store} />} />
      <Route
        path="/examprep/qualifications"
        element={<Navigate replace to="/examprep" />}
      />
      {/* Old Paper 1 deck links now open the single J277 deck. */}
      <Route path="/examprep/spec/j277/paper1/flashcards/*" element={<Navigate replace to="/examprep/spec/j277/flashcards" />} />
      <Route path="/examprep/spec/j277/flashcards" element={<FlashHome store={store} cs />} />
      <Route path="/examprep/spec/j277/flashcards/study" element={<FlashStudy store={store} cs />} />
      <Route path="/examprep/spec/j277" element={<ComputerScience store={store} quick={quick} />} />
      <Route path="/examprep/spec/:qid" element={<SpecHome store={store} />} />
      <Route
        path="/examprep/spec/:qid/:topicId"
        element={<SpecTopic store={store} />}
      />
      {!chosen && (
        <Route
          path="/examprep/*"
          element={<Navigate replace to="/examprep" />}
        />
      )}
      <Route
        path="/examprep/topics"
        element={<Navigate replace to={`/examprep/spec/${chosen}`} />}
      />
      <Route
        path="/examprep/topics/:topicId"
        element={<TopicDetail store={store} />}
      />
      <Route path="/examprep/quick" element={<QuickSetup store={store} quick={quick} />} />
      <Route path="/examprep/quick/:id" element={<QuickPlay store={store} quick={quick} />} />
      <Route path="/examprep/quick/:id/results" element={<QuickResults store={store} quick={quick} />} />
      <Route path="/examprep/quick/:id/review" element={<QuickReview store={store} quick={quick} />} />
      <Route path="/examprep/practice" element={<Practice store={store} />} />
      <Route
        path="/examprep/practical"
        element={<PracticalList store={store} />}
      />
      <Route path="/examprep/technique" element={<TechniqueHome />} />
      <Route path="/examprep/technique/extended" element={<Extended />} />
      <Route path="/examprep/technique/:word" element={<TechniqueWord />} />
      <Route path="/examprep/mocks" element={<MockList store={store} />} />
      <Route
        path="/examprep/mocks/:paper"
        element={<MockStart store={store} />}
      />
      <Route
        path="/examprep/mocks/:paper/sit"
        element={<MockSit store={store} />}
      />
      <Route
        path="/examprep/mocks/:paper/results"
        element={<MockResults store={store} />}
      />
      <Route path="/examprep/secure/:paper" element={<SecurePaper store={store} />} />
      <Route
        path="/examprep/flashcards"
        element={<FlashHome store={store} />}
      />
      <Route
        path="/examprep/flashcards/study"
        element={<FlashStudy store={store} />}
      />
      <Route path="/examprep/progress" element={<Progress store={store} quick={quick} />} />
      <Route path="/examprep/revision" element={<Revision store={store} />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

export default function ExamPrepApp() {
  const store = useExamState();
  const quick = useQuickStore();
  useResultsSync(store.state);
  const { client } = useLearning();
  const { pathname, search } = useLocation();
  const csDeck = /^\/examprep\/spec\/j277\/(?:paper1\/)?flashcards/.test(pathname);
  const csPage = pathname.startsWith('/examprep/spec/j277');
  // Practice and Quick Marks serve every course: the link or the test says which.
  const asked = new URLSearchParams(search);
  const test = /^\/examprep\/quick\/([^/]+)/.exec(pathname)?.[1];
  const practising = /^\/examprep\/(practice|quick)/.test(pathname);
  const cs = csPage || practising &&
    ((test ? quick.get(test)?.course : asked.get('course') ?? getTopic(asked.get('topic') ?? '')?.qualification) === 'j277');
  const needsDeck = csDeck || !csPage && !['/examprep','/examprep/'].includes(pathname);
  const bank = useQuestionBank(client);
  const member = useMember();
  const locked = !member && !openAccess;
  const askFirst = locked && NEEDS_ACCOUNT.test(pathname);
  const catalogue = useFlashcardCatalogue(needsDeck && !locked ? client : null, cs ? 'j277' : 'j836-r050');
  const { update } = store;
  useEffect(() => {
    if (pathname === '/examprep' || pathname === '/examprep/') return;
    // A course page belongs to its own course; other pages keep the choice.
    const course = /^\/examprep\/spec\/([^/]+)/.exec(pathname)?.[1];
    if (course && course !== 'j277' && course !== 'j836-r050') return;
    if (bank === 'loading') return;
    const paper = /^\/examprep\/(?:mocks|secure)\/([^/]+)/.exec(pathname)?.[1];
    const qualification = cs ? 'j277' : (paper && getPaper(paper)?.qualification) || 'j836-r050';
    if (store.state.qualification !== qualification) update(s => ({ ...s, qualification }));
  }, [bank, cs, pathname, store.state.qualification, update]);
  const focus = !askFirst && FOCUS.some((r) => r.test(pathname));
  return (
    <Shell store={store} focus={focus}>
      {bank === 'loading' || (needsDeck && !locked && catalogue === 'loading') ? (
        <div className="ep-empty" role="status">Loading revision content…</div>
      ) : (
        <>
          {askFirst ? <SignInPrompt />
            : (csDeck || pathname.startsWith('/examprep/flashcards')) && catalogue === 'offline'
              ? <p className="ep-empty" role="alert">The flashcards could not be loaded. Check your connection, then open this page again.</p>
              : <Pages store={store} quick={quick} />}
        </>
      )}
    </Shell>
  );
}

