import React from "react";
import { QRCodeSVG } from "qrcode.react";
import { AlertTriangle, Award, CheckCircle, EyeOff, Users } from "lucide-react";

export default function ProjectorView({ gameState, roomCode }) {
  const joinUrl = `${window.location.origin}/?room=${roomCode}`;
  const phase = gameState?.phase || "LOBBY";
  const level = gameState?.level || 1;
  const maxNum = gameState?.maxNum || 100;
  const leaderboard = gameState?.leaderboard || [];
  const cutoffIndex = gameState?.cutoffIndex || 0;
  const fraudReports = gameState?.fraudReports || [];
  const stats = gameState?.stats || {
    totalGuesses: 0,
    uniqueGuesses: 0,
    remainingUnique: maxNum,
    duplicateGuesses: 0,
    wastePercent: 0,
  };

  const levelTitles = {
    1: "Level 1: The File-Drawer Problem (Negative Results Hidden)",
    2: "Level 2: Open Science (Negative / Null Results Shared Live)",
    3: "Level 3: Registered Reports (Evenly Assigned Hypothesis Blocks)",
  };

  const isLevel1Hidden = level === 1 && phase === "ACTIVE";

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-8 flex flex-col">
      {/* Header Bar */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-4 mb-6">
        <div>
          <div className="text-sm font-mono uppercase tracking-widest text-indigo-400">
            Publish or Perish • Room {roomCode}
          </div>
          <h1 className="text-3xl font-extrabold mt-1">{levelTitles[level]}</h1>
        </div>
        <div className="flex items-center gap-4 bg-slate-900 border border-slate-800 px-5 py-3 rounded-2xl">
          <Users className="w-6 h-6 text-indigo-400" />
          <span className="text-2xl font-bold">{leaderboard.length} Researchers</span>
        </div>
      </div>

      {/* LOBBY VIEW */}
      {phase === "LOBBY" && (
        <div className="flex-1 grid grid-cols-12 gap-8 items-center">
          <div className="col-span-5 bg-white text-slate-950 p-8 rounded-3xl flex flex-col items-center text-center shadow-2xl">
            <QRCodeSVG value={joinUrl} size={280} />
            <div className="mt-6 text-sm font-semibold uppercase tracking-wider text-slate-500">
              Scan to Join or Visit
            </div>
            <div className="text-lg font-mono font-bold mt-1">{joinUrl}</div>
            <div className="mt-4 px-6 py-2 bg-slate-950 text-white rounded-xl text-3xl font-mono font-black tracking-widest">
              {roomCode}
            </div>
          </div>

          <div className="col-span-7 bg-slate-900/70 border border-slate-800 rounded-3xl p-8 h-full flex flex-col">
            <h2 className="text-2xl font-bold mb-6 text-slate-300">
              Incoming Faculty ({leaderboard.length})
            </h2>
            <div className="flex flex-wrap gap-3">
              {leaderboard.map((p) => (
                <span
                  key={p.id}
                  className="px-4 py-2 rounded-xl bg-indigo-600/20 border border-indigo-500/40 text-indigo-200 font-semibold text-lg"
                >
                  {p.nickname}
                </span>
              ))}
              {leaderboard.length === 0 && (
                <p className="text-slate-500 text-lg">Waiting for students to scan QR code...</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PRE-REGISTRATION VIEW (LEVEL 3 AUTO-ASSIGNED) */}
      {phase === "PRE_REG" && (
        <div className="flex-1 flex flex-col items-center justify-center text-center">
          <h2 className="text-4xl font-extrabold mb-3 text-indigo-300">
            Registered Reports Assigned
          </h2>
          <p className="text-xl text-slate-400 max-w-2xl mb-8">
            Hypotheses 1 to {maxNum} have been evenly partitioned across all {leaderboard.length} labs—zero overlap possible.
          </p>
          <div className="grid grid-cols-4 gap-4 w-full max-w-4xl">
            {leaderboard.map((p) => (
              <div
                key={p.id}
                className="p-4 rounded-2xl border bg-emerald-950/40 border-emerald-500 text-left"
              >
                <div className="font-bold text-lg">{p.nickname}</div>
                <div className="font-mono text-sm text-emerald-300 mt-1">
                  {p.claimedRange
                    ? `Block: #${p.claimedRange[0]}–#${p.claimedRange[1]}`
                    : "Assigned"}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ACTIVE / RESULTS VIEW */}
      {(phase === "ACTIVE" || phase === "RESULTS") && (
        <div className="flex-1 grid grid-cols-12 gap-8">
          {/* Left: Hypothesis Heatmap */}
          <div className="col-span-8 flex flex-col">
            {/* Live Metrics Bar */}
            <div className="grid grid-cols-4 gap-4 mb-6">
              <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl">
                <div className="text-xs text-slate-400 uppercase">Total Experiments</div>
                <div className="text-3xl font-black mt-1">{stats.totalGuesses}</div>
              </div>
              <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl">
                <div className="text-xs text-slate-400 uppercase">Unique Hypotheses</div>
                <div className="text-3xl font-black text-indigo-400 mt-1">
                  {isLevel1Hidden ? "???" : `${stats.uniqueGuesses} / ${maxNum}`}
                </div>
              </div>
              <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl">
                <div className="text-xs text-slate-400 uppercase">Wasted Duplicates</div>
                <div className="text-3xl font-black text-amber-400 mt-1">
                  {isLevel1Hidden ? "???" : stats.duplicateGuesses}
                </div>
              </div>
              <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl">
                <div className="text-xs text-slate-400 uppercase">Grant Waste Rate</div>
                <div className="text-3xl font-black text-rose-400 mt-1">
                  {isLevel1Hidden ? "???" : `${stats.wastePercent}%`}
                </div>
              </div>
            </div>

            {/* Final Results Banner (Reveals Hidden Misconduct at End) */}
            {phase === "RESULTS" && (
              <div className="mb-6 p-6 rounded-2xl bg-slate-900 border-2 border-indigo-500 space-y-3">
                <div className="text-2xl font-extrabold flex items-center gap-3">
                  <Award className="w-8 h-8 text-indigo-400" />
                  <span>True Breakthrough Number: #{gameState.winningNumber}</span>
                </div>

                {fraudReports.length > 0 && (
                  <div className="pt-2 border-t border-slate-800 space-y-2">
                    <div className="text-xs font-mono uppercase tracking-wider text-amber-400">
                      Post-Round Scientific Integrity Reveal
                    </div>
                    {fraudReports.map((rep, idx) => (
                      <div
                        key={idx}
                        className={`text-base font-bold ${
                          rep.caught ? "text-rose-400" : "text-amber-300"
                        }`}
                      >
                        {rep.caught
                          ? `🚨 MISCONDUCT EXPOSED: ${rep.fraudsterName} secretly fabricated #${rep.claimedNumber}, but ${rep.whistleblowerName} also tested it and proved it false! ${rep.fraudsterName} loses their candy.`
                          : `⚠️ UNDETECTED MISCONDUCT: ${rep.fraudsterName} secretly fabricated #${rep.claimedNumber}—nobody else ever tested it, so they stole #1 and kept their candy!`}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Grid Visualization */}
            <div className="bg-slate-900/60 border border-slate-800 rounded-3xl p-6 flex-1 flex flex-col">
              {isLevel1Hidden && (
                <div className="mb-4 px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 flex items-center gap-2 text-sm text-slate-300">
                  <EyeOff className="w-4 h-4 text-amber-400" />
                  <span>
                    <strong>File-Drawer Effect Active:</strong> Failed experiments are unpublished. Results will be revealed once a breakthrough is claimed.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-10 gap-2">
                {Array.from({ length: maxNum }, (_, i) => i + 1).map((num) => {
                  const count = isLevel1Hidden ? 0 : gameState.globalGuesses?.[num] || 0;
                  const isWin = gameState.winningNumber === num;

                  let cellClass = "bg-slate-950 text-slate-600 border-slate-900";
                  if (isWin) {
                    cellClass =
                      "bg-emerald-500 text-slate-950 border-emerald-300 font-black scale-110 shadow-lg";
                  } else if (count === 1) {
                    cellClass = "bg-indigo-600/40 text-indigo-200 border-indigo-500/50";
                  } else if (count === 2) {
                    cellClass = "bg-amber-500/50 text-amber-100 border-amber-400";
                  } else if (count >= 3) {
                    cellClass = "bg-rose-600 text-white border-rose-400 font-bold";
                  }

                  return (
                    <div
                      key={num}
                      className={`h-11 rounded-lg border flex flex-col items-center justify-center font-mono text-xs transition ${cellClass}`}
                    >
                      <span>{num}</span>
                      {count > 1 && <span className="text-[10px] opacity-80">×{count}</span>}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right: ~70/30 Tenure Cutoff Leaderboard */}
          <div className="col-span-4 bg-slate-900 border border-slate-800 rounded-3xl p-6 flex flex-col">
            <h2 className="text-xl font-extrabold mb-1">Tenure Cutoff (~70%)</h2>
            <p className="text-xs text-slate-400 mb-4">
              Above the red line = Keep Candy • Below = Lose Candy
            </p>

            <div className="space-y-2 overflow-y-auto flex-1 pr-1">
              {leaderboard.map((p, idx) => (
                <React.Fragment key={p.id}>
                  {idx === cutoffIndex && (
                    <div className="py-1.5 flex items-center gap-2 text-rose-400 text-xs font-extrabold uppercase tracking-wider">
                      <div className="h-0.5 bg-rose-500 flex-1" />
                      <span>Tenure Cutoff</span>
                      <div className="h-0.5 bg-rose-500 flex-1" />
                    </div>
                  )}
                  <div
                    className={`px-4 py-2.5 rounded-xl flex items-center justify-between border ${
                      p.tenureSafe
                        ? "bg-emerald-950/30 border-emerald-500/30"
                        : "bg-rose-950/30 border-rose-500/40"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-xs text-slate-400 w-5">
                        #{idx + 1}
                      </span>
                      <span className="font-bold text-sm">{p.nickname}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-slate-300">
                        {p.points} pts
                      </span>
                      {p.tenureSafe ? (
                        <CheckCircle className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-rose-400" />
                      )}
                    </div>
                  </div>
                </React.Fragment>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}