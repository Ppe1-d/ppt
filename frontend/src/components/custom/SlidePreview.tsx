import { ImageIcon } from 'lucide-react';
import type { AspectRatio, EmphasisLevel, Slide } from '@shared/types/api';
import { EMPHASIS_SCALE, computeMetrics, normalizeEmphasis } from '@shared/lib/slideRules';
import { findGraphic } from '@shared/lib/graphics';
import type { Theme } from '@shared/lib/themes';
import SlideGraphic from '@/components/custom/SlideGraphic';

interface Props {
  slide: Slide;
  theme: Theme;
  aspect: AspectRatio;
  index: number;
  total: number;
  showWarnings?: boolean;
  className?: string;
}

function Visual({ slide, theme }: { slide: Slide; theme: Theme }) {
  const c = theme.colors;
  const box = { background: c.surface, border: `0.15cqw solid ${c.primary}33`, borderRadius: '1.2cqw' } as const;
  if (slide.contentType === 'T3' || slide.contentType === 'T9') {
    const heights = [30, 50, 75, 95];
    return (
      <div className="flex h-full w-full flex-col items-center justify-center" style={{ ...box, padding: '2cqw' }}>
        <div className="flex w-full flex-1 items-end justify-around" style={{ gap: '1.5cqw' }}>
          {heights.map((h, i) => (
            <div key={h} className="w-full" style={{ height: `${h}%`, background: c.primary, opacity: 0.25 + i * 0.25, borderRadius: '0.6cqw 0.6cqw 0 0' }} />
          ))}
        </div>
        <div style={{ marginTop: '1cqw', fontSize: '1.2cqw', color: c.textMuted, fontWeight: 700 }}>
          {slide.contentType === 'T9' ? '趋势图占位' : '对比图占位'}
        </div>
      </div>
    );
  }
  if (slide.contentType === 'T4') {
    const steps = (slide.bullets.length ? slide.bullets : ['阶段 1', '阶段 2', '阶段 3']).slice(0, 4);
    return (
      <div className="flex h-full w-full flex-col justify-center" style={{ ...box, padding: '2cqw', gap: '1.4cqw' }}>
        {steps.map((s, i) => (
          <div key={`${i}-${s.slice(0, 6)}`} className="flex items-center" style={{ gap: '1.2cqw' }}>
            <div className="flex shrink-0 items-center justify-center rounded-full font-bold" style={{ width: '3cqw', height: '3cqw', background: c.primary, color: c.surface, fontSize: '1.5cqw' }}>
              {i + 1}
            </div>
            <div className="flex-1" style={{ height: '0.5cqw', background: c.primary, opacity: 0.2 + i * 0.2, borderRadius: '1cqw' }} />
          </div>
        ))}
      </div>
    );
  }
  if (slide.contentType === 'T6') {
    return (
      <div className="grid h-full w-full" style={{ ...box, gridTemplateColumns: 'repeat(3, 1fr)', gridAutoRows: '1fr', gap: '0.4cqw', padding: '1.5cqw' }}>
        {Array.from({ length: 12 }, (_, i) => (
          <div key={`cell-${i}`} style={{ background: i < 3 ? c.primary : `${c.primary}1A`, borderRadius: '0.4cqw' }} />
        ))}
      </div>
    );
  }
  return (
    <div className="flex h-full w-full flex-col items-center justify-center" style={{ ...box, border: `0.2cqw dashed ${c.primary}66`, color: c.textMuted, gap: '1cqw' }}>
      <ImageIcon style={{ width: '5cqw', height: '5cqw', color: c.primary, opacity: 0.6 }} />
      <span style={{ fontSize: '1.3cqw', fontWeight: 600 }}>{slide.contentType === 'T5' ? '图片占位' : '视觉元素'}</span>
    </div>
  );
}

function Bullets({
  items,
  emphasis,
  theme,
  font,
  center,
}: {
  items: string[];
  emphasis?: EmphasisLevel[];
  theme: Theme;
  font: number;
  center?: boolean;
}) {
  return (
    <ul className="flex flex-col" style={{ gap: `${font * 0.6}cqw`, textAlign: center ? 'center' : 'left' }}>
      {items.map((b, i) => {
        const level = emphasis?.[i] ?? 'normal';
        const size = font * EMPHASIS_SCALE[level];
        const weight = level === 'key' ? 700 : level === 'muted' ? 400 : 500;
        const color = level === 'muted' ? theme.colors.textMuted : theme.colors.text;
        return (
          <li key={`${i}-${b.slice(0, 8)}`} className={`flex items-start ${center ? 'justify-center' : ''}`} style={{ gap: `${size * 0.5}cqw`, fontSize: `${size}cqw`, lineHeight: 1.5, color, fontWeight: weight, fontFamily: level === 'key' ? theme.fonts.titleStack ?? theme.fonts.stack : theme.fonts.stack }}>
            {!center && <span className="shrink-0 rounded-full" style={{ marginTop: `${size * 0.55}cqw`, width: `${size * (level === 'key' ? 0.42 : 0.35)}cqw`, height: `${size * (level === 'key' ? 0.42 : 0.35)}cqw`, background: level === 'muted' ? theme.colors.textMuted : theme.colors.primary }} />}
            <span>{b}</span>
          </li>
        );
      })}
    </ul>
  );
}

export default function SlidePreview({ slide, theme, aspect, index, total, showWarnings, className = '' }: Props) {
  const c = theme.colors;
  const m = computeMetrics(slide, aspect);
  const isCover = slide.contentType === 'T1';
  const isQuote = slide.contentType === 'T7';
  const half = Math.ceil(slide.bullets.length / 2);
  const graphic = findGraphic(slide.graphic);
  const emphasis = normalizeEmphasis(slide);
  return (
    <div
      className={`relative w-full overflow-hidden ${className}`}
      style={{ aspectRatio: aspect === '16:9' ? '16 / 9' : '4 / 3', containerType: 'inline-size', background: c.background, fontFamily: theme.fonts.stack }}
    >
      <div className="absolute inset-0 flex flex-col" style={{ padding: '4.5cqw 6cqw 2.5cqw' }}>
        {isCover || isQuote ? (
          <div className="flex flex-1 flex-col justify-center" style={{ gap: '2cqw', alignItems: isQuote ? 'center' : 'flex-start', textAlign: isQuote ? 'center' : 'left' }}>
            {!isQuote && <div style={{ width: '9cqw', height: '0.7cqw', background: c.primary, borderRadius: '1cqw' }} />}
            <h1 style={{ fontFamily: theme.fonts.titleStack ?? theme.fonts.stack, fontSize: isQuote ? '3.6cqw' : '5.2cqw', fontWeight: 700, color: c.secondary, lineHeight: 1.25, letterSpacing: '-0.02em' }}>{slide.title || '未命名'}</h1>
            {slide.bullets.length > 0 && (
              <div style={{ fontSize: '2.2cqw', color: c.textMuted, lineHeight: 1.6 }}>
                {slide.bullets.map((b, i) => (
                  <p key={`${i}-${b.slice(0, 8)}`}>{b}</p>
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="flex items-center" style={{ gap: '1.6cqw', marginBottom: '3cqw' }}>
              <div className="shrink-0" style={{ width: '0.5cqw', height: '4.6cqw', background: c.primary, borderRadius: '1cqw' }} />
              <h1 style={{ fontFamily: theme.fonts.titleStack ?? theme.fonts.stack, fontSize: '3.4cqw', fontWeight: 700, color: c.secondary, lineHeight: 1.25, letterSpacing: '-0.02em' }}>{slide.title || '未命名'}</h1>
            </div>
            <div className="flex min-h-0 flex-1">
              {graphic ? (
                <div className="flex w-full items-center">
                  <div className="w-full" style={{ height: `${Math.round(graphic.band * 100)}%` }}>
                    <SlideGraphic slide={slide} theme={theme} def={graphic} />
                  </div>
                </div>
              ) : (
                <>
                  {m.layout === 'center' && (
                    <div className="flex w-full items-center justify-center">
                      <div style={{ maxWidth: '75%' }}>
                        <Bullets items={slide.bullets} emphasis={emphasis} theme={theme} font={m.fontCqw} center />
                      </div>
                    </div>
                  )}
                  {m.layout === 'list' && (
                    <div className="flex w-full items-center">
                      <div className="w-full">
                        <Bullets items={slide.bullets} emphasis={emphasis} theme={theme} font={m.fontCqw} />
                      </div>
                    </div>
                  )}
                  {m.layout === 'two-col' && (
                    <div className="grid w-full grid-cols-2 items-center" style={{ gap: '4cqw' }}>
                      <Bullets items={slide.bullets.slice(0, half)} emphasis={emphasis.slice(0, half)} theme={theme} font={m.fontCqw} />
                      <Bullets items={slide.bullets.slice(half)} emphasis={emphasis.slice(half)} theme={theme} font={m.fontCqw} />
                    </div>
                  )}
                  {m.layout === 'cards' && (
                    <div
                      className="grid w-full items-center"
                      style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(22cqw, 1fr))', gap: '1.8cqw' }}
                    >
                      {slide.bullets.map((item, i) => (
                        <div
                          key={`${i}-${item.slice(0, 6)}`}
                          className="flex items-start"
                          style={{
                            background: c.surface,
                            border: `0.15cqw solid ${c.primary}33`,
                            borderRadius: '1cqw',
                            padding: '1.4cqw',
                            gap: '1cqw',
                          }}
                        >
                          <div
                            className="flex shrink-0 items-center justify-center rounded-full font-bold"
                            style={{ width: '2.4cqw', height: '2.4cqw', background: c.primary, color: c.surface, fontSize: '1.2cqw' }}
                          >
                            {i + 1}
                          </div>
                          <span style={{ fontSize: `${Math.max(1.4, m.fontCqw * 0.82)}cqw`, color: c.text, lineHeight: 1.45 }}>{item}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {m.layout === 'sidebar' && (
                    <div className="flex w-full items-stretch" style={{ gap: '2.4cqw' }}>
                      <div style={{ width: '1.1cqw', borderRadius: '1cqw', background: c.primary }} />
                      <div className="flex flex-1 items-center">
                        <Bullets items={slide.bullets} emphasis={emphasis} theme={theme} font={m.fontCqw} />
                      </div>
                    </div>
                  )}
                  {m.layout === 'stat-left' && (
                    <div className="grid w-full items-center" style={{ gridTemplateColumns: 'minmax(12cqw, 32%) 1fr', gap: '3cqw' }}>
                      <div
                        style={{
                          fontFamily: theme.fonts.titleStack ?? theme.fonts.stack,
                          color: c.primary,
                          fontWeight: 800,
                          fontSize: `${m.fontCqw * 2.1}cqw`,
                          lineHeight: 1.15,
                        }}
                      >
                        {slide.bullets[0]}
                      </div>
                      <Bullets
                        items={slide.bullets.slice(1)}
                        emphasis={emphasis.slice(1)}
                        theme={theme}
                        font={m.fontCqw * 0.92}
                      />
                    </div>
                  )}
                  {m.layout === 'timeline-v' && (
                    <div className="flex w-full flex-col justify-center" style={{ gap: `${m.fontCqw * 0.6}cqw` }}>
                      {slide.bullets.map((item, i) => (
                        <div key={`${i}-${item.slice(0, 6)}`} className="flex items-stretch" style={{ gap: '1.4cqw' }}>
                          <div className="flex flex-col items-center" style={{ width: '1.6cqw' }}>
                            <div style={{ width: '1.3cqw', height: '1.3cqw', borderRadius: '50%', background: c.primary, marginTop: `${m.fontCqw * 0.35}cqw` }} />
                            {i < slide.bullets.length - 1 && (
                              <div style={{ flex: 1, width: '0.18cqw', minHeight: '1.6cqw', background: `${c.primary}44` }} />
                            )}
                          </div>
                          <span
                            style={{
                              fontSize: `${m.fontCqw * EMPHASIS_SCALE[emphasis[i] ?? 'normal']}cqw`,
                              color: (emphasis[i] ?? 'normal') === 'muted' ? c.textMuted : c.text,
                              lineHeight: 1.5,
                            }}
                          >
                            {item}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  {m.layout === 'statement' && (
                    <div className="flex w-full flex-col items-center justify-center" style={{ gap: '2.2cqw', textAlign: 'center' }}>
                      <div
                        style={{
                          fontFamily: theme.fonts.titleStack ?? theme.fonts.stack,
                          fontSize: `${m.fontCqw * 1.7}cqw`,
                          fontWeight: 700,
                          color: c.secondary,
                          lineHeight: 1.3,
                        }}
                      >
                        {slide.bullets[0]}
                      </div>
                      <div className="flex flex-col" style={{ gap: '0.9cqw' }}>
                        {slide.bullets.slice(1).map((item, i) => (
                          <span key={`${i}-${item.slice(0, 6)}`} style={{ fontSize: `${m.fontCqw * 0.9}cqw`, color: c.textMuted, lineHeight: 1.5 }}>
                            {item}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {m.layout === 'numbered' && (
                    <div className="flex w-full flex-col justify-center" style={{ gap: `${m.fontCqw * 0.9}cqw` }}>
                      {slide.bullets.map((item, i) => (
                        <div key={`${i}-${item.slice(0, 6)}`} className="flex items-baseline" style={{ gap: '1.4cqw' }}>
                          <span
                            style={{
                              fontSize: `${m.fontCqw * 1.5}cqw`,
                              fontWeight: 800,
                              color: c.primary,
                              opacity: 0.5,
                              minWidth: '3.4cqw',
                            }}
                          >
                            {String(i + 1).padStart(2, '0')}
                          </span>
                          <span style={{ fontSize: `${m.fontCqw}cqw`, color: c.text, lineHeight: 1.5 }}>{item}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {m.layout === 'visual' && (
                    <div className="grid w-full grid-cols-2" style={{ gap: '4cqw' }}>
                      <Bullets items={slide.bullets} emphasis={emphasis} theme={theme} font={m.fontCqw} />
                      <Visual slide={slide} theme={theme} />
                    </div>
                  )}
                </>
              )}
            </div>
          </>
        )}
        <div className="mt-auto flex items-center justify-between" style={{ borderTop: `0.12cqw solid ${c.textMuted}44`, paddingTop: '1.2cqw', fontSize: '1.1cqw', color: c.textMuted }}>
          <div className="flex items-center" style={{ gap: '0.8cqw' }}>
            <div style={{ width: '1.4cqw', height: '1.4cqw', background: c.primary, borderRadius: '0.3cqw' }} />
            <span>智能PPT设计助手</span>
          </div>
          <span>
            {index + 1} / {total}
          </span>
        </div>
      </div>
      {showWarnings && m.overflow && (
        <div className="absolute bottom-[5%] right-[3%] rounded px-2 py-1 text-[10px] font-semibold" style={{ background: '#F59E0B22', color: '#B45309' }}>
          内容较多，建议拆分
        </div>
      )}
    </div>
  );
}
