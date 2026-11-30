import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  Plus,
  LogIn,
  UsersRound,
  Layers3,
} from "lucide-react";
import { api, haptic } from "./api";
import { roles, type Role, type Records } from "./model";
import { Object3D, useTilt } from "./Objects3D";

const cast: Role[] = ["don", "detective", "mafia", "doctor", "civilian"];

function RoleTile({
  role,
  onOpen,
}: {
  role: Role;
  onOpen: (r: Role) => void;
}) {
  const tilt = useTilt<HTMLButtonElement>(8);
  return (
    <button
      type="button"
      className={`cast-card cast-card--${role} tilt-surface`}
      onClick={() => onOpen(role)}
      {...tilt}
    >
      <span className="badge-slot" aria-hidden="true" />
      <Object3D name={role} className="cast-3d" float />
      <span className="cast-name">{roles[role][0]}</span>
    </button>
  );
}

export function Menu({
  create,
  join,
  openRules,
  busy,
}: {
  create: () => void;
  join: () => void;
  openRules: (r?: Role) => void;
  busy: boolean;
}) {
  const heroTilt = useTilt<HTMLDivElement>(4);
  return (
    <>
      <section className="bento-hero">
        <div className="hero-card tilt-surface" {...heroTilt}>
          <div className="hero-copy">
            <div className="marker-tags" aria-hidden="true">
              <span className="marker-pill marker-pill--yellow">Шкільна класика</span>
              <span className="marker-pill marker-pill--mint">На перерві</span>
            </div>
            <h1 className="mast-title">Мафія</h1>
            <p className="intro">
              Місто засинає. Хтось із тих, кому ви довіряєте за сусідньою
              партою, цієї ночі прокинеться.
            </p>
            <div className="facts">
              <span>
                <UsersRound />
                6–12 гравців
              </span>
              <span>
                <Layers3 />5 ролей
              </span>
            </div>
            <div className="cover-actions">
              <button className="primary" onClick={create} disabled={busy}>
                <Plus />
                Створити кімнату
              </button>
              <button className="secondary" onClick={join} disabled={busy}>
                <LogIn />
                Увійти за кодом
              </button>
            </div>
          </div>

          <div className="hero-stage" aria-hidden="true">
            <div className="stage-blob" />
            <Object3D
              name="notebook"
              className="stage-obj stage-obj--notebook"
              float
              eager
            />
            <Object3D
              name="don"
              className="stage-obj stage-obj--don"
              float
              eager
            />
            <Object3D
              name="detective"
              className="stage-obj stage-obj--detective"
              float
            />
            <Object3D
              name="bell"
              className="stage-obj stage-obj--bell"
              float
            />
          </div>
        </div>
      </section>

      <section className="cast-section">
        <div className="section-line">
          <h2>За столом</h2>
          <button className="link" onClick={() => openRules()}>
            Правила <ArrowUpRight />
          </button>
        </div>
        <div className="cast">
          {cast.map((r) => (
            <RoleTile key={r} role={r} onOpen={openRules} />
          ))}
        </div>
      </section>
    </>
  );
}

export function Rules({ initial }: { initial?: Role }) {
  const [opened, setOpened] = useState<Role | undefined>(initial);
  return (
    <article className="page">
      <div className="page-banner">
        <div>
          <h1>Правила</h1>
          <p className="lead">
            Місто виграє, коли викриє всю мафію. Мафії достатньо зрівнятися
            чисельністю з рештою живих гравців.
          </p>
        </div>
        <Object3D name="notebook" className="banner-3d" float eager />
      </div>

      <h2>Ролі</h2>
      <div className="role-list">
        {cast.map((r) => {
          const isOpen = r === opened;
          return (
            <div key={r} className={isOpen ? "role-item is-open" : "role-item"}>
              <button
                aria-expanded={isOpen}
                onClick={() => {
                  haptic();
                  setOpened(isOpen ? undefined : r);
                }}
              >
                <Object3D name={r} className="role-list-3d" />
                <strong>{roles[r][0]}</strong>
                <ChevronDown size={18} className="chevron" />
              </button>
              {isOpen && <p>{roles[r][1]}</p>}
            </div>
          );
        })}
      </div>

      <h2>Перебіг партії</h2>
      <ol className="instructions">
        <li>
          <b>Підготовка.</b> Від 6 до 12 учасників підтверджують готовність.
          Власник починає гру, і кожен отримує таємну роль. За столом один Дон,
          детектив і лікар. Разом із Доном мафіозі двоє, від дев’яти гравців —
          троє, а за повного столу — четверо.
        </li>
        <li>
          <b>Ніч.</b> Мафія голосує за ціль. Вибуває гравець із найбільшою
          кількістю голосів, якщо його не захистив лікар. За рівності голосів
          ніхто не вибуває.
        </li>
        <li>
          <b>День.</b> Живі гравці обговорюють підозри в чаті, потім голосують.
          Свій вибір можна змінювати до кінця відліку. За рівності голосів або
          коли всі утрималися, ніхто не вибуває.
        </li>
        <li>
          <b>Після вибуття.</b> Можна далі спостерігати. Ролі всіх гравців
          відкриються у фіналі. Якщо за 12 раундів переможця немає, партія
          закінчується нічиєю.
        </li>
      </ol>
    </article>
  );
}

export function Archive({ profile, name }: { profile: boolean; name: string }) {
  const [records, setRecords] = useState<Records | null>(null);
  const [error, setError] = useState(""),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    let current = true;
    setError("");
    api<Records>("records")
      .then((r) => {
        if (current) setRecords(r);
      })
      .catch((e) => {
        if (current) setError(e.message);
      });
    return () => {
      current = false;
    };
  }, [retry, profile]);

  return (
    <section className="page">
      <div className="page-banner">
        <div>
          <h1>{profile ? "Профіль" : "Рейтинг"}</h1>
          {!profile && (
            <p className="lead">Виграні партії учнів за весь час.</p>
          )}
        </div>
        <Object3D
          name={profile ? "backpack" : "trophy"}
          className="banner-3d"
          float
          eager
        />
      </div>

      {error ? (
        <div className="clay-card" role="alert">
          <p>{error}</p>
          <button className="secondary" onClick={() => setRetry(retry + 1)}>
            Повторити
          </button>
        </div>
      ) : !records ? (
        <p className="boot" role="status">
          Завантаження…
        </p>
      ) : profile ? (
        <>
          <div className="profile-pass">
            <span className="badge-slot" aria-hidden="true" />
            <div className="profile-pass-head">
              <span className="avatar avatar--lg">{name.trim().slice(0, 1)}</span>
              <div>
                <small>Учнівський пропуск гравця</small>
                <h2>{name}</h2>
              </div>
            </div>
            <div className="stats">
              {[
                ["Партії", records.stats.games],
                ["Перемоги", records.stats.wins],
                ["Нічиї", records.stats.draws],
              ].map(([k, v]) => (
                <div key={k}>
                  <strong>{v}</strong>
                  <small>{k}</small>
                </div>
              ))}
            </div>
          </div>

          <h2>Останні партії</h2>
          {!records.history.length ? (
            <p className="empty-box">
              Тут з’явиться результат вашої першої партії.
            </p>
          ) : (
            <div className="archive-list">
              {records.history.map((h) => (
                <div className="archive-row" key={h.code}>
                  <Object3D name={h.role} className="archive-3d" />
                  <span>
                    <b>{roles[h.role][0]}</b>
                    <small>
                      {new Date(h.ended * 1000).toLocaleDateString("uk-UA")} ·{" "}
                      {h.code}
                    </small>
                  </span>
                  <strong
                    className={
                      h.winner === "draw"
                        ? "tag-draw"
                        : h.won
                          ? "tag-win"
                          : "tag-loss"
                    }
                  >
                    {h.winner === "draw"
                      ? "Нічия"
                      : h.won
                        ? "Перемога"
                        : "Поразка"}
                  </strong>
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          {!records.leaders.length ? (
            <p className="empty-box">
              Перші гравці з’являться після завершення партії.
            </p>
          ) : (
            <ol className="leaders">
              {records.leaders.map((p, i) => (
                <li key={i} className={i < 3 ? `leader-top-${i + 1}` : undefined}>
                  <span className="leader-rank">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <b>{p.name}</b>
                  <strong>
                    {p.wins} / {p.games}
                  </strong>
                </li>
              ))}
            </ol>
          )}
          {!!records.leaders.length && (
            <small className="leaders-caption">Перемоги / зіграні партії</small>
          )}
        </>
      )}
    </section>
  );
}
