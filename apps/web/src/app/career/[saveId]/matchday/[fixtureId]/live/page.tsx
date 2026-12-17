'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Play,
  Pause,
  FastForward,
  Trophy,
  Users,
  Activity,
  CheckCircle2,
  AlertTriangle,
  Shield,
  ArrowRight,
  Clock,
  Sparkles,
  RefreshCw,
  ChevronLeft,
} from 'lucide-react';
import { MatchPitchView } from '@/components/matchday/MatchPitchView';
import { TacticalControlsDrawer } from '@/components/matchday/TacticalControlsDrawer';
import { AssistantManagerPanel } from '@/components/matchday/AssistantManagerPanel';

interface MatchEventItem {
  id: string;
  sequenceNumber: number;
  minute: number;
  addedMinute?: number;
  second: number;
  phase: string;
  type: string;
  teamId: string;
  teamName?: string;
  primaryPlayerId?: string;
  primaryPlayerName?: string;
  secondaryPlayerId?: string;
  secondaryPlayerName?: string;
  detail?: string;
  xG?: number;
  scoreHome?: number;
  scoreAway?: number;
}

interface PlayerPerf {
  playerId: string;
  playerName: string;
  clubId: string;
  position: string;
  isStarter: boolean;
  minutesPlayed: number;
  rating: number;
  goals: number;
  assists: number;
  shots: number;
  shotsOnTarget: number;
  keyPasses: number;
  passesCompleted: number;
  passesAttempted: number;
  tackles: number;
  saves: number;
  yellowCards: number;
  redCards: number;
  conditionEnd: number;
}

interface FullMatchData {
  simulationId: string;
  careerId: string;
  fixtureId: string;
  competitionId: string;
  season: string;
  engineVersion: string;
  homeClub: {
    id: string;
    name: string;
    shortName: string;
    score: number;
    penaltyScore?: number | null;
  };
  awayClub: {
    id: string;
    name: string;
    shortName: string;
    score: number;
    penaltyScore?: number | null;
  };
  winnerClubId?: string;
  extraTimePlayed: boolean;
  penaltyShootoutPlayed: boolean;
  status: 'COMPLETED';
  stats: any;
  events: MatchEventItem[];
  playerPerformances: PlayerPerf[];
  manOfTheMatch?: {
    playerId: string;
    playerName: string;
    clubId: string;
    clubName: string;
    rating: number;
    summary: string;
  };
  leagueTableImpact?: {
    standings: any[];
  };
}

export default function MatchLiveSimulationPage() {
  const params = useParams();
  const router = useRouter();
  const saveId = params.saveId as string;
  const fixtureId = params.fixtureId as string;

  const [isLoading, setIsLoading] = useState(true);
  const [isSimulating, setIsSimulating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Preparation & Pre-match info
  const [prepStatus, setPrepStatus] = useState<string | null>(null);
  const [fixtureInfo, setFixtureInfo] = useState<any>(null);

  // Full match simulation result
  const [matchData, setMatchData] = useState<FullMatchData | null>(null);

  // Interactive match session state (Phase 6)
  const [sessionState, setSessionState] = useState<any | null>(null);
  const [isCommandInFlight, setIsCommandInFlight] = useState(false);
  const inFlightAdvanceRef = useRef(false);

  // Playback state
  const [playbackMode, setPlaybackMode] = useState<'PRE_MATCH' | 'PLAYBACK' | 'FULL_TIME'>('PRE_MATCH');
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1); // 1x, 2x, 4x
  const playbackTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Active statistics tab in Full-Time
  const [statsTab, setStatsTab] = useState<'OVERVIEW' | 'HOME_PLAYERS' | 'AWAY_PLAYERS' | 'TABLE'>('OVERVIEW');

  // Authoritative post-match lifecycle processing state (Stage 3.6 / Stage 5 / S9.3)
  const [postMatchStatus, setPostMatchStatus] = useState<'IDLE' | 'PROCESSING' | 'COMPLETED' | 'FAILED'>('IDLE');
  const [postMatchError, setPostMatchError] = useState<string | null>(null);
  const [postMatchSummary, setPostMatchSummary] = useState<any | null>(null);
  const [showConsequenceDetails, setShowConsequenceDetails] = useState(false);
  const sessionVersionRef = useRef<number>(1);
  const inFlightAdvancePromiseRef = useRef<Promise<void> | null>(null);

  const executePostMatchProcessing = async () => {
    setPostMatchStatus('PROCESSING');
    setPostMatchError(null);
    try {
      const res = await fetch(`/api/careers/${saveId}/matches/${fixtureId}/post-match`, {
        method: 'POST',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || 'Post-match processing failed');
      }
      setPostMatchStatus('COMPLETED');
      setPostMatchSummary(json.stageResults ?? null);
    } catch (err: any) {
      setPostMatchStatus('FAILED');
      setPostMatchError(err.message || 'Post-match processing failed');
    }
  };

  // Load initial match & simulation status
  useEffect(() => {
    async function init() {
      setIsLoading(true);
      setError(null);
      try {
        // 1. Check if match is already simulated
        const statusRes = await fetch(`/api/careers/${saveId}/matches/${fixtureId}/simulation-status`);
        if (statusRes.ok) {
          const statusJson = await statusRes.json();
          if (statusJson.isCompleted) {
            // Already simulated, fetch full report directly
            const reportRes = await fetch(`/api/careers/${saveId}/matches/${fixtureId}/report`);
            if (reportRes.ok) {
              const reportJson = await reportRes.json();
              setMatchData(reportJson);
              setPlaybackMode('FULL_TIME');

              // Check authoritative post-match processing status
              const pmRes = await fetch(`/api/careers/${saveId}/matches/${fixtureId}/post-match`);
              if (pmRes.ok) {
                const pmJson = await pmRes.json();
                if (pmJson.status === 'COMPLETED') {
                  setPostMatchStatus('COMPLETED');
                  try {
                    const parsed = pmJson.payloadJson ? JSON.parse(pmJson.payloadJson) : null;
                    setPostMatchSummary(parsed?.stageData ?? null);
                  } catch {
                    setPostMatchSummary(null);
                  }
                } else {
                  void executePostMatchProcessing();
                }
              } else {
                void executePostMatchProcessing();
              }

              setIsLoading(false);
              return;
            }
          }
        }

        // 1b. Check if an interactive match session is already in progress or abandoned (refresh recovery)
        const sessRes = await fetch(`/api/careers/${saveId}/matches/${fixtureId}/session`);
        if (sessRes.ok) {
          const sessJson = await sessRes.json();
          if (sessJson.exists && (sessJson.status === 'IN_PROGRESS' || sessJson.status === 'ABANDONED') && sessJson.snapshot) {
            await handleSessionResponse(sessJson);
            setPlaybackMode('PLAYBACK');
            setIsPlaying(false); // Resume paused so user can review & hit Play or Start Second Half
            setIsLoading(false);
            return;
          }
        }

        // 2. Load preparation details
        const prepRes = await fetch(`/api/careers/${saveId}/matchday/${fixtureId}/preparation`);
        if (prepRes.ok) {
          const prepJson = await prepRes.json();
          setPrepStatus(prepJson.preparationStatus);
        }

        // 3. Load next matchday info
        const nextRes = await fetch(`/api/careers/${saveId}/matchday/next`);
        if (nextRes.ok) {
          const nextJson = await nextRes.json();
          setFixtureInfo(nextJson);
        }
      } catch (err: any) {
        setError(err.message || 'Failed to initialize matchday');
      } finally {
        setIsLoading(false);
      }
    }

    if (saveId && fixtureId) {
      init();
    }
  }, [saveId, fixtureId]);

  const handleSessionResponse = async (json: any) => {
    if (typeof json?.sessionVersion === 'number') {
      sessionVersionRef.current = json.sessionVersion;
    }
    setSessionState(json);
    if (json.status === 'ABANDONED' || json.snapshot?.phase === 'ABANDONED') {
      setIsPlaying(false);
      setPostMatchStatus('COMPLETED'); // Abandoned fixture is resolved administratively; do not run completed-match post-match pipeline
      setPlaybackMode('PLAYBACK');
      setError('Match Abandoned (IFAB Law 3): Fewer than 7 active players remained on the pitch. Standings were not fabricated.');
      return;
    }
    if (json.status === 'COMPLETED' || json.snapshot?.phase === 'COMPLETED') {
      setIsPlaying(false);
      const reportRes = await fetch(`/api/careers/${saveId}/matches/${fixtureId}/report`);
      if (reportRes.ok) {
        const fullReport = await reportRes.json();
        setMatchData(fullReport);
        setPlaybackMode('FULL_TIME');
        void executePostMatchProcessing();
      }
    } else if (json.snapshot?.isPausedAtBreak) {
      setIsPlaying(false);
    }
  };

  const callSessionEndpoint = async (
    endpoint: string,
    method: 'POST' | 'PATCH',
    body?: any
  ) => {
    setIsCommandInFlight(true);
    setIsPlaying(false);
    setError(null);
    if (inFlightAdvancePromiseRef.current) {
      await inFlightAdvancePromiseRef.current.catch(() => {});
    }
    try {
      const res = await fetch(`/api/careers/${saveId}/matches/${fixtureId}/session${endpoint}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body
          ? JSON.stringify({
              ...body,
              expectedVersion: sessionVersionRef.current,
              requestId: `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            })
          : undefined,
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 409 && json.authoritativeSession) {
        await handleSessionResponse(json.authoritativeSession);
        setError(json.error || 'Session state updated from server.');
        return;
      }
      if (!res.ok) {
        throw new Error(json.error || 'Interactive match command failed');
      }
      await handleSessionResponse(json);
    } catch (err: any) {
      setError(err.message || 'Interactive match error');
    } finally {
      setIsCommandInFlight(false);
    }
  };

  // Single-in-flight-request playback loop (server owns match clock)
  useEffect(() => {
    if (
      playbackMode === 'PLAYBACK' &&
      isPlaying &&
      sessionState?.status === 'IN_PROGRESS' &&
      !sessionState?.snapshot?.isPausedAtBreak &&
      !isCommandInFlight
    ) {
      const minutesPerTick = playbackSpeed >= 4 ? 4 : playbackSpeed >= 2 ? 2 : 1;
      playbackTimerRef.current = setInterval(async () => {
        if (inFlightAdvanceRef.current || isCommandInFlight) return;
        inFlightAdvanceRef.current = true;
        const advanceTask = (async () => {
          try {
            const res = await fetch(`/api/careers/${saveId}/matches/${fixtureId}/session/advance`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                minutes: minutesPerTick,
                expectedVersion: sessionVersionRef.current,
                requestId: `adv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              }),
            });
            const json = await res.json().catch(() => ({}));
            if (res.status === 409 && json.authoritativeSession) {
              await handleSessionResponse(json.authoritativeSession);
              return;
            }
            if (!res.ok) {
              setIsPlaying(false);
              setError(json.error || 'Failed to advance match');
              return;
            }
            await handleSessionResponse(json);
          } catch (err: any) {
            setIsPlaying(false);
            setError(err.message || 'Network error advancing match');
          } finally {
            inFlightAdvanceRef.current = false;
            inFlightAdvancePromiseRef.current = null;
          }
        })();
        inFlightAdvancePromiseRef.current = advanceTask;
        await advanceTask;
      }, 2000);
    } else if (playbackTimerRef.current) {
      clearInterval(playbackTimerRef.current);
      playbackTimerRef.current = null;
    }

    return () => {
      if (playbackTimerRef.current) {
        clearInterval(playbackTimerRef.current);
      }
    };
  }, [playbackMode, isPlaying, playbackSpeed, sessionState, isCommandInFlight, saveId, fixtureId]);

  // Start interactive live match session
  const handleStartLiveMatch = async () => {
    setIsSimulating(true);
    setError(null);
    try {
      const res = await fetch(`/api/careers/${saveId}/matches/${fixtureId}/session`, {
        method: 'POST',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || 'Failed to start interactive match session');
      }
      await handleSessionResponse(json);
      if (json.status === 'IN_PROGRESS') {
        setPlaybackMode('PLAYBACK');
        setIsPlaying(!json.snapshot?.isPausedAtBreak);
      }
    } catch (err: any) {
      setError(err.message || 'Error starting live match');
    } finally {
      setIsSimulating(false);
    }
  };

  // Trigger Instant Result (batch fast path)
  const handleStartSimulation = async () => {
    setIsSimulating(true);
    setError(null);

    try {
      const simRes = await fetch(`/api/careers/${saveId}/matches/${fixtureId}/simulate`, {
        method: 'POST',
      });

      if (!simRes.ok) {
        const errJson = await simRes.json();
        throw new Error(errJson.error || 'Simulation failed');
      }

      const reportRes = await fetch(`/api/careers/${saveId}/matches/${fixtureId}/report`);
      if (!reportRes.ok) {
        const errJson = await reportRes.json();
        throw new Error(errJson.error || 'Failed to retrieve match report');
      }

      const fullReport = await reportRes.json();
      setMatchData(fullReport);
      setPlaybackMode('FULL_TIME');
      await executePostMatchProcessing();
    } catch (err: any) {
      setError(err.message || 'Error executing match simulation');
    } finally {
      setIsSimulating(false);
    }
  };

  const isPostMatchGateActive = Boolean(matchData) && postMatchStatus !== 'COMPLETED';

  // Warn on tab close/reload if a simulated match has not yet completed post-match processing
  useEffect(() => {
    if (!isPostMatchGateActive) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isPostMatchGateActive]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="w-8 h-8 text-emerald-400 animate-spin" />
          <p className="text-sm font-semibold text-slate-300">Connecting to Matchday Systems...</p>
        </div>
      </div>
    );
  }

  // Calculate live score and clock for playback
  const liveSnap = sessionState?.snapshot;
  const displayedHomeScore = liveSnap?.homeClub?.score ?? matchData?.homeClub.score ?? 0;
  const displayedAwayScore = liveSnap?.awayClub?.score ?? matchData?.awayClub.score ?? 0;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      {/* Top Navigation */}
      <header className="min-h-14 border-b border-border/80 bg-slate-900/90 backdrop-blur-md px-3 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 sticky top-0 z-40">
        <div className="flex items-center gap-4">
          {isPostMatchGateActive ? (
            <button
              type="button"
              disabled
              title="Complete post-match processing before leaving"
              className="flex items-center gap-1.5 text-xs text-slate-500 cursor-not-allowed opacity-50"
            >
              <ChevronLeft className="w-4 h-4" />
              Tactical Briefing
            </button>
          ) : (
            <Link
              href={`/career/${saveId}/matchday/${fixtureId}`}
              className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              Tactical Briefing
            </Link>
          )}
          <div className="h-4 w-px bg-border/60" />
          <span className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5" />
            Match Simulation Centre
          </span>
        </div>

        <div className="flex items-center gap-3">
          {isPostMatchGateActive ? (
            <button
              type="button"
              disabled
              title="Complete post-match processing before returning to Dashboard"
              className="px-3 py-1 rounded bg-slate-800 border border-border text-xs font-medium text-slate-500 cursor-not-allowed opacity-60"
            >
              Dashboard
            </button>
          ) : (
            <Link
              href={`/career/${saveId}/dashboard`}
              className="px-3 py-1 rounded bg-card-hover border border-border text-xs font-medium hover:text-white transition-colors"
            >
              Dashboard
            </Link>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-6 flex flex-col gap-6">
        {error && (
          <div className="p-4 rounded-xl bg-red-950/40 border border-red-500/40 flex items-start gap-3 text-red-200 text-xs">
            <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />
            <div>
              <p className="font-bold">Simulation Error</p>
              <p>{error}</p>
            </div>
          </div>
        )}

        {/* 1. PRE-MATCH VIEW */}
        {playbackMode === 'PRE_MATCH' && (
          <div className="flex flex-col gap-6">
            {/* Fixture Matchcard Header */}
            <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900/90 to-slate-950 border border-border/80 p-8 shadow-xl flex flex-col items-center">
              <div className="flex items-center gap-2 mb-6">
                <span className="px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold uppercase tracking-wider">
                  Official Matchday
                </span>
                <span className="text-xs font-mono text-slate-400">
                  {fixtureInfo?.fixture?.competitionName || 'League Match'} • Round {fixtureInfo?.fixture?.round || 1}
                </span>
              </div>

              {(() => {
                const isHumanHome = fixtureInfo?.fixture?.isHome !== false;
                const preHome = isHumanHome ? fixtureInfo?.managedClub : fixtureInfo?.opponent;
                const preAway = isHumanHome ? fixtureInfo?.opponent : fixtureInfo?.managedClub;

                return (
                  <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-6 w-full max-w-3xl my-4">
                    {/* Home Club (always Left) */}
                    <div className="flex flex-col items-center text-center min-w-0">
                      <div
                        className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-slate-800 border-2 flex items-center justify-center font-bold text-lg sm:text-xl text-white shadow-lg mb-3 ${
                          isHumanHome ? 'border-emerald-500/40' : 'border-slate-700'
                        }`}
                      >
                        {preHome?.shortName?.slice(0, 3) || 'HOM'}
                      </div>
                      <h2 className="text-sm sm:text-lg font-bold text-white break-words">
                        {preHome?.name || 'Home Club'}
                      </h2>
                      <span className={`text-xs ${isHumanHome ? 'text-emerald-400 font-semibold' : 'text-slate-400'}`}>
                        {isHumanHome ? 'Home (Your Club)' : 'Home'}
                      </span>
                    </div>

                    {/* Versus Badge */}
                    <div className="flex flex-col items-center justify-center shrink-0">
                      <span className="text-2xl sm:text-3xl font-black text-slate-600 tracking-wider">VS</span>
                      <span className="text-[11px] sm:text-xs text-slate-400 mt-2 font-mono text-center max-w-[120px] truncate">
                        {fixtureInfo?.fixture?.venue || 'Stadium'}
                      </span>
                    </div>

                    {/* Away Club (always Right) */}
                    <div className="flex flex-col items-center text-center min-w-0">
                      <div
                        className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-slate-800 border-2 flex items-center justify-center font-bold text-lg sm:text-xl text-white shadow-lg mb-3 ${
                          !isHumanHome ? 'border-emerald-500/40' : 'border-slate-700'
                        }`}
                      >
                        {preAway?.shortName?.slice(0, 3) || 'AWY'}
                      </div>
                      <h2 className="text-sm sm:text-lg font-bold text-white break-words">
                        {preAway?.name || 'Away Club'}
                      </h2>
                      <span className={`text-xs ${!isHumanHome ? 'text-emerald-400 font-semibold' : 'text-slate-400'}`}>
                        {!isHumanHome ? 'Away (Your Club)' : 'Away'}
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* Status and Action Buttons */}
              <div className="mt-8 flex flex-col items-center gap-4 w-full max-w-md">
                {prepStatus === 'READY' ? (
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400 bg-emerald-950/30 border border-emerald-500/30 px-4 py-2 rounded-lg">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    Match Preparation Certified READY for Kickoff
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-400 bg-amber-950/30 border border-amber-500/30 px-4 py-2 rounded-lg">
                    <AlertTriangle className="w-4 h-4 text-amber-400" />
                    Preparation Status: {prepStatus || 'DRAFT'}. Please mark READY in briefing.
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 w-full">
                  <button
                    onClick={() => void handleStartLiveMatch()}
                    disabled={isSimulating || prepStatus !== 'READY'}
                    className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-950/40 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                  >
                    <Play className="w-4 h-4" />
                    {isSimulating ? 'Starting...' : 'Play Live Match'}
                  </button>

                  <button
                    onClick={() => void handleStartSimulation()}
                    disabled={isSimulating || prepStatus !== 'READY'}
                    className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-bold text-xs bg-card-hover hover:bg-card-hover/80 text-slate-200 border border-border shadow-md disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                  >
                    <FastForward className="w-4 h-4 text-amber-400" />
                    Instant Result
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 2. INTERACTIVE LIVE MATCH & HALF-TIME MANAGEMENT VIEW */}
        {playbackMode === 'PLAYBACK' && liveSnap && (
          <div className="flex flex-col gap-6">
            {/* Live Scoreboard & Playback Controls */}
            <div className="rounded-2xl bg-gradient-to-b from-slate-900 to-slate-950 border border-border/80 p-6 shadow-2xl flex flex-col items-center">
              <div className="flex flex-wrap items-center justify-between w-full mb-4 gap-2 px-2">
                <span className="text-xs font-mono font-bold text-slate-400 uppercase tracking-widest">
                  {liveSnap.phase.replace(/_/g, ' ')}
                </span>

                <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-slate-800 border border-border">
                  <Clock className={`w-3.5 h-3.5 text-emerald-400 ${isPlaying ? 'animate-pulse' : ''}`} />
                  <span className="font-mono text-sm font-bold text-white">
                    {liveSnap.minute}
                    {liveSnap.addedMinute ? `+${liveSnap.addedMinute}` : ''}&apos;
                  </span>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {liveSnap.isPausedAtBreak ? (
                    <button
                      disabled={isCommandInFlight}
                      onClick={() =>
                        void callSessionEndpoint('/continue', 'POST', {
                          expectedVersion: sessionState.sessionVersion,
                        })
                      }
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
                    >
                      <Play className="w-3.5 h-3.5" />
                      {liveSnap.phase === 'HALF_TIME' ? 'Start Second Half' : 'Continue Match'}
                    </button>
                  ) : (
                    <>
                      <button
                        disabled={isCommandInFlight}
                        onClick={() => setIsPlaying(!isPlaying)}
                        className="p-1.5 rounded-lg bg-card-hover border border-border text-xs hover:text-white disabled:opacity-40"
                        title={isPlaying ? 'Pause' : 'Play'}
                      >
                        {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      </button>
                      <button
                        onClick={() => setPlaybackSpeed(playbackSpeed === 1 ? 2 : playbackSpeed === 2 ? 4 : 1)}
                        className="px-2 py-1 rounded-lg bg-card-hover border border-border text-xs font-mono font-bold"
                      >
                        {playbackSpeed}x
                      </button>
                      {liveSnap.phase === 'FIRST_HALF' && (
                        <button
                          disabled={isCommandInFlight}
                          onClick={() =>
                            void callSessionEndpoint('/skip-halftime', 'POST', {
                              expectedVersion: sessionState.sessionVersion,
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-border text-xs font-bold disabled:opacity-40"
                        >
                          Skip to Half-Time
                        </button>
                      )}
                    </>
                  )}
                  <button
                    disabled={isCommandInFlight}
                    onClick={() =>
                      void callSessionEndpoint('/complete', 'POST', {
                        expectedVersion: sessionState.sessionVersion,
                      })
                    }
                    className="px-2.5 py-1 rounded-lg bg-emerald-600/30 text-emerald-400 border border-emerald-500/40 text-xs font-bold hover:bg-emerald-600/50 disabled:opacity-40"
                  >
                    Skip to Full Time
                  </button>
                </div>
              </div>

              {/* Score Display */}
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4 w-full max-w-2xl py-2">
                <div className="text-center font-bold text-xs sm:text-lg text-white break-words min-w-0">
                  {liveSnap.homeClub.name}
                  <span className="block text-[10px] font-mono font-semibold uppercase text-slate-400">Home</span>
                </div>
                <div className="text-center shrink-0 px-1 sm:px-2">
                  <span className="whitespace-nowrap text-2xl sm:text-5xl font-black font-mono tracking-tight text-white tabular-nums">
                    {displayedHomeScore} - {displayedAwayScore}
                  </span>
                </div>
                <div className="text-center font-bold text-xs sm:text-lg text-white break-words min-w-0">
                  {liveSnap.awayClub.name}
                  <span className="block text-[10px] font-mono font-semibold uppercase text-slate-400">Away</span>
                </div>
              </div>

              <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden mt-3">
                <div
                  className="bg-emerald-500 h-full transition-all duration-300"
                  style={{ width: `${Math.min(100, (liveSnap.minute / 90) * 100)}%` }}
                />
              </div>
            </div>

            {/* Half-Time Mandatory Management Banner */}
            {liveSnap.isPausedAtBreak && (
              <div className="rounded-xl bg-amber-950/30 border border-amber-500/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-amber-300 uppercase tracking-wider">
                    {liveSnap.phase === 'HALF_TIME' ? 'Half-Time Team Talk & Management' : 'Extra-Time Break Management'}
                  </p>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Review player condition, cards, and Assistant Manager recommendations. Substitutions made now do not consume an in-play stoppage window.
                  </p>
                </div>
                <button
                  disabled={isCommandInFlight}
                  onClick={() =>
                    void callSessionEndpoint('/continue', 'POST', {
                      expectedVersion: sessionState.sessionVersion,
                    })
                  }
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shrink-0 disabled:opacity-40"
                >
                  {liveSnap.phase === 'HALF_TIME' ? 'Start Second Half' : 'Continue Match'}
                </button>
              </div>
            )}

            {/* 2D Tactical Pitch View */}
            <MatchPitchView
              homeClubName={liveSnap.homeClub.name}
              awayClubName={liveSnap.awayClub.name}
              homeFormation={liveSnap.homeClub.tactics.formation}
              awayFormation={liveSnap.awayClub.tactics.formation}
              homePlayers={liveSnap.homeClub.activePlayers}
              awayPlayers={liveSnap.awayClub.activePlayers}
              homePossessionPct={liveSnap.stats.homePossessionPct}
              lastEvent={liveSnap.events[liveSnap.events.length - 1] || null}
              homeClubId={liveSnap.homeClub.id}
            />

            {/* Live Tactical & Substitution Controls */}
            {(() => {
              const isHumanHome = liveSnap.homeClub.id === sessionState.humanClubId;
              const humanClub = isHumanHome ? liveSnap.homeClub : liveSnap.awayClub;
              return (
                <TacticalControlsDrawer
                  tactics={humanClub.tactics}
                  activePlayers={humanClub.activePlayers}
                  benchPlayers={humanClub.benchPlayers}
                  subsUsed={humanClub.subsUsed}
                  maxSubs={humanClub.maxSubs}
                  windowsUsed={humanClub.windowsUsed}
                  maxWindows={humanClub.maxWindows}
                  isPausedAtBreak={liveSnap.isPausedAtBreak}
                  isSubmitting={isCommandInFlight}
                  onApplyTactics={(adj) =>
                    callSessionEndpoint('/tactics', 'PATCH', {
                      expectedVersion: sessionState.sessionVersion,
                      tactics: adj,
                    })
                  }
                  onApplySubstitutions={(subs) =>
                    callSessionEndpoint('/substitute', 'POST', {
                      expectedVersion: sessionState.sessionVersion,
                      substitutions: subs,
                    })
                  }
                />
              );
            })()}

            {/* Assistant Manager & Match Intelligence */}
            <AssistantManagerPanel
              intelligence={sessionState.intelligence}
              isSubmitting={isCommandInFlight}
              onApplyTactics={(adj) =>
                callSessionEndpoint('/tactics', 'PATCH', {
                  expectedVersion: sessionState.sessionVersion,
                  tactics: adj,
                })
              }
              onApplySubstitutions={(subs) =>
                callSessionEndpoint('/substitute', 'POST', {
                  expectedVersion: sessionState.sessionVersion,
                  substitutions: subs,
                })
              }
            />

            {/* Commentary Timeline & Live Stats */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 rounded-xl bg-card border border-border p-5 shadow-md flex flex-col">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-3 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-emerald-400" />
                  Live Commentary Timeline
                </h3>
                <div className="space-y-2.5 max-h-96 overflow-y-auto pr-2">
                  {[...liveSnap.events].reverse().map((ev: MatchEventItem) => (
                    <div
                      key={ev.id}
                      className={`p-3 rounded-lg border text-xs flex items-start gap-3 transition-all ${
                        ev.type === 'GOAL'
                          ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200'
                          : ev.type === 'RED_CARD' || ev.type === 'SECOND_YELLOW'
                          ? 'bg-red-950/30 border-red-500/40 text-red-200'
                          : ev.type === 'YELLOW_CARD'
                          ? 'bg-amber-950/20 border-amber-500/30 text-amber-200'
                          : 'bg-card-hover/40 border-border/40 text-slate-300'
                      }`}
                    >
                      <span className="font-mono font-bold text-slate-400 shrink-0">
                        {ev.minute}
                        {ev.addedMinute ? `+${ev.addedMinute}` : ''}&apos;
                      </span>
                      <div className="flex-1">
                        <span className="font-bold mr-1.5 uppercase tracking-wider text-[10px] text-slate-400">
                          {ev.type.replace(/_/g, ' ')}
                        </span>
                        <p className="mt-0.5 leading-relaxed">{ev.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-card border border-border p-5 shadow-md flex flex-col">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-4">
                  Match Statistics
                </h3>
                <div className="space-y-4 text-xs">
                  <div>
                    <div className="flex justify-between font-mono font-bold text-slate-300 mb-1">
                      <span>{liveSnap.stats.homePossessionPct}%</span>
                      <span className="text-slate-400 text-[10px] uppercase">Possession</span>
                      <span>{liveSnap.stats.awayPossessionPct}%</span>
                    </div>
                    <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden flex">
                      <div className="bg-emerald-500 h-full" style={{ width: `${liveSnap.stats.homePossessionPct}%` }} />
                      <div className="bg-sky-500 h-full" style={{ width: `${liveSnap.stats.awayPossessionPct}%` }} />
                    </div>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-border/60">
                    <span className="font-mono font-bold text-white">{liveSnap.stats.homeShots}</span>
                    <span className="text-slate-400">Total Shots</span>
                    <span className="font-mono font-bold text-white">{liveSnap.stats.awayShots}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-border/60">
                    <span className="font-mono font-bold text-white">{liveSnap.stats.homeShotsOnTarget}</span>
                    <span className="text-slate-400">Shots on Target</span>
                    <span className="font-mono font-bold text-white">{liveSnap.stats.awayShotsOnTarget}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-border/60">
                    <span className="font-mono font-bold text-white">{liveSnap.stats.homeXG.toFixed(2)}</span>
                    <span className="text-slate-400">Expected Goals (xG)</span>
                    <span className="font-mono font-bold text-white">{liveSnap.stats.awayXG.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-border/60">
                    <span className="font-mono font-bold text-white">{liveSnap.stats.homeFouls}</span>
                    <span className="text-slate-400">Fouls</span>
                    <span className="font-mono font-bold text-white">{liveSnap.stats.awayFouls}</span>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <span className="font-mono font-bold text-amber-400">{liveSnap.stats.homeYellowCards}</span>
                    <span className="text-slate-400">Yellow Cards</span>
                    <span className="font-mono font-bold text-amber-400">{liveSnap.stats.awayYellowCards}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 3. FULL-TIME POST-MATCH REPORT */}
        {playbackMode === 'FULL_TIME' && matchData && (
          <div className="flex flex-col gap-6">
            {/* Header Score Card */}
            <div className="rounded-2xl bg-gradient-to-br from-slate-900 to-slate-950 border border-border/80 p-8 shadow-2xl flex flex-col items-center">
              <span className="px-3 py-1 rounded-full bg-slate-800 border border-border text-slate-300 text-xs font-bold uppercase tracking-widest mb-4">
                Full-Time Match Result
              </span>

              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4 w-full max-w-2xl">
                <div className="text-center font-bold text-xs sm:text-xl text-white break-words min-w-0">
                  {matchData.homeClub.name}
                  <span className="block text-[10px] font-mono font-semibold uppercase text-slate-400">Home</span>
                </div>
                <div className="text-center shrink-0 px-1 sm:px-2">
                  <span className="whitespace-nowrap text-3xl sm:text-6xl font-black font-mono tracking-tight text-white tabular-nums">
                    {matchData.homeClub.score} - {matchData.awayClub.score}
                  </span>
                  {matchData.extraTimePlayed && (
                    <span className="block text-xs font-mono text-amber-400 font-bold mt-1">
                      (AET)
                    </span>
                  )}
                  {matchData.penaltyShootoutPlayed && (
                    <span className="block text-xs font-mono text-emerald-400 font-bold mt-0.5">
                      Penalties: {matchData.homeClub.penaltyScore} - {matchData.awayClub.penaltyScore}
                    </span>
                  )}
                </div>
                <div className="text-center font-bold text-xs sm:text-xl text-white break-words min-w-0">
                  {matchData.awayClub.name}
                  <span className="block text-[10px] font-mono font-semibold uppercase text-slate-400">Away</span>
                </div>
              </div>

              {/* Goal Scorers summary */}
              <div className="mt-6 flex flex-wrap justify-center gap-3 text-xs text-slate-300">
                {matchData.events
                  .filter((e) => e.type === 'GOAL')
                  .map((e) => (
                    <span
                      key={e.id}
                      className="px-2.5 py-1 rounded bg-slate-800/80 border border-border/60"
                    >
                      ⚽ {e.primaryPlayerName} {e.minute}&apos;
                      {e.secondaryPlayerName ? ` (ast: ${e.secondaryPlayerName})` : ''}
                    </span>
                  ))}
              </div>
            </div>

            {/* Man of the Match Spotlight */}
            {matchData.manOfTheMatch && (
              <div className="rounded-xl bg-gradient-to-r from-amber-950/20 via-card to-card border border-amber-500/30 p-5 shadow-lg flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center">
                    <Trophy className="w-6 h-6 text-amber-400" />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-widest text-amber-400">
                      Man of the Match
                    </span>
                    <h4 className="text-base font-bold text-white leading-tight">
                      {matchData.manOfTheMatch.playerName}
                    </h4>
                    <p className="text-xs text-slate-300 mt-0.5">
                      {matchData.manOfTheMatch.summary}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col items-end">
                  <span className="text-2xl font-black font-mono text-amber-400">
                    {matchData.manOfTheMatch.rating.toFixed(1)}
                  </span>
                  <span className="text-[10px] text-slate-400 uppercase font-semibold">
                    Match Rating
                  </span>
                </div>
              </div>
            )}

            {/* Navigation Tabs for Post-Match Details */}
            <div className="flex flex-wrap border-b border-border/80 gap-2">
              <button
                onClick={() => setStatsTab('OVERVIEW')}
                className={`px-4 py-2 text-xs font-bold transition-colors border-b-2 ${
                  statsTab === 'OVERVIEW'
                    ? 'border-emerald-500 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                Match Statistics
              </button>
              <button
                onClick={() => setStatsTab('HOME_PLAYERS')}
                className={`px-4 py-2 text-xs font-bold transition-colors border-b-2 ${
                  statsTab === 'HOME_PLAYERS'
                    ? 'border-emerald-500 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {matchData.homeClub.name} Ratings
              </button>
              <button
                onClick={() => setStatsTab('AWAY_PLAYERS')}
                className={`px-4 py-2 text-xs font-bold transition-colors border-b-2 ${
                  statsTab === 'AWAY_PLAYERS'
                    ? 'border-emerald-500 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {matchData.awayClub.name} Ratings
              </button>
              <button
                onClick={() => setStatsTab('TABLE')}
                className={`px-4 py-2 text-xs font-bold transition-colors border-b-2 ${
                  statsTab === 'TABLE'
                    ? 'border-emerald-500 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                League Table Impact
              </button>
            </div>

            {/* Tab 1: Overview Team Statistics */}
            {statsTab === 'OVERVIEW' && (
              <div className="rounded-xl bg-card border border-border p-6 shadow-md">
                <div className="space-y-4 max-w-2xl mx-auto text-xs">
                  <div>
                    <div className="flex justify-between font-mono font-bold text-slate-300 mb-1">
                      <span>{matchData.stats.homePossessionPct}%</span>
                      <span className="text-slate-400 text-[10px] uppercase font-bold">Possession</span>
                      <span>{matchData.stats.awayPossessionPct}%</span>
                    </div>
                    <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden flex">
                      <div
                        className="bg-emerald-500 h-full"
                        style={{ width: `${matchData.stats.homePossessionPct}%` }}
                      />
                      <div
                        className="bg-sky-500 h-full"
                        style={{ width: `${matchData.stats.awayPossessionPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex justify-between py-2 border-b border-border/60">
                    <span className="font-mono font-bold text-white">{matchData.stats.homeShots}</span>
                    <span className="text-slate-400 font-semibold">Total Shots</span>
                    <span className="font-mono font-bold text-white">{matchData.stats.awayShots}</span>
                  </div>

                  <div className="flex justify-between py-2 border-b border-border/60">
                    <span className="font-mono font-bold text-white">{matchData.stats.homeShotsOnTarget}</span>
                    <span className="text-slate-400 font-semibold">Shots on Target</span>
                    <span className="font-mono font-bold text-white">{matchData.stats.awayShotsOnTarget}</span>
                  </div>

                  <div className="flex justify-between py-2 border-b border-border/60">
                    <span className="font-mono font-bold text-white">{matchData.stats.homeXG.toFixed(2)}</span>
                    <span className="text-slate-400 font-semibold">Expected Goals (xG)</span>
                    <span className="font-mono font-bold text-white">{matchData.stats.awayXG.toFixed(2)}</span>
                  </div>

                  <div className="flex justify-between py-2 border-b border-border/60">
                    <span className="font-mono font-bold text-white">{matchData.stats.homePassesCompleted}</span>
                    <span className="text-slate-400 font-semibold">Passes Completed</span>
                    <span className="font-mono font-bold text-white">{matchData.stats.awayPassesCompleted}</span>
                  </div>

                  <div className="flex justify-between py-2 border-b border-border/60">
                    <span className="font-mono font-bold text-white">{matchData.stats.homeFouls}</span>
                    <span className="text-slate-400 font-semibold">Fouls Committed</span>
                    <span className="font-mono font-bold text-white">{matchData.stats.awayFouls}</span>
                  </div>

                  <div className="flex justify-between py-2 border-b border-border/60">
                    <span className="font-mono font-bold text-amber-400">{matchData.stats.homeYellowCards}</span>
                    <span className="text-slate-400 font-semibold">Yellow Cards</span>
                    <span className="font-mono font-bold text-amber-400">{matchData.stats.awayYellowCards}</span>
                  </div>

                  <div className="flex justify-between py-2">
                    <span className="font-mono font-bold text-red-400">{matchData.stats.homeRedCards}</span>
                    <span className="text-slate-400 font-semibold">Red Cards</span>
                    <span className="font-mono font-bold text-red-400">{matchData.stats.awayRedCards}</span>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 2 & 3: Player Ratings Tables */}
            {(statsTab === 'HOME_PLAYERS' || statsTab === 'AWAY_PLAYERS') && (
              <div className="rounded-xl bg-card border border-border p-5 shadow-md overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border/80 text-slate-400">
                      <th className="py-2.5 px-3">Player</th>
                      <th className="py-2.5 px-3">Pos</th>
                      <th className="py-2.5 px-3">Mins</th>
                      <th className="py-2.5 px-3">Goals</th>
                      <th className="py-2.5 px-3">Assists</th>
                      <th className="py-2.5 px-3">Shots (OT)</th>
                      <th className="py-2.5 px-3">Passes</th>
                      <th className="py-2.5 px-3">Tackles</th>
                      <th className="py-2.5 px-3">Saves</th>
                      <th className="py-2.5 px-3 text-right">Rating</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {matchData.playerPerformances
                      .filter((p) =>
                        statsTab === 'HOME_PLAYERS'
                          ? p.clubId === matchData.homeClub.id
                          : p.clubId === matchData.awayClub.id
                      )
                      .map((p) => (
                        <tr key={p.playerId} className="hover:bg-card-hover/40 transition-colors">
                          <td className="py-2.5 px-3 font-semibold text-white flex items-center gap-1.5">
                            {p.playerName}
                            {!p.isStarter && (
                              <span className="text-[10px] text-slate-500 font-normal">(sub)</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-400">{p.position}</td>
                          <td className="py-2.5 px-3 font-mono text-slate-300">{p.minutesPlayed}&apos;</td>
                          <td className="py-2.5 px-3 font-mono font-bold text-emerald-400">{p.goals || '-'}</td>
                          <td className="py-2.5 px-3 font-mono font-bold text-sky-400">{p.assists || '-'}</td>
                          <td className="py-2.5 px-3 font-mono text-slate-300">
                            {p.shots > 0 ? `${p.shots} (${p.shotsOnTarget})` : '-'}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-300">
                            {p.passesCompleted}/{p.passesAttempted}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-300">{p.tackles || '-'}</td>
                          <td className="py-2.5 px-3 font-mono text-slate-300">{p.saves || '-'}</td>
                          <td className="py-2.5 px-3 text-right">
                            <span
                              className={`px-2 py-0.5 rounded font-mono font-bold text-xs ${
                                p.rating >= 8.0
                                  ? 'bg-emerald-500/20 text-emerald-400'
                                  : p.rating >= 7.0
                                  ? 'bg-sky-500/20 text-sky-400'
                                  : p.rating >= 6.0
                                  ? 'bg-slate-700/40 text-slate-200'
                                  : 'bg-red-500/20 text-red-400'
                              }`}
                            >
                              {p.rating.toFixed(1)}
                            </span>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Tab 4: League Table Impact */}
            {statsTab === 'TABLE' && matchData.leagueTableImpact && (
              <div className="rounded-xl bg-card border border-border p-5 shadow-md overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border/80 text-slate-400">
                      <th className="py-2 px-3">#</th>
                      <th className="py-2 px-3">Club</th>
                      <th className="py-2 px-3 text-center">P</th>
                      <th className="py-2 px-3 text-center">W</th>
                      <th className="py-2 px-3 text-center">D</th>
                      <th className="py-2 px-3 text-center">L</th>
                      <th className="py-2 px-3 text-center">GD</th>
                      <th className="py-2 px-3 text-right">Pts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {matchData.leagueTableImpact.standings.map((s, idx) => (
                      <tr
                        key={s.clubId}
                        className={`hover:bg-card-hover/40 transition-colors ${
                          s.clubId === matchData.homeClub.id || s.clubId === matchData.awayClub.id
                            ? 'bg-emerald-500/5 font-bold'
                            : ''
                        }`}
                      >
                        <td className="py-2 px-3 font-mono text-slate-400">{idx + 1}</td>
                        <td className="py-2 px-3 text-white">{s.clubName}</td>
                        <td className="py-2 px-3 text-center font-mono">{s.played}</td>
                        <td className="py-2 px-3 text-center font-mono">{s.won}</td>
                        <td className="py-2 px-3 text-center font-mono">{s.drawn}</td>
                        <td className="py-2 px-3 text-center font-mono">{s.lost}</td>
                        <td className="py-2 px-3 text-center font-mono">
                          {s.goalDifference > 0 ? `+${s.goalDifference}` : s.goalDifference}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-emerald-400">
                          {s.points}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* S9.3 Squad & Financial Consequences Summary */}
            {postMatchStatus === 'COMPLETED' && postMatchSummary && (
              <div className="rounded-xl bg-card border border-border p-4 shadow-md space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                      Post-Match Consequences
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Authoritative financial, morale, fitness, progression &amp; disciplinary impact
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowConsequenceDetails((prev) => !prev)}
                    className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-border transition-colors"
                  >
                    {showConsequenceDetails ? 'Hide Details' : 'View Details'}
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="rounded-lg bg-slate-900/70 border border-border/60 p-3">
                    <p className="text-[10px] uppercase tracking-wider text-slate-400">Attendance</p>
                    <p className="text-sm font-bold text-white font-mono mt-0.5">
                      {postMatchSummary.gateReceipts?.processed
                        ? `${Number(postMatchSummary.gateReceipts.attendance || 0).toLocaleString()} (${postMatchSummary.gateReceipts.occupancyPct ?? 0}%)`
                        : 'Away / N/A'}
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-900/70 border border-border/60 p-3">
                    <p className="text-[10px] uppercase tracking-wider text-slate-400">Gate Receipts</p>
                    <p className="text-sm font-bold text-emerald-400 font-mono mt-0.5">
                      {postMatchSummary.gateReceipts?.processed
                        ? `+€${Number(postMatchSummary.gateReceipts.netMatchdayTicketRevenueEur || 0).toLocaleString()}`
                        : '€0'}
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-900/70 border border-border/60 p-3">
                    <p className="text-[10px] uppercase tracking-wider text-slate-400">Morale Updates</p>
                    <p className="text-sm font-bold text-cyan-400 font-mono mt-0.5">
                      {postMatchSummary.morale?.updatedCount ?? 0} Players
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-900/70 border border-border/60 p-3">
                    <p className="text-[10px] uppercase tracking-wider text-slate-400">Fitness &amp; XP</p>
                    <p className="text-sm font-bold text-amber-300 font-mono mt-0.5">
                      {postMatchSummary.conditionAndFatigue?.updatedCount ?? 0} Fit / {postMatchSummary.progression?.updatedCount ?? 0} XP
                    </p>
                  </div>
                </div>

                {showConsequenceDetails && (
                  <div className="pt-2 border-t border-border/60 space-y-3">
                    {postMatchSummary.gateReceipts?.processed && (
                      <div className="text-[11px] text-slate-300 flex flex-wrap gap-4 bg-slate-900/50 rounded-lg p-2.5 border border-border/50">
                        <span>
                          Paying Spectators: <strong className="text-white">{Number(postMatchSummary.gateReceipts.individualPayingSpectators || 0).toLocaleString()}</strong>
                        </span>
                        <span>
                          Season Ticket Holders: <strong className="text-white">{Number(postMatchSummary.gateReceipts.seasonTicketHoldersAttending || 0).toLocaleString()}</strong>
                        </span>
                        <span>
                          Ticket Price: <strong className="text-white">€{postMatchSummary.gateReceipts.ticketPriceEur ?? 0}</strong>
                        </span>
                        <span>
                          Gross Revenue: <strong className="text-white">€{Number(postMatchSummary.gateReceipts.grossTicketRevenueEur || 0).toLocaleString()}</strong>
                        </span>
                      </div>
                    )}

                    {Array.isArray(postMatchSummary.morale?.players) && postMatchSummary.morale.players.length > 0 && (
                      <div className="overflow-x-auto max-h-56 overflow-y-auto rounded-lg border border-border/60">
                        <table className="w-full text-[11px] text-left">
                          <thead className="bg-slate-900/90 text-slate-400 sticky top-0">
                            <tr>
                              <th className="py-1.5 px-2.5">Player</th>
                              <th className="py-1.5 px-2.5 text-center">Mins</th>
                              <th className="py-1.5 px-2.5 text-center">Morale</th>
                              <th className="py-1.5 px-2.5 text-right">Delta</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/40">
                            {postMatchSummary.morale.players.slice(0, 22).map((mp: any) => (
                              <tr key={mp.playerId} className="hover:bg-slate-800/30">
                                <td className="py-1.5 px-2.5 text-slate-200">{mp.playerName || mp.playerId}</td>
                                <td className="py-1.5 px-2.5 text-center font-mono text-slate-400">{mp.minutesPlayed}&apos;</td>
                                <td className="py-1.5 px-2.5 text-center font-mono text-white">{mp.moraleEnd}</td>
                                <td
                                  className={`py-1.5 px-2.5 text-right font-mono font-bold ${
                                    mp.delta > 0 ? 'text-emerald-400' : mp.delta < 0 ? 'text-red-400' : 'text-slate-400'
                                  }`}
                                >
                                  {mp.delta > 0 ? `+${mp.delta}` : mp.delta}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Authoritative Post-Match Lifecycle Processing Status */}
            <div className="rounded-xl bg-card border border-border/80 p-4 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {postMatchStatus === 'PROCESSING' && (
                  <RefreshCw className="w-5 h-5 text-sky-400 animate-spin shrink-0" />
                )}
                {postMatchStatus === 'COMPLETED' && (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                )}
                {postMatchStatus === 'FAILED' && (
                  <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />
                )}
                {postMatchStatus === 'IDLE' && (
                  <Clock className="w-5 h-5 text-slate-400 shrink-0" />
                )}
                <div>
                  <p className="text-xs font-bold text-white">
                    {postMatchStatus === 'PROCESSING' && 'Applying Post-Match Lifecycle Updates...'}
                    {postMatchStatus === 'COMPLETED' && 'Post-Match Lifecycle Committed Atomically'}
                    {postMatchStatus === 'FAILED' && 'Post-Match Processing Failed'}
                    {postMatchStatus === 'IDLE' && 'Post-Match Processing Pending'}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {postMatchStatus === 'PROCESSING' &&
                      'Updating player morale, condition, fatigue, sharpness, XP, injuries, discipline & gate receipts.'}
                    {postMatchStatus === 'COMPLETED' &&
                      (postMatchSummary
                        ? `Updated ${postMatchSummary.conditionAndFatigue?.updatedCount ?? 0} fitness • ${postMatchSummary.morale?.updatedCount ?? 0} morale • ${postMatchSummary.progression?.updatedCount ?? 0} XP • €${Number(postMatchSummary.gateReceipts?.netMatchdayTicketRevenueEur ?? 0).toLocaleString()} gate receipts • ${postMatchSummary.injuries?.count ?? 0} injuries • ${postMatchSummary.discipline?.recordedCount ?? 0} cards`
                        : 'All player morale, condition, progression, financial, injury, and disciplinary updates persisted.')}
                    {postMatchStatus === 'FAILED' && (postMatchError || 'Unable to commit post-match updates.')}
                    {postMatchStatus === 'IDLE' && 'Waiting to commit authoritative post-match state.'}
                  </p>
                </div>
              </div>

              {postMatchStatus === 'FAILED' && (
                <button
                  onClick={() => void executePostMatchProcessing()}
                  className="px-4 py-2 rounded-lg text-xs font-bold bg-red-600 hover:bg-red-500 text-white transition-colors shrink-0"
                >
                  Retry Post-Match Processing
                </button>
              )}
            </div>

            {/* Bottom Actions */}
            <div className="flex justify-end gap-3 pt-4">
              {postMatchStatus === 'COMPLETED' ? (
                <Link
                  href={`/career/${saveId}/dashboard`}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-950/40 transition-all"
                >
                  Proceed to Dashboard
                  <ArrowRight className="w-4 h-4" />
                </Link>
              ) : (
                <button
                  disabled
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-slate-800 text-slate-400 border border-border cursor-not-allowed"
                >
                  {postMatchStatus === 'PROCESSING' ? 'Finalizing Career State...' : 'Complete Post-Match Processing to Proceed'}
                </button>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
