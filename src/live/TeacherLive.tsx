import { useEffect, useMemo, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ChevronDown,
  ChevronRight,
  Eye,
  Library,
  ListChecks,
  Plus,
  Radio,
  Trophy,
  Zap,
} from "lucide-react";
import { useLearning } from "../learning/session";
import {
  Catalog,
  DIFFICULTIES,
  GameSummary,
  live,
  Question,
  STATE_LABEL,
  Topic,
} from "./api";
import { AnswerTiles } from "./Tiles";
import { HostGame, GameReport } from "./Host";
import { QuestionBank } from "./QuestionBank";
import "./live.css";

const sections = [
  ["", "Create game", Zap],
  ["/questions", "Question bank", Library],
  ["/sets", "My quiz sets", ListChecks],
  ["/active", "Active games", Radio],
  ["/results", "Previous results", Trophy],
] as const;

export default function TeacherLive() {
  const { client } = useLearning();
  const { pathname } = useLocation();
  const [, , , sub, id] = pathname.split("/");
  if (sub === "host" && id) return <HostGame client={client} id={id} />;
  if (sub === "report" && id) return <GameReport client={client} id={id} />;
  return (
    <div className="learning live-teacher">
      <header className="live-head">
        <div>
          <h1>ITCraft Live</h1>
          <p>
            Host live quiz games. Students join with a PIN and a nickname, no
            account needed.
          </p>
        </div>
      </header>
      <nav className="live-subnav" aria-label="ITCraft Live">
        {sections.map(([path, label, Icon]) => (
          <NavLink key={path} to={"/teacher/itcraft-live" + path} end>
            <Icon size={16} /> {label}
          </NavLink>
        ))}
      </nav>
      {sub === "questions" ? (
        <QuestionBank client={client} />
      ) : sub === "sets" ? (
        <QuizSets client={client} />
      ) : sub === "active" ? (
        <Games client={client} active />
      ) : sub === "results" ? (
        <Games client={client} active={false} />
      ) : (
        <CreateGame client={client} />
      )}
    </div>
  );
}

export function useCatalog(client: SupabaseClient | null) {
  const [catalog, setCatalog] = useState<Catalog>();
  const [error, setError] = useState("");
  const load = () =>
    live<Catalog>(client, "catalog")
      .then((c) => {
        setCatalog(c);
        setError("");
      })
      .catch((e: Error) => setError(e.message));
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client]);
  return { catalog, error, reload: load };
}

// Published counts roll up from subtopics to their parents.
export function topicTotals(topics: Topic[]) {
  const totals = new Map<string, number>();
  const children = (id: string): Topic[] =>
    topics.filter((t) => t.parent_id === id);
  const total = (t: Topic): number => {
    if (totals.has(t.id)) return totals.get(t.id)!;
    const n = t.published + children(t.id).reduce((s, c) => s + total(c), 0);
    totals.set(t.id, n);
    return n;
  };
  topics.forEach(total);
  return totals;
}

function descendants(topics: Topic[], id: string): string[] {
  return [
    id,
    ...topics
      .filter((t) => t.parent_id === id)
      .flatMap((t) => descendants(topics, t.id)),
  ];
}

type Settings = {
  title: string;
  count: number;
  difficulty: string[];
  time_limit: number | null;
  randomise_questions: boolean;
  randomise_answers: boolean;
  show_explanations: boolean;
  leaderboard: boolean;
  scoring: "accuracy" | "speed";
  allow_repeat: boolean;
};

function CreateGame({ client }: { client: SupabaseClient | null }) {
  const navigate = useNavigate();
  const { search } = useLocation();
  const { catalog, error } = useCatalog(client);
  const [qualification, setQualification] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [questions, setQuestions] = useState<Question[]>([]);
  const [set, setSet] = useState<{
    id: string;
    title: string;
    question_ids: string[];
  } | null>(null);
  const [settings, setSettings] = useState<Settings>({
    title: "",
    count: 10,
    difficulty: [],
    time_limit: 20,
    randomise_questions: true,
    randomise_answers: true,
    show_explanations: true,
    leaderboard: true,
    scoring: "accuracy",
    allow_repeat: false,
  });
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const totals = useMemo(() => topicTotals(catalog?.topics ?? []), [catalog]);

  useEffect(() => {
    if (!catalog || qualification) return;
    const first = catalog.qualifications.find((q) => q.published > 0);
    if (first) setQualification(first.id);
  }, [catalog, qualification]);
  useEffect(() => {
    const id = new URLSearchParams(search).get("set");
    if (!id) return;
    live<{ id: string; title: string; question_ids: string[] }[]>(
      client,
      "quiz_sets",
    )
      .then((sets) => setSet(sets.find((s) => s.id === id) ?? null))
      .catch(() => undefined);
  }, [client, search]);
  useEffect(() => {
    if (!qualification) return;
    live<Question[]>(client, "questions", { qualification_id: qualification })
      .then((q) => setQuestions(q.filter((x) => x.published)))
      .catch((e: Error) => setProblem(e.message));
  }, [client, qualification]);
  useEffect(() => {
    if (set) {
      const q = questions.find((x) => set.question_ids.includes(x.id));
      if (q && q.qualification_id !== qualification)
        setQualification(q.qualification_id);
    }
  }, [set, questions, qualification]);

  const topics = (catalog?.topics ?? []).filter(
    (t) => t.qualification_id === qualification,
  );
  const roots = topics.filter((t) => !t.parent_id);
  const chosenTopics = new Set(
    [...selected].flatMap((id) => descendants(topics, id)),
  );
  const matching = questions.filter(
    (q) =>
      (set ? set.question_ids.includes(q.id) : chosenTopics.has(q.topic_id)) &&
      (!settings.difficulty.length ||
        settings.difficulty.includes(q.difficulty)),
  );
  const short = matching.length < settings.count;
  const blocked = !matching.length || (short && !settings.allow_repeat);
  const change = (patch: Partial<Settings>) =>
    setSettings((s) => ({ ...s, ...patch }));

  function toggle(id: string) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else {
      next.add(id);
      // A parent covers its children; avoid double selection.
      descendants(topics, id)
        .slice(1)
        .forEach((d) => next.delete(d));
    }
    setSelected(next);
  }
  async function create() {
    setBusy(true);
    setProblem("");
    try {
      const game = await live<{ id: string; pin: string }>(
        client,
        "create_game",
        {
          ...settings,
          title: settings.title || (set ? set.title : "ITCraft Live"),
          topic_ids: set ? undefined : [...chosenTopics],
          question_ids: set ? set.question_ids : undefined,
          scoring: settings.time_limit ? settings.scoring : "accuracy",
        },
      );
      navigate("/teacher/itcraft-live/host/" + game.id);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Could not create the game.");
    } finally {
      setBusy(false);
    }
  }

  function TopicRow({ t, depth }: { t: Topic; depth: number }) {
    const kids = topics.filter((c) => c.parent_id === t.id);
    const covered = [...selected].some(
      (s) => s !== t.id && descendants(topics, s).includes(t.id),
    );
    const n = totals.get(t.id) ?? 0;
    return (
      <li>
        <div className="topic-row" style={{ paddingLeft: depth * 20 }}>
          {kids.length ? (
            <button
              type="button"
              className="icon-btn"
              aria-label={(open.has(t.id) ? "Collapse " : "Expand ") + t.title}
              onClick={() => {
                const next = new Set(open);
                if (next.has(t.id)) next.delete(t.id);
                else next.add(t.id);
                setOpen(next);
              }}
            >
              {open.has(t.id) ? (
                <ChevronDown size={16} />
              ) : (
                <ChevronRight size={16} />
              )}
            </button>
          ) : (
            <span className="tree-gap" />
          )}
          <label className="checkline">
            <input
              type="checkbox"
              checked={selected.has(t.id) || covered}
              disabled={covered || n === 0}
              onChange={() => toggle(t.id)}
            />
            <span>
              <b>{t.code}</b> {t.title}
            </span>
          </label>
          <span className={"count" + (n ? "" : " none")}>
            {n ? `${n} published` : "No reviewed questions"}
          </span>
        </div>
        {kids.length > 0 && open.has(t.id) && (
          <ul>
            {kids.map((k) => (
              <TopicRow key={k.id} t={k} depth={depth + 1} />
            ))}
          </ul>
        )}
      </li>
    );
  }

  if (!catalog)
    return (
      <p role={error ? "alert" : "status"}>
        {error || "Loading question catalogue…"}
      </p>
    );
  const qual = catalog.qualifications.find((q) => q.id === qualification);
  return (
    <div className="live-create">
      <div className="live-main">
        {set ? (
          <section className="panel">
            <h2>Quiz set: {set.title}</h2>
            <p>{set.question_ids.length} questions from your saved set.</p>
            <button type="button" onClick={() => setSet(null)}>
              Choose topics instead
            </button>
          </section>
        ) : (
          <>
            <section className="panel">
              <h2>1. Qualification</h2>
              <div
                className="qual-cards"
                role="radiogroup"
                aria-label="Qualification"
              >
                {catalog.qualifications.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    role="radio"
                    aria-checked={q.id === qualification}
                    aria-pressed={q.id === qualification}
                    disabled={!q.published}
                    onClick={() => {
                      setQualification(q.id);
                      setSelected(new Set());
                    }}
                  >
                    <strong>{q.title}</strong>
                    <small>{q.spec_version}</small>
                    <span>
                      {q.published
                        ? `${q.published} published questions`
                        : "No reviewed questions yet"}
                    </span>
                  </button>
                ))}
              </div>
              {!catalog.qualifications.some((q) => q.published) && (
                <p className="live-hint">
                  No reviewed questions are available yet. Open the{" "}
                  <Link to="/teacher/itcraft-live/questions">
                    Question bank
                  </Link>{" "}
                  to write your own or review the platform drafts into your
                  bank.
                </p>
              )}
            </section>
            <section className="panel">
              <h2>2. Topics</h2>
              {qual ? (
                <>
                  <div className="actions">
                    <button
                      type="button"
                      onClick={() =>
                        setSelected(
                          new Set(
                            roots
                              .filter((r) => totals.get(r.id))
                              .map((r) => r.id),
                          ),
                        )
                      }
                    >
                      Select all
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelected(new Set())}
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpen(new Set(topics.map((t) => t.id)))}
                    >
                      Expand all
                    </button>
                  </div>
                  <ul className="topic-tree">
                    {roots.map((t) => (
                      <TopicRow key={t.id} t={t} depth={0} />
                    ))}
                  </ul>
                </>
              ) : (
                <p>Choose a qualification with reviewed questions.</p>
              )}
            </section>
          </>
        )}
        <section className="panel live-settings">
          <h2>3. Game settings</h2>
          <label>
            Game title
            <input
              value={settings.title}
              maxLength={80}
              placeholder="e.g. Networks starter quiz"
              onChange={(e) => change({ title: e.target.value })}
            />
          </label>
          <fieldset>
            <legend>Number of questions</legend>
            <div className="segments">
              {[5, 10, 15, 20, 25].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={settings.count === n}
                  onClick={() => change({ count: n })}
                >
                  {n}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Difficulty</legend>
            <div className="chips">
              {DIFFICULTIES.map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={settings.difficulty.includes(d)}
                  onClick={() =>
                    change({
                      difficulty: settings.difficulty.includes(d)
                        ? settings.difficulty.filter((x) => x !== d)
                        : [...settings.difficulty, d],
                    })
                  }
                >
                  {d[0].toUpperCase() + d.slice(1)}
                </button>
              ))}
              <small>
                {settings.difficulty.length ? "" : "All difficulties"}
              </small>
            </div>
          </fieldset>
          <fieldset>
            <legend>Time per question</legend>
            <div className="segments">
              {[15, 20, 30, 45, 60].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={settings.time_limit === n}
                  onClick={() => change({ time_limit: n })}
                >
                  {n}s
                </button>
              ))}
              <button
                type="button"
                aria-pressed={settings.time_limit === null}
                onClick={() =>
                  change({ time_limit: null, scoring: "accuracy" })
                }
              >
                Untimed
              </button>
            </div>
            {settings.time_limit === null && (
              <small>Teacher-paced: you close each question yourself.</small>
            )}
          </fieldset>
          <fieldset>
            <legend>Scoring</legend>
            <div className="segments">
              <button
                type="button"
                aria-pressed={settings.scoring === "accuracy"}
                onClick={() => change({ scoring: "accuracy" })}
              >
                Accuracy (100 per correct answer)
              </button>
              <button
                type="button"
                aria-pressed={settings.scoring === "speed"}
                disabled={settings.time_limit === null}
                onClick={() => change({ scoring: "speed" })}
              >
                Accuracy + speed bonus (up to 50)
              </button>
            </div>
          </fieldset>
          <div className="toggles">
            {(
              [
                ["randomise_questions", "Randomise question order"],
                ["randomise_answers", "Randomise answer order"],
                ["show_explanations", "Show explanations after each answer"],
                ["leaderboard", "Use leaderboard between questions"],
                [
                  "allow_repeat",
                  "Allow questions to repeat when there are not enough",
                ],
              ] as const
            ).map(([key, label]) => (
              <label className="checkline" key={key}>
                <input
                  type="checkbox"
                  checked={settings[key]}
                  onChange={(e) => change({ [key]: e.target.checked })}
                />
                {label}
              </label>
            ))}
          </div>
        </section>
      </div>
      <aside className="live-summary panel">
        <h2>Summary</h2>
        <dl>
          <dt>Qualification</dt>
          <dd>{set ? "Saved quiz set" : (qual?.title ?? "None selected")}</dd>
          <dt>Topics</dt>
          <dd>
            {set
              ? "—"
              : chosenTopics.size
                ? `${selected.size} selected`
                : "None selected"}
          </dd>
          <dt>Matching published questions</dt>
          <dd>
            <strong>{matching.length}</strong>
          </dd>
          <dt>Questions in game</dt>
          <dd>{settings.count}</dd>
          <dt>Timing</dt>
          <dd>
            {settings.time_limit
              ? `${settings.time_limit} seconds each`
              : "Untimed, teacher-paced"}
          </dd>
          <dt>Scoring</dt>
          <dd>
            {settings.time_limit && settings.scoring === "speed"
              ? "Accuracy + speed"
              : "Accuracy"}
          </dd>
        </dl>
        {matching.length > 0 && short && (
          <p
            className={settings.allow_repeat ? "live-hint" : "warning"}
            role="status"
          >
            Only {matching.length} questions match.{" "}
            {settings.allow_repeat
              ? "Some questions will repeat."
              : "Choose fewer questions, more topics, or allow repetition."}
          </p>
        )}
        {problem && <p role="alert">{problem}</p>}
        <div className="actions">
          <button
            type="button"
            disabled={!matching.length}
            onClick={() => setPreview(!preview)}
          >
            <Eye size={16} /> {preview ? "Hide preview" : "Preview questions"}
          </button>
          <button
            type="button"
            className="primary"
            disabled={blocked || busy}
            onClick={() => void create()}
          >
            <Zap size={16} /> {busy ? "Creating…" : "Create game"}
          </button>
        </div>
        {preview && (
          <ol className="live-preview">
            {matching.slice(0, 25).map((q) => (
              <li key={q.id}>
                <p>{q.text}</p>
                <small>
                  {q.difficulty} · answer: {q.options[q.correct]}
                </small>
              </li>
            ))}
          </ol>
        )}
      </aside>
    </div>
  );
}

function QuizSets({ client }: { client: SupabaseClient | null }) {
  const [sets, setSets] =
    useState<
      {
        id: string;
        title: string;
        created_at: string;
        question_ids: string[];
      }[]
    >();
  const [error, setError] = useState("");
  useEffect(() => {
    live<typeof sets>(client, "quiz_sets")
      .then(setSets)
      .catch((e: Error) => setError(e.message));
  }, [client]);
  if (!sets)
    return <p role={error ? "alert" : "status"}>{error || "Loading…"}</p>;
  return (
    <section className="panel">
      <h2>My quiz sets</h2>
      <p>
        Save a set from the Question bank by ticking questions and choosing
        “Save as quiz set”.
      </p>
      {!sets.length ? (
        <p>No quiz sets yet.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Title</th>
              <th>Questions</th>
              <th>Created</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {sets.map((s) => (
              <tr key={s.id}>
                <td>{s.title}</td>
                <td>{s.question_ids.length}</td>
                <td>{new Date(s.created_at).toLocaleDateString()}</td>
                <td>
                  <Link
                    className="action"
                    to={"/teacher/itcraft-live?set=" + s.id}
                  >
                    Host this set
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function Games({
  client,
  active,
}: {
  client: SupabaseClient | null;
  active: boolean;
}) {
  const [games, setGames] = useState<GameSummary[]>();
  const [error, setError] = useState("");
  useEffect(() => {
    live<GameSummary[]>(client, "games")
      .then(setGames)
      .catch((e: Error) => setError(e.message));
  }, [client]);
  if (!games)
    return <p role={error ? "alert" : "status"}>{error || "Loading…"}</p>;
  const list = games.filter((g) => (g.state === "completed") !== active);
  return (
    <section className="panel">
      <h2>{active ? "Active games" : "Previous results"}</h2>
      {!list.length ? (
        <p>
          {active ? "No games are running." : "No completed games yet."}{" "}
          <Link to="/teacher/itcraft-live">
            <Plus size={14} /> Create a game
          </Link>
        </p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Title</th>
              {active && <th>PIN</th>}
              <th>Status</th>
              <th>Players</th>
              <th>Questions</th>
              <th>{active ? "Created" : "Ended"}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.map((g) => (
              <tr key={g.id}>
                <td>{g.title}</td>
                {active && <td className="mono">{g.pin}</td>}
                <td>{STATE_LABEL[g.state]}</td>
                <td>{g.players}</td>
                <td>{g.questions}</td>
                <td>{new Date(g.ended_at ?? g.created_at).toLocaleString()}</td>
                <td>
                  <Link
                    className="action"
                    to={`/teacher/itcraft-live/${active ? "host" : "report"}/${g.id}`}
                  >
                    {active ? "Open host screen" : "View report"}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export function QuestionPreview({
  q,
}: {
  q: Pick<Question, "text" | "code" | "options" | "correct" | "explanation">;
}) {
  const [reveal, setReveal] = useState(false);
  return (
    <div className="live-preview-card">
      <h3>{q.text}</h3>
      {q.code && <pre className="live-code">{q.code}</pre>}
      <AnswerTiles
        options={q.options}
        correct={reveal ? q.correct : undefined}
      />
      <button type="button" onClick={() => setReveal(!reveal)}>
        {reveal ? "Hide answer" : "Reveal answer"}
      </button>
      {reveal && q.explanation && <p>{q.explanation}</p>}
    </div>
  );
}
