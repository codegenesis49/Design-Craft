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

// Full-screen pages: the question player hides the top bar so learners focus.
const FOCUS = [
  /^\/examprep\/practice\/?$/,
  /^\/examprep\/mocks\/[^/]+\/sit\/?$/,
  /^\/examprep\/flashcards\/study\/?$/,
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

function Pages({ store }: { store: Store }) {
  const chosen = store.state.qualification;
  return (
    <Routes>
      <Route path="/examprep" element={<SpecList store={store} />} />
      <Route
        path="/examprep/qualifications"
        element={<Navigate replace to="/examprep" />}
      />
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
      <Route
        path="/examprep/flashcards"
        element={<FlashHome store={store} />}
      />
      <Route
        path="/examprep/flashcards/study"
        element={<FlashStudy store={store} />}
      />
      <Route path="/examprep/progress" element={<Progress store={store} />} />
      <Route path="/examprep/revision" element={<Revision store={store} />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

export default function ExamPrepApp() {
  const store = useExamState();
  const { pathname } = useLocation();
  const focus = FOCUS.some((r) => r.test(pathname));
  return (
    <Shell store={store} focus={focus}>
      <Pages store={store} />
    </Shell>
  );
}
