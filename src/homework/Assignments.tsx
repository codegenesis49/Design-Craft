// Teacher: every piece of homework set, with its link and progress.
import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Copy, Plus } from 'lucide-react';
import { useLearning } from '../learning/session';
import { copy, homeworkLink, KIND, timeLeft, useHomework, when, type ListRow } from './api';
import { NewHomework } from './NewHomework';
import { HomeworkResults } from './Results';
import './homework.css';

export default function Assignments() {
  const id = useLocation().pathname.split('/')[3];
  if (id === 'new') return <NewHomework />;
  if (id) return <HomeworkResults key={id} id={id} />;
  return <List />;
}

function List() {
  const { client } = useLearning();
  const { data, error } = useHomework<ListRow[]>(client, 'list');
  const [notice, setNotice] = useState('');
  const now = Date.now();
  return (
    <div className="hw">
      <div className="hw-head">
        <h1>Homework and assignments</h1>
        <Link className="action primary" to="/teacher/assignments/new"><Plus size={16} /> Create a homework link</Link>
      </div>
      {error && <p role="alert">{error}</p>}
      <p role="status" className="hw-notice">{notice}</p>
      {!data && !error && <p role="status">Loading…</p>}
      {data && !data.length && <p>Nothing set yet. Choose questions, pick when the link expires, then share it with your pupils.</p>}
      <ul className="hw-list">
        {data?.map((s) => (
          <li className="panel" key={s.id}>
            <div>
              <Link to={'/teacher/assignments/' + s.id}><b>{s.title}</b></Link>
              <small>{KIND[s.kind]} · {s.class ?? 'Anyone with the link'} · {s.tasks} tasks, {s.marks} marks</small>
            </div>
            <span className={'hw-tag ' + (s.expired ? 'off' : 'on')}>
              {s.expired ? 'Expired ' + when(s.expires_at) : timeLeft(Date.parse(s.expires_at) - now)}
            </span>
            <span><b>{s.submitted}</b> handed in{s.pupils ? ' of ' + s.pupils : ''}<small>{s.started - s.submitted} in progress</small></span>
            <span className="hw-actions">
              {!s.expired && (
                <button onClick={() => void copy(homeworkLink(s.code)).then(setNotice)} aria-label={`Copy the link for ${s.title}`}>
                  <Copy size={15} /> Copy link
                </button>
              )}
              <Link className="action outline" to={'/teacher/assignments/' + s.id}>Work and marks</Link>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
