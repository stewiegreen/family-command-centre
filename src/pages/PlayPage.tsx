import { useEffect, useMemo, useRef, useState } from 'react';
import { GameChatPanel } from './play/GameChatPanel';
import { Gamepad2, Loader2, Trash2, UserPlus, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { recordDailyResult, recordFinishedGames } from '../lib/gameStats';
import { Avatar } from '../components/ui/Avatar';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import {
  cloudBattleshipFire,
  cloudBattleshipReady,
  cloudBattleshipResolve,
  cloudConnect4Move,
  cloudCreateBattleship,
  cloudCreateConnect4,
  cloudCreateTicTacToe,
  cloudDeleteGame,
  cloudJoinGame,
  cloudLoadFleet,
  cloudSaveFleet,
  cloudTicTacToeMove,
  getFirebaseAuth,
  subscribeGames,
} from '../lib/firebase';
import { applyMove, isInfiniteTtt, winningLine } from '../lib/ticTacToe';
import {
  applyConnect4Move,
  C4_COLS,
  C4_ROWS,
  connect4WinningCells,
  dropRow,
  gameTitle,
} from '../lib/connect4';
import {
  BS_SIZE,
  SHIP_LABEL,
  SHIP_ORDER,
  SHIP_SIZES,
  hitCellsFromShots,
  isFleetSunk,
  isValidPlacement,
  occupiedSet,
  randomFleet,
  resolveShotFull,
  shipCells,
  placementPreview,
} from '../lib/battleship';
import { fireConfetti } from '../lib/confetti';
import {
  WORDLE_LEN,
  WORDLE_ROWS,
  evaluateStatus,
  isValidGuess,
  newWordleGame,
  scoreGuess,
  todaySeed,
  recordDailyWordleFinish,
  initialWordleState,
  persistWordleProgress,
  clearWordleLocal,
  wordleStorageKey,
  wordleDailyForToday,
  pruneWordleInProgress,
  type LetterState,
  type WordleState,
} from '../lib/wordle';
import {
  word500DailyForToday,
  word500Points,
  recordWord500DailyFinish,
  pruneWord500InProgress,
  type Word500State,
} from '../lib/word500';
import { Word500Board } from './play/Word500Board';
import { GameStatsPanel } from './play/GameStatsPanel';
import { Word500Banner } from './play/Word500Banner';
import { cn } from '../lib/cn';
import type {
  BattleshipGame,
  Connect4Game,
  FamilyData,
  FamilyGame,
  Fleet,
  Member,
  ShipType,
  TicCell,
  TicTacToeGame,
} from '../types';

function isTtt(g: FamilyGame): g is TicTacToeGame {
  return g.type === 'tictactoe' || g.type === 'tictactoe_infinite';
}
function isC4(g: FamilyGame): g is Connect4Game {
  return g.type === 'connect4';
}
function isBs(g: FamilyGame): g is BattleshipGame {
  return g.type === 'battleship';
}

function firstFinishToday(
  daily: { seed: string; finishedMemberIds?: string[] } | null | undefined,
  seed: string,
  memberId: string,
): boolean {
  return !(daily && daily.seed === seed && (daily.finishedMemberIds || []).includes(memberId));
}

export function PlayPage() {
  const { currentUser, familyId, getMember, data, update } = useApp();
  const me = currentUser;
  const authUid = getFirebaseAuth()?.currentUser?.uid || null;

  const [games, setGames] = useState<FamilyGame[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [solo, setSolo] = useState<'wordle' | 'wordle-random' | 'word500' | 'word500-practice' | null>(null);

  // Sydney day change → reset shared Wordle / Word500 docs to today's empty board.
  useEffect(() => {
    const seed = todaySeed();
    const cur = data.wordleDaily;
    if (!cur) return;
    if (cur.seed === seed) return;
    update((prev) => {
      if (!prev.wordleDaily || prev.wordleDaily.seed === seed) return prev;
      return { ...prev, wordleDaily: wordleDailyForToday(prev.wordleDaily, seed) };
    });
  }, [data.wordleDaily?.seed]);

  useEffect(() => {
    const seed = todaySeed();
    const cur = data.word500Daily;
    if (!cur) return;
    if (cur.seed === seed) return;
    update((prev) => {
      if (!prev.word500Daily || prev.word500Daily.seed === seed) return prev;
      return { ...prev, word500Daily: word500DailyForToday(prev.word500Daily, seed) };
    });
  }, [data.word500Daily?.seed]);


  useEffect(() => {
    if (!familyId || !authUid) {
      setGames([]);
      return;
    }
    return subscribeGames(
      familyId,
      (list) => setGames(list),
      (e) => setErr(e.message),
    );
  }, [familyId, authUid]);

  // Count my finished multiplayer games once each (deduped by game id).
  useEffect(() => {
    if (!me || games.length === 0) return;
    update((prev) => recordFinishedGames(prev, games, me.id));
  }, [games, me?.id]);

  const active = useMemo(
    () => games.find((g) => g.id === activeId) || null,
    [games, activeId],
  );

  const waiting = games.filter((g) => g.status === 'waiting');
  const mineLive = games.filter(
    (g) =>
      (g.status === 'active' || g.status === 'waiting') &&
      me &&
      (g.hostMemberId === me.id || g.guestMemberId === me.id),
  );
  const finished = games.filter((g) => g.status === 'finished').slice(0, 10);

  const startTtt = async (mode: 'tictactoe' | 'tictactoe_infinite') => {
    if (!familyId || !me || !authUid) {
      setErr('Sign in with your own account to play across devices.');
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const g = await cloudCreateTicTacToe(familyId, { memberId: me.id, uid: authUid }, mode);
      setActiveId(g.id);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const startC4 = async () => {
    if (!familyId || !me || !authUid) {
      setErr('Sign in with your own account to play across devices.');
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const g = await cloudCreateConnect4(familyId, { memberId: me.id, uid: authUid });
      setActiveId(g.id);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const startBs = async () => {
    if (!familyId || !me || !authUid) {
      setErr('Sign in with your own account to play across devices.');
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const g = await cloudCreateBattleship(familyId, { memberId: me.id, uid: authUid });
      setActiveId(g.id);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const joinGame = async (g: FamilyGame) => {
    if (!familyId || !me || !authUid) return;
    if (g.hostMemberId === me.id) {
      setActiveId(g.id);
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      await cloudJoinGame(
        familyId,
        g.id,
        { memberId: me.id, uid: authUid },
        g.type === 'battleship' ? 'placing' : 'active',
      );
      setActiveId(g.id);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const playTttCell = async (index: number) => {
    if (!familyId || !me || !authUid || !active || !isTtt(active)) return;
    if (active.status !== 'active' || active.board[index]) return;
    const amHost = active.hostMemberId === me.id;
    const amGuest = active.guestMemberId === me.id;
    if (!amHost && !amGuest) return;
    const myMark: TicCell = amHost ? 'X' : 'O';
    if (active.turn !== myMark) return;
    let result;
    try {
      result = applyMove(active, index);
    } catch {
      return;
    }
    setBusy(true);
    try {
      await cloudTicTacToeMove(familyId, active.id, {
        board: result.board,
        turn: result.turn,
        winner: result.winner,
        status: result.status,
        xMoves: result.xMoves,
        oMoves: result.oMoves,
      });
      if (result.winner && result.winner === myMark) {
        fireConfetti({ count: 120, power: 14, origin: { x: 0.5, y: 0.4 } });
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const playC4Col = async (col: number) => {
    if (!familyId || !me || !authUid || !active || !isC4(active)) return;
    if (active.status !== 'active') return;
    const amHost = active.hostMemberId === me.id;
    const amGuest = active.guestMemberId === me.id;
    if (!amHost && !amGuest) return;
    const myMark = amHost ? 'R' : 'Y';
    if (active.turn !== myMark) return;
    if (dropRow(active.board, col) < 0) return;
    let result;
    try {
      result = applyConnect4Move(active, col);
    } catch {
      return;
    }
    setBusy(true);
    try {
      await cloudConnect4Move(familyId, active.id, result);
      if (result.winner && result.winner === myMark) {
        fireConfetti({ count: 140, power: 15, origin: { x: 0.5, y: 0.35 } });
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const cancelGame = async (g: FamilyGame) => {
    if (!familyId || !me) return;
    if (g.hostMemberId !== me.id && g.guestMemberId !== me.id) return;
    setBusy(true);
    try {
      await cloudDeleteGame(familyId, g.id);
      if (activeId === g.id) setActiveId(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (!me) {
    return (
      <div className="max-w-lg mx-auto p-4">
        <Card className="p-6 text-center text-muted">Sign in to play.</Card>
      </div>
    );
  }

  const cloudOk = !!(familyId && authUid);

  return (
    <div className="p-4 space-y-5 pb-16">
      <div className="max-w-xl mx-auto space-y-5">
      <div>
        <h1 className="text-xl font-bold text-fg flex items-center gap-2">
          <Gamepad2 className="w-6 h-6 text-accent" /> Play
        </h1>
        <p className="text-sm text-muted mt-1">
          Solo games work on one device. Multiplayer needs each player signed in on their own phone.
        </p>
      </div>

      {err && (
        <p className="text-sm text-warn bg-warn/10 rounded-lg px-3 py-2">{err}</p>
      )}

      {/* Start new */}
      <Card className="p-4 space-y-4">
        <div>
          <h2 className="text-sm font-bold text-fg">Tic-Tac-Toe</h2>
          <p className="text-xs text-muted mt-0.5">
            Classic is normal 3-in-a-row. Infinite: only 3 marks each — your 4th removes the oldest.
          </p>
          <div className="flex flex-wrap gap-2 mt-2">
            <Button size="sm" onClick={() => void startTtt('tictactoe')} disabled={busy || !cloudOk}>
              Classic Tic-Tac-Toe
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void startTtt('tictactoe_infinite')}
              disabled={busy || !cloudOk}
            >
              Infinite Tic-Tac-Toe
            </Button>
          </div>
        </div>
        <div className="border-t border-border pt-3">
          <h2 className="text-sm font-bold text-fg">Connect 4</h2>
          <p className="text-xs text-muted mt-0.5">
            Drop discs in a column — first to get four in a row wins. Host is red, guest is yellow.
          </p>
          <div className="mt-2">
            <Button size="sm" onClick={() => void startC4()} disabled={busy || !cloudOk}>
              New Connect 4
            </Button>
          </div>
        </div>
        <div className="border-t border-border pt-3">
          <h2 className="text-sm font-bold text-fg">Battleship</h2>
          <p className="text-xs text-muted mt-0.5">
            Hide your fleet, take turns firing. Ship positions stay private — only you can see yours.
          </p>
          <div className="mt-2">
            <Button size="sm" onClick={() => void startBs()} disabled={busy || !cloudOk}>
              New Battleship
            </Button>
          </div>
        </div>
        {!cloudOk && (
          <p className="text-xs text-muted border-t border-border pt-3">
            Multiplayer is offline until cloud sync is connected. Wordle still works below.
          </p>
        )}
      </Card>

      <Card className="p-4 space-y-2">
        <h2 className="text-sm font-bold text-fg">Wordle</h2>
        <p className="text-xs text-muted">
          Guess the 5-letter word in 6 tries. Solo — no opponent needed. Daily is the same word for
          everyone today; Random is a new puzzle each time.
        </p>
        <WordleDailyBanner daily={data.wordleDaily} getMember={getMember} />
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            onClick={() => {
              setActiveId(null);
              setSolo('wordle');
            }}
          >
            Daily Wordle
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setActiveId(null);
              setSolo('wordle-random');
            }}
          >
            Random Wordle
          </Button>
        </div>
      </Card>

      <Card className="p-4 space-y-2">
        <h2 className="text-sm font-bold text-fg">Word500</h2>
        <p className="text-xs text-muted">
          Next-level Wordle: after each guess you only see how many letters are green, yellow, and
          red — not which ones. 8 tries. Daily is the same puzzle for the whole family.
        </p>
        <Word500Banner daily={data.word500Daily} getMember={getMember} />
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            onClick={() => {
              setActiveId(null);
              setSolo('word500');
            }}
          >
            Daily Word500
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setActiveId(null);
              setSolo('word500-practice');
            }}
          >
            Practice
          </Button>
        </div>
      </Card>

      </div>

      {active && (
        <div className="max-w-6xl mx-auto w-full flex flex-col lg:flex-row gap-6 items-stretch">
          <div className="flex-1 min-w-0 w-full">
            {isTtt(active) && (
              <TttBoard
                game={active}
                me={me}
                getMember={getMember}
                onCell={(i) => void playTttCell(i)}
                onClose={() => setActiveId(null)}
                onCancel={() => void cancelGame(active)}
                busy={busy}
              />
            )}
            {isC4(active) && (
              <C4Board
                game={active}
                me={me}
                getMember={getMember}
                onCol={(c) => void playC4Col(c)}
                onClose={() => setActiveId(null)}
                onCancel={() => void cancelGame(active)}
                busy={busy}
              />
            )}
            {isBs(active) && familyId && authUid && (
              <BsBoard
                game={active}
                me={me}
                familyId={familyId}
                authUid={authUid}
                getMember={getMember}
                onClose={() => setActiveId(null)}
                onCancel={() => void cancelGame(active)}
                setErr={setErr}
              />
            )}
          </div>
          {active.guestUid && familyId && authUid && (
            <div className="w-full lg:w-[360px] shrink-0 flex flex-col">
              <GameChatPanel
                familyId={familyId}
                gameId={active.id}
                myUid={authUid}
                myMemberId={me.id}
                opponentUid={
                  active.hostUid === authUid
                    ? active.guestUid
                    : active.hostUid
                }
              />
            </div>
          )}
        </div>
      )}

      <div className="max-w-xl mx-auto w-full space-y-5">
      {solo && (solo === 'wordle' || solo === 'wordle-random') && (
        <WordleBoard
          key={solo}
          mode={solo === 'wordle' ? 'daily' : 'random'}
          me={me}
          daily={data.wordleDaily}
          onClose={() => setSolo(null)}
          onProgress={
            me
              ? (state) => {
                  if (state.mode !== 'daily' || state.status !== 'playing') return;
                  const seed = todaySeed();
                  // Never persist a board from another calendar day onto "today"
                  if (state.seed && state.seed !== seed) return;
                  update((prev) => {
                    // New calendar day → wipe prior solves/progress for the whole family
                    const base = wordleDailyForToday(prev.wordleDaily, seed);
                    return {
                      ...prev,
                      wordleDaily: {
                        ...base,
                        inProgress: {
                          ...pruneWordleInProgress(base.inProgress, seed),
                          [me.id]: { guesses: state.guesses, seed },
                        },
                      },
                    };
                  });
                }
              : undefined
          }
          onDailyFinish={
            me
              ? (result) => {
                  const seed = todaySeed();
                  update((prev) => ({
                    ...prev,
                    gameStats: firstFinishToday(prev.wordleDaily, seed, me.id)
                      ? recordDailyResult(prev.gameStats, 'wordle', me.id, seed, result)
                      : prev.gameStats,
                    wordleDaily: recordDailyWordleFinish(
                      prev.wordleDaily,
                      seed,
                      me.id,
                      me.name,
                      result,
                    ),
                  }));
                }
              : undefined
          }
        />
      )}

      {solo && (solo === 'word500' || solo === 'word500-practice') && (
        <Word500Board
          key={solo}
          mode={solo === 'word500' ? 'daily' : 'practice'}
          me={me}
          daily={data.word500Daily}
          onClose={() => setSolo(null)}
          onProgress={
            me
              ? (state: Word500State) => {
                  if (state.mode !== 'daily' || state.status !== 'playing') return;
                  const day = todaySeed();
                  if (state.seed && state.seed !== day) return;
                  update((prev) => {
                    const base = word500DailyForToday(prev.word500Daily, day);
                    return {
                      ...prev,
                      word500Daily: {
                        ...base,
                        inProgress: {
                          ...pruneWord500InProgress(base.inProgress, day),
                          [me.id]: { guesses: state.guesses },
                        },
                      },
                    };
                  });
                }
              : undefined
          }
          onDailyFinish={
            me
              ? (result) => {
                  const day = todaySeed();
                  update((prev) => ({
                    ...prev,
                    gameStats: firstFinishToday(prev.word500Daily, day, me.id)
                      ? recordDailyResult(prev.gameStats, 'word500', me.id, day, {
                          ...result,
                          points: word500Points(result.guesses, result.won),
                        })
                      : prev.gameStats,
                    word500Daily: recordWord500DailyFinish(
                      prev.word500Daily,
                      day,
                      me.id,
                      me.name,
                      result,
                    ),
                  }));
                }
              : undefined
          }
        />
      )}

      {mineLive.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-muted uppercase tracking-wide">Your games</h2>
          {mineLive.map((g) => (
            <GameRow
              key={g.id}
              game={g}
              getMember={getMember}
              meId={me.id}
              onOpen={() => setActiveId(g.id)}
              onCancel={() => void cancelGame(g)}
            />
          ))}
        </section>
      )}

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-muted uppercase tracking-wide">Open lobbies</h2>
        {waiting.filter((g) => g.hostMemberId !== me.id).length === 0 ? (
          <Card className="p-4 text-sm text-muted">No open games. Start one above.</Card>
        ) : (
          waiting
            .filter((g) => g.hostMemberId !== me.id)
            .map((g) => (
              <Card key={g.id} className="p-3 flex items-center gap-3">
                <Avatar {...(getMember(g.hostMemberId) || { name: '?' })} size="md" />
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-fg truncate">{gameTitle(g.type)}</p>
                  <p className="text-xs text-muted">
                    {getMember(g.hostMemberId)?.name || 'Someone'} · waiting · you&apos;ll join as{' '}
                    {isC4(g) ? 'yellow' : isBs(g) ? 'opponent' : 'O'}
                  </p>
                </div>
                <Button size="sm" onClick={() => void joinGame(g)} disabled={busy}>
                  <UserPlus className="w-4 h-4 mr-1" /> Join
                </Button>
              </Card>
            ))
        )}
      </section>

      <GameStatsPanel memberId={me?.id} />

      {finished.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-muted uppercase tracking-wide">Recent</h2>
          {finished.map((g) => (
            <GameRow
              key={g.id}
              game={g}
              getMember={getMember}
              meId={me.id}
              onOpen={() => setActiveId(g.id)}
            />
          ))}
        </section>
      )}
      </div>
    </div>
  );
}

function GameRow({
  game,
  getMember,
  meId,
  onOpen,
  onCancel,
}: {
  game: FamilyGame;
  getMember: (id: string) => Member | undefined;
  meId: string;
  onOpen: () => void;
  onCancel?: () => void;
}) {
  const host = getMember(game.hostMemberId);
  const guest = game.guestMemberId ? getMember(game.guestMemberId) : null;
  const title = gameTitle(game.type);
  let result = '';
  if (game.status === 'waiting') result = 'Waiting…';
  else if (game.status === 'placing') result = 'Placing ships…';
  else if (game.status === 'finished') {
    if (game.winner === 'draw') result = 'Draw';
    else if (isTtt(game)) {
      result = game.winner === 'X' ? `${host?.name || 'Host'} won` : `${guest?.name || 'Guest'} won`;
    } else if (isBs(game)) {
      result =
        game.winner === 'host'
          ? `${host?.name || 'Host'} won`
          : `${guest?.name || 'Guest'} won`;
    } else {
      result = game.winner === 'R' ? `${host?.name || 'Host'} won` : `${guest?.name || 'Guest'} won`;
    }
  } else result = 'In progress';

  return (
    <Card className="p-3 flex items-center gap-3">
      <div className="flex -space-x-2">
        <Avatar {...(host || { name: '?' })} size="sm" />
        {guest ? <Avatar {...guest} size="sm" /> : null}
      </div>
      <button type="button" onClick={onOpen} className="flex-1 min-w-0 text-left">
        <p className="text-sm font-medium text-fg truncate">{title}</p>
        <p className="text-xs text-muted truncate">
          {host?.name || '?'} vs {guest?.name || '…'} · {result}
        </p>
      </button>
      {onCancel &&
        (game.hostMemberId === meId || game.guestMemberId === meId) &&
        game.status !== 'finished' && (
          <button
            type="button"
            className="p-2 rounded-lg text-muted hover:text-danger hover:bg-danger/10"
            title="Cancel game"
            onClick={onCancel}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
    </Card>
  );
}

function TttBoard({
  game,
  me,
  getMember,
  onCell,
  onClose,
  onCancel,
  busy,
}: {
  game: TicTacToeGame;
  me: Member;
  getMember: (id: string) => Member | undefined;
  onCell: (i: number) => void;
  onClose: () => void;
  onCancel: () => void;
  busy: boolean;
}) {
  const host = getMember(game.hostMemberId);
  const guest = game.guestMemberId ? getMember(game.guestMemberId) : null;
  const amHost = game.hostMemberId === me.id;
  const amGuest = game.guestMemberId === me.id;
  const myMark: TicCell | null = amHost ? 'X' : amGuest ? 'O' : null;
  const myTurn = game.status === 'active' && myMark !== null && game.turn === myMark;
  const win = winningLine(game.board);
  const infinite = isInfiniteTtt(game.type);
  const myMoves = myMark === 'X' ? game.xMoves || [] : myMark === 'O' ? game.oMoves || [] : [];
  const fadingIndex = infinite && myTurn && myMoves.length >= 3 ? myMoves[0]! : null;

  let statusText = '';
  if (game.status === 'waiting') statusText = 'Waiting for someone to join…';
  else if (game.status === 'finished') {
    if (game.winner === 'draw') statusText = "It's a draw!";
    else if (game.winner === myMark) statusText = 'You win! 🎉';
    else statusText = `${game.winner === 'X' ? host?.name : guest?.name} wins`;
  } else if (myTurn) {
    statusText =
      infinite && myMoves.length >= 3
        ? 'Your turn — next mark removes your oldest'
        : 'Your turn';
  } else statusText = `${game.turn === 'X' ? host?.name : guest?.name}'s turn`;

  return (
    <Card className="p-4 space-y-3 h-full flex flex-col">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="text-center">
            <Avatar {...(host || { name: '?' })} size="md" />
            <p className="text-[10px] mt-1 text-muted font-bold">X</p>
          </div>
          <span className="text-muted text-sm">vs</span>
          <div className="text-center">
            {guest ? (
              <Avatar {...guest} size="md" />
            ) : (
              <div className="w-10 h-10 rounded-full bg-surface-2 flex items-center justify-center">
                <Loader2 className="w-4 h-4 animate-spin text-muted" />
              </div>
            )}
            <p className="text-[10px] mt-1 text-muted font-bold">O</p>
          </div>
        </div>
        <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-surface-2 text-muted">
          <X className="w-4 h-4" />
        </button>
      </div>
      <p className="text-center text-[10px] font-bold uppercase tracking-wide text-muted">
        {gameTitle(game.type)}
        {infinite ? ' · max 3 marks each' : ''}
      </p>
      <p
        className={cn(
          'text-center text-sm font-semibold',
          myTurn ? 'text-accent' : 'text-fg',
          game.status === 'finished' && game.winner === myMark && 'text-success',
        )}
      >
        {statusText}
      </p>
      <div className="grid grid-cols-3 gap-2 max-w-[280px] mx-auto aspect-square">
        {game.board.map((cell, i) => {
          const isWin = win?.includes(i);
          const canPlay = myTurn && !cell && !busy;
          return (
            <button
              key={i}
              type="button"
              disabled={!canPlay}
              onClick={() => onCell(i)}
              className={cn(
                'rounded-xl border-2 flex items-center justify-center text-4xl font-black transition-colors',
                isWin ? 'border-accent bg-accent/20 text-accent' : 'border-border bg-surface-2/50 text-fg',
                canPlay && 'hover:border-accent/60 hover:bg-accent/10 cursor-pointer',
                !canPlay && 'cursor-default',
                fadingIndex === i && 'opacity-45 ring-2 ring-dashed ring-warn/60',
              )}
            >
              {cell === 'X' ? (
                <span className={cn('text-sky-400', fadingIndex === i && 'line-through decoration-2')}>X</span>
              ) : cell === 'O' ? (
                <span className={cn('text-rose-400', fadingIndex === i && 'line-through decoration-2')}>O</span>
              ) : (
                <span className="opacity-0">·</span>
              )}
            </button>
          );
        })}
      </div>
      {(amHost || amGuest) && game.status !== 'finished' && (
        <div className="flex justify-center">
          <Button variant="ghost" size="sm" onClick={onCancel} className="text-muted">
            Cancel game
          </Button>
        </div>
      )}
    </Card>
  );
}

function C4Board({
  game,
  me,
  getMember,
  onCol,
  onClose,
  onCancel,
  busy,
}: {
  game: Connect4Game;
  me: Member;
  getMember: (id: string) => Member | undefined;
  onCol: (c: number) => void;
  onClose: () => void;
  onCancel: () => void;
  busy: boolean;
}) {
  const host = getMember(game.hostMemberId);
  const guest = game.guestMemberId ? getMember(game.guestMemberId) : null;
  const amHost = game.hostMemberId === me.id;
  const amGuest = game.guestMemberId === me.id;
  const myMark = amHost ? 'R' : amGuest ? 'Y' : null;
  const myTurn = game.status === 'active' && myMark !== null && game.turn === myMark;
  const win = connect4WinningCells(game.board);

  let statusText = '';
  if (game.status === 'waiting') statusText = 'Waiting for someone to join…';
  else if (game.status === 'finished') {
    if (game.winner === 'draw') statusText = "It's a draw!";
    else if (game.winner === myMark) statusText = 'You win! 🎉';
    else statusText = `${game.winner === 'R' ? host?.name : guest?.name} wins`;
  } else if (myTurn) statusText = 'Your turn — tap a column';
  else statusText = `${game.turn === 'R' ? host?.name : guest?.name}'s turn`;

  return (
    <Card className="p-4 space-y-3 h-full flex flex-col">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="text-center">
            <Avatar {...(host || { name: '?' })} size="md" />
            <p className="text-[10px] mt-1 font-bold text-red-400">Red</p>
          </div>
          <span className="text-muted text-sm">vs</span>
          <div className="text-center">
            {guest ? (
              <Avatar {...guest} size="md" />
            ) : (
              <div className="w-10 h-10 rounded-full bg-surface-2 flex items-center justify-center">
                <Loader2 className="w-4 h-4 animate-spin text-muted" />
              </div>
            )}
            <p className="text-[10px] mt-1 font-bold text-amber-400">Yellow</p>
          </div>
        </div>
        <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-surface-2 text-muted">
          <X className="w-4 h-4" />
        </button>
      </div>
      <p className="text-center text-[10px] font-bold uppercase tracking-wide text-muted">
        {gameTitle(game.type)}
      </p>
      <p
        className={cn(
          'text-center text-sm font-semibold',
          myTurn ? 'text-accent' : 'text-fg',
          game.status === 'finished' && game.winner === myMark && 'text-success',
        )}
      >
        {statusText}
      </p>

      {/* Board — full width up to ~36rem so discs are actually tappable */}
      <div className="w-full max-w-[min(100%,36rem)] mx-auto space-y-2 flex-1 flex flex-col justify-center">
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {Array.from({ length: C4_COLS }, (_, col) => {
            const can = myTurn && !busy && dropRow(game.board, col) >= 0;
            return (
              <button
                key={col}
                type="button"
                disabled={!can}
                onClick={() => onCol(col)}
                className={cn(
                  'h-9 sm:h-11 rounded-lg text-sm font-bold',
                  can
                    ? 'bg-accent/20 text-accent hover:bg-accent/30 active:scale-95'
                    : 'bg-surface-2/40 text-faint cursor-default',
                )}
                title={can ? `Drop in column ${col + 1}` : undefined}
                aria-label={can ? `Drop in column ${col + 1}` : `Column ${col + 1}`}
              >
                ▼
              </button>
            );
          })}
        </div>
        <div
          className="grid grid-cols-7 gap-1.5 sm:gap-2 p-2.5 sm:p-3 rounded-2xl bg-blue-900/40 border border-blue-700/30 w-full"
          style={{ gridTemplateRows: `repeat(${C4_ROWS}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: C4_ROWS }, (_, row) =>
            Array.from({ length: C4_COLS }, (_, col) => {
              const i = row * C4_COLS + col;
              const cell = game.board[i];
              const isWin = win?.includes(i);
              return (
                <button
                  key={i}
                  type="button"
                  disabled={!(myTurn && !busy && dropRow(game.board, col) >= 0)}
                  onClick={() => onCol(col)}
                  className={cn(
                    'aspect-square w-full min-h-[2.5rem] sm:min-h-[3.25rem] rounded-full border-2 flex items-center justify-center transition-transform',
                    !cell && 'bg-surface/80 border-border/50 hover:border-accent/40',
                    cell === 'R' && 'bg-red-500 border-red-300 shadow-md',
                    cell === 'Y' && 'bg-amber-400 border-amber-200 shadow-md',
                    isWin && 'ring-2 ring-accent scale-105',
                  )}
                  aria-label={`Row ${row + 1}, column ${col + 1}${cell ? `, ${cell === 'R' ? 'red' : 'yellow'}` : ''}`}
                />
              );
            }),
          )}
        </div>
      </div>

      {(amHost || amGuest) && game.status !== 'finished' && (
        <div className="flex justify-center">
          <Button variant="ghost" size="sm" onClick={onCancel} className="text-muted">
            Cancel game
          </Button>
        </div>
      )}
    </Card>
  );
}

function BsBoard({
  game,
  me,
  familyId,
  authUid,
  getMember,
  onClose,
  onCancel,
  setErr,
}: {
  game: BattleshipGame;
  me: Member;
  familyId: string;
  authUid: string;
  getMember: (id: string) => Member | undefined;
  onClose: () => void;
  onCancel: () => void;
  setErr: (s: string | null) => void;
}) {
  const host = getMember(game.hostMemberId);
  const guest = game.guestMemberId ? getMember(game.guestMemberId) : null;
  const amHost = game.hostMemberId === me.id;
  const amGuest = game.guestMemberId === me.id;
  const role: 'host' | 'guest' | null = amHost ? 'host' : amGuest ? 'guest' : null;
  const myReady = amHost ? game.hostReady : amGuest ? game.guestReady : false;
  const theirReady = amHost ? game.guestReady : game.hostReady;

  const [ships, setShips] = useState<Fleet['ships']>([]);
  const [placingType, setPlacingType] = useState<ShipType | null>('carrier');
  const [horizontal, setHorizontal] = useState(true);
  const [hoverCell, setHoverCell] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [fleetLoaded, setFleetLoaded] = useState(false);
  /** Keep fleet in memory so every shot does not wait on a Firestore getDoc. */
  const fleetRef = useRef<Fleet | null>(null);
  /** Avoid double-resolve of the same pending shot (Strict Mode / snapshot churn). */
  const resolvingKeyRef = useRef<string | null>(null);
  const gameRef = useRef(game);
  gameRef.current = game;
  const hostNameRef = useRef(host?.name);
  hostNameRef.current = host?.name;
  const guestNameRef = useRef(guest?.name);
  guestNameRef.current = guest?.name;

  // Load own fleet once per game (placement + combat reuse the cache)
  useEffect(() => {
    if (!role) return;
    let cancelled = false;
    void (async () => {
      try {
        const f = await cloudLoadFleet(familyId, game.id, authUid);
        if (cancelled) return;
        if (f?.ships?.length) {
          fleetRef.current = f;
          setShips(f.ships);
          setPlacingType(null);
        }
      } catch {
        /* ignore */
      } finally {
        if (!cancelled) setFleetLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [familyId, game.id, authUid, role]);

  // Keep cache in sync when local placement changes
  useEffect(() => {
    if (ships.length && role) {
      fleetRef.current = { uid: authUid, ships };
    }
  }, [ships, role, authUid]);

  // Defender resolves pending shots aimed at us — no cancel of in-flight writes
  useEffect(() => {
    if (!role || game.status !== 'active' || !game.pendingShot) return;
    const pending = game.pendingShot;
    const iAmDefender =
      (pending.shooter === 'host' && role === 'guest') ||
      (pending.shooter === 'guest' && role === 'host');
    if (!iAmDefender) return;

    const key = `${pending.shooter}:${pending.cell}`;
    if (resolvingKeyRef.current === key) return;
    resolvingKeyRef.current = key;

    void (async () => {
      setBusy(true);
      try {
        let fleet = fleetRef.current;
        if (!fleet?.ships?.length) {
          fleet = await cloudLoadFleet(familyId, game.id, authUid);
          if (fleet?.ships?.length) fleetRef.current = fleet;
        }
        if (!fleet?.ships?.length) {
          setErr('Could not load your fleet to resolve the shot.');
          resolvingKeyRef.current = null;
          return;
        }

        // Always read latest shot lists from ref (avoids stale closure after lag)
        const g = gameRef.current;
        const shotsAgainstMe = role === 'host' ? g.guestShots : g.hostShots;
        // Skip if this cell was already resolved (duplicate effect)
        if (shotsAgainstMe.some((s) => s.cell === pending.cell && s.result != null)) {
          resolvingKeyRef.current = null;
          return;
        }

        const priorHits = hitCellsFromShots(shotsAgainstMe);
        const resolved = resolveShotFull(fleet, pending.cell, priorHits);

        const hostShots = [...g.hostShots];
        const guestShots = [...g.guestShots];
        const shotEntry: (typeof hostShots)[number] = {
          cell: pending.cell,
          result: resolved.result,
        };
        if (resolved.sunkShip) shotEntry.sunkShip = resolved.sunkShip;
        if (pending.shooter === 'host') hostShots.push(shotEntry);
        else guestShots.push(shotEntry);

        const shotsNowAgainstMe = role === 'host' ? guestShots : hostShots;
        const allSunk = isFleetSunk(fleet, shotsNowAgainstMe);
        const winner = allSunk ? pending.shooter : null;
        let lastEvent = resolved.result === 'miss' ? 'Miss!' : 'Hit!';
        if (resolved.sunkShip) {
          lastEvent = `Sunk — ${SHIP_LABEL[resolved.sunkShip]}!`;
        }
        if (allSunk) {
          const name =
            pending.shooter === 'host'
              ? hostNameRef.current || 'Host'
              : guestNameRef.current || 'Guest';
          lastEvent = `${name} wins!`;
        }

        await cloudBattleshipResolve(familyId, game.id, {
          hostShots,
          guestShots,
          pendingShot: null,
          turn: allSunk ? pending.shooter : role,
          status: allSunk ? 'finished' : 'active',
          winner,
          lastEvent,
        });
      } catch (e) {
        setErr(e instanceof Error ? e.message : String(e));
        // Allow retry on next snapshot
        resolvingKeyRef.current = null;
      } finally {
        setBusy(false);
      }
    })();
  }, [
    game.pendingShot?.cell,
    game.pendingShot?.shooter,
    game.status,
    role,
    familyId,
    game.id,
    authUid,
  ]);

  // Clear resolve lock when pending shot clears
  useEffect(() => {
    if (!game.pendingShot) resolvingKeyRef.current = null;
  }, [game.pendingShot]);

  // Confetti when we win
  useEffect(() => {
    if (game.status !== 'finished' || !role) return;
    if (game.winner === role) {
      fireConfetti({ count: 160, power: 16, origin: { x: 0.5, y: 0.35 } });
    }
  }, [game.status, game.winner, role]);

  const othersForPreview = ships.filter((s) => s.type !== placingType);
  const occForPreview = occupiedSet(othersForPreview);
  const preview =
    hoverCell != null && placingType && !myReady
      ? placementPreview(hoverCell, SHIP_SIZES[placingType], horizontal, occForPreview)
      : null;

  const placeAt = (cell: number) => {
    if (myReady) return;
    if (!placingType) {
      setErr('Select a ship above (or tap Randomize), then tap the board.');
      return;
    }
    const len = SHIP_SIZES[placingType];
    const cells = shipCells(cell, len, horizontal);
    if (!cells) {
      setErr('Ship does not fit there — try another cell or rotate.');
      return;
    }
    const others = ships.filter((s) => s.type !== placingType);
    const occ = occupiedSet(others);
    if (cells.some((c) => occ.has(c))) {
      setErr('Overlaps another ship — pick empty water.');
      return;
    }
    setErr(null);
    const next = [...others, { type: placingType, cells }];
    setShips(next);
    const placed = new Set(next.map((s) => s.type));
    const nextType = SHIP_ORDER.find((t) => !placed.has(t)) || null;
    setPlacingType(nextType);
  };

  const onRandomize = () => {
    if (myReady) return;
    setShips(randomFleet());
    setPlacingType(null);
  };

  const onReady = async () => {
    if (!role || !isValidPlacement(ships)) {
      setErr('Place all five ships without overlapping.');
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      await cloudSaveFleet(familyId, game.id, authUid, ships);
      const otherReady = role === 'host' ? game.guestReady : game.hostReady;
      await cloudBattleshipReady(familyId, game.id, role, otherReady);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const fireAt = async (cell: number) => {
    if (!role || game.status !== 'active' || game.pendingShot) return;
    if (game.turn !== role) {
      setErr('Not your turn yet.');
      return;
    }
    const myShots = role === 'host' ? game.hostShots : game.guestShots;
    if (myShots.some((s) => s.cell === cell)) return;
    setErr(null);
    setBusy(true);
    try {
      await cloudBattleshipFire(familyId, game.id, role, cell);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const myShots = role === 'host' ? game.hostShots : game.guestShots;
  const theirShots = role === 'host' ? game.guestShots : game.hostShots;
  const myOcc = occupiedSet(ships);
  const incomingHits = new Set(hitCellsFromShots(theirShots));
  const myShotMap = new Map(myShots.map((s) => [s.cell, s]));

  const iAmShooterPending =
    game.pendingShot && role && game.pendingShot.shooter === role;
  const iAmDefenderPending =
    game.pendingShot &&
    role &&
    ((game.pendingShot.shooter === 'host' && role === 'guest') ||
      (game.pendingShot.shooter === 'guest' && role === 'host'));

  let statusText = '';
  if (game.status === 'waiting') statusText = 'Waiting for opponent to join…';
  else if (game.status === 'placing') {
    if (myReady && !theirReady) statusText = 'Fleet locked — waiting for opponent…';
    else if (!myReady) statusText = 'Place your ships, then Ready';
    else statusText = 'Both ready…';
  } else if (game.status === 'finished') {
    statusText =
      game.winner === role
        ? 'You win! 🎉'
        : `${game.winner === 'host' ? host?.name : guest?.name} wins`;
  } else if (iAmShooterPending) statusText = 'Shot pending — waiting for result…';
  else if (iAmDefenderPending) statusText = 'Resolving incoming shot…';
  else if (role && game.turn === role) statusText = 'Your turn — fire!';
  else statusText = `${game.turn === 'host' ? host?.name : guest?.name}'s turn`;

  if (!role) {
    return (
      <Card className="p-4 text-sm text-muted">
        Spectating Battleship — join as a player to place ships and fire.
        <div className="mt-2">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-4 space-y-3 h-full flex flex-col">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <Avatar {...(host || { name: '?' })} size="md" />
          <span className="text-muted text-sm">vs</span>
          {guest ? (
            <Avatar {...guest} size="md" />
          ) : (
            <div className="w-10 h-10 rounded-full bg-surface-2 flex items-center justify-center">
              <Loader2 className="w-4 h-4 animate-spin text-muted" />
            </div>
          )}
        </div>
        <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-surface-2 text-muted">
          <X className="w-4 h-4" />
        </button>
      </div>
      <p className="text-center text-[10px] font-bold uppercase tracking-wide text-muted">
        {gameTitle(game.type)}
      </p>
      <p
        className={cn(
          'text-center text-sm font-semibold',
          game.status === 'active' && role === game.turn && !game.pendingShot && 'text-accent',
          game.status === 'finished' && game.winner === role && 'text-success',
        )}
      >
        {statusText}
      </p>
      {game.lastEvent && game.status !== 'waiting' && (
        <p className="text-center text-xs text-muted">{game.lastEvent}</p>
      )}

      {/* Placement */}
      {(game.status === 'placing' || game.status === 'waiting') && !myReady && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5 items-center">
            {SHIP_ORDER.map((t) => {
              const placed = ships.some((s) => s.type === t);
              return (
                <button
                  key={t}
                  type="button"
                  disabled={placed}
                  onClick={() => setPlacingType(t)}
                  className={cn(
                    'text-[10px] px-2 py-1 rounded-lg border font-semibold',
                    placingType === t
                      ? 'border-accent bg-accent/15 text-accent'
                      : placed
                        ? 'border-border text-faint opacity-50'
                        : 'border-border text-muted hover:border-accent/40',
                  )}
                >
                  {SHIP_LABEL[t]} ({SHIP_SIZES[t]})
                </button>
              );
            })}
            <Button size="sm" variant="secondary" onClick={() => setHorizontal((h) => !h)}>
              {horizontal ? 'Horizontal' : 'Vertical'}
            </Button>
            <Button size="sm" variant="ghost" onClick={onRandomize}>
              Randomize
            </Button>
          </div>
          <BsGrid
            size={BS_SIZE}
            onCell={(i) => {
              placeAt(i);
              setHoverCell(null);
            }}
            onCellEnter={(i) => {
              if (!myReady && placingType) setHoverCell(i);
            }}
            onCellLeave={() => setHoverCell(null)}
            cellClass={(i) => {
              const hasShip = myOcc.has(i);
              if (hasShip) return 'bg-cyan-400 border-cyan-200 shadow-sm';
              const inPreview = preview?.cells.includes(i);
              if (inPreview && preview) {
                return preview.valid
                  ? 'bg-accent/80 border-accent shadow-md ring-1 ring-accent/80'
                  : 'bg-red-500/75 border-red-400 shadow-md ring-1 ring-red-400/80';
              }
              return 'bg-slate-700/80 border-slate-500';
            }}
          />
          <div className="flex justify-center gap-2">
            <Button
              size="sm"
              disabled={busy || !isValidPlacement(ships) || !fleetLoaded}
              onClick={() => void onReady()}
            >
              Ready
            </Button>
          </div>
        </div>
      )}

      {game.status === 'placing' && myReady && (
        <p className="text-center text-sm text-muted py-6">
          Your fleet is locked. Waiting for {theirReady ? 'battle to start…' : 'opponent…'}
        </p>
      )}

      {/* Active / finished dual boards */}
      {(game.status === 'active' || game.status === 'finished') && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-xs font-bold text-muted mb-1 text-center">Your fleet</p>
            <BsGrid
              size={BS_SIZE}
              cellClass={(i) => {
                const ship = myOcc.has(i);
                const hit = incomingHits.has(i);
                const miss = theirShots.some((s) => s.cell === i && s.result === 'miss');
                if (ship && hit) return 'bg-red-500 border-red-300';
                if (ship) return 'bg-cyan-400 border-cyan-200';
                if (miss) return 'bg-slate-500/70 border-slate-400';
                return 'bg-slate-700/70 border-slate-600';
              }}
            />
          </div>
          <div>
            <p className="text-xs font-bold text-muted mb-1 text-center">Enemy waters</p>
            <BsGrid
              size={BS_SIZE}
              onCell={(i) => {
                const shot = myShotMap.get(i);
                const canFire =
                  game.status === 'active' &&
                  role === game.turn &&
                  !game.pendingShot &&
                  !shot;
                if (canFire) void fireAt(i);
              }}
              cellClass={(i) => {
                const shot = myShotMap.get(i);
                const canFire =
                  game.status === 'active' &&
                  role === game.turn &&
                  !game.pendingShot &&
                  !shot;
                const pendingHere =
                  game.pendingShot?.shooter === role && game.pendingShot.cell === i;
                if (shot?.result === 'hit') return 'bg-red-500 border-red-300';
                if (shot?.result === 'miss') return 'bg-slate-400/60 border-slate-300';
                if (pendingHere) return 'bg-accent/40 border-accent ring-2 ring-accent animate-pulse';
                if (canFire) return 'bg-slate-700/80 border-slate-500 hover:bg-accent/35 hover:border-accent cursor-pointer';
                return 'bg-slate-800/60 border-slate-700 cursor-default';
              }}
            />
          </div>
        </div>
      )}

      {(amHost || amGuest) && game.status !== 'finished' && (
        <div className="flex justify-center">
          <Button variant="ghost" size="sm" onClick={onCancel} className="text-muted">
            Cancel game
          </Button>
        </div>
      )}
    </Card>
  );
}

/** 10×10 (or N×N) board — cells are real buttons with fixed min size so taps work on mobile. */
function BsGrid({
  size,
  onCell,
  onCellEnter,
  onCellLeave,
  cellClass,
}: {
  size: number;
  onCell?: (index: number) => void;
  onCellEnter?: (index: number) => void;
  onCellLeave?: () => void;
  cellClass: (index: number) => string;
}) {
  return (
    <div
      className="grid gap-1 w-full max-w-[min(100%,320px)] mx-auto select-none"
      style={{
        gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`,
        // Force square cells: each row height matches column width.
        gridAutoRows: '1fr',
        aspectRatio: `1 / 1`,
      }}
      onPointerLeave={() => onCellLeave?.()}
    >
      {Array.from({ length: size * size }, (_, i) => (
        <button
          key={i}
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onCell?.(i);
          }}
          onPointerEnter={() => onCellEnter?.(i)}
          className={cn(
            'min-h-0 min-w-0 w-full h-full rounded-sm border-2 touch-manipulation transition-colors',
            cellClass(i),
          )}
        />
      ))}
    </div>
  );
}


const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

function WordleDailyBanner({
  daily,
  getMember,
}: {
  daily: FamilyData['wordleDaily'];
  getMember: (id: string) => Member | undefined;
}) {
  const seed = todaySeed();
  const solves =
    daily && daily.seed === seed
      ? [...daily.solves].sort(
          (a, b) => a.guesses - b.guesses || a.at.localeCompare(b.at),
        )
      : [];

  if (solves.length === 0) {
    return (
      <p className="text-xs text-muted bg-surface-2/50 rounded-lg px-3 py-2">
        Today&apos;s Wordle — nobody has cracked it yet. Be the first!
      </p>
    );
  }

  const names = solves.map((s) => {
    const m = getMember(s.memberId);
    const label = m?.name || s.name;
    return `${label} (${s.guesses}/6)`;
  });

  return (
    <p className="text-xs text-fg bg-accent/10 border border-accent/25 rounded-lg px-3 py-2">
      <span className="font-semibold text-accent">Today&apos;s solvers: </span>
      {names.join(' · ')}
    </p>
  );
}

function WordleBoard({
  mode,
  me,
  daily,
  onClose,
  onDailyFinish,
  onProgress,
}: {
  mode: 'daily' | 'random';
  me: Member | null | undefined;
  daily?: FamilyData['wordleDaily'];
  onClose: () => void;
  onDailyFinish?: (result: { won: boolean; guesses: number }) => void;
  onProgress?: (state: WordleState) => void;
}) {
  const seed = todaySeed();
  const alreadyFinished =
    mode === 'daily' &&
    !!me &&
    daily?.seed === seed &&
    (daily.finishedMemberIds || []).includes(me.id);

  const [game, setGame] = useState<WordleState>(() =>
    initialWordleState(mode, { memberId: me?.id, daily }),
  );
  const [current, setCurrent] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [shake, setShake] = useState(false);

  const gameRef = useRef(game);
  gameRef.current = game;
  const currentRef = useRef(current);
  currentRef.current = current;
  const onDailyFinishRef = useRef(onDailyFinish);
  onDailyFinishRef.current = onDailyFinish;
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;
  const dailyReportedRef = useRef(alreadyFinished);

  // If the calendar day rolls over while Wordle is open (or stale state was loaded), hard-reset.
  useEffect(() => {
    if (mode !== 'daily') return;
    const tick = () => {
      const today = todaySeed();
      if (gameRef.current.seed && gameRef.current.seed !== today) {
        const next = initialWordleState('daily', { memberId: me?.id, daily });
        setGame(next);
        setCurrent('');
        setMsg(null);
        dailyReportedRef.current =
          !!me &&
          !!daily &&
          daily.seed === today &&
          (daily.finishedMemberIds || []).includes(me.id);
      }
    };
    tick();
    window.addEventListener('focus', tick);
    const id = window.setInterval(tick, 60_000);
    return () => {
      window.removeEventListener('focus', tick);
      window.clearInterval(id);
    };
  }, [mode, me?.id, daily]);

  // Physical keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (alreadyFinished || gameRef.current.status !== 'playing') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key;
      if (k === 'Enter') {
        e.preventDefault();
        // Trigger via custom event path: reuse button logic by synthesizing
        const cur = currentRef.current;
        const g = gameRef.current;
        if (cur.length !== WORDLE_LEN) {
          setMsg('Need 5 letters');
          setShake(true);
          window.setTimeout(() => setShake(false), 400);
          return;
        }
        if (!isValidGuess(cur)) {
          setMsg('Not in word list');
          setShake(true);
          window.setTimeout(() => setShake(false), 400);
          return;
        }
        const guesses = [...g.guesses, cur];
        const status = evaluateStatus(guesses, g.answer);
        const next = { ...g, guesses, status };
        setGame(next);
        setCurrent('');
        setMsg(null);
        persistWordleProgress(next, me?.id);
        if (status === 'playing') {
          onProgressRef.current?.(next);
        }
        if (status === 'won' || status === 'lost') {
          if (status === 'won') {
            fireConfetti({ count: 140, power: 14, origin: { x: 0.5, y: 0.4 } });
          }
          clearWordleLocal(wordleStorageKey(g.mode, me?.id, g.seed));
          if (g.mode === 'daily' && !dailyReportedRef.current) {
            dailyReportedRef.current = true;
            onDailyFinishRef.current?.({
              won: status === 'won',
              guesses: guesses.length,
            });
          }
        }
        return;
      }
      if (k === 'Backspace') {
        e.preventDefault();
        setCurrent((c) => c.slice(0, -1));
        return;
      }
      if (/^[a-zA-Z]$/.test(k)) {
        setCurrent((c) => (c.length < WORDLE_LEN ? c + k.toLowerCase() : c));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const letterBest: Record<string, LetterState> = {};
  for (const g of game.guesses) {
    const states = scoreGuess(g, game.answer);
    for (let i = 0; i < WORDLE_LEN; i++) {
      const ch = g[i]!;
      const st = states[i]!;
      const prev = letterBest[ch];
      if (st === 'correct' || (st === 'present' && prev !== 'correct') || !prev) {
        if (prev === 'correct') continue;
        if (prev === 'present' && st === 'absent') continue;
        letterBest[ch] = st;
      }
    }
  }

  const submit = () => {
    if (game.status !== 'playing') return;
    if (current.length !== WORDLE_LEN) {
      flash('Need 5 letters');
      return;
    }
    if (!isValidGuess(current)) {
      flash('Not in word list');
      return;
    }
    const guesses = [...game.guesses, current];
    const status = evaluateStatus(guesses, game.answer);
    const next = { ...game, guesses, status };
    setGame(next);
    setCurrent('');
    setMsg(null);
    persistWordleProgress(next, me?.id);
    if (status === 'playing') {
      onProgress?.(next);
    }
    if (status === 'won' || status === 'lost') {
      if (status === 'won') {
        fireConfetti({ count: 140, power: 14, origin: { x: 0.5, y: 0.4 } });
      }
      clearWordleLocal(wordleStorageKey(game.mode, me?.id, game.seed));
      if (game.mode === 'daily' && !dailyReportedRef.current) {
        dailyReportedRef.current = true;
        onDailyFinish?.({ won: status === 'won', guesses: guesses.length });
      }
    }
  };

  const flash = (text: string) => {
    setMsg(text);
    setShake(true);
    window.setTimeout(() => setShake(false), 400);
  };

  const onKeyPad = (key: string) => {
    if (game.status !== 'playing') return;
    if (key === 'enter') {
      submit();
      return;
    }
    if (key === 'del') {
      setCurrent((c) => c.slice(0, -1));
      return;
    }
    if (current.length < WORDLE_LEN) setCurrent((c) => c + key);
  };

  const restart = (m: 'daily' | 'random') => {
    // Daily cannot be wiped mid-game — that was the loophole.
    if (m === 'daily' && game.mode === 'daily' && game.status === 'playing' && game.guesses.length > 0) {
      setMsg("Finish today's game — progress is saved");
      return;
    }
    if (m === 'daily' && alreadyFinished) {
      setMsg('You already finished today\'s Wordle');
      return;
    }
    // Clear only when starting a truly new random, or a fresh daily with no progress
    if (game.mode === 'random' || (game.mode === 'daily' && game.guesses.length === 0)) {
      clearWordleLocal(wordleStorageKey(game.mode, me?.id, game.seed));
    }
    const next = m === 'daily'
      ? initialWordleState('daily', { memberId: me?.id, daily })
      : newWordleGame('random');
    setGame(next);
    setCurrent('');
    setMsg(null);
    dailyReportedRef.current =
      m === 'daily' &&
      !!me &&
      !!daily &&
      daily.seed === todaySeed() &&
      (daily.finishedMemberIds || []).includes(me.id);
  };

  const rows: { letters: string; states: LetterState[] }[] = [];
  for (let r = 0; r < WORDLE_ROWS; r++) {
    if (r < game.guesses.length) {
      const g = game.guesses[r]!;
      rows.push({ letters: g, states: scoreGuess(g, game.answer) });
    } else if (r === game.guesses.length && game.status === 'playing') {
      const letters = current.padEnd(WORDLE_LEN, ' ');
      rows.push({
        letters,
        states: Array.from({ length: WORDLE_LEN }, () => 'empty'),
      });
    } else {
      rows.push({
        letters: '     ',
        states: Array.from({ length: WORDLE_LEN }, () => 'empty'),
      });
    }
  }

  return (
    <Card className="p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Wordle</p>
          <p className="text-sm font-semibold text-fg">
            {mode === 'daily' ? `Daily · ${game.seed}` : 'Random puzzle'}
          </p>
          {mode === 'daily' && me && (
            <p className="text-[10px] text-muted mt-0.5">Solving as {me.name}</p>
          )}
        </div>
        <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-surface-2 text-muted">
          <X className="w-4 h-4" />
        </button>
      </div>

      {msg && (
        <p className="text-center text-xs font-semibold text-warn">{msg}</p>
      )}
      {game.status === 'won' && (
        <p className="text-center text-sm font-bold text-success">You got it! 🎉</p>
      )}
      {game.status === 'lost' && game.guesses.length > 0 && (
        <p className="text-center text-sm font-bold text-fg">
          The word was <span className="text-accent uppercase">{game.answer}</span>
        </p>
      )}
      {alreadyFinished && game.guesses.length === 0 && (
        <p className="text-center text-sm font-semibold text-muted">
          You already finished today&apos;s Wordle. Header credit is locked — try Random for practice.
        </p>
      )}
      {mode === 'daily' && game.status === 'playing' && game.guesses.length > 0 && (
        <p className="text-center text-[11px] text-muted">
          Progress saved — closing the page won&apos;t reset this game.
        </p>
      )}

      <div className={cn('space-y-1.5 mx-auto w-full max-w-[280px]', shake && 'animate-pulse')}>
        {rows.map((row, ri) => (
          <div key={ri} className="grid grid-cols-5 gap-1.5">
            {Array.from({ length: WORDLE_LEN }, (_, ci) => {
              const ch = row.letters[ci] || ' ';
              const st = row.states[ci]!;
              return (
                <div
                  key={ci}
                  className={cn(
                    'aspect-square rounded-md border-2 flex items-center justify-center text-lg font-black uppercase',
                    st === 'correct' && 'bg-emerald-500 border-emerald-400 text-white',
                    st === 'present' && 'bg-amber-400 border-amber-300 text-slate-900',
                    st === 'absent' && 'bg-slate-600 border-slate-500 text-slate-200',
                    st === 'empty' &&
                      (ch.trim()
                        ? 'border-fg/40 bg-surface-2 text-fg'
                        : 'border-border bg-surface-2/40 text-transparent'),
                  )}
                >
                  {ch.trim() || '·'}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* On-screen keyboard */}
      <div className="space-y-1.5 pt-1">
        {KEY_ROWS.map((row, ri) => (
          <div key={row} className="flex justify-center gap-1">
            {ri === 2 && (
              <button
                type="button"
                onClick={() => onKeyPad('enter')}
                className="px-2 h-11 rounded-md text-[10px] font-bold uppercase bg-surface-2 border border-border text-fg"
              >
                Enter
              </button>
            )}
            {row.split('').map((ch) => {
              const st = letterBest[ch];
              return (
                <button
                  key={ch}
                  type="button"
                  onClick={() => onKeyPad(ch)}
                  className={cn(
                    'w-8 h-11 sm:w-9 rounded-md text-sm font-bold uppercase border',
                    st === 'correct' && 'bg-emerald-500 border-emerald-400 text-white',
                    st === 'present' && 'bg-amber-400 border-amber-300 text-slate-900',
                    st === 'absent' && 'bg-slate-700 border-slate-600 text-slate-400',
                    !st && 'bg-surface-2 border-border text-fg',
                  )}
                >
                  {ch}
                </button>
              );
            })}
            {ri === 2 && (
              <button
                type="button"
                onClick={() => onKeyPad('del')}
                className="px-2 h-11 rounded-md text-[10px] font-bold uppercase bg-surface-2 border border-border text-fg"
              >
                Del
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="flex justify-center gap-2 pt-1">
        {mode === 'random' && (
          <Button size="sm" variant="secondary" onClick={() => restart('random')}>
            New random
          </Button>
        )}
        {mode === 'daily' && game.status !== 'playing' && !alreadyFinished && (
          <Button size="sm" variant="secondary" onClick={() => restart('random')}>
            Practice random
          </Button>
        )}
        {alreadyFinished && (
          <Button size="sm" variant="secondary" onClick={() => restart('random')}>
            Practice random
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          onClick={() => restart(mode === 'daily' ? 'random' : 'daily')}
        >
          Switch to {mode === 'daily' ? 'random' : 'daily'}
        </Button>
      </div>
    </Card>
  );
}
