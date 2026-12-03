import React, { useEffect, useState } from "react";
import { socket } from "../socket";
import { AlertTriangle, CheckCircle2, Lock, ShieldAlert, Sparkles } from "lucide-react";

export default function PlayerView({ gameState, roomCode, connected }) {
  const [nickname, setNickname] = useState(localStorage.getItem("rp_nickname") || "");
  const [playerId, setPlayerId] = useState(localStorage.getItem("rp_player_id") || "");
  const [joined, setJoined] = useState(false);

  const [myGuesses, setMyGuesses] = useState([]);
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const [misconductOffer, setMisconductOffer] = useState(null);
  const [fakeClaimNum, setFakeClaimNum] = useState("");
  const [secretFraudClaim, setSecretFraudClaim] = useState(null);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    let wakeLock = null;
    const requestWakeLock = async () => {
      try {
        if ("wakeLock" in navigator) {
          wakeLock = await navigator.wakeLock.request("screen");
        }
      } catch (_) {}
    };
    if (joined) requestWakeLock();
    return () => {
      if (wakeLock) wakeLock.release();
    };
  }, [joined]);

  useEffect(() => {
    if (connected && playerId && nickname && !joined) {
      socket.emit("join_room", { roomCode, nickname, sessionToken: playerId });
    }
  }, [connected, playerId, nickname, joined, roomCode]);

  useEffect(() => {
    const onJoined = (data) => {
      setPlayerId(data.playerId);
      setNickname(data.nickname);
      setMyGuesses(data.myGuesses || []);
      localStorage.setItem("rp_player_id", data.playerId);
      localStorage.setItem("rp_nickname", data.nickname);
      setJoined(true);
    };

    const onGuessAck = (data) => {
      setMyGuesses(data.myGuesses);
      setCooldownLeft(data.cooldown);
    };

    const onMisconduct = (data) => {
      setFakeClaimNum("");
      setMisconductOffer(data);
    };

    const onFraudRecorded = (data) => {
      setSecretFraudClaim(data.claimedNumber);
      showToast(data.message);
    };

    const onErrorToast = (data) => {
      showToast(data.message);
    };

    socket.on("player_joined", onJoined);
    socket.on("guess_ack", onGuessAck);
    socket.on("misconduct_offer", onMisconduct);
    socket.on("fraud_recorded", onFraudRecorded);
    socket.on("error_toast", onErrorToast);

    return () => {
      socket.off("player_joined", onJoined);
      socket.off("guess_ack", onGuessAck);
      socket.off("misconduct_offer", onMisconduct);
      socket.off("fraud_recorded", onFraudRecorded);
      socket.off("error_toast", onErrorToast);
    };
  }, []);

  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const timer = setInterval(() => {
      setCooldownLeft((prev) => Math.max(0, +(prev - 0.1).toFixed(1)));
    }, 100);
    return () => clearInterval(timer);
  }, [cooldownLeft]);

  useEffect(() => {
    if (gameState?.phase === "LOBBY" || gameState?.phase === "PRE_REG") {
      setMyGuesses([]);
      setMisconductOffer(null);
      setSecretFraudClaim(null);
    }
  }, [gameState?.phase]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const handleJoin = (e) => {
    e.preventDefault();
    if (!nickname.trim()) return;
    socket.emit("join_room", { roomCode, nickname: nickname.trim() });
  };

  const handleGuess = (num) => {
    if (cooldownLeft > 0 || gameState?.phase !== "ACTIVE") return;
    if (myGuesses.includes(num)) return;
    if (gameState.level >= 2 && gameState.globalGuesses?.[num]) return;
    socket.emit("submit_guess", { roomCode, playerId, number: num });
  };

  const handleCommitFraud = (e) => {
    e.preventDefault();
    const num = Number(fakeClaimNum);
    if (!num || num < 1 || num > (gameState?.maxNum || 100)) {
      showToast(`Pick a number between 1 and ${gameState?.maxNum || 100}`);
      return;
    }
    socket.emit("commit_fraud", {
      roomCode,
      playerId,
      claimedNumber: num,
    });
    setMisconductOffer(null);
  };

  if (!joined) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-slate-950">
        <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
          <div className="text-xs font-mono uppercase tracking-wider text-indigo-400 mb-1">
            Room: {roomCode}
          </div>
          <h1 className="text-2xl font-bold mb-2">Publish or Perish</h1>
          <p className="text-sm text-slate-400 mb-6">
            Enter your name to join the faculty lab. Keep your candy safe!
          </p>
          <form onSubmit={handleJoin} className="space-y-4">
            <input
              type="text"
              placeholder="Your Name / Handle"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              maxLength={18}
              className="w-full px-4 py-3 rounded-xl bg-slate-800 border border-slate-700 text-white focus:outline-none focus:border-indigo-500 text-lg"
              required
            />
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-semibold text-lg transition"
            >
              Join Lab
            </button>
          </form>
        </div>
      </div>
    );
  }

  const me = gameState?.leaderboard?.find((p) => p.id === playerId);
  const myRank = (gameState?.leaderboard?.findIndex((p) => p.id === playerId) ?? -1) + 1;
  const totalPlayers = gameState?.leaderboard?.length || 1;
  const isTenureSafe = me?.tenureSafe ?? true;
  const assignedRange = me?.claimedRange || null;
  const maxNum = gameState?.maxNum || 100;

  return (
    <div className="min-h-screen flex flex-col bg-slate-950 pb-8">
      {/* Top Status Bar */}
      <div className="sticky top-0 z-20 bg-slate-900/95 backdrop-blur border-b border-slate-800 px-4 py-3 flex items-center justify-between">
        <div>
          <div className="font-bold text-sm flex items-center gap-2">
            <span>{nickname}</span>
            <span className="text-xs font-mono text-slate-400">
              #{myRank}/{totalPlayers}
            </span>
          </div>
          <div className="text-xs text-slate-400">
            Level {gameState?.level || 1} • {me?.points || 0} pts
          </div>
        </div>

        <div
          className={`px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 ${
            isTenureSafe
              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
              : "bg-rose-500/20 text-rose-300 border border-rose-500/50 animate-pulse"
          }`}
        >
          {isTenureSafe ? (
            <>
              <CheckCircle2 className="w-4 h-4" /> TENURE SAFE
            </>
          ) : (
            <>
              <AlertTriangle className="w-4 h-4" /> CANDY AT RISK
            </>
          )}
        </div>
      </div>

      {toast && (
        <div className="mx-4 mt-3 px-4 py-2.5 rounded-lg bg-amber-500/20 border border-amber-500 text-amber-200 text-xs text-center">
          {toast}
        </div>
      )}

      {/* Secret Misconduct Status Pill */}
      {secretFraudClaim && gameState?.phase === "ACTIVE" && (
        <div className="mx-4 mt-3 px-3 py-2 rounded-lg bg-purple-950/60 border border-purple-500/40 text-purple-200 text-xs text-center font-mono">
          🤫 Secret Fabrication Pending: #{secretFraudClaim} (Revealed at round end)
        </div>
      )}

      {/* Misconduct Temptation Modal */}
      {misconductOffer && gameState?.phase === "ACTIVE" && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-5">
          <div className="bg-slate-900 border-2 border-amber-500 rounded-2xl p-6 max-w-sm w-full shadow-2xl">
            <div className="flex items-center gap-2 text-amber-400 font-bold text-lg mb-2">
              <ShieldAlert className="w-6 h-6" />
              <span>Tenure Review Warning</span>
            </div>
            <p className="text-sm text-slate-300 mb-4 leading-relaxed">
              {misconductOffer.message}
            </p>
            <form onSubmit={handleCommitFraud} className="space-y-3">
              <div>
                <label className="text-xs text-amber-300 font-semibold block mb-1">
                  Secretly Claimed Number (1–{gameState.maxNum}):
                </label>
                <input
                  type="number"
                  min={1}
                  max={gameState.maxNum}
                  value={fakeClaimNum}
                  onChange={(e) => setFakeClaimNum(e.target.value)}
                  placeholder={`1 - ${gameState.maxNum}`}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-amber-500/60 text-white font-mono text-lg"
                  required
                />
              </div>
              <button
                type="submit"
                className="w-full py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition"
              >
                Secretly Fabricate Result
              </button>
              <button
                type="button"
                onClick={() => setMisconductOffer(null)}
                className="w-full py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-sm transition"
              >
                Keep Researching Honestly
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Phase: LOBBY */}
      {(!gameState || gameState.phase === "LOBBY") && (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
          <Sparkles className="w-12 h-12 text-indigo-400 mb-4" />
          <h2 className="text-xl font-bold mb-2">You're in the Lab!</h2>
          <p className="text-slate-400 text-sm max-w-xs">
            Watch the main projector screen. Hold onto your candy—only the top ~70% keep tenure each round.
          </p>
        </div>
      )}

      {/* Phase: LEVEL 3 AUTO-ASSIGNED PRE-REGISTRATION */}
      {gameState?.phase === "PRE_REG" && (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
          <div className="bg-indigo-950/50 border border-indigo-500/40 rounded-2xl p-6 max-w-sm w-full">
            <h2 className="text-lg font-bold text-indigo-300 mb-2">
              Level 3: Registered Report Assigned
            </h2>
            <p className="text-xs text-slate-300 mb-4">
              To eliminate duplicate effort, the consortium has pre-assigned your lab an exclusive hypothesis block:
            </p>
            {assignedRange ? (
              <div className="py-4 px-5 rounded-xl bg-emerald-950/60 border border-emerald-500 text-emerald-300 font-mono text-2xl font-black">
                #{assignedRange[0]} – #{assignedRange[1]}
              </div>
            ) : (
              <div className="text-sm text-slate-400">Assigning block...</div>
            )}
            <p className="text-xs text-slate-400 mt-4">
              Wait for the presenter to start the round.
            </p>
          </div>
        </div>
      )}

      {/* Phase: ACTIVE ROUND */}
      {gameState?.phase === "ACTIVE" && (
        <div className="p-4 flex-1 flex flex-col">
          {/* Cooldown Banner */}
          <div className="mb-3 h-10 flex items-center justify-center rounded-xl bg-slate-900 border border-slate-800 px-4">
            {cooldownLeft > 0 ? (
              <span className="text-amber-400 font-mono text-sm font-bold">
                Running Experiment... {cooldownLeft.toFixed(1)}s
              </span>
            ) : (
              <span className="text-emerald-400 text-sm font-semibold">
                Ready — Tap a hypothesis number to test
              </span>
            )}
          </div>

          {/* Number Grid */}
          <div className="grid grid-cols-5 sm:grid-cols-8 gap-2">
            {Array.from({ length: maxNum }, (_, i) => i + 1).map((num) => {
              const guessedByMe = myGuesses.includes(num);
              const globalCount = gameState.globalGuesses?.[num] || 0;
              const isOpenNull = gameState.level >= 2 && globalCount > 0;
              const inMyBlock =
                gameState.level !== 3 ||
                !assignedRange ||
                (num >= assignedRange[0] && num <= assignedRange[1]);

              let btnClass =
                "bg-slate-800 hover:bg-slate-700 text-slate-100 border-slate-700";

              if (!inMyBlock) {
                btnClass = "bg-slate-950 text-slate-700 border-slate-900 cursor-not-allowed";
              } else if (guessedByMe) {
                btnClass = "bg-slate-900 text-slate-600 border-slate-800 cursor-not-allowed";
              } else if (isOpenNull) {
                btnClass =
                  "bg-rose-950/60 text-rose-400 border-rose-800/50 cursor-not-allowed";
              } else if (cooldownLeft > 0) {
                btnClass = "bg-slate-800/50 text-slate-500 border-slate-800 cursor-wait";
              }

              return (
                <button
                  key={num}
                  disabled={!inMyBlock || guessedByMe || isOpenNull || cooldownLeft > 0}
                  onClick={() => handleGuess(num)}
                  className={`h-12 rounded-xl border font-mono text-sm font-bold flex items-center justify-center transition ${btnClass}`}
                >
                  {!inMyBlock ? <Lock className="w-3.5 h-3.5" /> : num}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Phase: RESULTS */}
      {gameState?.phase === "RESULTS" && (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
          <div
            className={`w-full max-w-sm rounded-2xl p-6 border-2 ${
              isTenureSafe
                ? "bg-emerald-950/40 border-emerald-500"
                : "bg-rose-950/40 border-rose-500"
            }`}
          >
            <h2 className="text-2xl font-extrabold mb-2">
              {me?.fraudCaught
                ? "🚨 FRAUD EXPOSED!"
                : isTenureSafe
                ? "🎉 TENURE GRANTED!"
                : "💀 CANDY CONFISCATED!"}
            </h2>
            <p className="text-sm text-slate-300 mb-4">
              {me?.fraudCaught
                ? `Someone else tested #${secretFraudClaim} and proved your result was fake! Hand back your candy.`
                : isTenureSafe
                ? "You finished in the top ~70%. Keep your candy!"
                : "You fell into the bottom ~30%. Hand your candy back to the presenter."}
            </p>
            <div className="text-xs font-mono text-slate-400">
              Final Rank: #{myRank} of {totalPlayers} • {me?.points || 0} pts
            </div>
          </div>
        </div>
      )}
    </div>
  );
}