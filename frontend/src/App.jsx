import React, { useEffect, useState } from "react";
import { socket } from "./socket";
import PlayerView from "./components/PlayerView";
import ProjectorView from "./components/ProjectorView";
import AdminView from "./components/AdminView";

export default function App() {
  const [gameState, setGameState] = useState(null);
  const [connected, setConnected] = useState(socket.connected);

  const path = window.location.pathname;
  const params = new URLSearchParams(window.location.search);
  const roomCode = (params.get("room") || "DEMO").toUpperCase();

  useEffect(() => {
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onStateSync = (state) => setGameState(state);

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("state_sync", onStateSync);

    if (path === "/projector" || path === "/admin") {
      socket.emit("join_room", {
        roomCode,
        role: path === "/projector" ? "projector" : "admin",
      });
    }

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("state_sync", onStateSync);
    };
  }, [path, roomCode]);

  if (path === "/projector") {
    return <ProjectorView gameState={gameState} roomCode={roomCode} connected={connected} />;
  }

  if (path === "/admin") {
    return <AdminView gameState={gameState} roomCode={roomCode} connected={connected} />;
  }

  return <PlayerView gameState={gameState} roomCode={roomCode} connected={connected} />;
}