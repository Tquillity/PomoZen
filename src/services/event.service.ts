/**
 * @fileoverview Event service for application-wide event communication.
 * 
 * Provides a type-safe pub/sub system for timer events and other application events.
 * 
 * @module event.service
 */

import type { FocusMode, TimerMode } from '../types';

/** A focus session given up before it finished (reset, skip, mode switch). */
export interface AbandonedSessionEvent {
  mode: FocusMode;
  /** Seconds actually focused before giving up. */
  focusedSeconds: number;
  endedAt: number;
  /** Whether commitment mode was on (the user confirmed giving up). */
  commitment: boolean;
}

/** A Flow (count-up) session the user stopped. */
export interface FlowCompleteEvent {
  focusedSeconds: number;
  /** Proposed break length in minutes (1/5 of the time, 2..30). */
  breakMinutes: number;
  /** Whether it counted as a completed pomodoro (>= one pomodoro duration). */
  countedAsPomodoro: boolean;
  endedAt: number;
}

/** A pomodoro that kept counting past 00:00 and was then finished. */
export interface OverflowFinishedEvent {
  /** Extra seconds counted after 00:00. */
  overflowSeconds: number;
  /** Planned duration plus overflow. */
  focusedSeconds: number;
  endedAt: number;
}

/** A session ended without completing (reset, mode switch or skip). */
export interface SessionStopEvent {
  mode: TimerMode;
  at: number;
  outcome: 'abandoned' | 'skipped';
}

/** A session ran to its end. `continues` is true when the next session auto-started. */
export interface SessionCompleteEvent {
  mode: TimerMode;
  endedAt: number;
  /** Mode of the session that follows. */
  nextMode: TimerMode;
  continues: boolean;
  /**
   * Seconds focused, when it differs from the mode's duration (Flow,
   * overflow). Used when the session log has no in-progress entry.
   */
  durationSec?: number;
}

/**
 * Event type definitions for the application.
 * 
 * @interface PomoEvents
 * @property {TimerMode} 'timer:complete' - Emitted when timer completes
 * @property {number} 'timer:tick' - Emitted on each timer tick (time remaining)
 */
export interface PomoEvents {
  'timer:complete': TimerMode;
  'timer:tick': number;
  // Focus features (overflow, Flow, commitment). `timer:complete` still fires
  // once when a countdown reaches 00:00, also when overflow then starts.
  'timer:abandoned': AbandonedSessionEvent;
  'timer:flowComplete': FlowCompleteEvent;
  'timer:overflowFinished': OverflowFinishedEvent;
  /** The timer started or resumed a session (session log). */
  'session:started': { mode: TimerMode; at: number };
  /** The running session was paused (session log). */
  'session:paused': { at: number };
  /** Emitted once per completed session, after the store is updated (session log). */
  'session:completed': SessionCompleteEvent;
  /** A session was stopped before its end (session log). */
  'session:stopped': SessionStopEvent;
}

/**
 * Helper type for event listener callbacks.
 * 
 * @template K - Event key type
 */
type Listener<K extends keyof PomoEvents> = (data: PomoEvents[K]) => void;

/**
 * Event service implementing pub/sub pattern with type safety.
 * 
 * @class EventService
 */
class EventService {
  private listeners: { [K in keyof PomoEvents]?: Listener<K>[] } = {};

  /**
   * Subscribe to an event.
   * 
   * @template K - Event key type
   * @param {K} event - Event name to listen to
   * @param {Listener<K>} fn - Callback function
   * @returns {() => void} Unsubscribe function
   */
  on<K extends keyof PomoEvents>(event: K, fn: Listener<K>) {
    if (!this.listeners[event]) {
      this.listeners[event] = [];
    }
    this.listeners[event]!.push(fn);
    return () => this.off(event, fn);
  }

  /**
   * Unsubscribe from an event.
   * 
   * @template K - Event key type
   * @param {K} event - Event name
   * @param {Listener<K>} fn - Callback function to remove
   */
  off<K extends keyof PomoEvents>(event: K, fn: Listener<K>) {
    const listeners = this.listeners[event];
    if (!listeners) return;
    const filtered = listeners.filter(l => l !== fn);
    if (filtered.length === 0) {
      delete this.listeners[event];
    } else {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (this.listeners as any)[event] = filtered;
    }
  }

  /**
   * Emit an event to all subscribers.
   * 
   * @template K - Event key type
   * @param {K} event - Event name
   * @param {PomoEvents[K]} data - Event data
   */
  emit<K extends keyof PomoEvents>(event: K, data: PomoEvents[K]) {
    if (!this.listeners[event]) return;
    this.listeners[event]!.forEach(fn => fn(data));
  }
}

export const events = new EventService();