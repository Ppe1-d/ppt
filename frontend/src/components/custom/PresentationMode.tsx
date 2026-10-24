import { useEffect } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { AspectRatio, Slide } from '@shared/types/api';
import type { Theme } from '@shared/lib/themes';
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
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' || e.key === ' ') onIndex(Math.min(slides.length - 1, index + 1));
      if (e.key === 'ArrowLeft') onIndex(Math.max(0, index - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, slides.length, onIndex, onClose]);

  const slide = slides[index];
  if (!slide) return null;
  const maxW = aspect === '16:9' ? 'min(96vw, calc(88vh * 16 / 9))' : 'min(96vw, calc(88vh * 4 / 3))';
  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black/95">
      <button type="button" onClick={onClose} aria-label="退出演示" className="absolute right-4 top-4 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20">
        <X className="h-5 w-5" />
      </button>
      <div style={{ width: maxW }}>
        <div key={slide.id || index} className="slide-enter">
          <SlidePreview slide={slide} theme={theme} aspect={aspect} index={index} total={slides.length} />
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
