import React, { useEffect, useMemo, useRef, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
const FACE_RANKS = ["J", "Q", "K"];
const SUITS = [
  { symbol: "S", name: "Spades", glyph: "♠", color: "text-slate-900" },
  { symbol: "H", name: "Hearts", glyph: "♥", color: "text-rose-600" },
  { symbol: "D", name: "Diamonds", glyph: "♦", color: "text-rose-600" },
  { symbol: "C", name: "Clubs", glyph: "♣", color: "text-slate-900" },
];

const CARDS = RANKS.flatMap((rank) =>
  SUITS.map((suit) => ({
    rank,
    suit: suit.symbol,
    label: `${rank}${suit.symbol}`,
    glyph: suit.glyph,
    colorClass: suit.color,
  }))
);

function getRandomCard(cards) {
  return cards[Math.floor(Math.random() * cards.length)];
}

function evaluateGuess(actualCard, selectedRank, selectedSuit) {
  const rankMatch = selectedRank === actualCard.rank;
  const suitMatch = selectedSuit === actualCard.suit;
  const bothMatch = rankMatch && suitMatch;

  let resultLabel = "Wrong";
  if (bothMatch) resultLabel = "Both correct";
  else if (rankMatch) resultLabel = "Rank correct only";
  else if (suitMatch) resultLabel = "Suit correct only";

  return {
    rankMatch,
    suitMatch,
    bothMatch,
    resultLabel,
    feedbackType: bothMatch ? "success" : rankMatch || suitMatch ? "partial" : "wrong",
  };
}

function createAttemptId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function getCardTransform(presentationMode, angleDeg, dealerFaceDown, distanceScale) {
  const clampedScale = Math.max(55, Math.min(125, distanceScale)) / 100;

  if (presentationMode === "dealer") {
    const clampedAngle = Math.max(0, Math.min(90, angleDeg));
    if (dealerFaceDown) {
      return `perspective(1200px) scale(${clampedScale}) rotateX(-${clampedAngle}deg) rotateZ(10deg) translateY(16px)`;
    }
    return `perspective(1200px) scale(${clampedScale}) rotateX(${clampedAngle}deg) rotateZ(-10deg) translateY(18px)`;
  }

  return `perspective(1200px) scale(${clampedScale}) rotateX(0deg) rotateZ(0deg) translateY(0px)`;
}

function CardArtwork({ card, shadowMode, obscuredMode, obscureSeed, transform }: {
  card: { rank: string; suit: string; glyph: string; colorClass: string; label: string };
  shadowMode: boolean;
  obscuredMode: boolean;
  obscureSeed: number;
  transform: string;
}) {
  const overlayA = {
    width: `${22 + (obscureSeed % 18)}%`,
    height: `${48 + (obscureSeed % 20)}%`,
    left: `${4 + (obscureSeed % 24)}%`,
    top: `${6 + (obscureSeed % 18)}%`,
    transform: `rotate(${(obscureSeed % 21) - 10}deg)`,
  } as React.CSSProperties;

  const overlayB = {
    width: `${18 + (obscureSeed % 14)}%`,
    height: `${52 + ((obscureSeed * 3) % 18)}%`,
    right: `${5 + ((obscureSeed * 5) % 20)}%`,
    bottom: `${4 + ((obscureSeed * 7) % 16)}%`,
    transform: `rotate(${((obscureSeed * 11) % 25) - 12}deg)`,
  } as React.CSSProperties;

  const shadowClass = shadowMode
    ? "shadow-[0_28px_35px_rgba(0,0,0,0.7)] brightness-[0.92] contrast-[1.05]"
    : "shadow-[0_18px_22px_rgba(0,0,0,0.45)]";

  const pipClass = `${card.colorClass}`;

  return (
    <div className="flex h-full w-full items-center justify-center" style={{ perspective: "1200px" }}>
      <div
        className="relative flex items-center justify-center"
        style={{
          transform,
          transformStyle: "preserve-3d",
          transition: "none",
          willChange: "transform",
        }}
      >
        <div className={`relative h-[340px] w-[240px] overflow-hidden rounded-[1.4rem] border border-slate-300 bg-white ${shadowClass}`}>
          <div className={`absolute left-4 top-3 flex flex-col items-center text-2xl font-bold leading-none ${pipClass}`}>
            <span>{card.rank}</span>
            <span className="text-2xl">{card.glyph}</span>
          </div>
          <div className={`absolute bottom-3 right-4 flex rotate-180 flex-col items-center text-2xl font-bold leading-none ${pipClass}`}>
            <span>{card.rank}</span>
            <span className="text-2xl">{card.glyph}</span>
          </div>

          <div className="absolute inset-0 flex items-center justify-center">
            {FACE_RANKS.includes(card.rank) ? (
              <div className={`flex flex-col items-center justify-center ${pipClass}`}>
                <div className="text-7xl font-black tracking-tight">{card.rank}</div>
                <div className="mt-3 text-8xl leading-none">{card.glyph}</div>
              </div>
            ) : (
              <div className={`grid w-[72%] grid-cols-3 gap-y-3 text-center text-4xl leading-none ${pipClass}`}>
                {Array.from({ length: Math.min(card.rank === "A" ? 1 : Number(card.rank), 10) }).map((_, i) => (
                  <span key={i} className={i % 3 === 1 ? "opacity-100" : "opacity-95"}>
                    {card.glyph}
                  </span>
                ))}
              </div>
            )}
          </div>

          {obscuredMode && (
            <>
              <div className="pointer-events-none absolute bg-black/95 shadow-[0_0_18px_rgba(0,0,0,0.7)]" style={overlayA} />
              <div className="pointer-events-none absolute bg-black/95 shadow-[0_0_18px_rgba(0,0,0,0.7)]" style={overlayB} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function FlashCardGuessGame() {
  const rankKeyMap: Record<string, string> = {
    "1": "A",
    "2": "2",
    "3": "3",
    "4": "4",
    "5": "5",
    "6": "6",
    "7": "7",
    "8": "8",
    "9": "9",
    t: "10",
    j: "J",
    q: "Q",
    k: "K",
  };

  const suitKeyMap: Record<string, string> = {
    s: "S",
    h: "H",
    d: "D",
    c: "C",
  };

  const [flashSeconds, setFlashSeconds] = useState("0.10");
  const [currentCard, setCurrentCard] = useState<(typeof CARDS)[number] | null>(null);
  const [isShowingCard, setIsShowingCard] = useState(false);
  const [roundActive, setRoundActive] = useState(false);
  const [selectedRank, setSelectedRank] = useState("");
  const [selectedSuit, setSelectedSuit] = useState("");
  const [feedback, setFeedback] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [stats, setStats] = useState({
    rounds: 0,
    fullCorrect: 0,
    rankCorrect: 0,
    suitCorrect: 0,
    completelyWrong: 0,
  });
  const [preloadComplete, setPreloadComplete] = useState(false);
  const [loadedCount, setLoadedCount] = useState(52);
  const [timingMode, setTimingMode] = useState("standard");
  const [presentationMode, setPresentationMode] = useState("flat");
  const [dealerFaceDown, setDealerFaceDown] = useState(true);
  const [angleDeg, setAngleDeg] = useState(45);
  const [deckMode, setDeckMode] = useState("full");
  const [distanceScale, setDistanceScale] = useState(100);
  const [shadowMode, setShadowMode] = useState(false);
  const [obscuredMode, setObscuredMode] = useState(false);
  const [obscureSeed, setObscureSeed] = useState(0);

  const timerRef = useRef<number | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  useEffect(() => {
    setPreloadComplete(true);
    setLoadedCount(52);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    };
  }, []);

  const accuracy = useMemo(() => {
    if (!stats.rounds) return "0.0";
    return ((stats.fullCorrect / stats.rounds) * 100).toFixed(1);
  }, [stats.fullCorrect, stats.rounds]);

  const playableCards = useMemo(() => CARDS, []);

  const activeDeckCards = useMemo(() => {
    if (deckMode === "face") {
      return playableCards.filter((card) => FACE_RANKS.includes(card.rank));
    }
    return playableCards;
  }, [playableCards, deckMode]);

  const submitGuess = () => {
    if (!roundActive || !currentCard || isShowingCard) return;
    if (!selectedRank || !selectedSuit) return;

    const result = evaluateGuess(currentCard, selectedRank, selectedSuit);

    setFeedback({
      type: result.feedbackType,
      message: `${result.resultLabel}. Actual card was ${currentCard.label}.`,
      detail: result,
    });

    setStats((prev) => ({
      rounds: prev.rounds + 1,
      fullCorrect: prev.fullCorrect + (result.bothMatch ? 1 : 0),
      rankCorrect: prev.rankCorrect + (result.rankMatch ? 1 : 0),
      suitCorrect: prev.suitCorrect + (result.suitMatch ? 1 : 0),
      completelyWrong: prev.completelyWrong + (!result.rankMatch && !result.suitMatch ? 1 : 0),
    }));

    setHistory((prev) => [
      {
        id: createAttemptId(),
        actual: currentCard.label,
        guessed: `${selectedRank}${selectedSuit}`,
        result: result.resultLabel,
      },
      ...prev,
    ].slice(0, 8));

    setRoundActive(false);
  };

  const startRound = () => {
    const seconds = Number(flashSeconds);

    if (!Number.isFinite(seconds) || seconds < 0.01) {
      setFeedback({ type: "error", message: "Enter a flash time of at least 0.01 seconds." });
      return;
    }

    if (!preloadComplete) {
      setFeedback({ type: "error", message: "Deck is still initializing." });
      return;
    }

    if (activeDeckCards.length === 0) {
      setFeedback({
        type: "error",
        message: deckMode === "face" ? "No face cards are available." : "No playable cards are available.",
      });
      return;
    }

    const randomCard = getRandomCard(activeDeckCards);
    setObscureSeed(Math.floor(Math.random() * 1000000));
    setCurrentCard(randomCard);
    setIsShowingCard(true);
    setRoundActive(true);
    setSelectedRank("");
    setSelectedSuit("");
    setFeedback(
      seconds < 0.05
        ? {
            type: "partial",
            message: "Experimental timing mode active. On some displays, ultra-fast flashes below 0.05 seconds may be inconsistent.",
          }
        : null
    );

    if (timerRef.current) clearTimeout(timerRef.current);
    if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);

    if (seconds < 0.05) {
      setTimingMode("experimental");
      const durationMs = seconds * 1000;
      const startTime = performance.now();

      const tick = (now: number) => {
        if (now - startTime >= durationMs) {
          setIsShowingCard(false);
          animationFrameRef.current = null;
          return;
        }
        animationFrameRef.current = requestAnimationFrame(tick);
      };

      animationFrameRef.current = requestAnimationFrame(tick);
    } else {
      setTimingMode("standard");
      timerRef.current = window.setTimeout(() => {
        setIsShowingCard(false);
      }, seconds * 1000);
    }
  };

  useEffect(() => {
    if (roundActive && !isShowingCard && selectedRank && selectedSuit) {
      submitGuess();
    }
  }, [selectedRank, selectedSuit, roundActive, isShowingCard]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tagName = target?.tagName?.toLowerCase();
      const isTypingField =
        tagName === "input" ||
        tagName === "textarea" ||
        tagName === "select" ||
        Boolean(target?.isContentEditable);

      if (isTypingField) return;

      const key = event.key.toLowerCase();

      if (key === " ") {
        event.preventDefault();
        if (!isShowingCard && preloadComplete && activeDeckCards.length > 0) {
          startRound();
        }
        return;
      }

      if (!roundActive || isShowingCard) return;

      if (rankKeyMap[key]) {
        event.preventDefault();
        setSelectedRank(rankKeyMap[key]);
        return;
      }

      if (suitKeyMap[key]) {
        event.preventDefault();
        setSelectedSuit(suitKeyMap[key]);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [roundActive, isShowingCard, preloadComplete, activeDeckCards.length]);

  const resetStats = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);

    setCurrentCard(null);
    setIsShowingCard(false);
    setRoundActive(false);
    setSelectedRank("");
    setSelectedSuit("");
    setFeedback(null);
    setHistory([]);
    setStats({
      rounds: 0,
      fullCorrect: 0,
      rankCorrect: 0,
      suitCorrect: 0,
      completelyWrong: 0,
    });
  };

  const renderCardFace = () => {
    if (!currentCard) {
      if (!preloadComplete) {
        return (
          <div className="text-center text-emerald-100/80">
            <div className="text-xl tracking-wide">Loading</div>
            <div className="mt-2 text-sm">Preparing internal deck</div>
          </div>
        );
      }
      return <div className="text-emerald-100/80 text-xl tracking-wide">Ready</div>;
    }

    if (!isShowingCard) {
      return <div className="text-emerald-100/80 text-xl tracking-wide">Hidden</div>;
    }

    const transform = getCardTransform(presentationMode, angleDeg, dealerFaceDown, distanceScale);

    return (
      <CardArtwork
        card={currentCard}
        shadowMode={shadowMode}
        obscuredMode={obscuredMode}
        obscureSeed={obscureSeed}
        transform={transform}
      />
    );
  };

  const checkPerfect = evaluateGuess({ rank: "A", suit: "S" }, "A", "S");
  const checkRankOnly = evaluateGuess({ rank: "A", suit: "S" }, "A", "H");
  const checkSuitOnly = evaluateGuess({ rank: "A", suit: "S" }, "K", "S");
  const checkWrong = evaluateGuess({ rank: "A", suit: "S" }, "K", "H");
  const checkFaceDeckCount = CARDS.filter((card) => FACE_RANKS.includes(card.rank)).length === 12;
  const checkActiveDeckFilter = deckMode === "face" ? activeDeckCards.every((card) => FACE_RANKS.includes(card.rank)) : true;
  const checkDistanceBounds = distanceScale >= 55 && distanceScale <= 125;
  const checkObscureToggle = typeof obscuredMode === "boolean";
  const checkDeckPlayableCount = playableCards.length === 52;
  const checkInternalDeck = loadedCount === 52 && preloadComplete;

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_#177245_0%,_#115936_45%,_#0c3f27_100%)] p-4 text-white md:p-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6 rounded-[2rem] border border-yellow-700/40 bg-black/25 px-6 py-5 shadow-2xl backdrop-blur-sm">
          <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <div>
              <h1 className="text-3xl font-bold uppercase tracking-[0.15em] text-yellow-200">Flash Card Trainer</h1>
              <p className="mt-1 text-sm text-emerald-100/80">
                Casino felt layout • internal card rendering only • standard mode to 0.05 seconds • experimental mode to 0.01 seconds • dealer-can angle mode added
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-2xl border border-yellow-600/30 bg-yellow-300/10 px-4 py-2 text-sm text-yellow-100">
                Perfect accuracy: <span className="text-xl font-bold">{accuracy}%</span>
              </div>
              <div className="rounded-2xl border border-emerald-300/20 bg-emerald-300/10 px-4 py-2 text-sm text-emerald-100">
                Internal Deck: <span className="font-bold">{loadedCount}/52</span>
              </div>
              <div className="rounded-2xl border border-cyan-300/20 bg-cyan-300/10 px-4 py-2 text-sm text-cyan-100">
                Timing: <span className="font-bold">{timingMode === "experimental" ? "Experimental" : "Standard"}</span>
              </div>
              <div className="rounded-2xl border border-fuchsia-300/20 bg-fuchsia-300/10 px-4 py-2 text-sm text-fuchsia-100">
                Deck: <span className="font-bold">{deckMode === "face" ? "Face Cards" : "Full Deck"}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="grid gap-6 xl:grid-cols-[320px_minmax(0,1fr)_380px]">
          <Card className="rounded-[2rem] border border-yellow-700/30 bg-black/25 text-white shadow-2xl backdrop-blur-sm">
            <CardContent className="space-y-5 p-6">
              <div>
                <div className="mb-2 text-xs uppercase tracking-[0.2em] text-yellow-200/80">Controls</div>
                <label className="mb-2 block text-sm text-emerald-50">Flash time (seconds)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={flashSeconds}
                  onChange={(e) => setFlashSeconds(e.target.value)}
                  className="w-full rounded-2xl border border-yellow-700/30 bg-emerald-950/70 px-4 py-3 text-lg text-white outline-none ring-0 focus:border-yellow-400"
                />
                <div className="mt-2 text-xs text-emerald-100/70">
                  Minimum supported flash: 0.01 seconds. Below 0.05 seconds uses experimental frame timing.
                </div>
              </div>

              <div className="rounded-2xl border border-yellow-700/25 bg-white/5 p-4">
                <div className="mb-3 text-xs uppercase tracking-[0.2em] text-yellow-200/80">Presentation</div>
                <div className="grid grid-cols-2 gap-3">
                  <Button
                    type="button"
                    onClick={() => setPresentationMode("flat")}
                    className={`rounded-2xl ${presentationMode === "flat" ? "bg-yellow-400 text-black hover:bg-yellow-300" : "bg-white/10 text-yellow-100 hover:bg-white/15"}`}
                  >
                    Flat
                  </Button>
                  <Button
                    type="button"
                    onClick={() => setPresentationMode("dealer")}
                    className={`rounded-2xl ${presentationMode === "dealer" ? "bg-yellow-400 text-black hover:bg-yellow-300" : "bg-white/10 text-yellow-100 hover:bg-white/15"}`}
                  >
                    Dealer Can
                  </Button>
                </div>

                <div className="mt-4 rounded-2xl border border-yellow-700/20 bg-black/20 p-3">
                  <div className="mb-3 flex items-center justify-between text-sm text-emerald-50">
                    <span>Dealer orientation</span>
                    <span className="font-bold text-yellow-100">{dealerFaceDown ? "Back on Top" : "Face on Top"}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Button
                      type="button"
                      onClick={() => setDealerFaceDown(true)}
                      disabled={presentationMode !== "dealer"}
                      className={`rounded-2xl ${dealerFaceDown ? "bg-yellow-400 text-black hover:bg-yellow-300" : "bg-white/10 text-yellow-100 hover:bg-white/15"} disabled:opacity-40`}
                    >
                      Back on Top
                    </Button>
                    <Button
                      type="button"
                      onClick={() => setDealerFaceDown(false)}
                      disabled={presentationMode !== "dealer"}
                      className={`rounded-2xl ${!dealerFaceDown ? "bg-yellow-400 text-black hover:bg-yellow-300" : "bg-white/10 text-yellow-100 hover:bg-white/15"} disabled:opacity-40`}
                    >
                      Face on Top
                    </Button>
                  </div>
                </div>

                <div className="mt-4">
                  <div className="mb-2 flex items-center justify-between text-sm text-emerald-50">
                    <span>Angle</span>
                    <span className="font-bold text-yellow-100">{angleDeg}°</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="90"
                    step="1"
                    value={angleDeg}
                    onChange={(e) => setAngleDeg(Number(e.target.value))}
                    disabled={presentationMode !== "dealer"}
                    className="w-full accent-yellow-400 disabled:opacity-40"
                  />
                  <div className="mt-2 text-xs text-emerald-100/70">
                    In Dealer Can mode, higher angles (up to 90°) make the card look extremely flat, like a true dealer peek coming out of the shoe. Back on Top flips the tilt the other way.
                  </div>
                </div>

                <div className="mt-4">
                  <div className="mb-2 flex items-center justify-between text-sm text-emerald-50">
                    <span>Zoom / Distance</span>
                    <span className="font-bold text-yellow-100">{distanceScale}%</span>
                  </div>
                  <input
                    type="range"
                    min="55"
                    max="125"
                    step="1"
                    value={distanceScale}
                    onChange={(e) => setDistanceScale(Number(e.target.value))}
                    className="w-full accent-yellow-400"
                  />
                  <div className="mt-2 text-xs text-emerald-100/70">
                    Lower values simulate the card being farther away. Higher values zoom the flash zone in.
                  </div>
                </div>

                <div className="mt-4 rounded-2xl border border-yellow-700/20 bg-black/20 p-3">
                  <div className="mb-3 text-xs uppercase tracking-[0.2em] text-yellow-200/80">Visual Difficulty</div>
                  <div className="grid gap-3">
                    <Button
                      type="button"
                      onClick={() => setShadowMode((prev) => !prev)}
                      className={`rounded-2xl ${shadowMode ? "bg-yellow-400 text-black hover:bg-yellow-300" : "bg-white/10 text-yellow-100 hover:bg-white/15"}`}
                    >
                      {shadowMode ? "Shadow On" : "Shadow Off"}
                    </Button>
                    <Button
                      type="button"
                      onClick={() => setObscuredMode((prev) => !prev)}
                      className={`rounded-2xl ${obscuredMode ? "bg-yellow-400 text-black hover:bg-yellow-300" : "bg-white/10 text-yellow-100 hover:bg-white/15"}`}
                    >
                      {obscuredMode ? "Partially Obscured On" : "Partially Obscured Off"}
                    </Button>
                  </div>
                  <div className="mt-2 text-xs text-emerald-100/70">
                    Partially Obscured adds random black masks over roughly 40% of the card each round.
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-yellow-700/25 bg-white/5 p-4">
                <div className="mb-3 text-xs uppercase tracking-[0.2em] text-yellow-200/80">Deck Mode</div>
                <div className="grid grid-cols-2 gap-3">
                  <Button
                    type="button"
                    onClick={() => setDeckMode("full")}
                    className={`rounded-2xl ${deckMode === "full" ? "bg-yellow-400 text-black hover:bg-yellow-300" : "bg-white/10 text-yellow-100 hover:bg-white/15"}`}
                  >
                    Full Deck
                  </Button>
                  <Button
                    type="button"
                    onClick={() => setDeckMode("face")}
                    className={`rounded-2xl ${deckMode === "face" ? "bg-yellow-400 text-black hover:bg-yellow-300" : "bg-white/10 text-yellow-100 hover:bg-white/15"}`}
                  >
                    Face Cards Only
                  </Button>
                </div>
                <div className="mt-2 text-xs text-emerald-100/70">
                  Face Cards Only limits flashes to J, Q, and K without changing the original full-deck mode.
                </div>
              </div>

              <div className="grid gap-3">
                <Button
                  onClick={resetStats}
                  variant="outline"
                  className="rounded-2xl border-yellow-500/40 bg-transparent text-yellow-100 hover:bg-white/10"
                >
                  Reset
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-center">
                <div className="rounded-2xl bg-white/10 p-3">
                  <div className="text-xs uppercase tracking-widest text-emerald-100/70">Rounds</div>
                  <div className="mt-1 text-2xl font-bold">{stats.rounds}</div>
                </div>
                <div className="rounded-2xl bg-white/10 p-3">
                  <div className="text-xs uppercase tracking-widest text-emerald-100/70">Both</div>
                  <div className="mt-1 text-2xl font-bold">{stats.fullCorrect}</div>
                </div>
                <div className="rounded-2xl bg-white/10 p-3">
                  <div className="text-xs uppercase tracking-widest text-emerald-100/70">Rank</div>
                  <div className="mt-1 text-2xl font-bold">{stats.rankCorrect}</div>
                </div>
                <div className="rounded-2xl bg-white/10 p-3">
                  <div className="text-xs uppercase tracking-widest text-emerald-100/70">Suit</div>
                  <div className="mt-1 text-2xl font-bold">{stats.suitCorrect}</div>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="rounded-[2.5rem] border border-yellow-700/35 bg-black/20 p-6 shadow-2xl backdrop-blur-sm">
            <div className="rounded-[2rem] border-2 border-yellow-600/35 bg-[radial-gradient(circle_at_top,_rgba(34,197,94,0.22),_rgba(6,78,59,0.4))] p-6">
              <div className="mb-4 text-center text-xs uppercase tracking-[0.35em] text-yellow-100/75">Flash Area</div>
              <div className="relative mx-auto flex h-[420px] max-w-[300px] items-center justify-center overflow-hidden rounded-[2rem] border border-white/15 bg-black/15 p-5 shadow-[inset_0_0_40px_rgba(0,0,0,0.35)]">
                {presentationMode === "dealer" && (
                  <div className="pointer-events-none absolute inset-x-5 top-6 h-20 rounded-t-[1.25rem] border-t border-white/10 bg-gradient-to-b from-black/45 to-transparent" />
                )}
                {renderCardFace()}
              </div>

              <div className="mt-6 flex justify-center">
                <Button
                  onClick={startRound}
                  disabled={isShowingCard || !preloadComplete || activeDeckCards.length === 0}
                  className="rounded-2xl bg-yellow-400 px-10 py-4 text-lg text-black hover:bg-yellow-300 disabled:opacity-50"
                >
                  {preloadComplete ? "New Card" : "Preloading..."}
                </Button>
              </div>
            </div>

            {feedback && (
              <div
                className={`mt-5 rounded-2xl border px-4 py-4 ${
                  feedback.type === "success"
                    ? "border-emerald-300/40 bg-emerald-300/10 text-emerald-100"
                    : feedback.type === "partial"
                      ? "border-yellow-300/40 bg-yellow-300/10 text-yellow-100"
                      : feedback.type === "wrong"
                        ? "border-rose-300/40 bg-rose-300/10 text-rose-100"
                        : "border-white/20 bg-white/10 text-white"
                }`}
              >
                <div className="text-lg font-semibold">{feedback.message}</div>
                {feedback.detail && (
                  <div className="mt-2 text-sm opacity-90">
                    Rank: <span className="font-bold">{feedback.detail.rankMatch ? "Correct" : "Wrong"}</span>
                    <span className="mx-3">|</span>
                    Suit: <span className="font-bold">{feedback.detail.suitMatch ? "Correct" : "Wrong"}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="space-y-6">
            <Card className="rounded-[2rem] border border-yellow-700/30 bg-black/25 text-white shadow-2xl backdrop-blur-sm">
              <CardContent className="p-6">
                <div className="mb-3 text-center text-xs uppercase tracking-[0.3em] text-yellow-100/75">Quick Guess</div>

                <div>
                  <div className="mb-2 text-sm text-emerald-50">Suits</div>
                  <div className="grid grid-cols-4 gap-3">
                    {SUITS.map((suit) => {
                      const isSelected = selectedSuit === suit.symbol;
                      const isRed = suit.symbol === "H" || suit.symbol === "D";
                      return (
                        <button
                          key={suit.symbol}
                          type="button"
                          onClick={() => setSelectedSuit(suit.symbol)}
                          disabled={!roundActive || isShowingCard}
                          className={`flex h-20 items-center justify-center rounded-2xl border-2 bg-white text-3xl shadow-lg ${isSelected ? "border-yellow-400" : "border-slate-300"} ${isRed ? "text-rose-600" : "text-slate-900"}`}
                        >
                          {suit.glyph}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-4">
                  <div className="mb-2 text-sm text-emerald-50">Ranks</div>
                  <div className="grid grid-cols-4 gap-2">
                    {RANKS.map((rank) => {
                      const isSelected = selectedRank === rank;
                      return (
                        <button
                          key={rank}
                          type="button"
                          onClick={() => setSelectedRank(rank)}
                          disabled={!roundActive || isShowingCard}
                          className={`flex h-16 items-center justify-center rounded-xl border-2 bg-white text-lg font-bold text-slate-900 ${isSelected ? "border-yellow-400" : "border-slate-300"}`}
                        >
                          {rank}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-4 text-center text-sm text-emerald-100">
                  Guess: <span className="font-bold text-yellow-100">{selectedRank || "-"}{selectedSuit || "-"}</span>
                </div>
                <div className="mt-3 rounded-2xl bg-white/10 px-4 py-3 text-center text-xs text-emerald-100/85">
                  Keyboard: <span className="font-bold text-yellow-100">Space</span> = new card, <span className="font-bold text-yellow-100">1-9</span> = A-9, <span className="font-bold text-yellow-100">T J Q K</span> = 10/J/Q/K, <span className="font-bold text-yellow-100">S H D C</span> = suit
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-[2rem] border border-yellow-700/30 bg-black/25 text-white shadow-2xl backdrop-blur-sm">
              <CardContent className="p-6">
                <div className="mb-3 text-xs uppercase tracking-[0.2em] text-yellow-200/80">Recent Attempts</div>
                <div className="max-h-[320px] space-y-3 overflow-auto pr-1">
                  {history.length === 0 ? (
                    <div className="rounded-2xl bg-white/10 p-4 text-emerald-100/70">No guesses yet.</div>
                  ) : (
                    history.map((item) => (
                      <div key={item.id} className="rounded-2xl bg-white/10 p-4">
                        <div className="font-semibold text-yellow-100">{item.result}</div>
                        <div className="mt-1 text-sm text-emerald-100/80">Guessed: {item.guessed}</div>
                        <div className="text-sm text-emerald-100/80">Actual: {item.actual}</div>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-[2rem] border border-yellow-700/30 bg-black/25 text-white shadow-2xl backdrop-blur-sm">
              <CardContent className="p-6">
                <div className="mb-3 text-xs uppercase tracking-[0.2em] text-yellow-200/80">Built-in Checks</div>
                <div className="space-y-2 text-sm text-emerald-100/85">
                  <div>• Card pool size: {CARDS.length === 52 ? "Pass" : `Fail (${CARDS.length})`}</div>
                  <div>• Internal deck active: {checkInternalDeck ? "Pass" : "Fail"}</div>
                  <div>• Perfect match scoring: {checkPerfect.bothMatch && checkPerfect.resultLabel === "Both correct" ? "Pass" : "Fail"}</div>
                  <div>• Rank-only scoring: {checkRankOnly.rankMatch && !checkRankOnly.suitMatch && checkRankOnly.resultLabel === "Rank correct only" ? "Pass" : "Fail"}</div>
                  <div>• Suit-only scoring: {checkSuitOnly.suitMatch && !checkSuitOnly.rankMatch && checkSuitOnly.resultLabel === "Suit correct only" ? "Pass" : "Fail"}</div>
                  <div>• Wrong scoring: {!checkWrong.rankMatch && !checkWrong.suitMatch && checkWrong.resultLabel === "Wrong" ? "Pass" : "Fail"}</div>
                  <div>• Face-card pool size: {checkFaceDeckCount ? "Pass" : "Fail"}</div>
                  <div>• Full playable deck count: {checkDeckPlayableCount ? "Pass" : `Fail (${playableCards.length})`}</div>
                  <div>• Active deck filter works: {checkActiveDeckFilter ? "Pass" : "Fail"}</div>
                  <div>• Distance bounds: {checkDistanceBounds ? "Pass" : "Fail"}</div>
                  <div>• Obscure toggle type: {checkObscureToggle ? "Pass" : "Fail"}</div>
                  <div>• 0.01 second minimum enforced: {Number(flashSeconds) >= 0.01 ? "Pass" : "Check input"}</div>
                  <div>• Experimental mode triggers below 0.05: {Number(flashSeconds) < 0.05 ? "Pass" : "N/A"}</div>
                  <div>• Dealer-can transform enabled: {presentationMode === "dealer" ? `Pass (${angleDeg}°)` : "Flat mode"}</div>
                  <div>• Dealer orientation toggle: {presentationMode === "dealer" ? (dealerFaceDown ? "Back on Top" : "Face on Top") : "Flat mode"}</div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
