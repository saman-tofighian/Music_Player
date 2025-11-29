'use client';

import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import {
  Heart,
  MoreHorizontal,
  Pause,
  Play,
  Share2,
  SkipBack,
  SkipForward,
  Volume2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const playlist = [
  {
    id: 1,
    title: 'Khiaboonaye Shahr',
    artist: 'Novan',
    src: '/music/Novan - Khiaboonaye Shahr.mp3',
    cover: '/Novan-Khiaboonaye-Shahr.jpg',
  },
  {
    id: 2,
    title: 'Khabe Amigh',
    artist: 'Hosein Tiem',
    src: '/music/Hosein Tiem - Khabe Amigh (320).mp3',
    cover: '/Hosein-Tiem-Dorogh-Nagam.jpg',
  },
  {
    id: 3,
    title: 'Heyfe-Man-Bood',
    artist: 'Novan',
    src: '/music/Novan - Heyfe Man Bood.mp3',
    cover: '/Novan-Heyfe-Man-Bood.jpg',
  },
  {
    id: 4,
    title: 'Telepathy',
    artist: 'Novan',
    src: '/music/Novan - Telepathy.mp3',
    cover: '/Novan-Telepathy.jpg',
  },
];

export default function MusicPlayer() {
  const [currentTrack, setCurrentTrack] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0); // 0..100
  const [volume, setVolume] = useState(70); // 0..100
  const [isLiked, setIsLiked] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const playPromiseRef = useRef<Promise<void> | null>(null);

  const [duration, setDuration] = useState(0); // seconds
  const [currentTime, setCurrentTime] = useState(0); // seconds

  // ---------- sync audio src when track changes ----------
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    // set source and load
    audio.src = playlist[currentTrack].src;
    // reset progress/time/duration
    setProgress(0);
    setCurrentTime(0);
    setDuration(0);

    // load new source
    try {
      audio.load();
    } catch (err) {
      // some environments may throw; just log
      console.warn('audio.load() error:', err);
    }

    // if player was playing, try to autoplay when canplay
    if (isPlaying) {
      const onCanPlay = async () => {
        try {
          playPromiseRef.current = audio.play();
          await playPromiseRef.current;
        } catch (err) {
          console.warn('autoplay interrupted:', err);
          setIsPlaying(false);
        } finally {
          playPromiseRef.current = null;
        }
      };
      audio.addEventListener('canplay', onCanPlay, { once: true });
      return () => audio.removeEventListener('canplay', onCanPlay);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTrack]);

  // ---------- metadata, timeupdate, ended ----------
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onLoadedMeta = () => {
      const d = audio.duration;
      if (!isNaN(d) && isFinite(d)) setDuration(d);
    };

    const onTimeUpdate = () => {
      const ct = audio.currentTime;
      if (!isNaN(ct) && isFinite(ct)) {
        setCurrentTime(ct);
        if (
          !isNaN(audio.duration) &&
          isFinite(audio.duration) &&
          audio.duration > 0
        ) {
          const pct = (ct / audio.duration) * 100;
          if (isFinite(pct)) setProgress(pct);
        } else {
          setProgress(0);
        }
      }
    };

    const onEnded = () => {
      // go to next track automatically
      handleNext();
    };

    audio.addEventListener('loadedmetadata', onLoadedMeta);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.removeEventListener('loadedmetadata', onLoadedMeta);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('ended', onEnded);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- play / pause (handle promises safely) ----------
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const doPlayback = async () => {
      if (isPlaying) {
        try {
          // wait previous
          if (playPromiseRef.current) {
            await playPromiseRef.current.catch(() => {});
          }
          playPromiseRef.current = audio.play();
          await playPromiseRef.current;
        } catch (err) {
          console.warn('Play interrupted:', err);
          setIsPlaying(false);
        } finally {
          playPromiseRef.current = null;
        }
      } else {
        try {
          // wait any pending play then pause
          if (playPromiseRef.current) {
            await playPromiseRef.current.catch(() => {});
            playPromiseRef.current = null;
          }
          audio.pause();
        } catch (err) {
          console.warn('Pause interrupted:', err);
        }
      }
    };

    void doPlayback();
  }, [isPlaying]);

  // ---------- volume ----------
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = Math.max(0, Math.min(1, volume / 100));
  }, [volume]);

  // ---------- change track handlers ----------
  const handlePrevious = () => {
    setCurrentTrack((prev) => (prev === 0 ? playlist.length - 1 : prev - 1));
    setIsPlaying(false); // we'll keep stopped — user can press play
  };

  const handleNext = () => {
    setCurrentTrack((prev) => (prev === playlist.length - 1 ? 0 : prev + 1));
    setIsPlaying(false);
  };

  // ---------- progress slider safe handler ----------
  const handleProgressChange = (value: number[]) => {
    const audio = audioRef.current;
    if (!audio) return;
    const pct = Number(value[0]);
    if (!isFinite(pct)) return;

    // duration must be valid
    if (
      !audio.duration ||
      isNaN(audio.duration) ||
      !isFinite(audio.duration) ||
      audio.duration <= 0
    ) {
      // don't try to set currentTime when duration unknown
      return;
    }

    const newTime = (pct / 100) * audio.duration;
    if (!isFinite(newTime)) return;

    try {
      audio.currentTime = newTime;
      setProgress(pct);
      setCurrentTime(newTime);
    } catch (err) {
      console.warn('Failed to set currentTime:', err);
    }
  };

  // ---------- waveform canvas (reset transform to avoid doubling) ----------
  useEffect(() => {
    const canvas = canvasRef.current;
    const audio = audioRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;

    const resize = () => {
      // reset transform first to avoid cumulative scaling
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      canvas.width = canvas.offsetWidth * devicePixelRatio;
      canvas.height = canvas.offsetHeight * devicePixelRatio;
      ctx.scale(devicePixelRatio, devicePixelRatio);
    };

    resize();
    // optional: handle window resize to keep canvas crisp
    const onResize = () => resize();
    window.addEventListener('resize', onResize);

    const bars = 60;

    const draw = () => {
      const w = canvas.offsetWidth;
      const h = canvas.offsetHeight;
      ctx.clearRect(0, 0, w, h);

      for (let i = 0; i < bars; i++) {
        const barW = w / bars;
        // if playing, make randomish animate; otherwise gentle sine
        const base =
          isPlaying && audio
            ? Math.max(4, Math.random() * (h * 0.6))
            : 10 + Math.sin((i + (audio ? audio.currentTime : 0)) * 0.3) * 8;

        const x = i * barW;
        const y = h / 2 - base / 2;

        const gradient = ctx.createLinearGradient(0, y, 0, y + base);
        gradient.addColorStop(0, '#06b6d4');
        gradient.addColorStop(0.5, '#8b5cf6');
        gradient.addColorStop(1, '#ec4899');

        ctx.fillStyle = gradient;
        ctx.fillRect(x, y, barW - 2, base);
      }

      raf = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
    };
    // depend on isPlaying & currentTrack so waveform updates when user plays or track changes
  }, [isPlaying, currentTrack]);

  const formatTime = (seconds: number) => {
    if (!seconds || isNaN(seconds) || !isFinite(seconds) || seconds <= 0)
      return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const track = playlist[currentTrack];

  return (
    <div className='flex justify-center items-center bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 p-4 min-h-screen'>
      {/* audio element */}
      <audio ref={audioRef} preload='metadata' />

      {/* Ambient glow effects */}
      <div className='absolute inset-0 overflow-hidden pointer-events-none'>
        <div className='top-1/4 left-1/4 absolute bg-cyan-500/20 blur-3xl rounded-full w-96 h-96 animate-pulse' />
        <div className='right-1/4 bottom-1/4 absolute bg-purple-500/20 blur-3xl rounded-full w-96 h-96 animate-pulse delay-1000' />
        <div className='top-1/2 right-1/3 absolute bg-pink-500/20 blur-3xl rounded-full w-80 h-80 animate-pulse delay-500' />
      </div>

      {/* Main player container */}
      <div className='relative w-full max-w-md'>
        <div className='relative bg-white/5 shadow-2xl backdrop-blur-2xl p-8 border border-white/10 rounded-3xl'>
          {/* Top bar */}
          <div className='flex justify-between items-center mb-8'>
            <Button
              variant='ghost'
              size='icon'
              className='bg-white/5 hover:bg-white/10 border border-white/10 rounded-full text-white'
            >
              <MoreHorizontal className='w-5 h-5' />
            </Button>
            <span className='font-medium text-white/60 text-xs uppercase tracking-wider'>
              Now Playing
            </span>
            <Button
              variant='ghost'
              size='icon'
              className='bg-white/5 hover:bg-white/10 border border-white/10 rounded-full text-white'
            >
              <Share2 className='w-5 h-5' />
            </Button>
          </div>

          {/* Vinyl + Album */}
          <div className='relative mx-auto mb-8 w-64 h-64'>
            <div
              className={`absolute inset-0 rounded-full bg-gradient-to-br from-slate-800 via-slate-900 to-black shadow-2xl border-4 border-white/10 ${
                isPlaying ? 'animate-spin-slow' : ''
              }`}
              style={{ animationDuration: '8s' }}
            >
              <div className='absolute inset-4 border border-white/5 rounded-full' />
              <div className='absolute inset-8 border border-white/5 rounded-full' />
              <div className='absolute inset-12 border border-white/5 rounded-full' />
              <div className='absolute inset-16 border border-white/5 rounded-full' />

              <div className='top-1/2 left-1/2 absolute flex justify-center items-center bg-gradient-to-br from-slate-700 to-slate-900 shadow-xl border border-white/20 rounded-full w-20 h-20 -translate-x-1/2 -translate-y-1/2'>
                <div className='bg-slate-950 rounded-full w-3 h-3' />
              </div>
            </div>

            <div className='absolute inset-0 bg-gradient-to-r from-cyan-500 via-purple-500 to-pink-500 opacity-50 blur-xl rounded-full animate-pulse' />

            <div className='absolute inset-8 shadow-2xl border-4 border-white/20 rounded-full overflow-hidden'>
              <img
                src={track.cover || '/placeholder.svg'}
                alt='Album Art'
                className='w-full h-full object-cover'
              />
            </div>
          </div>

          {/* Song info */}
          <div className='mb-6 text-center'>
            <h1 className='mb-2 font-bold text-white text-2xl text-balance'>
              {track.title}
            </h1>
            <p className='font-medium text-white/60'>{track.artist}</p>
          </div>

          {/* Waveform visualizer */}
          <div className='relative bg-white/5 backdrop-blur-sm mb-6 border border-white/10 rounded-xl h-20 overflow-hidden'>
            <canvas ref={canvasRef} className='w-full h-full' />
          </div>

          {/* Progress bar */}
          <div className='mb-2'>
            <Slider
              value={[progress]}
              onValueChange={handleProgressChange}
              max={100}
              step={0.1}
              className='cursor-pointer'
            />
          </div>

          {/* Time stamps */}
          <div className='flex justify-between mb-8 text-white/50 text-xs'>
            <span>{formatTime(currentTime)}</span>
            <span>{formatTime(duration)}</span>
          </div>

          {/* Controls */}
          <div className='flex justify-center items-center gap-4 mb-8'>
            <Button
              variant='ghost'
              size='icon'
              onClick={handlePrevious}
              className='bg-white/5 hover:bg-white/10 border border-white/10 rounded-full w-12 h-12 text-white hover:scale-110 transition-all'
            >
              <SkipBack className='w-5 h-5' fill='currentColor' />
            </Button>

            <button
              onClick={() => setIsPlaying((s) => !s)}
              className='group relative'
            >
              <div className='absolute inset-0 bg-gradient-to-r from-cyan-500 via-purple-500 to-pink-500 opacity-75 group-hover:opacity-100 blur-xl rounded-full transition-opacity animate-pulse' />
              <div className='relative flex justify-center items-center bg-gradient-to-br from-cyan-400 via-purple-500 to-pink-500 shadow-2xl rounded-full w-16 h-16 group-active:scale-95 group-hover:scale-110 transition-all transform'>
                {isPlaying ? (
                  <Pause className='w-7 h-7 text-white' fill='white' />
                ) : (
                  <Play className='ml-1 w-7 h-7 text-white' fill='white' />
                )}
              </div>
            </button>

            <Button
              variant='ghost'
              size='icon'
              onClick={handleNext}
              className='bg-white/5 hover:bg-white/10 border border-white/10 rounded-full w-12 h-12 text-white hover:scale-110 transition-all'
            >
              <SkipForward className='w-5 h-5' fill='currentColor' />
            </Button>
          </div>

          {/* Bottom controls */}
          <div className='flex justify-between items-center'>
            <Button
              variant='ghost'
              size='icon'
              onClick={() => setIsLiked((s) => !s)}
              className={`rounded-full bg-white/5 hover:bg-white/10 border border-white/10 transition-all ${
                isLiked ? 'text-pink-500 bg-pink-500/10' : 'text-white'
              }`}
            >
              <Heart className={`h-5 w-5 ${isLiked ? 'fill-current' : ''}`} />
            </Button>

            <div className='flex items-center gap-3 bg-white/5 backdrop-blur-sm px-4 py-2 border border-white/10 rounded-full'>
              <Volume2 className='w-4 h-4 text-white' />
              <Slider
                value={[volume]}
                onValueChange={(value) => {
                  const v = Number(value[0]);
                  if (isFinite(v)) setVolume(Math.max(0, Math.min(100, v)));
                }}
                max={100}
                step={1}
                className='w-24 cursor-pointer'
              />
            </div>
          </div>
        </div>

        <div className='-z-10 absolute inset-0 bg-gradient-to-b from-transparent to-slate-950/50 blur-xl rounded-3xl translate-y-2' />
      </div>
    </div>
  );
}
