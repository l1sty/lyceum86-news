import { useEffect, useRef, useState } from "react";
import { Check, Copy, Eye, EyeOff, Send, Sparkles } from "lucide-react";
import {
  roles,
  outcomes,
  type Choice,
  type Command,
  type Player,
  type Room,
} from "./model";
import { haptic, hapticImpact } from "./api";
import { Object3D, useTilt, type Asset3D } from "./Objects3D";

function Avatar({ p }: { p: Player }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="avatar">
      {p.photo && !failed ? (
        <img
          src={p.photo}
          referrerPolicy="no-referrer"
          alt=""
          onError={() => setFailed(true)}
        />
      ) : (
        p.name.trim().slice(0, 1)
      )}
    </span>
  );
}

function RosterCard({ p, r }: { p: Player; r: Room }) {
  const tilt = useTilt<HTMLLIElement>(6);
  const eliminated = r.phase !== "lobby" && !p.alive;
  const statusText =
    r.phase === "lobby"
      ? p.ready
        ? "Готово"
        : "Очікує"
      : r.phase === "finished" && p.role
        ? roles[p.role][0]
        : p.alive
          ? "За столом"
          : "Гру завершено";

  return (
    <li
      className={[
        "pass-card",
        "tilt-surface",
        eliminated ? "is-eliminated" : "",
        r.phase === "lobby" && p.ready ? "is-ready" : "",
        p.id === r.me ? "is-me" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      {...tilt}
    >
      <span className="badge-slot" aria-hidden="true" />
      <Avatar p={p} />
      <span className="pass-info">
        <span className="pass-title">
          {p.name}
          {p.id === r.me && <small className="pass-chip">Ви</small>}
          {r.phase === "lobby" && r.host === p.id && (
            <small className="pass-chip pass-chip--host">Власник</small>
          )}
        </span>
        <em>{statusText}</em>
      </span>
      {r.phase === "finished" && p.role ? (
        <Object3D name={p.role} className="pass-3d" />
      ) : eliminated ? (
        <Object3D name="lock-out" className="pass-3d pass-3d--lock" />
      ) : null}
    </li>
  );
}

function Roster({ r }: { r: Room }) {
  return (
    <ul className="roster">
      {r.players.map((p) => (
        <RosterCard key={p.id} p={p} r={r} />
      ))}
    </ul>
  );
}

function Countdown({ r }: { r: Room }) {
  const [seconds, setSeconds] = useState(Math.max(0, r.deadline - r.now));
  useEffect(() => {
    const end = performance.now() + (r.deadline - r.now) * 1000;
    const update = () =>
      setSeconds(Math.max(0, Math.ceil((end - performance.now()) / 1000)));
    update();
    const interval = setInterval(update, 250);
    return () => clearInterval(interval);
  }, [r.deadline, r.now]);

  const urgent = seconds > 0 && seconds <= 5;
  return (
    <span
      className={urgent ? "timer is-urgent" : "timer"}
      aria-label="Залишок часу"
    >
      <Object3D
        name="bell"
        className="timer-bell"
        float={!urgent}
        ring={urgent}
        eager
      />
      <span>
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
      </span>
    </span>
  );
}

function Lobby({ r, cmd, busy }: { r: Room; cmd: Command; busy: boolean }) {
  const [copy, setCopy] = useState("");
  const mine = r.players.find((p) => p.id === r.me);
  const ready = r.players.filter((p) => p.ready).length;
  return (
    <>
      <div className="lobby-hero">
        <div>
          <h1>Кімната очікування</h1>
          <p className="hint">
            Зберіть друзів на перерві — потрібно від 6 до 12 гравців.
          </p>
        </div>
        <Object3D name="notebook" className="lobby-3d" float eager />
      </div>

      <div className="room-code">
        <span className="badge-slot" aria-hidden="true" />
        <div>
          <small>Код кімнати</small>
          <strong>{r.code}</strong>
        </div>
        <button
          className="icon copy-btn"
          aria-label="Скопіювати код"
          onClick={async () => {
            haptic();
            try {
              await navigator.clipboard.writeText(r.code);
              setCopy("Код скопійовано");
            } catch {
              setCopy("Виділіть код і скопіюйте його вручну.");
            }
          }}
        >
          <Copy />
        </button>
      </div>
      <small className="code-status" role="status">
        {copy || "Надішліть друзям цей код для входу."}
      </small>

      {r.host === r.me && !r.spectator && (
        <fieldset className="lobby-settings" disabled={busy}>
          <legend>Налаштування</legend>
          <label>
            Темп гри
            <select
              value={r.pace}
              onChange={(e) =>
                void cmd("settings", {
                  pace: e.target.value,
                  capacity: r.capacity,
                })
              }
            >
              <option value="standard">Звичайний</option>
              <option value="quick">Швидкий</option>
            </select>
          </label>
          <label>
            Місць за столом
            <select
              value={r.capacity}
              onChange={(e) =>
                void cmd("settings", {
                  pace: r.pace,
                  capacity: Number(e.target.value),
                })
              }
            >
              {Array.from({ length: 7 }, (_, i) => i + 6)
                .filter((n) => n >= r.players.length)
                .map((n) => (
                  <option key={n}>{n}</option>
                ))}
            </select>
          </label>
        </fieldset>
      )}

      {!r.spectator && (
        <div className="controls">
          <button
            aria-pressed={mine?.ready}
            className={mine?.ready ? "secondary" : "primary"}
            disabled={busy}
            onClick={() => void cmd("ready", { ready: !mine?.ready })}
          >
            <Check />
            {mine?.ready ? "Скасувати готовність" : "Я готовий / готова"}
          </button>
          {r.me === r.host && (
            <button
              className="primary start-btn"
              disabled={busy || ready < 6 || ready !== r.players.length}
              onClick={() => void cmd("start")}
            >
              <Sparkles />
              Почати партію
            </button>
          )}
        </div>
      )}

      <p className="hint">
        Готові {ready} з {r.players.length}. Для старту потрібно щонайменше
        шестеро.
      </p>

      <div className="section-line">
        <h2>Гравці</h2>
        <span>
          {r.players.length} / {r.capacity}
        </span>
      </div>
      <Roster r={r} />
    </>
  );
}

/**
 * Interactive 3D Flip-Card for viewing secret role safely at a school desk.
 * Uses CSS preserve-3d, spring cubic-bezier(0.34, 1.56, 0.64, 1), translateZ(34px) 3D icon,
 * medium Telegram haptic feedback, and optional 5-second auto-hide.
 */
function Secret({ r }: { r: Room }) {
  const [isFlipped, setIsFlipped] = useState(false);
  const [autoHide, setAutoHide] = useState(true);
  const [flipSeq, setFlipSeq] = useState(0);

  useEffect(() => {
    const hide = () => {
      if (document.hidden) setIsFlipped(false);
    };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, []);

  useEffect(() => {
    if (!isFlipped || !autoHide) return;
    const timer = window.setTimeout(() => {
      setIsFlipped(false);
    }, 5000);
    return () => clearTimeout(timer);
  }, [isFlipped, autoHide, flipSeq]);

  if (!r.role) return null;
  const [name, description] = roles[r.role];

  function toggleFlip() {
    hapticImpact("medium");
    setIsFlipped((prev) => {
      if (!prev) setFlipSeq((s) => s + 1);
      return !prev;
    });
  }

  // Dynamic height ensures position:absolute; inset:0 faces never clip allies or check notes.
  const extraHeight =
    (r.allies.length > 0 ? 46 : 0) + Math.min(4, r.notes.length) * 24;
  const cardHeight = 268 + extraHeight;

  return (
    <div className="secret">
      <div className="secret-bar">
        <button
          type="button"
          onClick={toggleFlip}
          aria-expanded={isFlipped}
          className="secret-toggle"
        >
          {isFlipped ? <EyeOff /> : <Eye />}
          {isFlipped ? "Приховати роль" : "Відкрити свою роль"}
        </button>
        <button
          type="button"
          className="autohide-chip"
          aria-pressed={autoHide}
          onClick={() => {
            haptic();
            setAutoHide((v) => !v);
          }}
        >
          Авто 5 с
        </button>
      </div>

      <div
        className="flip-scene"
        style={{ height: `${cardHeight}px` }}
        onClick={toggleFlip}
      >
        <div className={isFlipped ? "flip-card is-flipped" : "flip-card"}>
          {/* Card Back ("рубашка" вверх по умолчанию) */}
          <div className="flip-face flip-back" aria-hidden={isFlipped}>
            <span className="badge-slot" aria-hidden="true" />
            <div className="flip-pop">
              <Object3D name="card-back" className="flip-back-3d" float eager />
            </div>
            <strong className="flip-back-title">Таємний пропуск №86</strong>
            <span className="flip-back-hint">
              Торкніться картки, щоб підглянути роль
            </span>
          </div>

          {/* Card Front (rotated 180deg, role icon elevated at translateZ(34px)) */}
          <div
            className={`flip-face flip-front role-card role-card--${r.role}`}
            aria-hidden={!isFlipped}
          >
            <span className="badge-slot" aria-hidden="true" />
            <div className="flip-pop">
              <Object3D name={r.role} className="flip-role-3d" eager />
            </div>
            <div className="role-card-body">
              <small>Ваша роль</small>
              <h2>{name}</h2>
              <p>{description}</p>
              {r.allies.length > 0 && (
                <p className="role-meta">
                  <b>Ваша команда: </b>
                  {r.players
                    .filter((p) => r.allies.includes(p.id))
                    .map((p) => p.name)
                    .join(", ")}
                </p>
              )}
              {r.notes.length > 0 && (
                <div className="role-notes">
                  <b>Ваші перевірки</b>
                  {r.notes.map((n) => (
                    <small key={n.round}>
                      Ніч {n.round} ·{" "}
                      {r.players.find((p) => p.id === n.target)?.name} —{" "}
                      {r.role === "don"
                        ? n.positive
                          ? "детектив"
                          : "не детектив"
                        : n.positive
                          ? "мафія"
                          : "не мафія"}
                    </small>
                  ))}
                </div>
              )}
            </div>
            {isFlipped && autoHide && (
              <span
                key={flipSeq}
                className="autohide-bar"
                aria-hidden="true"
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

const actions: Record<Choice, string> = {
  attack: "Оберіть жертву",
  inspect: "Кого перевірити?",
  heal: "Кого захистити?",
  vote: "Кого підозрюєте?",
};

const choiceStamp: Record<Choice, { icon: Asset3D; label: string }> = {
  vote: { icon: "stamp-out", label: "НА ВИЛІТ" },
  attack: { icon: "stamp-out", label: "ЦІЛЬ" },
  heal: { icon: "shield-heal", label: "ЗАХИСТ" },
  inspect: { icon: "scan-lens", label: "ПЕРЕВІРКА" },
};

function TargetPass({
  p,
  action,
  active,
  busy,
  onSelect,
}: {
  p: Player;
  action: Choice;
  active: boolean;
  busy: boolean;
  onSelect: () => void;
}) {
  const tilt = useTilt<HTMLButtonElement>(7);
  const stamp = choiceStamp[action];
  return (
    <button
      type="button"
      disabled={busy}
      aria-pressed={active}
      className={`pass-card target-pass target-pass--${action} tilt-surface`}
      onClick={onSelect}
      {...tilt}
    >
      <span className="badge-slot" aria-hidden="true" />
      <Avatar p={p} />
      <span className="target-name">{p.name}</span>
      {active ? (
        <span className="target-stamp" aria-hidden="true">
          <span className="stamp-tag">{stamp.label}</span>
          <Object3D name={stamp.icon} className="stamp-3d" eager />
        </span>
      ) : (
        <i className="target-dot" aria-hidden="true">
          {active && <Check size={15} />}
        </i>
      )}
    </button>
  );
}

function Choices({ r, cmd, busy }: { r: Room; cmd: Command; busy: boolean }) {
  return (
    <>
      {(Object.keys(r.choices) as Choice[]).map((action) => (
        <section className="choices" key={action}>
          <h2>{actions[action]}</h2>
          <p className="hint">Вибір можна змінити до кінця відліку.</p>
          <div className="target-list">
            {r.players
              .filter((p) => r.choices[action]?.includes(p.id))
              .map((p) => (
                <TargetPass
                  key={p.id}
                  p={p}
                  action={action}
                  active={r.selected[action] === p.id}
                  busy={busy}
                  onSelect={() => void cmd(action, { target: p.id })}
                />
              ))}
          </div>
          {action === "attack" && Object.keys(r.team_picks).length > 0 && (
            <p className="hint team-picks">
              Вибір мафії ·{" "}
              {Object.entries(r.team_picks)
                .map(([uid, target]) =>
                  [uid, target]
                    .map((id) => r.players.find((p) => p.id === id)?.name)
                    .join(" → "),
                )
                .join(" · ")}
            </p>
          )}
        </section>
      ))}
    </>
  );
}

function Discussion({
  r,
  cmd,
  busy,
  alive,
}: {
  r: Room;
  cmd: Command;
  busy: boolean;
  alive: boolean;
}) {
  const [draft, setDraft] = useState("");
  const feed = useRef<HTMLDivElement>(null);
  const messages = r.chat.filter((m) => m.round === r.round);
  useEffect(() => {
    const el = feed.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, messages.at(-1)?.at]);
  return (
    <section className="discussion-box">
      <h2>Обговорення</h2>
      <div ref={feed} className="chat" role="log">
        {!messages.length ? (
          <p className="chat-empty">Хто викликає підозру?</p>
        ) : (
          messages.map((m, i) => {
            const mine = m.uid === r.me;
            return (
              <div
                key={i}
                className={mine ? "chat-msg chat-msg--mine" : "chat-msg"}
              >
                <b>{r.players.find((p) => p.id === m.uid)?.name}</b>
                <p>{m.text}</p>
              </div>
            );
          })
        )}
      </div>
      {alive && (
        <form
          className="compose"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!busy && (await cmd("chat", { text: draft }))) setDraft("");
          }}
        >
          <input
            aria-label="Ваше повідомлення"
            maxLength={300}
            placeholder="Ваше повідомлення"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button
            className="primary"
            disabled={!draft.trim() || busy}
            aria-label="Надіслати"
          >
            <Send />
          </button>
        </form>
      )}
    </section>
  );
}

const phaseTitles = {
  lobby: "Кімната",
  reveal: "Роздача ролей",
  night: "Місто засинає",
  day: "Місто прокидається",
  vote: "Час голосувати",
  report: "Підсумок",
  finished: "Фінал",
};

export function Table({
  r,
  cmd,
  busy,
}: {
  r: Room;
  cmd: Command;
  busy: boolean;
}) {
  const p = r.players.find((q) => q.id === r.me),
    alive = !r.spectator && !!p?.alive;
  const victim = r.players.find((q) => q.id === r.report?.victim);
  const leave =
    r.spectator || !alive || r.phase === "lobby" || r.phase === "finished";

  return (
    <article className={"table page lighting-" + r.phase}>
      <div className="table-top">
        <div className="room-pill">
          <span className="room-dot" aria-hidden="true" />
          {r.phase === "lobby"
            ? "Ігровий стіл"
            : "Кімната " + r.code + " · Раунд " + r.round}
        </div>
        {!["lobby", "finished"].includes(r.phase) && <Countdown r={r} />}
      </div>

      {r.spectator && (
        <p className="observer">
          <Eye />
          Ви спостерігаєте
        </p>
      )}

      {r.phase === "lobby" ? (
        <Lobby r={r} cmd={cmd} busy={busy} />
      ) : (
        <>
          <div className="phase-banner">
            <div>
              <h1>
                {r.winner
                  ? outcomes[r.winner]
                  : r.phase === "report"
                    ? r.report?.source === "night"
                      ? "Після ночі"
                      : "Рішення міста"
                    : phaseTitles[r.phase]}
              </h1>
              {r.phase === "reveal" && (
                <p className="phase-sub">
                  Запам’ятайте свою роль. Після відліку почнеться перша ніч.
                </p>
              )}
              {r.phase === "vote" && (
                <p className="phase-sub">
                  Проголосували {r.vote_count} з{" "}
                  {r.players.filter((q) => q.alive).length}.
                </p>
              )}
              {r.phase === "finished" && (
                <p className="phase-sub">
                  Зіграно раундів — {r.round}. Ролі відкрито.
                </p>
              )}
            </div>
            {r.phase === "finished" && (
              <Object3D
                name={r.winner === "mafia" ? "don" : "trophy"}
                className="phase-3d"
                float
                eager
              />
            )}
          </div>

          {r.phase !== "finished" && <Secret r={r} />}

          {!alive && !r.spectator && r.phase !== "finished" && (
            <p className="observer">
              <Object3D name="lock-out" className="observer-3d" />
              Ви вибули й далі спостерігаєте.
            </p>
          )}

          {r.phase === "night" && !Object.keys(r.choices).length && (
            <div className="night-wait">
              <Object3D name="mafia" className="night-3d" float />
              <p>
                Тривають нічні ходи. На світанку місто дізнається, хто залишився
                за столом.
              </p>
            </div>
          )}

          {r.phase === "day" && (
            <Discussion r={r} cmd={cmd} busy={busy} alive={alive} />
          )}

          <Choices r={r} cmd={cmd} busy={busy} />

          {r.phase === "report" && (
            <div className="verdict">
              <Object3D
                name={victim ? "lock-out" : "shield-heal"}
                className="verdict-3d"
                float
                eager
              />
              <div>
                {victim ? (
                  <>
                    <small>Гру залишає</small>
                    <h2>{victim.name}</h2>
                  </>
                ) : (
                  <h2>Усі залишаються за столом</h2>
                )}
              </div>
            </div>
          )}

          <div className="section-line">
            <h2>{r.phase === "finished" ? "Ролі за столом" : "За столом"}</h2>
            <span>
              {r.players.filter((q) => q.alive).length} / {r.players.length}
            </span>
          </div>
          <Roster r={r} />
        </>
      )}

      {leave && (
        <button
          className="leave secondary"
          disabled={busy}
          onClick={() => void cmd("leave")}
        >
          {r.phase === "finished" ? "До головного меню" : "Вийти з кімнати"}
        </button>
      )}
    </article>
  );
}
