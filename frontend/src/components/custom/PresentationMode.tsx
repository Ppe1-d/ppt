import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { AspectRatio, Slide } from '@shared/types/api';
import type { Theme } from '@shared/lib/themes';
import { TRANSITION_PRESETS, loadTransitionPreset, saveTransitionPreset } from '@/lib/slideTransitions';
import SlidePreview from './SlidePreview';

interface Props {
  slides: Slide[];
  index: number;
  theme: Theme;
  aspect: AspectRatio;
  onIndex: (i: number) => void;
  onClose: () => void;
}

export default function PresentationMode({ slides, index, theme, aspect, onIndex, onClose }: Props) {
  const [preset, setPreset] = useState(() => loadTransitionPreset());
  const [prevIndex, setPrevIndex] = useState<number | null>(null);
  const prevRef = useRef(index);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' || e.key === ' ') onIndex(Math.min(slides.length - 1, index + 1));
      if (e.key === 'ArrowLeft') onIndex(Math.max(0, index - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, slides.length, onIndex, onClose]);

  // 翻页时保留上一页做退场动画，动画结束再卸载
  useEffect(() => {
    if (index === prevRef.current) return;
    const previous = prevRef.current;
    prevRef.current = index;
    setPrevIndex(previous);
    const timer = setTimeout(() => setPrevIndex(null), preset.durationMs);
    return () => clearTimeout(timer);
  }, [index, preset.durationMs]);

  const slide = slides[index];
  if (!slide) return null;

  const maxW = aspect === '16:9' ? 'min(96vw, calc(88vh * 16 / 9))' : 'min(96vw, calc(88vh * 4 / 3))';
  const prevSlide = prevIndex === null ? null : slides[prevIndex];
  const timingStyle = { '--st-duration': `${preset.durationMs}ms` } as CSSProperties;

  const renderSlide = (target: Slide, at: number) => (
    <SlidePreview slide={target} theme={theme} aspect={aspect} index={at} total={slides.length} />
  );

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black/95" style={timingStyle}>
      <div className="absolute left-4 top-4 flex items-center gap-2">
        <span className="text-xs text-white/50">转场</span>
        <select
          value={preset.id}
          onChange={(event) => {
            const next = TRANSITION_PRESETS.find((item) => item.id === event.target.value);
            if (!next) return;
            setPreset(next);
            saveTransitionPreset(next.id);
          }}
          className="cursor-pointer rounded bg-white/10 px-2 py-1 text-xs text-white outline-none"
        >
          {TRANSITION_PRESETS.map((item) => (
            <option key={item.id} value={item.id} className="text-black">
              {item.label}
            </option>
          ))}
        </select>
      </div>

      <button type="button" onClick={onClose} aria-label="退出演示" className="absolute right-4 top-4 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20">
        <X className="h-5 w-5" />
      </button>

      <div style={{ width: maxW }} className="relative">
        {prevSlide && preset.split && (
          <>
            <div className="pointer-events-none absolute inset-0 z-20" style={{ clipPath: 'inset(0 50% 0 0)' }}>
              <div className={preset.split.left}>{renderSlide(prevSlide, prevIndex ?? 0)}</div>
            </div>
            <div className="pointer-events-none absolute inset-0 z-20" style={{ clipPath: 'inset(0 0 0 50%)' }}>
              <div className={preset.split.right}>{renderSlide(prevSlide, prevIndex ?? 0)}</div>
            </div>
          </>
        )}
        {prevSlide && !preset.split && (
          <div className={`pointer-events-none absolute inset-0 z-20 ${preset.exit ?? 'st-exit-fade'}`}>
            {renderSlide(prevSlide, prevIndex ?? 0)}
          </div>
        )}
        <div key={slide.id || index} className={`relative z-30 ${preset.enter}`}>
          {renderSlide(slide, index)}
        </div>
      </div>

      <div className="mt-4 flex items-center gap-4 text-white">
        <button type="button" aria-label="上一页" disabled={index === 0} onClick={() => onIndex(index - 1)} className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30">
          <ChevronLeft className="h-5 w-5" />
        </button>
        <span className="text-sm tabular-nums">
          {index + 1} / {slides.length}
        </span>
        <button type="button" aria-label="下一页" disabled={index === slides.length - 1} onClick={() => onIndex(index + 1)} className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30">
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
