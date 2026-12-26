import { Link } from 'react-router-dom';
import { useState } from 'react';
import { Music2, Utensils, ArrowRight, Trophy, Folder, Gamepad2 } from 'lucide-react';
import { projects } from './workbook';
import { formPath, stages, useWorkList } from './model';
export function Library({
  filter = false,
  active = false,
}: {
  filter?: boolean;
  active?: boolean;
}) {
  const [choice, set] = useState('All'),
    saved = useWorkList();
  if (active && !projects.some((p) => saved.some((s) => s.id === p.id)))
    return <p>No guided projects started yet.</p>;
  return (
    <>
      {filter && (
        <>
          <p>
            Apply your computing knowledge to real-world client requirements.
          </p>
          <div className="chips">
            {[
              'All',
              'FormCraft',
              'SQLCraft',
              'Integrated',
              'Beginner',
              'Intermediate',
              'Advanced',
            ].map((c) => (
              <button
                key={c}
                aria-pressed={choice === c}
                onClick={() => set(c)}
              >
                {c}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="cards">
        {projects.map((project, i) => {
          const { id, title, short, levels } = project,
            Icon = i ? Utensils : Music2;
          const work = saved.find((s) => s.id === id)?.work;
          if (
            (active && !work) ||
            (choice === 'Intermediate' && !levels.Intermediate)
          )
            return null;
          return (
            <article key={id} className="panel feature">
              <span className="badge-icon">
                <Icon />
              </span>
              <div>
                <h3>{title}</h3>
                <p>{short}</p>
                <small>
                  FormCraft + SQLCraft ·{' '}
                  {work?.level ??
                    Object.keys(levels)
                      .map((l) => (l === 'Foundation' ? 'Beginner' : l))
                      .join(' / ')}
                  {!work && ' · 10 stages'}
                </small>
                {work && (
                  <>
                    <p>
                      {stages[work.step]} · {work.done.length}/10
                    </p>
                    <progress max="10" value={work.done.length} />
                    <small>
                      Saved {new Date(work.updated!).toLocaleString()}
                    </small>
                  </>
                )}
                <Link
                  to={
                    '/project/' + id + (work ? '/task/' + (work.step + 1) : '')
                  }
                >
                  {work ? 'Continue' : 'Start'} project <ArrowRight size={15} />
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
export function ChallengeLinks() {
  return (
    <div className="cards">
      {['SQLCraft', 'FormCraft'].map((tool) => (
        <Link
          key={tool}
          className="panel feature"
          to={'/' + tool.toLowerCase() + '/challenges'}
        >
          <Trophy />
          {tool} Challenges
        </Link>
      ))}
      <Link className="panel feature" to="/cache-dash">
        <Gamepad2 />
        Cache Dash: 3D quiz race
      </Link>
    </div>
  );
}
export function Forms() {
  const items = useWorkList().filter(({ work }) => work.form);
  return (
    <section>
      <h2>My Forms</h2>
      <div className="cards">
        {items.map(({ id, work }) => (
          <Link
            className="panel feature"
            to={
              projects.some((p) => p.id === id)
                ? '/project/' + id + '/formcraft'
                : formPath(id)
            }
            key={id}
          >
            <Folder />
            {work.title} · {work.form?.screens.length} screens
          </Link>
        ))}
      </div>
      {!items.length && <p>No saved forms in this workspace.</p>}
    </section>
  );
}
