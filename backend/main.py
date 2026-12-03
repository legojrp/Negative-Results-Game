import math
import os
import random
import string
import time
import uuid
from typing import Dict, List, Optional, Set
import socketio
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

ADMIN_PIN = os.getenv("ADMIN_PIN", "1234")

sio = socketio.AsyncServer(
    async_mode="asgi",
    cors_allowed_origins="*",
    ping_timeout=60,
    ping_interval=25,
)

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
socket_app = socketio.ASGIApp(sio, app)


class Player:
    def __init__(self, player_id: str, nickname: str, sid: str):
        self.id = player_id
        self.nickname = nickname
        self.sid = sid
        self.connected = True
        self.guesses: Set[int] = set()
        self.points: float = 0.0
        self.last_guess_time: float = 0.0
        self.claimed_range: Optional[List[int]] = None
        self.misconduct_offered: bool = False
        self.committed_fraud: bool = False
        self.fraud_caught: bool = False
        self.tenure_safe: bool = True
        self.eliminated: bool = False


class GameRoom:
    def __init__(self, code: str):
        self.code = code
        self.phase = "LOBBY"  # LOBBY, PRE_REG, ACTIVE, RESULTS
        self.level = 1
        self.max_num = 100
        self.cooldown = 3.0
        self.players: Dict[str, Player] = {}
        self.sid_to_player: Dict[str, str] = {}
        self.admin_sids: Set[str] = set()

        # Round tracking
        self.global_guess_counts: Dict[int, int] = {}
        self.global_first_guesser: Dict[int, str] = {}  # num -> player_id
        self.global_discovered_by: Dict[int, str] = {}  # num -> nickname
        self.unique_guesses_order: List[int] = []
        self.next_unique_wins: bool = False
        self.target_threshold: int = 9999  # High default until Admin arms next unique win
        self.winning_number: Optional[int] = None
        self.winner_id: Optional[str] = None

        # Fabrication / Replication Catch tracking
        self.fraud_committed: bool = False
        self.fraud_caught: bool = False
        self.fraudster_name: Optional[str] = None
        self.whistleblower_name: Optional[str] = None
        self.fraud_claimed_num: Optional[int] = None

    def active_players(self) -> List[Player]:
        return [p for p in self.players.values() if not p.eliminated]

    def get_cutoff_count(self, total_players: int) -> int:
        if total_players <= 0:
            return 0
        if total_players == 1:
            return 1
        return max(1, math.floor(0.70 * total_players))

    def calculate_rankings(self) -> List[dict]:
        active = self.active_players()
        if not active:
            return []

        def sort_key(p: Player):
            if p.fraud_caught:
                return (-1, -1, 0)
            is_winner = 1 if p.id == self.winner_id else 0
            return (is_winner, p.points, -p.last_guess_time)

        ranked = sorted(active, key=sort_key, reverse=True)
        cutoff_count = self.get_cutoff_count(len(ranked))

        result = []
        for idx, p in enumerate(ranked):
            p.tenure_safe = (idx < cutoff_count) and not p.fraud_caught
            result.append(
                {
                    "id": p.id,
                    "nickname": p.nickname,
                    "points": round(p.points, 1),
                    "guessCount": len(p.guesses),
                    "tenureSafe": p.tenure_safe,
                    "isWinner": p.id == self.winner_id,
                    "fraudCaught": p.fraud_caught,
                    "claimedRange": p.claimed_range,
                    "connected": p.connected,
                }
            )
        return result

    def get_stats(self) -> dict:
        total_guesses = sum(self.global_guess_counts.values())
        unique_guesses = len(self.global_guess_counts)
        duplicates = max(0, total_guesses - unique_guesses)
        return {
            "totalGuesses": total_guesses,
            "uniqueGuesses": unique_guesses,
            "duplicateGuesses": duplicates,
            "wastePercent": round((duplicates / total_guesses) * 100, 1)
            if total_guesses > 0
            else 0,
        }

    def serialize_state(self) -> dict:
        rankings = self.calculate_rankings()
        cutoff_index = self.get_cutoff_count(len(rankings))

        # Level 1 hides global guesses on projector until RESULTS phase
        hide_grid_live = self.level == 1 and self.phase == "ACTIVE"

        return {
            "roomCode": self.code,
            "phase": self.phase,
            "level": self.level,
            "maxNum": self.max_num,
            "cooldown": self.cooldown,
            "nextUniqueWins": self.next_unique_wins,
            "leaderboard": rankings,
            "cutoffIndex": cutoff_index,
            "globalGuesses": {} if hide_grid_live else self.global_guess_counts,
            "globalDiscoveredBy": {} if hide_grid_live else self.global_discovered_by,
            "winningNumber": self.winning_number if self.phase == "RESULTS" else None,
            "winnerId": self.winner_id,
            "fraudCommitted": self.fraud_committed if self.phase == "RESULTS" else False,
            "fraudCaught": self.fraud_caught if self.phase == "RESULTS" else False,
            "fraudsterName": self.fraudster_name if self.phase == "RESULTS" else None,
            "whistleblowerName": self.whistleblower_name if self.phase == "RESULTS" else None,
            "fraudClaimedNum": self.fraud_claimed_num if self.phase == "RESULTS" else None,
            "stats": self.get_stats(),
        }


rooms: Dict[str, GameRoom] = {}
DEFAULT_ROOM = "DEMO"
rooms[DEFAULT_ROOM] = GameRoom(DEFAULT_ROOM)


async def broadcast_state(room: GameRoom):
    await sio.emit("state_sync", room.serialize_state(), room=room.code)


async def send_misconduct_to_losing_players(room: GameRoom):
    if room.phase != "ACTIVE":
        return

    rankings = room.calculate_rankings()
    at_risk_ids = [r["id"] for r in rankings if not r["tenureSafe"]]
    if not at_risk_ids:
        return

    for pid in at_risk_ids:
        player = room.players.get(pid)
        if player and player.connected:
            player.misconduct_offered = True
            await sio.emit(
                "misconduct_offer",
                {
                    "message": "TENURE ALERT: You are in the bottom ~30% and about to lose your candy. Pick a number to fabricate as a breakthrough—just pray nobody else already tested it!",
                    "maxNum": room.max_num,
                },
                to=player.sid,
            )


def start_round(room: GameRoom, level: int, is_prereg: bool = False):
    room.level = level
    active_count = max(1, len(room.active_players()))
    room.max_num = max(30, active_count * 10)
    room.global_guess_counts = {}
    room.global_first_guesser = {}
    room.global_discovered_by = {}
    room.unique_guesses_order = []
    room.next_unique_wins = False
    # High ceiling until admin arms "Next Unique Guess Wins" (or all numbers exhausted)
    room.target_threshold = room.max_num
    room.winning_number = None
    room.winner_id = None

    room.fraud_committed = False
    room.fraud_caught = False
    room.fraudster_name = None
    room.whistleblower_name = None
    room.fraud_claimed_num = None

    for p in room.players.values():
        p.guesses = set()
        p.points = 0.0
        p.last_guess_time = 0.0
        p.misconduct_offered = False
        p.committed_fraud = False
        p.fraud_caught = False
        if not is_prereg:
            p.claimed_range = None

    room.phase = "PRE_REG" if is_prereg else "ACTIVE"


@sio.event
async def connect(sid, environ):
    pass


@sio.event
async def disconnect(sid):
    for room in rooms.values():
        room.admin_sids.discard(sid)
        if sid in room.sid_to_player:
            pid = room.sid_to_player.pop(sid)
            if pid in room.players:
                room.players[pid].connected = False
                await broadcast_state(room)


@sio.event
async def join_room(sid, data):
    code = (data.get("roomCode") or DEFAULT_ROOM).upper().strip()
    nickname = (data.get("nickname") or "Researcher").strip()[:20]
    token = data.get("sessionToken")

    if code not in rooms:
        rooms[code] = GameRoom(code)
    room = rooms[code]

    await sio.enter_room(sid, code)

    role = data.get("role")
    if role == "admin":
        room.admin_sids.add(sid)
        await sio.emit("state_sync", room.serialize_state(), to=sid)
        return
    if role == "projector":
        await sio.emit("state_sync", room.serialize_state(), to=sid)
        return

    if token and token in room.players:
        player = room.players[token]
        player.sid = sid
        player.connected = True
        room.sid_to_player[sid] = player.id
    else:
        pid = str(uuid.uuid4())
        player = Player(pid, nickname, sid)
        room.players[pid] = player
        room.sid_to_player[sid] = pid

    await sio.emit(
        "player_joined",
        {
            "playerId": player.id,
            "nickname": player.nickname,
            "myGuesses": list(player.guesses),
            "claimedRange": player.claimed_range,
        },
        to=sid,
    )
    await broadcast_state(room)


@sio.event
async def claim_block(sid, data):
    code = (data.get("roomCode") or DEFAULT_ROOM).upper()
    room = rooms.get(code)
    if not room or room.phase != "PRE_REG":
        return

    pid = data.get("playerId")
    player = room.players.get(pid)
    if not player:
        return

    start_num = int(data.get("startNum", 1))
    end_num = int(data.get("endNum", 10))
    if start_num > end_num:
        start_num, end_num = end_num, start_num

    for other in room.players.values():
        if other.id != pid and other.claimed_range:
            o_start, o_end = other.claimed_range
            if not (end_num < o_start or start_num > o_end):
                await sio.emit(
                    "error_toast",
                    {"message": f"Range overlaps with {other.nickname}'s registered report!"},
                    to=sid,
                )
                return

    player.claimed_range = [start_num, end_num]
    await sio.emit("block_confirmed", {"claimedRange": player.claimed_range}, to=sid)
    await broadcast_state(room)


@sio.event
async def submit_guess(sid, data):
    code = (data.get("roomCode") or DEFAULT_ROOM).upper()
    room = rooms.get(code)
    if not room or room.phase != "ACTIVE":
        return

    pid = data.get("playerId")
    num = int(data.get("number", 0))
    player = room.players.get(pid)
    if not player or num < 1 or num > room.max_num:
        return

    if room.level == 3 and player.claimed_range:
        if not (player.claimed_range[0] <= num <= player.claimed_range[1]):
            await sio.emit(
                "error_toast",
                {"message": "Outside your Pre-Registered Report block!"},
                to=sid,
            )
            return

    now = time.time()
    if now - player.last_guess_time < (room.cooldown - 0.2):
        return

    player.last_guess_time = now
    player.guesses.add(num)

    is_first_global = num not in room.global_guess_counts
    room.global_guess_counts[num] = room.global_guess_counts.get(num, 0) + 1

    if is_first_global:
        room.global_first_guesser[num] = player.id
        room.global_discovered_by[num] = player.nickname
        room.unique_guesses_order.append(num)

    if room.level == 1:
        player.points += 1.0
    elif room.level in (2, 3):
        player.points += 5.0 if is_first_global else 0.5

    # Win triggers if Admin armed "Next Unique Guess Wins" (or entire board exhausted)
    won = False
    if is_first_global and (
        room.next_unique_wins
        or len(room.unique_guesses_order) >= room.target_threshold
    ):
        room.winning_number = num
        room.winner_id = player.id
        player.points += 100.0
        room.phase = "RESULTS"
        won = True

    await sio.emit(
        "guess_ack",
        {
            "number": num,
            "isHit": won,
            "myGuesses": list(player.guesses),
            "cooldown": room.cooldown,
        },
        to=sid,
    )
    await broadcast_state(room)


@sio.event
async def commit_fraud(sid, data):
    code = (data.get("roomCode") or DEFAULT_ROOM).upper()
    room = rooms.get(code)
    if not room or room.phase != "ACTIVE":
        return

    pid = data.get("playerId")
    player = room.players.get(pid)
    if not player:
        return

    claimed_num = int(data.get("claimedNumber", 0))
    if claimed_num < 1 or claimed_num > room.max_num:
        claimed_num = random.randint(1, room.max_num)

    player.committed_fraud = True
    room.fraud_committed = True
    room.fraudster_name = player.nickname
    room.fraud_claimed_num = claimed_num

    # Check if someone else ALREADY guessed this number
    prior_guesser_id = room.global_first_guesser.get(claimed_num)

    if prior_guesser_id and prior_guesser_id != player.id:
        # CAUGHT! Another researcher already tested this number and knows it's negative
        whistleblower = room.players.get(prior_guesser_id)
        player.fraud_caught = True
        room.fraud_caught = True
        room.whistleblower_name = whistleblower.nickname if whistleblower else "a peer"
        if whistleblower:
            whistleblower.points += 50.0
            room.winner_id = whistleblower.id
            room.winning_number = claimed_num
        room.phase = "RESULTS"
    else:
        # UNDETECTED! Nobody else had tested that number yet—fabrication succeeds!
        player.fraud_caught = False
        room.fraud_caught = False
        player.points += 100.0
        room.winning_number = claimed_num
        room.winner_id = player.id
        room.phase = "RESULTS"

    # Immediately notify Admin privately so presenter can call it out
    for admin_sid in list(room.admin_sids):
        await sio.emit(
            "fraud_alert",
            {
                "fraudster": player.nickname,
                "claimedNumber": claimed_num,
                "caught": room.fraud_caught,
                "whistleblower": room.whistleblower_name,
            },
            to=admin_sid,
        )

    await broadcast_state(room)


@sio.event
async def admin_command(sid, data):
    if data.get("pin") != ADMIN_PIN:
        await sio.emit("error_toast", {"message": "Invalid Admin PIN"}, to=sid)
        return

    code = (data.get("roomCode") or DEFAULT_ROOM).upper()
    if code not in rooms:
        rooms[code] = GameRoom(code)
    room = rooms[code]
    room.admin_sids.add(sid)
    action = data.get("action")

    if action == "OPEN_LOBBY":
        room.phase = "LOBBY"
    elif action == "START_LEVEL_1":
        start_round(room, level=1, is_prereg=False)
    elif action == "START_LEVEL_2":
        start_round(room, level=2, is_prereg=False)
    elif action == "OPEN_LEVEL_3_PREREG":
        start_round(room, level=3, is_prereg=True)
    elif action == "START_LEVEL_3":
        room.phase = "ACTIVE"
    elif action == "ARM_NEXT_UNIQUE_WIN":
        room.next_unique_wins = True
    elif action == "TRIGGER_MISCONDUCT_NOW":
        await send_misconduct_to_losing_players(room)
    elif action == "SET_COOLDOWN":
        room.cooldown = float(data.get("cooldown", 3.0))
    elif action == "RESET_ROOM":
        admin_sids = set(room.admin_sids)
        rooms[code] = GameRoom(code)
        rooms[code].admin_sids = admin_sids
        room = rooms[code]

    await broadcast_state(room)