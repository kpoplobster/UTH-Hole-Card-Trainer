import React, { useMemo, useState } from "react";

const RANKS = ["2", "3", "4", "5", "6", "7", "8", "9", "T", "J", "Q", "K", "A"];
const SUITS = ["s", "h", "d", "c"];
const SUIT_SYMBOL = { s: "♠", h: "♥", d: "♦", c: "♣" };
const SUIT_COLOR = { s: "text-slate-100", c: "text-slate-100", h: "text-red-300", d: "text-red-300" };
const CARD_BACK_URL = "https://deckofcardsapi.com/static/img/back.png";

function getCardImageUrl(card) {
  const rankMap = { A: "A", K: "K", Q: "Q", J: "J", T: "0" };
  const suitMap = { s: "S", h: "H", d: "D", c: "C" };
  const rank = rankMap[card.rank] || card.rank;
  const suit = suitMap[card.suit];
  return `https://deckofcardsapi.com/static/img/${rank}${suit}.png`;
}
const RANK_VALUE = Object.fromEntries(RANKS.map((r, i) => [r, i + 2]));
const HAND_LABELS = [
  "High Card",
  "One Pair",
  "Two Pair",
  "Trips",
  "Straight",
  "Flush",
  "Full House",
  "Quads",
  "Straight Flush",
];

function makeDeck() {
  const deck = [];
  for (const r of RANKS) for (const s of SUITS) deck.push({ rank: r, suit: s, id: `${r}${s}` });
  return deck;
}

function shuffle(deck) {
  const arr = [...deck];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function sortDesc(nums) {
  return [...nums].sort((a, b) => b - a);
}

function cardLabel(card) {
  return `${card.rank}${SUIT_SYMBOL[card.suit]}`;
}

function cardTextArray(cards) {
  return cards.map(cardLabel).join(" ");
}

function combinations2(arr) {
  const out = [];
  for (let i = 0; i < arr.length; i++) {
    for (let j = i + 1; j < arr.length; j++) {
      out.push([arr[i], arr[j]]);
    }
  }
  return out;
}

function evaluate5(cards) {
  const ranks = sortDesc(cards.map((c) => RANK_VALUE[c.rank]));
  const counts = new Map();
  for (const r of ranks) counts.set(r, (counts.get(r) || 0) + 1);
  const entries = [...counts.entries()].sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return b[0] - a[0];
  });

  const isFlush = cards.every((c) => c.suit === cards[0].suit);
  const uniqueRanks = [...new Set(ranks)].sort((a, b) => b - a);
  let straightHigh = null;
  if (uniqueRanks.length >= 5) {
    for (let i = 0; i <= uniqueRanks.length - 5; i++) {
      if (uniqueRanks[i] - uniqueRanks[i + 4] === 4) {
        straightHigh = uniqueRanks[i];
        break;
      }
    }
    if (!straightHigh && uniqueRanks.includes(14) && uniqueRanks.includes(5) && uniqueRanks.includes(4) && uniqueRanks.includes(3) && uniqueRanks.includes(2)) {
      straightHigh = 5;
    }
  }

  if (isFlush && straightHigh) return { cat: 8, tiebreak: [straightHigh] };
  if (entries[0][1] === 4) {
    const quad = entries[0][0];
    const kicker = entries.find((e) => e[0] !== quad)[0];
    return { cat: 7, tiebreak: [quad, kicker] };
  }
  if (entries[0][1] === 3 && entries[1]?.[1] === 2) return { cat: 6, tiebreak: [entries[0][0], entries[1][0]] };
  if (isFlush) return { cat: 5, tiebreak: ranks };
  if (straightHigh) return { cat: 4, tiebreak: [straightHigh] };
  if (entries[0][1] === 3) {
    const trips = entries[0][0];
    const kickers = entries.filter((e) => e[0] !== trips).map((e) => e[0]).sort((a, b) => b - a);
    return { cat: 3, tiebreak: [trips, ...kickers] };
  }
  if (entries[0][1] === 2 && entries[1]?.[1] === 2) {
    const pairs = entries.filter((e) => e[1] === 2).map((e) => e[0]).sort((a, b) => b - a);
    const kicker = entries.find((e) => e[1] === 1)[0];
    return { cat: 2, tiebreak: [pairs[0], pairs[1], kicker] };
  }
  if (entries[0][1] === 2) {
    const pair = entries[0][0];
    const kickers = entries.filter((e) => e[0] !== pair).map((e) => e[0]).sort((a, b) => b - a);
    return { cat: 1, tiebreak: [pair, ...kickers] };
  }
  return { cat: 0, tiebreak: ranks };
}

function compareHands(a, b) {
  if (a.cat !== b.cat) return a.cat > b.cat ? 1 : -1;
  const len = Math.max(a.tiebreak.length, b.tiebreak.length);
  for (let i = 0; i < len; i++) {
    const av = a.tiebreak[i] || 0;
    const bv = b.tiebreak[i] || 0;
    if (av !== bv) return av > bv ? 1 : -1;
  }
  return 0;
}

function bestHand(cards7) {
  let best = null;
  for (let a = 0; a < cards7.length - 4; a++) {
    for (let b = a + 1; b < cards7.length - 3; b++) {
      for (let c = b + 1; c < cards7.length - 2; c++) {
        for (let d = c + 1; d < cards7.length - 1; d++) {
          for (let e = d + 1; e < cards7.length; e++) {
            const hand = evaluate5([cards7[a], cards7[b], cards7[c], cards7[d], cards7[e]]);
            if (!best || compareHands(hand, best) > 0) best = hand;
          }
        }
      }
    }
  }
  return best;
}

function hasHiddenPairOrBetter(player, board) {
  const all = [...player, ...board];
  const best = bestHand(all);
  if (best.cat >= 2) return true;
  if (best.cat !== 1) return false;
  const pairRank = best.tiebreak[0];
  return player.some((c) => RANK_VALUE[c.rank] === pairRank);
}

function boardHasFourToFlushWithHiddenTenOrBetter(player, flop) {
  const all = [...player, ...flop];
  const suitCounts = {};
  for (const c of all) suitCounts[c.suit] = (suitCounts[c.suit] || 0) + 1;
  for (const suit of SUITS) {
    if ((suitCounts[suit] || 0) === 4) {
      const suitedPlayerCards = player.filter((c) => c.suit === suit);
      if (suitedPlayerCards.some((c) => RANK_VALUE[c.rank] >= 10)) return true;
    }
  }
  return false;
}

function preflopRecommendation(player) {
  const [a, b] = [...player].sort((x, y) => RANK_VALUE[y.rank] - RANK_VALUE[x.rank]);
  const hi = RANK_VALUE[a.rank];
  const lo = RANK_VALUE[b.rank];
  const suited = a.suit === b.suit;

  if (hi === lo) return hi >= 3 ? "4x" : "check";
  if (hi === 14) return "4x";
  if (hi === 13) return suited || lo >= 5 ? "4x" : "check";
  if (hi === 12) return (suited && lo >= 6) || lo >= 8 ? "4x" : "check";
  if (hi === 11) return (suited && lo >= 8) || lo >= 10 ? "4x" : "check";
  return "check";
}

function preflopExplanation(player) {
  const [a, b] = [...player].sort((x, y) => RANK_VALUE[y.rank] - RANK_VALUE[x.rank]);
  const hi = RANK_VALUE[a.rank];
  const lo = RANK_VALUE[b.rank];
  const suited = a.suit === b.suit;
  if (hi === lo) return hi >= 3 ? "Pocket 3s or higher are a 4x raise." : "Pocket 2s are a check preflop.";
  if (hi === 14) return "Any ace is a 4x raise.";
  if (hi === 13) return suited || lo >= 5 ? "Any suited king, or K5 offsuit or better, is a 4x raise." : "Weak unsuited kings below K5 check preflop.";
  if (hi === 12) return (suited && lo >= 6) || lo >= 8 ? "Q6 suited or better, or Q8 offsuit or better, is a 4x raise." : "Queens below the Wizard threshold check preflop.";
  if (hi === 11) return (suited && lo >= 8) || lo >= 10 ? "J8 suited or better, or JTo, is a 4x raise." : "Jacks below the Wizard threshold check preflop.";
  return "Everything else checks preflop.";
}

function flopRecommendation(player, flop) {
  const best = bestHand([...player, ...flop]);
  if (best.cat >= 2) return { action: "2x", reason: "Two pair or better." };
  if (hasHiddenPairOrBetter(player, flop)) {
    const pairRank = bestHand([...player, ...flop]).tiebreak[0];
    if (pairRank === 2 && player[0].rank === "2" && player[1].rank === "2") {
      return { action: "check", reason: "Pocket deuces are excluded from the 2x hidden-pair rule." };
    }
    return { action: "2x", reason: "Hidden pair except pocket deuces." };
  }
  if (boardHasFourToFlushWithHiddenTenOrBetter(player, flop)) {
    return { action: "2x", reason: "Four to a flush with a player-held T or better in that flush." };
  }
  return { action: "check", reason: "No 2x condition met." };
}

function dealerQualifies(hand) {
  return hand.cat >= 1;
}

function blindPayout(cat) {
  if (cat === 8) return 50;
  if (cat === 7) return 10;
  if (cat === 6) return 3;
  if (cat === 5) return 1.5;
  if (cat === 4) return 1;
  return 0;
}

function settleHand(player, dealer, board, playUnits) {
  const p = bestHand([...player, ...board]);
  const d = bestHand([...dealer, ...board]);
  const cmp = compareHands(p, d);
  const qualifies = dealerQualifies(d);
  let net = 0;
  let summary = "";

  if (cmp > 0) {
    net += playUnits;
    if (qualifies) net += 1;
    const blind = blindPayout(p.cat);
    net += blind;
    summary = qualifies ? "Player wins; dealer qualifies." : "Player wins; dealer does not qualify.";
  } else if (cmp < 0) {
    net -= 1 + 1 + playUnits;
    summary = qualifies ? "Dealer wins; dealer qualifies." : "Dealer wins; dealer does not qualify.";
  } else {
    summary = "Push.";
  }

  return {
    net,
    playerBest: HAND_LABELS[p.cat],
    dealerBest: HAND_LABELS[d.cat],
    qualifies,
    summary,
  };
}

function riverEvRecommendation(player, board, dealerHiddenPool) {
  const combos = combinations2(dealerHiddenPool);
  let total = 0;
  let raiseEv = 0;
  let wins = 0;
  let losses = 0;
  let ties = 0;
  for (const [c1, c2] of combos) {
    const res = settleHand(player, [c1, c2], board, 1);
    raiseEv += res.net;
    total += 1;
    if (res.net > 0) wins += 1;
    else if (res.net < -2) losses += 1;
    else if (res.net === 0 || res.net === 1 || res.net === 2 || res.net === 2.5 || res.net === 4 || res.net === 11 || res.net === 51) wins += 0;
    const p = bestHand([...player, ...board]);
    const d = bestHand([c1, c2, ...board]);
    const cmp = compareHands(p, d);
    if (cmp > 0) wins++;
    else if (cmp < 0) losses++;
    else ties++;
  }
  raiseEv /= total;
  return {
    action: raiseEv > -2 ? "1x" : "fold",
    reason: raiseEv > -2 ? "Exact showdown EV of raising exceeds folding." : "Exact showdown EV of folding is better than raising.",
    raiseEv,
    foldEv: -2,
    combos: total,
    wins,
    losses,
    ties,
  };
}

function formatNum(n) {
  return Number(n).toFixed(2).replace(/\.00$/, "");
}

function Card({ card, hidden = false, small = false }) {
  const [broken, setBroken] = useState(false);
  const widthClass = small ? "w-12" : "w-16";
  const heightClass = small ? "h-16" : "h-24";

  if (!hidden && broken) {
    return (
      <div
        className={`${widthClass} ${heightClass} rounded-xl border shadow-md flex items-center justify-center font-bold select-none bg-white border-slate-300`}
      >
        <span className={SUIT_COLOR[card.suit]}>{card.rank}{SUIT_SYMBOL[card.suit]}</span>
      </div>
    );
  }

  return (
    <div className={`${widthClass} ${heightClass} rounded-xl overflow-hidden shadow-lg select-none bg-white/5`}>
      <img
        src={hidden ? CARD_BACK_URL : getCardImageUrl(card)}
        alt={hidden ? "Hidden card" : `${card.rank}${SUIT_SYMBOL[card.suit]}`}
        className="w-full h-full object-contain"
        draggable={false}
        onError={() => setBroken(true)}
      />
    </div>
  );
}

function CardRow({ cards, hiddenCount = 0, reveal = true }) {
  return (
    <div className="flex gap-2 flex-wrap justify-center">
      {cards.map((card, i) => <Card key={card.id || i} card={card} hidden={!reveal} />)}
      {Array.from({ length: hiddenCount }).map((_, i) => <Card key={`h-${i}`} hidden />)}
    </div>
  );
}

function downloadCsv(rows) {
  const headers = [
    "Hand #",
    "Stage",
    "Player",
    "Board",
    "Dealer",
    "Chosen",
    "Recommended",
    "Correct",
    "Reason",
    "Result Summary",
    "Net Units",
  ];
  const csv = [headers.join(",")]
    .concat(
      rows.map((r) =>
        [
          r.hand,
          r.stage,
          r.player,
          r.board,
          r.dealer,
          r.chosen,
          r.recommended,
          r.correct,
          r.reason,
          r.resultSummary,
          r.netUnits,
        ]
          .map((x) => `"${String(x ?? "").replaceAll('"', '""')}"`)
          .join(",")
      )
    )
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "uth-basic-strategy-log.csv";
  a.click();
  URL.revokeObjectURL(url);
}

function Stat({ label, value }) {
  return (
    <div className="rounded-2xl bg-slate-900/70 px-4 py-3 shadow">
      <div className="text-xs uppercase tracking-wide text-slate-400">{label}</div>
      <div className="text-xl font-bold text-white">{value}</div>
    </div>
  );
}

export default function UTHBasicStrategyTrainer() {
  const [handNo, setHandNo] = useState(0);
  const [phase, setPhase] = useState("ready");
  const [shoe, setShoe] = useState([]);
  const [player, setPlayer] = useState([]);
  const [dealer, setDealer] = useState([]);
  const [board, setBoard] = useState([]);
  const [message, setMessage] = useState("Deal a hand to start training.");
  const [mistakes, setMistakes] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [netUnits, setNetUnits] = useState(0);
  const [log, setLog] = useState([]);
  const [lastRec, setLastRec] = useState(null);

  const accuracy = useMemo(() => {
    const total = correct + mistakes;
    return total ? `${((100 * correct) / total).toFixed(1)}%` : "—";
  }, [correct, mistakes]);

  function freshHand() {
    const d = shuffle(makeDeck());
    const p = [d[0], d[2]];
    const dealerCards = [d[1], d[3]];
    const community = [d[4], d[5], d[6], d[7], d[8]];
    setShoe(d.slice(9));
    setPlayer(p);
    setDealer(dealerCards);
    setBoard(community);
    setPhase("preflop");
    setHandNo((n) => n + 1);
    const rec = { action: preflopRecommendation(p), reason: preflopExplanation(p), stage: "preflop" };
    setLastRec(rec);
    setMessage("Preflop decision: 4x or Check.");
  }

  function pushLog(entry) {
    setLog((rows) => [entry, ...rows]);
  }

  function scoreDecision(chosen, recAction) {
    const isCorrect = chosen === recAction;
    if (isCorrect) setCorrect((n) => n + 1);
    else setMistakes((n) => n + 1);
    return isCorrect;
  }

  function handlePreflop(chosen) {
    const recAction = lastRec.action;
    const isCorrect = scoreDecision(chosen, recAction);
    if (chosen === "4x") {
      const result = settleHand(player, dealer, board, 4);
      setNetUnits((n) => n + result.net);
      setPhase("showdown");
      setMessage(`${isCorrect ? "Correct" : "Incorrect"}: ${lastRec.reason} ${result.summary}`);
      pushLog({
        hand: handNo + 1,
        stage: "Preflop",
        player: cardTextArray(player),
        board: cardTextArray(board),
        dealer: cardTextArray(dealer),
        chosen,
        recommended: recAction,
        correct: isCorrect ? "Yes" : "No",
        reason: lastRec.reason,
        resultSummary: `${result.summary} | Player: ${result.playerBest} | Dealer: ${result.dealerBest}`,
        netUnits: formatNum(result.net),
      });
      return;
    }

    const flopRec = flopRecommendation(player, board.slice(0, 3));
    setLastRec({ ...flopRec, stage: "flop" });
    setPhase("flop");
    setMessage(`${isCorrect ? "Correct" : "Incorrect"}: ${lastRec.reason} Flop decision: 2x or Check.`);
  }

  function handleFlop(chosen) {
    const recAction = lastRec.action;
    const isCorrect = scoreDecision(chosen, recAction);
    if (chosen === "2x") {
      const result = settleHand(player, dealer, board, 2);
      setNetUnits((n) => n + result.net);
      setPhase("showdown");
      setMessage(`${isCorrect ? "Correct" : "Incorrect"}: ${lastRec.reason} ${result.summary}`);
      pushLog({
        hand: handNo,
        stage: "Flop",
        player: cardTextArray(player),
        board: cardTextArray(board),
        dealer: cardTextArray(dealer),
        chosen,
        recommended: recAction,
        correct: isCorrect ? "Yes" : "No",
        reason: lastRec.reason,
        resultSummary: `${result.summary} | Player: ${result.playerBest} | Dealer: ${result.dealerBest}`,
        netUnits: formatNum(result.net),
      });
      return;
    }

    const remaining = makeDeck().filter((c) => ![...player, ...board].some((u) => u.id === c.id));
    const riverRec = riverEvRecommendation(player, board, remaining);
    setLastRec({ ...riverRec, stage: "river" });
    setPhase("river");
    setMessage(`${isCorrect ? "Correct" : "Incorrect"}: ${lastRec.reason} River decision: 1x or Fold.`);
  }

  function handleRiver(chosen) {
    const recAction = lastRec.action;
    const isCorrect = scoreDecision(chosen, recAction);
    const result = chosen === "fold"
      ? { net: -2, summary: "Folded before showdown.", playerBest: "—", dealerBest: "—" }
      : settleHand(player, dealer, board, 1);

    setNetUnits((n) => n + result.net);
    setPhase("showdown");
    const evText = `Raise EV ${formatNum(lastRec.raiseEv)} vs Fold EV -2 over ${lastRec.combos} dealer combos.`;
    setMessage(`${isCorrect ? "Correct" : "Incorrect"}: ${lastRec.reason} ${evText} ${result.summary}`);
    pushLog({
      hand: handNo,
      stage: "River",
      player: cardTextArray(player),
      board: cardTextArray(board),
      dealer: chosen === "fold" ? "Hidden (fold)" : cardTextArray(dealer),
      chosen,
      recommended: recAction,
      correct: isCorrect ? "Yes" : "No",
      reason: `${lastRec.reason} ${evText}`,
      resultSummary: `${result.summary} ${result.playerBest !== "—" ? `| Player: ${result.playerBest} | Dealer: ${result.dealerBest}` : ""}`,
      netUnits: formatNum(result.net),
    });
  }

  const dealerReveal = phase === "showdown";
  const flopReveal = ["flop", "river", "showdown"].includes(phase);
  const riverReveal = ["river", "showdown"].includes(phase);

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_#14532d,_#052e16_65%)] text-white p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col lg:flex-row gap-4 lg:items-center lg:justify-between">
          <div>
            <h1 className="text-4xl font-black tracking-tight">Ultimate Texas Hold’em Basic Strategy Trainer</h1>
            <p className="text-slate-200 mt-2">Same trainer-style layout, all cards face down until each street matters, with downloadable decision logs.</p>
          </div>
          <div className="flex gap-3 flex-wrap">
            <button onClick={() => downloadCsv(log)} className="rounded-2xl bg-slate-900/80 hover:bg-slate-800 px-5 py-3 font-semibold shadow">Download Log</button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <Stat label="Hands" value={handNo} />
          <Stat label="Correct" value={correct} />
          <Stat label="Mistakes" value={mistakes} />
          <Stat label="Accuracy" value={accuracy} />
          <Stat label="Net Units" value={formatNum(netUnits)} />
        </div>

        <div className="grid lg:grid-cols-[1.25fr_0.75fr] gap-6">
          <div className="rounded-3xl border border-white/10 bg-black/20 backdrop-blur p-6 shadow-2xl space-y-8">
            
            <div className="text-center space-y-3">
              <div className="text-sm uppercase tracking-[0.25em] text-amber-300">Dealer</div>
              <CardRow cards={dealer} reveal={dealerReveal} />
            </div>

            <div className="text-center space-y-3">
              <div className="text-sm uppercase tracking-[0.25em] text-slate-300">Board</div>
              <div className="flex justify-center gap-2 flex-wrap">
                {board.slice(0, 3).map((card) => <Card key={card.id} card={card} hidden={!flopReveal} />)}
                {board.slice(3).map((card) => <Card key={card.id} card={card} hidden={!riverReveal} />)}
              </div>
            </div>

            <div className="text-center space-y-3">
              <div className="text-sm uppercase tracking-[0.25em] text-cyan-300">Player</div>
              <CardRow cards={player} reveal={phase !== "ready"} />
            </div>

            <div className="rounded-2xl bg-slate-950/70 p-4 text-center shadow-inner min-h-[100px] flex items-center justify-center">
              <div>
                <div className="text-xs uppercase tracking-[0.25em] text-slate-400 mb-2">Decision / Feedback</div>
                <div className="text-lg font-semibold">{message}</div>
                
              </div>
            </div>

            <div className="flex flex-wrap gap-3 justify-center">
              <button onClick={freshHand} className="rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold px-6 py-3 shadow-lg">
                {phase === "ready" ? "Deal Hand" : "New Hand"}
              </button>
              {phase === "preflop" && (
                <>
                  <button onClick={() => handlePreflop("4x")} className="rounded-2xl bg-amber-400 text-slate-950 font-bold px-6 py-3">4x Raise</button>
                  <button onClick={() => handlePreflop("check")} className="rounded-2xl bg-slate-800 px-6 py-3 font-bold">Check</button>
                </>
              )}
              {phase === "flop" && (
                <>
                  <button onClick={() => handleFlop("2x")} className="rounded-2xl bg-amber-400 text-slate-950 font-bold px-6 py-3">2x Raise</button>
                  <button onClick={() => handleFlop("check")} className="rounded-2xl bg-slate-800 px-6 py-3 font-bold">Check</button>
                </>
              )}
              {phase === "river" && (
                <>
                  <button onClick={() => handleRiver("1x")} className="rounded-2xl bg-amber-400 text-slate-950 font-bold px-6 py-3">1x Raise</button>
                  <button onClick={() => handleRiver("fold")} className="rounded-2xl bg-rose-700 px-6 py-3 font-bold">Fold</button>
                </>
              )}
            </div>
          </div>

          <div className="space-y-6">
            <div className="rounded-3xl border border-white/10 bg-black/20 backdrop-blur p-5 shadow-2xl">
              <h2 className="text-xl font-bold mb-4">Strategy Summary</h2>
              <div className="space-y-4 text-sm leading-6 text-slate-200">
                <div>
                  <div className="font-bold text-amber-300">Preflop 4x</div>
                  <div>Any ace; any suited king or K5o+; Q6s+ or Q8o+; J8s+ or JTo; pocket 33+.</div>
                </div>
                <div>
                  <div className="font-bold text-amber-300">Flop 2x</div>
                  <div>Two pair or better; hidden pair except pocket deuces; or 4-flush with a player-held T or better in that suit.</div>
                </div>
                <div>
                  <div className="font-bold text-amber-300">River</div>
                  <div>This trainer uses exact showdown EV on the river to decide between 1x and fold.</div>
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-white/10 bg-black/20 backdrop-blur p-5 shadow-2xl">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold">Decision Log</h2>
                <div className="text-xs text-slate-400">Newest first</div>
              </div>
              <div className="max-h-[480px] overflow-auto space-y-3 pr-1">
                {log.length === 0 && <div className="text-slate-400 text-sm">No hands logged yet.</div>}
                {log.map((row, idx) => (
                  <div key={idx} className="rounded-2xl bg-slate-950/70 p-4 border border-white/5">
                    <div className="flex justify-between gap-2 text-sm">
                      <div className="font-bold text-white">Hand {row.hand} · {row.stage}</div>
                      <div className={row.correct === "Yes" ? "text-emerald-300 font-semibold" : "text-rose-300 font-semibold"}>{row.correct}</div>
                    </div>
                    <div className="text-sm text-slate-300 mt-2">Player: {row.player}</div>
                    <div className="text-sm text-slate-300">Board: {row.board}</div>
                    <div className="text-sm text-slate-300">Chosen: {row.chosen} · Recommended: {row.recommended}</div>
                    <div className="text-sm text-slate-300">Reason: {row.reason}</div>
                    <div className="text-sm text-slate-200 mt-1">Result: {row.resultSummary}</div>
                    <div className="text-sm font-bold text-amber-300 mt-1">Net Units: {row.netUnits}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
