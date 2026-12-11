import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Compass, Play, Square, Volume2 } from 'lucide-react';
import {
  startGenieWorld,
  type GenieActionKey,
  type GenieWorldController,
} from '../lib/genieWorld';
import { buildAuthHeaders, useStore } from '../store/useStore';

const KEY_MAP: Record<string, GenieActionKey> = {
  w: 'key_w',
  W: 'key_w',
  a: 'key_a',
  A: 'key_a',
  s: 'key_s',
  S: 'key_s',
  d: 'key_d',
  D: 'key_d',
  ArrowUp: 'arrow_up',
  ArrowDown: 'arrow_down',
  ArrowLeft: 'arrow_left',
  ArrowRight: 'arrow_right',
};

const WORLD_PROMPT =
  'Photorealistic sunlit Rajasthani spice courtyard in Jaipur at golden morning hour. Rows of handcrafted cream ceramic pickle barnis covered in white cotton muslin cloth drying on sandstone terraces, brass weighing scales, fresh green mangoes, vibrant Kashmiri chillies drying on woven charpais, warm terracotta archways, calm traditional household atmosphere.';

export const KitchenWorldPage: React.FC = () => {
  const sessionToken = useStore((s) => s.sessionToken);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controllerRef = useRef<GenieWorldController | null>(null);
  const [status, setStatus] = useState<'idle' | 'connecting' | 'live' | 'ended'>('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);

  const stopSession = useCallback(async () => {
    const ctrl = controllerRef.current;
    controllerRef.current = null;
    if (ctrl) {
      await ctrl.stop();
    }
    setStatus('ended');
  }, []);

  useEffect(() => {
    return () => {
      if (controllerRef.current) {
        void controllerRef.current.stop();
        controllerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (status !== 'live') return;
    const timer = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);

    const onKeyDown = (e: KeyboardEvent) => {
      const mapped = KEY_MAP[e.key];
      if (!mapped || !controllerRef.current) return;
      e.preventDefault();
      void controllerRef.current.sendKey('key_down', mapped);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const mapped = KEY_MAP[e.key];
      if (!mapped || !controllerRef.current) return;
      e.preventDefault();
      void controllerRef.current.sendKey('key_up', mapped);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [status]);

  const handleStart = async () => {
    setErrorMsg('');
    setElapsedSec(0);
    setStatus('connecting');
    try {
      const res = await fetch('/api/genie/session', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken),
      });
      const data = await res.json();
      if (!res.ok || !data.interactionId || !data.authToken) {
        setErrorMsg(
          res.status === 401
            ? 'Please sign in to launch the interactive Jaipur courtyard walkthrough.'
            : data.error ||
                'Unable to mint a live Genie 4 session token. A paid GEMINI_API_KEY is required on the server.'
        );
        setStatus('idle');
        return;
      }
      if (!videoRef.current) return;
      const ctrl = await startGenieWorld(
        videoRef.current,
        data.interactionId,
        data.authToken,
        WORLD_PROMPT,
        (msg) => {
          setErrorMsg(msg);
          setStatus('ended');
        },
        () => {
          setStatus('ended');
        }
      );
      controllerRef.current = ctrl;
      setStatus('live');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Failed to connect interactive courtyard stream.'
      );
      setStatus('idle');
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs text-[#6C42B8] uppercase">
            Interactive Courtyard Walkthrough · Genie 4
          </p>
          <h1 className="mt-1 font-serif text-3xl font-bold text-[#0B0A0F] sm:text-4xl">
            Walk Through Our Sun-Cured Jaipur Courtyard
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#4A435C]">
            Experience how ceramic barnis dry under Rajasthan morning sunlight. Use{' '}
            <kbd className="rounded border border-[#D8C7FA] bg-white px-1.5 py-0.5 font-mono text-xs">
              W A S D
            </kbd>{' '}
            or Arrow keys to walk around the terrace.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {status === 'live' ? (
            <>
              <span className="font-mono text-xs text-[#6C42B8] tabular-nums">
                {elapsedSec}s / 120s max
              </span>
              <button
                type="button"
                onClick={stopSession}
                className="inline-flex h-10 items-center gap-2 rounded-md bg-[#6C42B8] px-4 text-xs font-semibold text-[#FAF9F6]"
              >
                <Square className="h-3.5 w-3.5" />
                <span>End Walk</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleStart}
              disabled={status === 'connecting'}
              className="inline-flex h-11 items-center gap-2 rounded-md bg-[#0B0A0F] px-5 text-sm font-semibold text-[#FAF9F6] hover:bg-[#272335] disabled:opacity-60"
            >
              <Play className="h-4 w-4" />
              <span>{status === 'connecting' ? 'Starting Live World...' : 'Start Courtyard Walk'}</span>
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-[#B896FA] bg-[#B896FA]/10 p-4 text-sm text-[#0B0A0F]">
          <p className="font-semibold">Live Interactive Session Notice</p>
          <p className="mt-1 text-xs text-[#4A435C]">{errorMsg}</p>
        </div>
      )}

      <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-[#D8C7FA] bg-[#0B0A0F]">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`h-full w-full object-cover ${status === 'live' ? 'block' : 'hidden'}`}
        />

        {status !== 'live' && (
          <div className="relative h-full w-full">
            <img
              src="/src/assets/images/story_sun_curing_1796205210420.jpg"
              alt="Rana Aachar sun-curing courtyard preview"
              className="h-full w-full object-cover opacity-55"
            />
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/35 p-6 text-center text-[#FAF9F6]">
              <Compass className="h-10 w-10 text-[#B896FA]" />
              <h2 className="mt-3 font-serif text-2xl font-bold">
                Jaipur Heritage Spice Courtyard
              </h2>
              <p className="mt-2 max-w-md text-xs text-[#EAE5DC]">
                Click “Start Courtyard Walk” above to connect the live real-time interactive stream
                (requires a paid Gemini API key configured in project Secrets).
              </p>
            </div>
          </div>
        )}
      </div>

      {status === 'live' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#D8C7FA] bg-white p-4">
          <div className="flex items-center gap-2 text-xs text-[#4A435C]">
            <Volume2 className="h-4 w-4 text-[#6C42B8]" />
            <span>Scene Steering Prompts:</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              'Walk closer to the sunlit mango ceramic barnis',
              'Pan towards the drying red Mathania chillies on charpais',
              'Shift to golden afternoon sunset warmth in Jaipur',
            ].map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => controllerRef.current?.steerWorld(prompt)}
                className="rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#0B0A0F] hover:border-[#6C42B8]"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
