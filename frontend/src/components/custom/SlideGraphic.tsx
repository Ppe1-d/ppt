import type { Slide } from '@shared/types/api';
import type { Theme } from '@shared/lib/themes';
import type { GraphicDef } from '@shared/lib/graphics';

interface Props {
  slide: Slide;
  theme: Theme;
  def: GraphicDef;
}

const cardStyle = (theme: Theme) => ({
  background: theme.colors.surface,
  border: `0.15cqw solid ${theme.colors.primary}33`,
  borderRadius: '1cqw',
  padding: '1.6cqw',
});

function Label({ text, theme, size = 1.5 }: { text: string; theme: Theme; size?: number }) {
  return (
    <span style={{ fontSize: `${size}cqw`, color: theme.colors.text, fontWeight: 600, lineHeight: 1.4 }}>{text}</span>
  );
}

function Badge({ index, theme }: { index: number; theme: Theme }) {
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-full font-bold"
      style={{ width: '3cqw', height: '3cqw', background: theme.colors.primary, color: theme.colors.surface, fontSize: '1.5cqw' }}
    >
      {index + 1}
    </div>
  );
}

export default function SlideGraphic({ slide, theme, def }: Props) {
  const c = theme.colors;
  const items = slide.bullets.slice(0, def.slots[1]);
  const box = cardStyle(theme);

  switch (def.id) {
    case 'columns-3':
      return (
        <div className="grid h-full w-full" style={{ gridTemplateColumns: 'repeat(3, 1fr)', gap: '2cqw' }}>
          {items.map((item, i) => (
            <div key={`${i}-${item.slice(0, 6)}`} className="flex flex-col justify-start" style={{ ...box, gap: '1.2cqw' }}>
              <Badge index={i} theme={theme} />
              <Label text={item} theme={theme} />
            </div>
          ))}
        </div>
      );

    case 'vs-compare':
      return (
        <div className="grid h-full w-full" style={{ gridTemplateColumns: '1fr auto 1fr', gap: '1.6cqw', alignItems: 'center' }}>
          <div className="flex h-full items-center" style={{ ...box, borderColor: `${c.primary}66` }}>
            <Label text={items[0] ?? ''} theme={theme} size={1.8} />
          </div>
          <div style={{ fontSize: '1.6cqw', fontWeight: 800, color: c.accent }}>VS</div>
          <div className="flex h-full items-center" style={{ ...box, borderColor: `${c.accent}66` }}>
            <Label text={items[1] ?? ''} theme={theme} size={1.8} />
          </div>
        </div>
      );

    case 'steps-4':
      return (
        <div className="flex h-full w-full items-center" style={{ gap: '1.2cqw' }}>
          {items.map((item, i) => (
            <div key={`${i}-${item.slice(0, 6)}`} className="flex flex-1 items-center" style={{ gap: '0.8cqw' }}>
              <div className="flex flex-1 flex-col items-start" style={{ ...box, gap: '0.8cqw', minHeight: '9cqw' }}>
                <Badge index={i} theme={theme} />
                <Label text={item} theme={theme} size={1.3} />
              </div>
              {i < items.length - 1 && (
                <div style={{ fontSize: '2cqw', color: c.primary, opacity: 0.7 }}>›</div>
              )}
            </div>
          ))}
        </div>
      );

    case 'cycle-4':
      return (
        <div className="grid h-full w-full" style={{ gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr 1fr', gap: '1.6cqw' }}>
          {items.map((item, i) => (
            <div key={`${i}-${item.slice(0, 6)}`} className="flex flex-col items-center justify-center text-center" style={{ ...box, gap: '0.9cqw' }}>
              <div
                className="flex items-center justify-center rounded-full font-bold"
                style={{ width: '3.4cqw', height: '3.4cqw', background: `${c.primary}${i % 2 ? '99' : 'CC'}`, color: c.surface, fontSize: '1.6cqw' }}
              >
                {i + 1}
              </div>
              <Label text={item} theme={theme} size={1.3} />
            </div>
          ))}
        </div>
      );

    case 'pyramid-3':
      return (
        <div className="flex h-full w-full flex-col items-center justify-center" style={{ gap: '0.8cqw' }}>
          {items.map((item, i) => {
            const width = 45 + i * 25;
            return (
              <div
                key={`${i}-${item.slice(0, 6)}`}
                className="flex items-center justify-center text-center"
                style={{
                  width: `${width}%`,
                  minHeight: '6cqw',
                  background: `${c.primary}${['CC', '99', '66'][i] ?? '66'}`,
                  color: c.background,
                  borderRadius: '0.8cqw',
                  fontSize: '1.4cqw',
                  fontWeight: 700,
                }}
              >
                {item}
              </div>
            );
          })}
        </div>
      );

    case 'matrix-2x2':
      return (
        <div className="grid h-full w-full" style={{ gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr 1fr', gap: '1.2cqw' }}>
          {items.map((item, i) => (
            <div
              key={`${i}-${item.slice(0, 6)}`}
              className="flex items-start"
              style={{ ...box, background: `${c.primary}${i === 0 ? '22' : '11'}`, gap: '0.8cqw' }}
            >
              <Badge index={i} theme={theme} />
              <Label text={item} theme={theme} size={1.3} />
            </div>
          ))}
        </div>
      );

    case 'timeline-h':
      return (
        <div className="flex h-full w-full flex-col justify-center" style={{ gap: '1.6cqw' }}>
          <div className="flex w-full items-center" style={{ gap: '0.6cqw' }}>
            {items.map((_, i) => (
              <div key={`dot-${i}`} className="flex flex-1 items-center" style={{ gap: '0.6cqw' }}>
                <div style={{ width: '1.6cqw', height: '1.6cqw', borderRadius: '50%', background: c.primary }} />
                {i < items.length - 1 && <div style={{ flex: 1, height: '0.25cqw', background: `${c.primary}55` }} />}
              </div>
            ))}
          </div>
          <div className="grid w-full" style={{ gridTemplateColumns: `repeat(${Math.max(1, items.length)}, 1fr)`, gap: '1cqw' }}>
            {items.map((item, i) => (
              <div key={`${i}-${item.slice(0, 6)}`} style={{ fontSize: '1.3cqw', color: c.text, lineHeight: 1.4 }}>
                {item}
              </div>
            ))}
          </div>
        </div>
      );

    case 'kpi-cards':
      return (
        <div className="grid h-full w-full items-stretch" style={{ gridTemplateColumns: `repeat(${Math.max(1, items.length)}, 1fr)`, gap: '1.6cqw' }}>
          {items.map((item, i) => {
            const match = item.match(/^([^\d]*)([\d.,]+[^\d]*)(.*)$/);
            const value = match ? `${match[1]}${match[2]}` : item;
            return (
              <div key={`${i}-${item.slice(0, 6)}`} className="flex flex-col justify-center text-center" style={{ ...box, gap: '0.8cqw' }}>
                <span style={{ fontSize: '2.6cqw', fontWeight: 800, color: c.primary, lineHeight: 1.2 }}>{value}</span>
                <span style={{ fontSize: '1.2cqw', color: c.textMuted, lineHeight: 1.4 }}>{item}</span>
              </div>
            );
          })}
        </div>
      );

    default:
      return (
        <div className="flex h-full w-full items-center justify-center" style={{ ...box, color: c.textMuted, fontSize: '1.4cqw' }}>
          {def.label}（暂无渲染）
        </div>
      );
  }
}
