// Streaks for SQLCraft challenges: solved in a row, and school days in a row.
// Kept with the learner's other SQLCraft progress on this device.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { usePreference } from './preferences';
import Confetti from '../celebrate/Confetti';
import StreakFlame, { FlameIcon, preloadFlame } from '../celebrate/StreakFlame';
import { SoundButton, useSound } from '../celebrate/useSound';
import {
  daysNow,
  isMilestone,
  missed,
  noSqlStreak,
  praise,
  solved,
  validSqlStreak,
  week,
} from '../celebrate/streak';

type Party = { kind: 'days' | 'run'; n: number };

export function useSqlStreak() {
  const [streak, setStreak] = usePreference('sqlcraft.streak.v1', noSqlStreak, validSqlStreak);
  const [party, setParty] = useState<Party | null>(null);
  // Changes with each solved challenge, so confetti falls again every time.
  const [cheers, setCheers] = useState(0);
  const sound = useSound('pupil');
  function attempt(complete: boolean, already: boolean) {
    if (!complete) {
      sound.play('wrong');
      // Practising a challenge that is already solved cannot end a run.
      if (!already) setStreak(missed(streak));
      return;
    }
    if (already) return sound.play('correct');
    const next = solved(streak, new Date());
    setStreak(next.streak);
    setCheers((n) => n + 1);
    if (next.newDay) setParty({ kind: 'days', n: next.streak.days });
    else if (isMilestone(next.streak.run)) setParty({ kind: 'run', n: next.streak.run });
    else return sound.play('correct');
    sound.play('streak', next.streak.run);
  }
  return { streak, attempt, party, close: () => setParty(null), cheers, sound };
}
type Streak = ReturnType<typeof useSqlStreak>;

export function StreakBar({ streak: { streak, sound }, best }: { streak: Streak; best?: boolean }) {
  const days = daysNow(streak, new Date());
  return (
    <span className="sql-streak" data-lit={streak.run > 0 || days > 0 || undefined}>
      <span>
        <FlameIcon size={18} /> {streak.run} in a row
      </span>
      <span>Day streak: {days}</span>
      {best && <span>Best run: {streak.best}</span>}
      <SoundButton sound={sound} />
    </span>
  );
}

/** Confetti for every solve, and Ember on a new day or a milestone. */
export function StreakParty({ streak, next }: { streak: Streak; next?: string }) {
  const { party, close, cheers } = streak;
  useEffect(preloadFlame, []);
  return (
    <>
      {cheers > 0 && !party && <Confetti key={cheers} pieces={60} />}
      {party && <Celebration party={party} streak={streak} next={next} close={close} />}
    </>
  );
}

function Celebration({
  party,
  streak: { streak },
  next,
  close,
}: {
  party: Party;
  streak: Streak;
  next?: string;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  const days = party.kind === 'days';
  return (
    <dialog ref={dialog} className="celebration" aria-labelledby="celebration-title" onClose={close}>
      <div className="celebration-body">
        <StreakFlame streak={party.n} />
        <h2 id="celebration-title">
          {days
            ? party.n === 1
              ? 'Day 1: your streak has started!'
              : `${party.n} day streak!` : `${party.n} in a row! ${praise(party.n)}`}
        </h2>
        {days ? (
          <>
            <ol className="celebration-week">
              {week(streak, new Date()).map((d) => (
                <li key={d.label} data-done={d.done || undefined} data-today={d.today || undefined}>
                  {d.label}
                  <span aria-label={d.done ? 'Solved a challenge' : 'Nothing yet'}>
                    {d.done && <Check size={20} aria-hidden="true" />}
                  </span>
                </li>
              ))}
            </ol>
            <p>Solve one challenge every school day to keep it going.</p>
          </>
        ) : (
          <p>{party.n} challenges solved without a wrong answer.</p>
        )}
        <div className="celebration-actions">
          {next && (
            <Link to={next} onClick={close} autoFocus>
              Next question
            </Link>
          )}
          <button type="button" className="quiet" onClick={() => dialog.current?.close()}>
            See my results
          </button>
        </div>
      </div>
      <Confetti pieces={90} />
    </dialog>
  );
}
