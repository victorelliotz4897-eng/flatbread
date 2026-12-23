import Head from "next/head";
import { useEffect, useRef, useState } from "react";
import SiteNav from "../components/SiteNav";
import {
  getConfiguredUsers,
  getPasswordForUser,
  hydrateUserRankingStateFromServer,
  getRankingSession,
  autoFillRankingForUser,
  submitRankingChoice,
  undoLastRankingChoice
} from "../utils/rankingStore";
import { getPlaceHintText } from "../utils/placeCallouts";
import styles from "../styles/Rankings.module.css";

function formatPlaceLine(place) {
  return place?.name || "";
}

function RankingList({ ranked = [], placedId }) {
  const placedRow = useRef(null);
  const position = placedId ? ranked.findIndex((place) => place.id === placedId) : -1;

  useEffect(() => {
    if (!placedRow.current) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    placedRow.current.scrollIntoView({
      block: "center",
      behavior: reducedMotion ? "instant" : "smooth"
    });
  }, [placedId]);

  return (
    <>
      <div role="status" aria-atomic="true">
        {position >= 0 && (
          <p className={styles.placement}>
            {ranked[position].name} landed at <strong>#{position + 1}</strong>
          </p>
        )}
      </div>
      <div className={styles.scoreboardWrap} role="list" aria-label="Place ranking">
        {ranked.map((place, index) => (
          <article
            key={place.id}
            ref={index === position ? placedRow : null}
            className={index === position ? styles.placedRow : styles.scoreRow}
            role="listitem"
          >
            <span className={styles.rankPill}>#{index + 1}</span>
            <span className={styles.scoreName}>{formatPlaceLine(place)}</span>
          </article>
        ))}
      </div>
    </>
  );
}

export default function RankingsPage() {
  const [selectedUserId, setSelectedUserId] = useState("");
  const [snapshot, setSnapshot] = useState(null);
  const [passwordInputs, setPasswordInputs] = useState({});
  const [authErrors, setAuthErrors] = useState({});
  const [activeAuthUserId, setActiveAuthUserId] = useState("");
  const [showConfetti, setShowConfetti] = useState(false);
  const [currentHint, setCurrentHint] = useState("");
  const prevPhaseRef = useRef("");

  const hasPassword = (userId) => (getPasswordForUser(userId) || "").length > 0;

  const users = getConfiguredUsers();
  const sortedUsers = [...users].sort((a, b) => a.name.localeCompare(b.name));

  const reloadUser = async (userId) => {
    setSelectedUserId(userId);
    try {
      const snapshotFromServer = await hydrateUserRankingStateFromServer(userId);
      setSnapshot(snapshotFromServer || getRankingSession(userId));
    } catch {
      setSnapshot(getRankingSession(userId));
    }
  };

  const handlePasswordChange = (userId, value) => {
    setPasswordInputs((prev) => ({ ...prev, [userId]: value }));
    setAuthErrors((prev) => {
      const next = { ...prev };
      delete next[userId];
      return next;
    });
  };

  const openAuthForUser = (userId) => {
    setActiveAuthUserId(userId);
    setAuthErrors({});
    if (!hasPassword(userId)) {
      void reloadUser(userId);
    }
  };

  const handleSeatSubmit = (event, userId) => {
    event.preventDefault();
    const expected = getPasswordForUser(userId);
    if (expected === undefined) {
      void reloadUser(userId);
      return;
    }
    const entered = (passwordInputs[userId] || "").trim().toLowerCase();

    if (entered !== expected) {
      setAuthErrors((prev) => ({ ...prev, [userId]: "Wrong password." }));
      return;
    }

    setAuthErrors((prev) => {
      const next = { ...prev };
      delete next[userId];
      return next;
    });

    void reloadUser(userId);
  };

  const choose = (direction) => {
    if (!selectedUserId) return;
    setCurrentHint("");
    const next = submitRankingChoice(selectedUserId, direction);
    const currentId = snapshot.currentPlace.id;
    const landed = next.ranked?.some((place) => place.id === currentId);
    setSnapshot(landed ? { ...next, placedId: currentId } : next);
  };

  const reverseLastDecision = () => {
    if (!selectedUserId) return;
    const next = undoLastRankingChoice(selectedUserId);
    setSnapshot(next);
  };

  const autoFillCurrentUser = () => {
    if (selectedUserId !== "victor") {
      return;
    }
    const next = autoFillRankingForUser(selectedUserId);
    setSnapshot(next);
  };

  const backToSeatSelection = () => {
    setSelectedUserId("");
    setSnapshot(null);
    setAuthErrors({});
    setPasswordInputs({});
    setActiveAuthUserId("");
  };

  useEffect(() => {
    if (!snapshot) {
      setShowConfetti(false);
      prevPhaseRef.current = "";
      return;
    }

    const phase = snapshot.phase;
    const shouldCelebrate = phase === "leaderboard" && prevPhaseRef.current === "game";
    if (shouldCelebrate) {
      setShowConfetti(true);
      const timeout = setTimeout(() => setShowConfetti(false), 6200);
      prevPhaseRef.current = phase;
      return () => clearTimeout(timeout);
    }

    if (phase !== "leaderboard") {
      setShowConfetti(false);
    }
    prevPhaseRef.current = phase;
    return undefined;
  }, [snapshot?.phase]);

  useEffect(() => {
    if (!snapshot || snapshot.phase !== "game") {
      setCurrentHint("");
      return;
    }
    const fallbackHint = getPlaceHintText(snapshot.currentPlace?.name);
    setCurrentHint(fallbackHint || "");
  }, [snapshot?.currentPlace?.id, snapshot?.mode, snapshot?.phase]);

  return (
    <>
      <Head>
        <title>Flatbread Night · Rankings</title>
        <meta
          name="description"
          content="Ranking flow for Flatbread Night — first-time setup and monthly insertions."
        />
      </Head>
      <SiteNav />
      <main className={styles.page}>
        <section className={styles.panel}>
          <p className={styles.badge} data-honor-trigger="true" role="button" tabIndex={0}>To honor</p>
          <h1>Full Ranking Mode</h1>
          {!selectedUserId ? (
            <div className={styles.userMenu}>
              <p className={styles.menuTitle}>FLATBREAD NIGHT</p>
              <p className={styles.menuSub}>— Select Your Seat —</p>
              <div className={styles.userMenuList}>
                {sortedUsers.map((user) => (
                  <div
                    key={user.id}
                    className={styles.userMenuItem}
                    role="button"
                    tabIndex={0}
                    onClick={() => openAuthForUser(user.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        openAuthForUser(user.id);
                      }
                    }}
                  >
                    <p className={styles.menuSeatName}>{user.name}</p>
                    <div className={styles.userMenuRow}>
                      {activeAuthUserId === user.id && hasPassword(user.id) ? (
                        <input
                          type="password"
                          className={styles.seatPassword}
                          placeholder="seat password"
                          aria-label={`Password for ${user.name}`}
                          value={passwordInputs[user.id] || ""}
                          onChange={(event) => handlePasswordChange(user.id, event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          handleSeatSubmit(event, user.id);
                        }
                      }}
                      autoComplete="off"
                          autoFocus
                        />
                      ) : null}
                    </div>
                    {authErrors[user.id] ? <p className={styles.authError}>{authErrors[user.id]}</p> : null}
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {snapshot ? (
            <div className={styles.stateWrap}>
              {selectedUserId === "victor" && (
                <button
                  type="button"
                  className={styles.pizzaSecretButton}
                  onClick={autoFillCurrentUser}
                  title="Auto-generate complete rankings for testing"
                  aria-label="Auto-generate complete rankings for testing"
                >
                  🍕
                </button>
              )}

              {snapshot.phase === "empty" ? (
                <p className={styles.lead}>No places are available yet.</p>
              ) : null}

              {snapshot.phase === "game" ? (
                <div className={styles.gameWrap}>
                  <p className={styles.lead}>
                    Full Ranking Mode
                  </p>
                  <h2>{snapshot.userName}</h2>
                  <p className={styles.progressText}>
                    Ranking {snapshot.progressCurrent} / {snapshot.progressTarget}
                  </p>
                  <div className={styles.progressBar} aria-hidden="true">
                    <span
                      className={styles.progressFill}
                      style={{
                        width: `${Math.min(100, (snapshot.progressCurrent / snapshot.progressTarget) * 100)}%`
                      }}
                    />
                  </div>
                  <p className={styles.currentPlace}>{formatPlaceLine(snapshot.currentPlace)}</p>
                  {snapshot.placedId && currentHint && (
                    <p className={styles.placeHintText}>{currentHint}</p>
                  )}
                  <div className={styles.decisionRow}>
                    <button
                      type="button"
                      className={styles.choiceButton}
                      onClick={() => choose("above")}
                    >
                      Above {snapshot.comparePlace?.name}
                    </button>
                    <button
                      type="button"
                      className={styles.choiceButton}
                      onClick={() => choose("below")}
                    >
                      Below {snapshot.comparePlace?.name}
                    </button>
                  </div>
                  <button
                    type="button"
                    className={`${styles.textButton} ${styles.pizzaUndoButton}`}
                    onClick={reverseLastDecision}
                    disabled={!snapshot.canUndo}
                  >
                    Reverse prior decision
                  </button>
                  <div className={styles.leaderboard} aria-label="Current ranking preview">
                    <p className={styles.lead}>Current ranking order</p>
                    <RankingList ranked={snapshot.ranked} placedId={snapshot.placedId} />
                  </div>
                  <button
                    type="button"
                    className={styles.textButton}
                    onClick={backToSeatSelection}
                  >
                    Back to prior rankings
                  </button>
                  {currentHint && !snapshot.placedId ? (
                    <div
                      className={styles.placeHintBackdrop}
                      onClick={() => setCurrentHint("")}
                    >
                      <div
                        className={styles.placeHintCard}
                        onClick={(event) => event.stopPropagation()}
                      >
                        <p className={styles.currentPlace}>{snapshot.currentPlace?.name}</p>
                        <p className={styles.placeHintText}>{currentHint}</p>
                        <button
                          type="button"
                          className={styles.choiceButton}
                          onClick={() => setCurrentHint("")}
                        >
                          Continue
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {snapshot.phase === "leaderboard" ? (
                <div className={styles.leaderboard}>
                    {showConfetti ? (
                    <div className={styles.pizzaConfetti} aria-hidden="true">
                      {Array.from({ length: 56 }).map((_, index) => {
                        const left = `${(index * 2.8 + 1.5) % 100}%`;
                        const delay = (index % 8) * 0.16;
                        const duration = 4.2 + (index % 7) * 0.28;
                        const rotation = (index * 29) % 360;
                        const size = 22 + (index % 7);
                        const spin = (index % 2 === 0 ? 1 : -1) * ((index * 47) % 540);
                        return (
                          <span
                            key={index}
                            className={styles.pizzaSlice}
                            style={{
                              left,
                              animationDelay: `${delay}s`,
                              animationDuration: `${duration}s`,
                              ["--pizza-rotation"]: `${rotation}deg`,
                              ["--pizza-spin"]: `${spin}deg`,
                              fontSize: `${size}px`
                            }}
                          >
                            🍕
                          </span>
                        );
                      })}
                    </div>
                  ) : null}
                  <h2>{snapshot.userName}</h2>
                  <p className={styles.lead}>RETRO LEADERBOARD</p>
                  <RankingList ranked={snapshot.ranked} placedId={snapshot.placedId} />
                  <div className={styles.footerButtons}>
                    <button
                      type="button"
                      className={styles.textButton}
                      onClick={backToSeatSelection}
                    >
                      Back to prior rankings
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </section>
      </main>
    </>
  );
}
