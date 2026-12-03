import React, { useState } from "react";
import { socket } from "../socket";
import { Play, ShieldAlert, RotateCcw, FastForward, AlertOctagon } from "lucide-react";

export default function AdminView({ gameState, roomCode }) {
  const [pin, setPin] = useState(localStorage.getItem("rp_admin_pin") || "");
  const [cooldown, setCooldown] = useState(3);

  const sendCommand = (action, extra = {}) => {
    localStorage.setItem("rp_admin_pin", pin);
    socket.emit("admin_command", {
      pin,
      roomCode,
      action,
      ...extra,
    });
  };

  const fraudReports = gameState?.phase === "RESULTS" ? gameState?.fraudReports || [] : [];
  const maxNum = gameState?.maxNum || 100;
  const remainingUnique = gameState?.stats?.remainingUnique ?? maxNum;
  const remainingPct = Math.round((remainingUnique / maxNum) * 100);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6 max-w-2xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-extrabold">Presenter Control Deck</h1>
          <p className="text-sm text-slate-400">
            Room: <span className="font-mono text-indigo-400">{roomCode}</span> • Phase:{" "}
            <span className="font-mono text-emerald-400">{gameState?.phase || "OFFLINE"}</span>
          </p>
        </div>
        <a
          href={`/projector?room=${roomCode}`}
          target="_blank"
          rel="noreferrer"
          className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-semibold"
        >
          Open Projector ↗
        </a>
      </div>

      {/* Admin-Only Progress Bar for Unique Hypotheses Remaining */}
      {gameState?.phase === "ACTIVE" && (
        <div className="mb-6 bg-slate-900 border border-slate-800 p-4 rounded-2xl">
          <div className="flex justify-between items-center text-xs font-mono mb-2">
            <span className="text-slate-300 font-bold uppercase tracking-wider">
              Unique Hypotheses Remaining (Auto-Win at 0)
            </span>
            <span className="text-indigo-400 font-extrabold text-sm">
              {remainingUnique} / {maxNum} ({remainingPct}%)
            </span>
          </div>
          <div className="w-full h-3 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
            <div
              className="h-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all duration-300"
              style={{ width: `${remainingPct}%` }}
            />
          </div>
        </div>
      )}

      {/* End-of-Round Presenter Fraud Reveal */}
      {fraudReports.length > 0 && (
        <div className="mb-6 space-y-3">
          {fraudReports.map((rep, idx) => (
            <div
              key={idx}
              className={`p-4 rounded-2xl border-2 flex items-start gap-3 ${
                rep.caught
                  ? "bg-rose-950/70 border-rose-500 text-rose-100"
                  : "bg-amber-950/70 border-amber-500 text-amber-100"
              }`}
            >
              <AlertOctagon className="w-6 h-6 shrink-0 mt-0.5 text-amber-400" />
              <div>
                <div className="font-extrabold text-base">
                  {rep.caught
                    ? `FABRICATION CAUGHT: ${rep.fraudsterName}`
                    : `UNDETECTED FABRICATION: ${rep.fraudsterName}`}
                </div>
                <p className="text-sm mt-1">
                  {rep.caught
                    ? `${rep.fraudsterName} secretly fabricated #${rep.claimedNumber}, which ${rep.whistleblowerName} also tested! They were exposed and lost their candy.`
                    : `${rep.fraudsterName} secretly fabricated #${rep.claimedNumber}—nobody else tested it, so they stole #1!`}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* PIN Auth */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 mb-6">
        <label className="text-xs font-mono uppercase text-slate-400 block mb-1">
          Admin PIN
        </label>
        <input
          type="password"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          placeholder="Enter ADMIN_PIN (default: 1234)"
          className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700"
        />
      </div>

      {/* Round Flow Controls */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 mb-6 space-y-3">
        <h2 className="font-bold text-sm uppercase tracking-wider text-slate-400 mb-2">
          1. Presentation Flow
        </h2>

        <button
          onClick={() => sendCommand("OPEN_LOBBY")}
          className="w-full py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 font-semibold text-left flex items-center justify-between"
        >
          <span>Step 0: Open QR Join Lobby</span>
          <Play className="w-4 h-4" />
        </button>

        <button
          onClick={() => sendCommand("START_LEVEL_1")}
          className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-bold text-left flex items-center justify-between"
        >
          <span>Step 1: Start Level 1 (Blind File-Drawer)</span>
          <Play className="w-4 h-4" />
        </button>

        <button
          onClick={() => sendCommand("START_LEVEL_2")}
          className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-bold text-left flex items-center justify-between"
        >
          <span>Step 2: Start Level 2 (Open Null Results)</span>
          <Play className="w-4 h-4" />
        </button>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            onClick={() => sendCommand("OPEN_LEVEL_3_PREREG")}
            className="py-3 px-4 rounded-xl bg-purple-600 hover:bg-purple-500 font-bold text-sm"
          >
            Step 3A: Assign Level 3 Blocks
          </button>
          <button
            onClick={() => sendCommand("START_LEVEL_3")}
            className="py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold text-sm"
          >
            Step 3B: Start Level 3
          </button>
        </div>
      </div>

      {/* Live Lecture Triggers */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 mb-6 space-y-3">
        <h2 className="font-bold text-sm uppercase tracking-wider text-slate-400 mb-2">
          2. Manual Round Triggers
        </h2>

        <button
          onClick={() => sendCommand("TRIGGER_MISCONDUCT_NOW")}
          className="w-full py-3.5 px-4 rounded-xl bg-rose-950/70 border border-rose-500/60 hover:bg-rose-900/70 text-rose-200 font-bold text-left flex items-center justify-between"
        >
          <span>1. Send Secret Fabricate Prompt to Bottom ~30%</span>
          <ShieldAlert className="w-5 h-5 text-rose-400" />
        </button>

        <button
          onClick={() => sendCommand("ARM_NEXT_UNIQUE_WIN")}
          className={`w-full py-3.5 px-4 rounded-xl font-bold text-left flex items-center justify-between border transition ${
            gameState?.nextUniqueWins
              ? "bg-emerald-950/70 border-emerald-500 text-emerald-300"
              : "bg-slate-800 border-slate-700 hover:bg-slate-700 text-slate-100"
          }`}
        >
          <span>
            {gameState?.nextUniqueWins
              ? "✓ ARMED: Next Unique Guess Will Win!"
              : "2. Make Next Unique Guess Win"}
          </span>
          <FastForward className="w-5 h-5" />
        </button>

        <div className="pt-2 flex items-center gap-3">
          <span className="text-sm text-slate-300">Cooldown ({cooldown}s):</span>
          <input
            type="range"
            min={0.5}
            max={5}
            step={0.5}
            value={cooldown}
            onChange={(e) => {
              const val = Number(e.target.value);
              setCooldown(val);
              sendCommand("SET_COOLDOWN", { cooldown: val });
            }}
            className="flex-1"
          />
        </div>
      </div>

      <button
        onClick={() => sendCommand("RESET_ROOM")}
        className="w-full py-3 px-4 rounded-xl bg-slate-900 border border-slate-800 hover:border-rose-500 text-slate-400 hover:text-rose-400 text-sm font-semibold flex items-center justify-center gap-2"
      >
        <RotateCcw className="w-4 h-4" /> Reset Entire Room
      </button>
    </div>
  );
}