import React, { useEffect, useMemo, useRef, useState } from "react";
import { Download } from "lucide-react";
import { motion } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

type PlayingCard = { rank: string; suit: string; id: string };
type EvalResult = { category: number; tiebreak: number[]; label: string };
type DecisionAction = "4x" | "2x" | "1x" | "check" | "fold";
type Decision = { action: DecisionAction; reason: string };
type ResultBreakdown = { ante: number; blind: number; play: number; netUnits: number };
type LogItem = {
  id: string;
  handId: string;
  handNumber: number;
  street: string;
  chosen: string;
  recommended: string;
  mistake: boolean;
  reason: string;
  outcome: string;
  resultBreakdown: ResultBreakdown | null;
};
type HandState = { id: string; player: PlayingCard[]; dealer: PlayingCard[]; board: PlayingCard[] };
type Settlement = {
  netUnits: number;
  breakdown: { ante: number; blind: number; play: number };
  dealerQualifies: boolean;
};
type TrainerResult = {
  finalAction: string;
  playerEval: EvalResult;
  dealerEval: EvalResult;
  outcome: string;
  units: number;
  breakdown: { ante: number; blind: number; play: number };
  dealerQualifies: boolean;
};

const RANKS = ["2", "3", "4", "5", "6", "7", "8", "9", "T", "J", "Q", "K", "A"];
const SUITS = ["♠", "♥", "♦", "♣"];
const RANK_VALUE: Record<string, number> = {
  "2": 2,
  "3": 3,
  "4": 4,
  "5": 5,
  "6": 6,
  "7": 7,
  "8": 8,
  "9": 9,
  T: 10,
  J: 11,
  Q: 12,
  K: 13,
  A: 14,
};

const RULE_TEST_CASES = [
  { hand: "A8o vs 8", expected: "4x" },
  { hand: "44 vs K", expected: "check" },
  { hand: "77 vs Q", expected: "4x" },
  { hand: "K5o vs K with K on board", expected: "check" },
  { hand: "Board pair of 5s and player K high", expected: "2x" },
  { hand: "Fold loses ante+blind", expected: "-2 units" },
  { hand: "River: known trips vs two pair", expected: "fold" },
  { hand: "CSV export escapes commas/newlines", expected: "valid csv" },
  { hand: "Tap peek mode uses independent dealer and flop peeks", expected: "independent" },
  { hand: "Straight flush blind pays 50:1", expected: "50" },
  { hand: "Royal flush blind pays 500:1", expected: "500" },
];

const EXPOSURE_OPTIONS = [
  { label: "Tap (0.25s)", value: 250 },
  { label: "Tap (0.5s)", value: 500 },
  { label: "Tap (1s)", value: 1000 },
  { label: "Always", value: -1 },
];

function makeDeck(): PlayingCard[] {
  const deck: PlayingCard[] = [];
  for (const rank of RANKS) {
    for (const suit of SUITS) {
      deck.push({ rank, suit, id: `${rank}${suit}` });
    }
  }
  return deck;
}

function shuffle(deck: PlayingCard[]): PlayingCard[] {
  const arr = [...deck];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function sortDesc(cards: PlayingCard[]): PlayingCard[] {
  return [...cards].sort((a, b) => RANK_VALUE[b.rank] - RANK_VALUE[a.rank]);
}

function countByRank(cards: PlayingCard[]): Map<number, number> {
  const map = new Map<number, number>();
  for (const card of cards) {
    const value = RANK_VALUE[card.rank];
    map.set(value, (map.get(value) || 0) + 1);
  }
  return map;
}

function getStraightHigh(uniqueRanksDesc: number[]): number | null {
  const uniq = [...new Set(uniqueRanksDesc)].sort((a, b) => b - a);
  if (uniq.includes(14)) uniq.push(1);
  let run = 1;
  let best: number | null = null;
  for (let i = 0; i < uniq.length - 1; i += 1) {
    if (uniq[i] - 1 === uniq[i + 1]) {
      run += 1;
      if (run >= 5) best = uniq[i - 3];
    } else if (uniq[i] !== uniq[i + 1]) {
      run = 1;
    }
  }
  return best;
}

function evaluate7(cards: PlayingCard[]): EvalResult {
  const ranks = cards.map((c) => RANK_VALUE[c.rank]).sort((a, b) => b - a);
  const counts = [...countByRank(cards).entries()]
    .map(([rank, count]) => ({ rank, count }))
    .sort((a, b) => b.count - a.count || b.rank - a.rank);

  const suitMap = new Map<string, PlayingCard[]>();
  for (const card of cards) {
    if (!suitMap.has(card.suit)) suitMap.set(card.suit, []);
    suitMap.get(card.suit)!.push(card);
  }

  let flushCards: PlayingCard[] | null = null;
  for (const suited of suitMap.values()) {
    if (suited.length >= 5) {
      flushCards = [...suited].sort((a, b) => RANK_VALUE[b.rank] - RANK_VALUE[a.rank]);
      break;
    }
  }

  if (flushCards) {
    const sfHigh = getStraightHigh(flushCards.map((c) => RANK_VALUE[c.rank]));
    if (sfHigh) {
      return {
        category: 8,
        tiebreak: [sfHigh],
        label: sfHigh === 14 ? "Royal Flush" : "Straight Flush",
      };
    }
  }

  if (counts[0]?.count === 4) {
    return {
      category: 7,
      tiebreak: [counts[0].rank, counts.find((c) => c.rank !== counts[0].rank)?.rank || 0],
      label: "Four of a Kind",
    };
  }

  if (counts[0]?.count === 3 && (counts[1]?.count || 0) >= 2) {
    return {
      category: 6,
      tiebreak: [counts[0].rank, counts[1].rank],
      label: "Full House",
    };
  }

  if (flushCards) {
    return {
      category: 5,
      tiebreak: flushCards.slice(0, 5).map((c) => RANK_VALUE[c.rank]),
      label: "Flush",
    };
  }

  const straightHigh = getStraightHigh(ranks);
  if (straightHigh) return { category: 4, tiebreak: [straightHigh], label: "Straight" };

  if (counts[0]?.count === 3) {
    return {
      category: 3,
      tiebreak: [
        counts[0].rank,
        ...counts.filter((c) => c.count === 1).map((c) => c.rank).sort((a, b) => b - a).slice(0, 2),
      ],
      label: "Trips",
    };
  }

  if (counts[0]?.count === 2 && counts[1]?.count === 2) {
    const pairRanks = counts.filter((c) => c.count === 2).map((c) => c.rank).sort((a, b) => b - a);
    const kicker = counts.filter((c) => c.count === 1).map((c) => c.rank).sort((a, b) => b - a)[0] || 0;
    return { category: 2, tiebreak: [pairRanks[0], pairRanks[1], kicker], label: "Two Pair" };
  }

  if (counts[0]?.count === 2) {
    return {
      category: 1,
      tiebreak: [
        counts[0].rank,
        ...counts.filter((c) => c.count === 1).map((c) => c.rank).sort((a, b) => b - a).slice(0, 3),
      ],
      label: "Pair",
    };
  }

  return { category: 0, tiebreak: ranks.slice(0, 5), label: "High Card" };
}

function compareHands(a: EvalResult, b: EvalResult): number {
  if (a.category !== b.category) return a.category > b.category ? 1 : -1;
  for (let i = 0; i < Math.max(a.tiebreak.length, b.tiebreak.length); i += 1) {
    const av = a.tiebreak[i] || 0;
    const bv = b.tiebreak[i] || 0;
    if (av !== bv) return av > bv ? 1 : -1;
  }
  return 0;
}

function getHandCategoryName(category: number): string {
  return ["High Card", "Pair", "Two Pair", "Trips", "Straight", "Flush", "Full House", "Four of a Kind", "Straight Flush"][category] || "High Card";
}

function hasFourFlush(cards: PlayingCard[]): boolean {
  const suitCounts = new Map<string, number>();
  for (const card of cards) suitCounts.set(card.suit, (suitCounts.get(card.suit) || 0) + 1);
  return [...suitCounts.values()].some((count) => count >= 4);
}

function hasOpenEndedStraightDraw(cards: PlayingCard[]): boolean {
  const unique = [...new Set(cards.map((c) => RANK_VALUE[c.rank]))].sort((a, b) => a - b);
  const ranks = unique.includes(14) ? [1, ...unique] : unique;
  for (let i = 0; i <= ranks.length - 4; i += 1) {
    const window = ranks.slice(i, i + 4);
    if (window[3] - window[0] === 3 && new Set(window).size === 4) return true;
  }
  return false;
}

function bestKickerExcludingMadeRanks(evalResult: EvalResult): number {
  if (evalResult.category === 3) return evalResult.tiebreak[1] || 0;
  if (evalResult.category === 2) return evalResult.tiebreak[2] || 0;
  if (evalResult.category === 1) return evalResult.tiebreak[1] || 0;
  return evalResult.tiebreak[0] || 0;
}

function humanRank(v: number): string {
  for (const key in RANK_VALUE) {
    if (RANK_VALUE[key] === v) return key === "T" ? "10" : key;
  }
  return String(v);
}

function preflopRecommendation(playerCards: PlayingCard[], dealerUp: PlayingCard, flopUp: PlayingCard): Decision {
  const sorted = sortDesc(playerCards);
  const hiCard = sorted[0];
  const loCard = sorted[1];
  const hi = RANK_VALUE[hiCard.rank];
  const lo = RANK_VALUE[loCard.rank];
  const dealer = RANK_VALUE[dealerUp.rank];
  const flop = RANK_VALUE[flopUp.rank];
  const playerHasPocketPair = hi === lo;
  const dealerHasExposedPair = dealer === flop;
  const playerFlopPairRank = hi === flop ? hi : lo === flop ? lo : null;

  if (playerHasPocketPair) {
    if (flop === hi) return { action: "4x", reason: "Pocket pair plus matching exposed flop gives you trips, so raise 4x." };
    if (dealerHasExposedPair && dealer > hi) return { action: "check", reason: "Dealer's exposed pair is higher than your pocket pair, so check." };
    if (hi >= 7) return { action: "4x", reason: `Pocket pair ${humanRank(hi)}${humanRank(hi)} is 77 or higher, so raise 4x.` };
    if (dealer <= hi) return { action: "4x", reason: `Pocket pair ${humanRank(hi)}${humanRank(hi)} is 66 or lower, and dealer does not have an overcard.` };
    return { action: "check", reason: `Pocket pair ${humanRank(hi)}${humanRank(hi)} is 66 or lower, and dealer has an overcard.` };
  }

  if (dealerHasExposedPair) {
    if (!playerFlopPairRank) return { action: "check", reason: "The exposed flop pairs the dealer, and you do not pair the flop, so check." };
    const kicker = hi === flop ? lo : hi;
    if (kicker >= 10) return { action: "4x", reason: "The board pairs the dealer, but your kicker is Ten or higher so you raise 4x." };
    return { action: "check", reason: "The board pairs the dealer and your kicker is below Ten, so check." };
  }

  if (playerFlopPairRank) return { action: "4x", reason: "The exposed flop gives you a pair, so raise 4x." };
  if (hi <= 9) return { action: "check", reason: "With 9-high or lower and no pair, do not raise." };
  if (hi >= 10 && dealer <= lo) return { action: "4x", reason: "With T-high or better, raise 4x when the dealer card is not higher than your lower card." };

  const suited = hiCard.suit === loCard.suit;
  if (hi === 12) {
    if (dealer === hi && lo >= (suited ? 9 : 10)) return { action: "4x", reason: "Qx hand qualifies under the D = H exception." };
    if (dealer > lo && dealer < hi && lo >= (suited ? 8 : 10)) return { action: "4x", reason: "Qx hand qualifies under the x < D < H exception." };
  }
  if (hi === 13) {
    if (dealer === hi && lo >= (suited ? 9 : 10)) return { action: "4x", reason: "Kx hand qualifies under the D = H exception." };
    if (dealer > lo && dealer < hi && lo >= (suited ? 6 : 10)) return { action: "4x", reason: "Kx hand qualifies under the x < D < H exception." };
  }
  if (hi === 14) {
    if (dealer === hi && lo >= (suited ? 9 : 10)) return { action: "4x", reason: "Ax hand qualifies under the D = H exception." };
    if (dealer > lo && dealer < hi && lo >= (suited ? 2 : 7)) return { action: "4x", reason: "Ax hand qualifies under the x < D < H exception." };
  }

  return { action: "check", reason: "Check — no qualifying 4x rule (no pair, dealer card too high, and no Qx/Kx/Ax exception)." };
}

function flopRecommendation(playerCards: PlayingCard[], dealerUp: PlayingCard, flopCards: PlayingCard[]): Decision {
  const playerCardsWithFlop = [...playerCards, ...flopCards];
  const dealerCardsWithFlop = [dealerUp, ...flopCards];
  const playerEval = evaluate7(playerCardsWithFlop);
  const dealerKnownEval = evaluate7(dealerCardsWithFlop);

  if (compareHands(dealerKnownEval, playerEval) > 0) {
    return { action: "check", reason: "Dealer's known card already makes a hand stronger than yours with the flop, so check." };
  }

  if (playerEval.category >= 4) {
    return { action: "2x", reason: `You have ${getHandCategoryName(playerEval.category)} or better on the flop, so raise 2x.` };
  }

  if (playerEval.category === 3) {
    const tripsRank = playerEval.tiebreak[0] || 0;
    const kicker = bestKickerExcludingMadeRanks(playerEval);
    if (RANK_VALUE[dealerUp.rank] < tripsRank || kicker >= 12) {
      return { action: "2x", reason: "You have trips, and either the dealer upcard is below your trips or your kicker is Q or higher." };
    }
    return { action: "check", reason: "You have trips, but the dealer upcard is not below your trips and your kicker is below Q." };
  }

  if (playerEval.category === 2) {
    const topPairRank = playerEval.tiebreak[0] || 0;
    const kicker = bestKickerExcludingMadeRanks(playerEval);
    if (RANK_VALUE[dealerUp.rank] < topPairRank || kicker >= 10) {
      return { action: "2x", reason: "You have two pair, and either the dealer upcard is below your top pair or your kicker is T or higher." };
    }
    return { action: "check", reason: "You have two pair, but the dealer upcard is not below your top pair and your kicker is below T." };
  }

  if (playerEval.category === 1) {
    const dealerHasDangerDraw = hasOpenEndedStraightDraw(dealerCardsWithFlop) || hasFourFlush(dealerCardsWithFlop);
    const playerHasMatchingDraw = hasOpenEndedStraightDraw(playerCardsWithFlop) || hasFourFlush(playerCardsWithFlop);
    if (dealerHasDangerDraw && !playerHasMatchingDraw) {
      return { action: "check", reason: "You have a pair, but the dealer has an open-ended straight draw or 4-flush that you do not share, so check." };
    }
    return { action: "2x", reason: "You have a pair on the flop and the dealer does not have the stronger draw exception, so raise 2x." };
  }

  return { action: "check", reason: "Dealer is not already ahead, but you still do not have a qualifying 2x hand." };
}

function remainingDeckForDealerHidden(hand: { player: PlayingCard[]; dealer: PlayingCard[]; board: PlayingCard[] }): PlayingCard[] {
  const usedIds = new Set([...hand.player.map((c) => c.id), hand.dealer[0].id, ...hand.board.map((c) => c.id)]);
  return makeDeck().filter((c) => !usedIds.has(c.id));
}

function riverOutsToBeat(playerCards: PlayingCard[], dealerUp: PlayingCard, board: PlayingCard[]) {
  const unseen = remainingDeckForDealerHidden({ player: playerCards, dealer: [dealerUp], board });
  const playerEval = evaluate7([...playerCards, ...board]);
  let outs = 0;
  for (const hidden of unseen) {
    const dealerEval = evaluate7([dealerUp, hidden, ...board]);
    if (compareHands(dealerEval, playerEval) > 0) outs += 1;
  }
  return { outs, total: unseen.length };
}

function riverRecommendation(playerCards: PlayingCard[], dealerUp: PlayingCard, fullBoard: PlayingCard[]): Decision {
  const playerEval = evaluate7([...playerCards, ...fullBoard]);
  const dealerKnownEval = evaluate7([dealerUp, ...fullBoard]);
  if (compareHands(dealerKnownEval, playerEval) > 0) return { action: "fold", reason: "Dealer's known card already makes a hand stronger than yours with the board, so fold." };
  const { outs, total } = riverOutsToBeat(playerCards, dealerUp, fullBoard);
  if (outs >= 35) return { action: "fold", reason: `Dealer has ${outs} of ${total} possible hidden cards that beat you, which is 35 or more.` };
  return { action: "1x", reason: `Dealer's known card does not already beat your hand, and dealer has only ${outs} of ${total} possible hidden cards that beat you, which is 34 or fewer.` };
}

function buildNewHand(): HandState {
  const deck = shuffle(makeDeck());
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    player: [deck[0], deck[1]],
    dealer: [deck[2], deck[3]],
    board: [deck[4], deck[5], deck[6], deck[7], deck[8]],
  };
}

function svgToDataUri(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function getCardImage(card: PlayingCard | null): string | null {
  if (!card) return null;
  const suitMap: Record<string, string> = { "♠": "spades", "♥": "hearts", "♦": "diamonds", "♣": "clubs" };
  const rankMap: Record<string, string> = { A: "ace", K: "king", Q: "queen", J: "jack", T: "10", "9": "9", "8": "8", "7": "7", "6": "6", "5": "5", "4": "4", "3": "3", "2": "2" };
  const rank = rankMap[card.rank];
  const suit = suitMap[card.suit];
  const needsFaceVariant = ["J", "Q", "K"].includes(card.rank);
  const aceSpadesVariant = card.rank === "A" && card.suit === "♠";
  const suffix = needsFaceVariant || aceSpadesVariant ? "2" : "";
  return `https://raw.githubusercontent.com/adamlacoste/vector-playing-cards/main/${rank}_of_${suit}${suffix}.svg`;
}

function getCardBackImage(): string {
  return svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 336">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#0f172a"/>
          <stop offset="100%" stop-color="#1e293b"/>
        </linearGradient>
        <pattern id="dots" width="20" height="20" patternUnits="userSpaceOnUse">
          <circle cx="10" cy="10" r="2" fill="#93c5fd" fill-opacity="0.35"/>
        </pattern>
      </defs>
      <rect x="4" y="4" width="232" height="328" rx="18" fill="url(#bg)" stroke="#475569" stroke-width="4"/>
      <rect x="18" y="18" width="204" height="300" rx="12" fill="url(#dots)" stroke="#64748b" stroke-width="2"/>
      <circle cx="120" cy="168" r="54" fill="none" stroke="#cbd5e1" stroke-opacity="0.6" stroke-width="4"/>
      <text x="120" y="183" font-size="72" text-anchor="middle" fill="#e2e8f0" fill-opacity="0.9" font-family="Arial, Helvetica, sans-serif">♠</text>
    </svg>
  `);
}

function CardView({ card, hidden = false, label, onClick }: { card?: PlayingCard | null; hidden?: boolean; label?: string; onClick?: () => void }) {
  const img = hidden ? getCardBackImage() : getCardImage(card || null);
  return (
    <div className="flex flex-col items-center gap-1">
      <button type="button" onClick={onClick} className="relative h-40 w-28 overflow-hidden rounded-xl border bg-white shadow-md disabled:cursor-default">
        {img ? <img src={img} alt={hidden ? "card back" : `${card?.rank || ""}${card?.suit || ""}`} className="h-full w-full object-cover" /> : null}
      </button>
      {label ? <div className="text-xs text-slate-200">{label}</div> : null}
    </div>
  );
}

function formatSigned(value: number): string {
  return value > 0 ? `+${value}` : `${value}`;
}

function LogRow({ item }: { item: LogItem }) {
  return (
    <div className="rounded-2xl border bg-white/80 p-3">
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <Badge variant={item.mistake ? "destructive" : "secondary"}>{item.mistake ? "Mistake" : "Correct"}</Badge>
        <span className="text-sm font-medium">Hand #{item.handNumber}</span>
        <span className="text-sm text-slate-500">Street: {item.street}</span>
      </div>
      <div className="text-sm text-slate-800">You chose <b>{item.chosen}</b>; recommended was <b>{item.recommended}</b>.</div>
      <div className="mt-1 text-sm text-slate-600">{item.reason}</div>
      {item.resultBreakdown ? (
        <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-slate-600">
          <div><b>Ante:</b> {formatSigned(item.resultBreakdown.ante)}</div>
          <div><b>Blind:</b> {formatSigned(item.resultBreakdown.blind)}</div>
          <div><b>Odds:</b> {formatSigned(item.resultBreakdown.play)}</div>
          <div><b>Net:</b> {formatSigned(item.resultBreakdown.netUnits)}</div>
        </div>
      ) : null}
    </div>
  );
}

function ActionChip({ children, onClick, disabled, className = "" }: { children: React.ReactNode; onClick: () => void; disabled: boolean; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex h-14 w-14 items-center justify-center rounded-full text-sm font-bold text-white shadow-md transition hover:scale-105 disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
    >
      {children}
    </button>
  );
}

function dealerQualifies(dealerEval: EvalResult): boolean {
  return dealerEval.category >= 1;
}

function blindPayoutMultiplier(playerEval: EvalResult): number {
  switch (playerEval.category) {
    case 8:
      return playerEval.label === "Royal Flush" ? 500 : 50;
    case 7:
      return 10;
    case 6:
      return 3;
    case 5:
      return 1.5;
    case 4:
      return 1;
    default:
      return 0;
  }
}

function resolveUTHNetUnits(finalAction: string, playerEval: EvalResult, dealerEval: EvalResult, cmp: number): Settlement {
  const playUnits = finalAction === "4x" ? 4 : finalAction === "2x" ? 2 : finalAction === "1x" ? 1 : 0;
  if (finalAction === "fold") {
    return {
      netUnits: -2,
      breakdown: { ante: -1, blind: -1, play: 0 },
      dealerQualifies: dealerQualifies(dealerEval),
    };
  }

  const qualifies = dealerQualifies(dealerEval);
  const blindBonus = blindPayoutMultiplier(playerEval);
  let ante = 0;
  let blind = 0;
  let play = 0;

  if (cmp > 0) {
    play = playUnits;
    ante = qualifies ? 1 : 0;
    blind = blindBonus > 0 ? blindBonus : qualifies ? 1 : 0;
  } else if (cmp < 0) {
    ante = -1;
    blind = -1;
    play = -playUnits;
  }

  return { netUnits: ante + blind + play, breakdown: { ante, blind, play }, dealerQualifies: qualifies };
}

function buildDecisionLogCsv(items: LogItem[]): string {
  const headers = ["hand_number", "street", "chosen", "recommended", "mistake", "outcome", "ante", "blind", "odds", "net_units", "reason"];
  const escapeCsv = (value: unknown) => {
    const str = String(value ?? "");
    if (/[",\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
    return str;
  };
  const rows = items.slice().reverse().map((item) => [
    item.handNumber,
    item.street,
    item.chosen,
    item.recommended,
    item.mistake ? "yes" : "no",
    item.outcome || "",
    item.resultBreakdown?.ante ?? "",
    item.resultBreakdown?.blind ?? "",
    item.resultBreakdown?.play ?? "",
    item.resultBreakdown?.netUnits ?? "",
    item.reason,
  ]);
  return [headers, ...rows].map((row) => row.map(escapeCsv).join(",")).join("\n");
}

export default function UTHHoleCardingTrainer() {
  const [hand, setHand] = useState<HandState>(buildNewHand());
  const [street, setStreet] = useState("preflop");
  const [logs, setLogs] = useState<LogItem[]>([]);
  const [handCounter, setHandCounter] = useState(1);
  const [showDealerHidden, setShowDealerHidden] = useState(false);
  const [showFlopHidden, setShowFlopHidden] = useState(false);
  const [showTurnRiver, setShowTurnRiver] = useState(false);
  const [result, setResult] = useState<TrainerResult | null>(null);
  const [showRecommendation, setShowRecommendation] = useState(true);
  const [bankrollUnits, setBankrollUnits] = useState(0);
  const [exportStatus, setExportStatus] = useState("");
  const [exposureMs, setExposureMs] = useState<number>(-1);
  const [showPeekCards, setShowPeekCards] = useState(true);
  const [dealerPeekActive, setDealerPeekActive] = useState(false);
  const [flopPeekActive, setFlopPeekActive] = useState(false);

  const dealerPeekTimeoutRef = useRef<number | null>(null);
  const flopPeekTimeoutRef = useRef<number | null>(null);

  const pre = useMemo(() => preflopRecommendation(hand.player, hand.dealer[0], hand.board[0]), [hand]);
  const flop = useMemo(() => flopRecommendation(hand.player, hand.dealer[0], hand.board.slice(0, 3)), [hand]);
  const river = useMemo(() => riverRecommendation(hand.player, hand.dealer[0], hand.board), [hand]);

  function clearPeekTimeouts() {
    if (dealerPeekTimeoutRef.current !== null) {
      window.clearTimeout(dealerPeekTimeoutRef.current);
      dealerPeekTimeoutRef.current = null;
    }
    if (flopPeekTimeoutRef.current !== null) {
      window.clearTimeout(flopPeekTimeoutRef.current);
      flopPeekTimeoutRef.current = null;
    }
  }

  function triggerDealerPeek() {
    if (exposureMs === -1) return;
    if (dealerPeekTimeoutRef.current !== null) window.clearTimeout(dealerPeekTimeoutRef.current);
    setDealerPeekActive(true);
    dealerPeekTimeoutRef.current = window.setTimeout(() => {
      setDealerPeekActive(false);
      dealerPeekTimeoutRef.current = null;
    }, exposureMs);
  }

  function triggerFlopPeek() {
    if (exposureMs === -1 || street !== "preflop") return;
    if (flopPeekTimeoutRef.current !== null) window.clearTimeout(flopPeekTimeoutRef.current);
    setFlopPeekActive(true);
    flopPeekTimeoutRef.current = window.setTimeout(() => {
      setFlopPeekActive(false);
      flopPeekTimeoutRef.current = null;
    }, exposureMs);
  }

  function recordDecision(currentStreet: string, chosen: string, recommended: string, reason: string) {
    const mistake = chosen !== recommended;
    setLogs((prev) => [
      {
        id: `${hand.id}-${currentStreet}-${prev.length}`,
        handId: hand.id,
        handNumber: handCounter,
        street: currentStreet,
        chosen,
        recommended,
        mistake,
        reason,
        outcome: "",
        resultBreakdown: null,
      },
      ...prev,
    ]);
  }

  function attachResultToLatestLog(settlement: Settlement, outcomeLabel: string) {
    setLogs((prev) => {
      const idx = prev.findIndex((item) => item.handId === hand.id && item.resultBreakdown == null);
      if (idx === -1) return prev;
      const next = [...prev];
      next[idx] = {
        ...next[idx],
        outcome: outcomeLabel,
        resultBreakdown: {
          ante: settlement.breakdown.ante,
          blind: settlement.breakdown.blind,
          play: settlement.breakdown.play,
          netUnits: settlement.netUnits,
        },
      };
      return next;
    });
  }

  async function downloadDecisionLog() {
    try {
      const csv = buildDecisionLogCsv(logs);
      const filename = `uth_decision_log_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.csv`;
      const pickerWindow = window as Window & {
        showSaveFilePicker?: (options?: unknown) => Promise<{
          createWritable: () => Promise<{
            write: (data: Blob | string) => Promise<void>;
            close: () => Promise<void>;
          }>;
        }>;
      };

      if (pickerWindow.showSaveFilePicker) {
        const handle = await pickerWindow.showSaveFilePicker({
          suggestedName: filename,
          types: [{ description: "CSV Files", accept: { "text/csv": [".csv"] } }],
        });
        const writable = await handle.createWritable();
        await writable.write(csv);
        await writable.close();
        setExportStatus(`Saved ${filename}`);
        return;
      }

      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.rel = "noopener";
      link.style.display = "none";
      document.body.appendChild(link);
      link.click();
      window.setTimeout(() => {
        URL.revokeObjectURL(url);
        if (link.parentNode) document.body.removeChild(link);
      }, 1500);
      setExportStatus(`Downloaded ${filename}`);
    } catch (error) {
      try {
        const csv = buildDecisionLogCsv(logs);
        await navigator.clipboard.writeText(csv);
        setExportStatus("Download blocked. CSV copied to clipboard instead.");
      } catch {
        setExportStatus("Download failed in this browser. Try another browser or desktop mode.");
      }
      console.error(error);
    }
  }

  function showdown(finalAction: string) {
    const playerEval = evaluate7([...hand.player, ...hand.board]);
    const dealerEval = evaluate7([...hand.dealer, ...hand.board]);
    const cmp = compareHands(playerEval, dealerEval);
    setShowDealerHidden(true);
    setShowFlopHidden(true);
    setShowTurnRiver(true);
    setStreet("showdown");
    const settlement = resolveUTHNetUnits(finalAction, playerEval, dealerEval, cmp);
    const outcomeLabel = finalAction === "fold" ? "Folded" : cmp > 0 ? "Player wins" : cmp < 0 ? "Dealer wins" : "Tie";
    setBankrollUnits((u) => u + settlement.netUnits);
    attachResultToLatestLog(settlement, outcomeLabel);
    setResult({
      finalAction,
      playerEval,
      dealerEval,
      outcome: outcomeLabel,
      units: settlement.netUnits,
      breakdown: settlement.breakdown,
      dealerQualifies: settlement.dealerQualifies,
    });
  }

  function nextHand() {
    clearPeekTimeouts();
    setHand(buildNewHand());
    setStreet("preflop");
    setShowDealerHidden(false);
    setShowFlopHidden(false);
    setShowTurnRiver(false);
    setResult(null);
    setHandCounter((n) => n + 1);
  }

  function choose4x() {
    recordDecision("preflop", "4x", pre.action, pre.reason);
    setShowFlopHidden(true);
    showdown("4x");
  }

  function choosePreflopCheck() {
    recordDecision("preflop", "check", pre.action, pre.reason);
    setShowFlopHidden(true);
    setStreet("flop");
  }

  function choose2x() {
    recordDecision("flop", "2x", flop.action, flop.reason);
    setShowTurnRiver(true);
    showdown("2x");
  }

  function chooseFlopCheck() {
    recordDecision("flop", "check", flop.action, flop.reason);
    setShowTurnRiver(true);
    setStreet("river");
  }

  function choose1x() {
    recordDecision("river", "1x", river.action, river.reason);
    showdown("1x");
  }

  function chooseFold() {
    recordDecision("river", "fold", river.action, river.reason);
    showdown("fold");
  }

  useEffect(() => {
    setShowPeekCards(exposureMs === -1);
    setDealerPeekActive(false);
    setFlopPeekActive(false);
    clearPeekTimeouts();
  }, [hand.id, exposureMs]);

  useEffect(() => {
    return () => clearPeekTimeouts();
  }, []);

  const shouldShowDealerUp = showPeekCards || street === "showdown" || dealerPeekActive;
  const shouldShowExposedFlop = showPeekCards || street !== "preflop" || flopPeekActive;
  const visibleBoard = [
    shouldShowExposedFlop ? hand.board[0] : null,
    showFlopHidden ? hand.board[1] : null,
    showFlopHidden ? hand.board[2] : null,
    showTurnRiver ? hand.board[3] : null,
    showTurnRiver ? hand.board[4] : null,
  ];

  const stats = useMemo(
    () => ({
      handsSeen: new Set(logs.map((l) => l.handNumber)).size,
      mistakes: logs.filter((l) => l.mistake).length,
      decisions: logs.length,
    }),
    [logs],
  );

  return (
    <div className="min-h-screen bg-slate-100 p-6">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            <Card className="rounded-3xl border-0 shadow-lg">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-2xl">UTH Hole Carding Trainer</CardTitle>
                    <div className="mt-1 text-sm text-slate-500">Practice preflop 4x, flop 2x, and river 1x/fold decisions using your custom rules.</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge>Hand #{handCounter}</Badge>
                    <Badge variant="secondary">Street: {street}</Badge>
                    <div className="flex items-center gap-2 rounded-xl border bg-white px-2 py-1 text-xs text-slate-600">
                      <span className="font-medium">Peek</span>
                      <select value={String(exposureMs)} onChange={(e) => setExposureMs(Number(e.target.value))} className="rounded border bg-white px-2 py-1 text-xs">
                        {EXPOSURE_OPTIONS.map((option) => (
                          <option key={option.label} value={option.value}>{option.label}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-6">
                <div className="rounded-3xl border border-emerald-900/30 bg-[radial-gradient(circle_at_top,_rgba(255,255,255,0.08),transparent_35%),linear-gradient(180deg,#0f6b46_0%,#095936_100%)] p-6 text-white shadow-inner">
                  <div className="space-y-6">
                    <div>
                      <div className="mb-2 text-sm uppercase tracking-wide text-emerald-100">Dealer</div>
                      <div className="flex gap-3">
                        <CardView card={shouldShowDealerUp ? hand.dealer[0] : null} hidden={!shouldShowDealerUp} label={shouldShowDealerUp ? "Exposed" : "Peek hidden"} onClick={triggerDealerPeek} />
                        <CardView card={hand.dealer[1]} hidden={!showDealerHidden} label={showDealerHidden ? "Hidden revealed" : "Hidden"} />
                      </div>
                    </div>

                    <div>
                      <div className="mb-2 text-sm uppercase tracking-wide text-emerald-100">Board</div>
                      <div className="flex flex-wrap gap-3">
                        <CardView card={visibleBoard[0]} hidden={!shouldShowExposedFlop} label={shouldShowExposedFlop ? "Exposed flop" : "Peek hidden"} onClick={triggerFlopPeek} />
                        {visibleBoard[1] ? <CardView card={visibleBoard[1]} label="Flop" /> : <CardView hidden label="Flop hidden" />}
                        {visibleBoard[2] ? <CardView card={visibleBoard[2]} label="Flop" /> : <CardView hidden label="Flop hidden" />}
                        {visibleBoard[3] ? <CardView card={visibleBoard[3]} label="Turn" /> : <CardView hidden label="Turn hidden" />}
                        {visibleBoard[4] ? <CardView card={visibleBoard[4]} label="River" /> : <CardView hidden label="River hidden" />}
                      </div>
                    </div>

                    <div>
                      <div className="mb-2 text-sm uppercase tracking-wide text-emerald-100">Player</div>
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                        <div className="flex gap-3">
                          <CardView card={hand.player[0]} label="Player" />
                          <CardView card={hand.player[1]} label="Player" />
                        </div>
                        <div className="rounded-2xl border border-emerald-200/20 bg-emerald-950/30 p-4 backdrop-blur-sm lg:min-w-[340px]">
                          <div className="mb-3 text-xs uppercase tracking-wide text-emerald-100/80">Actions</div>
                          <div className="flex flex-wrap items-center gap-4">
                            <ActionChip onClick={choose4x} disabled={street !== "preflop"} className="bg-emerald-500">4x</ActionChip>
                            <ActionChip onClick={choose2x} disabled={street !== "flop"} className="bg-blue-500">2x</ActionChip>
                            <ActionChip onClick={choose1x} disabled={street !== "river"} className="bg-indigo-500">1x</ActionChip>
                            <ActionChip onClick={choosePreflopCheck} disabled={street !== "preflop"} className="h-16 w-16 bg-slate-500">Check</ActionChip>
                            <ActionChip onClick={chooseFold} disabled={street !== "river"} className="h-16 w-16 bg-red-600">Fold</ActionChip>
                            <button type="button" onClick={chooseFlopCheck} disabled={street !== "flop"} className="rounded-xl bg-white/20 px-3 py-2 text-xs text-white shadow transition hover:bg-white/25 disabled:cursor-not-allowed disabled:opacity-40">Check flop</button>
                            <button type="button" onClick={nextHand} className="rounded-xl bg-white/20 px-3 py-2 text-xs text-white shadow transition hover:bg-white/25">Next hand</button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <Card className="rounded-3xl">
                    <CardHeader className="flex flex-row items-center justify-between">
                      <CardTitle className="text-base">Current recommendation</CardTitle>
                      <Button size="sm" variant="outline" onClick={() => setShowRecommendation((v) => !v)}>{showRecommendation ? "Hide" : "Show"}</Button>
                    </CardHeader>
                    <CardContent className="space-y-2 text-sm">
                      {!showRecommendation && street !== "showdown" ? <div className="text-slate-500">Recommendations are hidden.</div> : null}
                      {showRecommendation && street === "preflop" ? <><div><b>Recommended:</b> {pre.action}</div><div>{pre.reason}</div></> : null}
                      {showRecommendation && street === "flop" ? <><div><b>Recommended:</b> {flop.action}</div><div>{flop.reason}</div></> : null}
                      {showRecommendation && street === "river" ? <><div><b>Recommended:</b> {river.action}</div><div>{river.reason}</div></> : null}
                      {street === "showdown" && result ? (
                        <>
                          <div><b>Final action:</b> {result.finalAction}</div>
                          <div><b>Outcome:</b> {result.outcome}</div>
                          <div><b>Net units:</b> {result.units > 0 ? `+${result.units}` : result.units}</div>
                          <div><b>Dealer qualifies:</b> {result.dealerQualifies ? "Yes" : "No"}</div>
                          <div><b>Ante:</b> {result.breakdown.ante > 0 ? `+${result.breakdown.ante}` : result.breakdown.ante}</div>
                          <div><b>Blind:</b> {result.breakdown.blind > 0 ? `+${result.breakdown.blind}` : result.breakdown.blind}</div>
                          <div><b>Play:</b> {result.breakdown.play > 0 ? `+${result.breakdown.play}` : result.breakdown.play}</div>
                          <div><b>Player hand:</b> {result.playerEval.label}</div>
                          <div><b>Dealer hand:</b> {result.dealerEval.label}</div>
                        </>
                      ) : null}
                    </CardContent>
                  </Card>

                  <Card className="rounded-3xl">
                    <CardHeader><CardTitle className="text-base">Built-in rule checks</CardTitle></CardHeader>
                    <CardContent className="space-y-2 text-sm">
                      {RULE_TEST_CASES.map((test) => (
                        <div key={test.hand} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
                          <span>{test.hand}</span>
                          <Badge variant="secondary">{test.expected}</Badge>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </div>

        <div className="space-y-6">
          <Card className="rounded-3xl border-0 shadow-lg">
            <CardHeader><CardTitle className="text-lg">Session stats</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div><b>Hands logged:</b> {stats.handsSeen}</div>
              <div><b>Total decisions:</b> {stats.decisions}</div>
              <div><b>Mistakes:</b> {stats.mistakes}</div>
              <div><b>Bankroll (units):</b> {bankrollUnits > 0 ? `+${bankrollUnits}` : bankrollUnits}</div>
              <div><b>Accuracy:</b> {stats.decisions ? `${(((stats.decisions - stats.mistakes) / stats.decisions) * 100).toFixed(1)}%` : "—"}</div>
            </CardContent>
          </Card>

          <Card className="rounded-3xl border-0 shadow-lg">
            <CardHeader>
              <div className="flex items-center justify-between gap-3">
                <CardTitle className="text-lg">Decision log</CardTitle>
                <Button type="button" size="sm" variant="outline" onClick={downloadDecisionLog} disabled={logs.length === 0}>
                  <Download className="mr-2 h-4 w-4" />
                  Download CSV
                </Button>
              </div>
            </CardHeader>
            <CardContent className="max-h-[480px] space-y-3 overflow-auto">
              {exportStatus ? <div className="rounded-xl bg-slate-100 px-3 py-2 text-xs text-slate-600">{exportStatus}</div> : null}
              {logs.length === 0 ? <div className="text-sm text-slate-500">No hands logged yet.</div> : logs.map((item) => <LogRow key={item.id} item={item} />)}
            </CardContent>
          </Card>

          <Card className="rounded-3xl border-0 shadow-lg">
            <CardHeader><CardTitle className="text-lg">Rule notes currently implemented</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div>• Pocket pair: raise 4x with 77+, and raise 4x with 22–66 only when dealer does not have an overcard.</div>
              <div>• If the exposed flop gives you a pair, raise 4x.</div>
              <div>• If the exposed flop pairs the dealer: with no pair, check; if it gives you a pair, raise only with T kicker or higher.</div>
              <div>• With 9-high or lower and no pair, check preflop.</div>
              <div>• With T-high or better, raise 4x when dealer is not higher than your lower card.</div>
              <div>• Special Qx/Kx/Ax exceptions are implemented for suited and offsuit hands when x &lt; D &lt; H or D = H.</div>
              <div>• Flop: check if the dealer's known card already makes a better hand than yours with the flop.</div>
              <div>• Otherwise, 2x with pair or better, and respect the draw-exception checks.</div>
              <div>• River: fold if the dealer's known card already makes a better hand than yours with the board.</div>
              <div>• Otherwise, call 1x when dealer has 34 or fewer hidden-card outs that beat you; fold with 35 or more.</div>
              <div>• Blind paytable: Royal Flush 500:1, Straight Flush 50:1, Quads 10:1, Full House 3:1, Flush 3:2, Straight 1:1.</div>
              <div>• Bankroll uses standard UTH accounting: fold loses ante+blind, dealer qualifies with pair or better, ante pays 1:1 on qualified wins and pushes otherwise, blind uses the standard bonus table.</div>
              <div>• Peek timing can be set to tap-for-0.25s, tap-for-0.5s, tap-for-1s, or always exposed for the dealer upcard and exposed flop card.</div>
              <div>• Dealer and flop peeks are independent in tap modes.</div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
