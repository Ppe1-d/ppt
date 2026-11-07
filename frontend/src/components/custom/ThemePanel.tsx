import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, Plus } from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { LAYOUT_IDS, LAYOUT_META, resolveLayout } from '@shared/lib/slideRules';
import { recommendThemes, themeContrast, type ThemeScene } from '@shared/lib/themes';
import type { LayoutId } from '@shared/types/api';
import type { Workbench } from '@/hooks/useWorkbench';

const SCENES: { id: ThemeScene | 'all'; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'business', label: '商务' },
  { id: 'academic', label: '学术' },
  { id: 'creative', label: '创意' },
  { id: 'minimal', label: '极简' },
];

function LayoutThumb({ layout }: { layout: LayoutId }) {
  const bar = 'h-0.5 rounded bg-[var(--sp-muted)]/60';
  return (
    <div className="flex h-full w-full items-center justify-center p-1.5">
      {layout === 'center' && (
        <div className="flex w-full flex-col items-center gap-1">
          <div className={`${bar} w-3/5`} />
          <div className={`${bar} w-2/5`} />
          <div className={`${bar} w-3/5`} />
        </div>
      )}
      {layout === 'list' && (
        <div className="flex w-full flex-col gap-1">
          <div className={`${bar} w-4/5`} />
          <div className={`${bar} w-3/5`} />
          <div className={`${bar} w-4/5`} />
        </div>
      )}
      {layout === 'two-col' && (
        <div className="grid w-full grid-cols-2 gap-1.5">
          <div className="flex flex-col gap-1"><div className={bar} /><div className={bar} /></div>
          <div className="flex flex-col gap-1"><div className={bar} /><div className={bar} /></div>
        </div>
      )}
      {layout === 'visual' && (
        <div className="grid w-full grid-cols-2 gap-1.5">
          <div className="flex flex-col gap-1"><div className={bar} /><div className={bar} /></div>
          <div className="h-5 rounded-sm border border-[var(--sp-primary)]/40 bg-[var(--sp-primary)]/10" />
        </div>
      )}
      {layout === 'sidebar' && (
        <div className="flex w-full items-stretch gap-1.5">
          <div className="w-1 rounded-sm bg-[var(--sp-primary)]" />
          <div className="flex flex-1 flex-col gap-1"><div className={bar} /><div className={`${bar} w-4/5`} /><div className={`${bar} w-3/5`} /></div>
        </div>
      )}
      {layout === 'stat-left' && (
        <div className="flex w-full items-center gap-2">
          <div className="text-[13px] font-extrabold text-[var(--sp-primary)]">88%</div>
          <div className="flex flex-1 flex-col gap-1"><div className={bar} /><div className={`${bar} w-3/4`} /></div>
        </div>
      )}
      {layout === 'timeline-v' && (
        <div className="flex w-full flex-col gap-1">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--sp-primary)]" />
              <div className={`${bar} ${i === 0 ? 'w-4/5' : i === 1 ? 'w-3/5' : 'w-2/3'}`} />
            </div>
          ))}
        </div>
      )}
      {layout === 'statement' && (
        <div className="flex w-full flex-col items-center justify-center gap-1">
          <div className="h-1.5 w-4/5 rounded bg-[var(--sp-secondary)]/70" />
          <div className="h-1 w-3/5 rounded bg-[var(--sp-muted)]/50" />
          <div className="h-1 w-2/5 rounded bg-[var(--sp-muted)]/40" />
        </div>
      )}
      {layout === 'cards' && (
        <div className="grid w-full grid-cols-2 gap-1.5">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-3.5 rounded-sm border border-[var(--sp-primary)]/30 bg-[var(--sp-primary)]/10" />
          ))}
        </div>
      )}
      {layout === 'numbered' && (
        <div className="flex w-full flex-col gap-1">
          <div className="flex items-center gap-1.5"><span className="text-[7px] font-bold text-[var(--sp-primary)]">01</span><div className={`${bar} w-3/5`} /></div>
          <div className="flex items-center gap-1.5"><span className="text-[7px] font-bold text-[var(--sp-primary)]">02</span><div className={`${bar} w-2/3`} /></div>
          <div className="flex items-center gap-1.5"><span className="text-[7px] font-bold text-[var(--sp-primary)]">03</span><div className={`${bar} w-1/2`} /></div>
        </div>
      )}
    </div>
  );
}

export default function ThemePanel({ wb }: { wb: Workbench }) {
  const [batch, setBatch] = useState(0);
  const [scene, setScene] = useState<ThemeScene | 'all'>('all');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const themes = useMemo(() => recommendThemes(wb.slides, batch, scene), [wb.slides, batch, scene]);
  const slide = wb.slides[Math.min(wb.current, wb.slides.length - 1)];
  const activeLayout = slide ? resolveLayout(slide) : null;
  const r = wb.report;

  return (
    <div className="flex h-full min-h-0 flex-col bg-white">
      <div className="border-b border-[var(--sp-border)] p-4">
        <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--sp-secondary)]">样式定制</h2>
      </div>
      <fieldset disabled={wb.generating || wb.loading} className="min-h-0 min-w-0 flex-1 space-y-6 overflow-y-auto p-4 disabled:opacity-60">
        <div>
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-bold text-[var(--sp-muted)]">推荐主题</span>
            <button
              type="button"
              onClick={() => {
                setBatch((b) => b + 1);
                toast.info('已为你换一批主题');
              }}
              className="min-h-8 cursor-pointer px-1 text-[11px] text-[var(--sp-primary)] hover:underline"
            >
              换一批
            </button>
          </div>
          <div className="mb-3 flex flex-wrap gap-1">
            {SCENES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setScene(s.id)}
                className={`cursor-pointer rounded-full px-2.5 py-1 text-[10px] font-medium ${scene === s.id ? 'bg-[var(--sp-primary)] text-white' : 'bg-[var(--sp-bg)] text-[var(--sp-muted)] hover:bg-[var(--sp-border)]'}`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <div className="space-y-3">
            {themes.map((t) => {
              const active = t.id === wb.themeId;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => wb.applyTheme(t.id)}
                  className={`block w-full cursor-pointer rounded-md p-2 text-left transition-all ${active ? 'border-2 border-[var(--sp-primary)] bg-[var(--sp-primary)]/5' : 'border border-[var(--sp-border)] hover:border-[var(--sp-primary)]/50'}`}
                >
                  <div className="mb-2 flex gap-1">
                    {[t.colors.primary, t.colors.secondary, t.colors.background].map((c) => (
                      <div key={c} className="h-4 w-4 rounded-sm border border-black/10" style={{ background: c }} />
                    ))}
                    <span className="ml-auto text-[9px] text-[var(--sp-muted)]">对比度 {themeContrast(t)}:1</span>
                  </div>
                  <div className="text-[11px] font-bold">
                    {t.name}
                    {active ? ' (当前)' : ''}
                  </div>
                  <div className="text-[10px] text-[var(--sp-muted)]">{t.reason}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="border-t border-[var(--sp-border)] pt-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-bold text-[var(--sp-muted)]">品牌包</span>
            <span className="rounded bg-[var(--sp-accent)]/10 px-1.5 py-0.5 text-[8px] font-bold text-[var(--sp-accent)]">PRO</span>
          </div>
          <div
            role="button"
            tabIndex={0}
            data-omniflow-feature-status="unbuilt"
            onClick={() => toast.info('品牌包功能即将上线')}
            onKeyDown={(e) => e.key === 'Enter' && toast.info('品牌包功能即将上线')}
            className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed border-[var(--sp-border)] p-3 transition-all hover:bg-[var(--sp-bg)]"
          >
            <Plus className="h-6 w-6 text-[var(--sp-muted)]" />
            <span className="text-[11px] font-medium text-[var(--sp-muted)]">上传品牌 Logo / 色板</span>
          </div>
        </div>

        <div className="border-t border-[var(--sp-border)] pt-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-bold text-[var(--sp-muted)]">本页版式</span>
            {slide && slide.layout && (
              <button type="button" onClick={() => wb.setLayout(slide.id, null)} className="cursor-pointer text-[11px] text-[var(--sp-primary)] hover:underline">
                恢复自动
              </button>
            )}
          </div>
          {slide ? (
            <div className="grid grid-cols-2 gap-2">
              {LAYOUT_IDS.map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => wb.setLayout(slide.id, l)}
                  className={`cursor-pointer rounded border bg-[var(--sp-bg)] ${activeLayout === l ? 'border-2 border-[var(--sp-primary)]' : 'border-[var(--sp-border)] hover:border-[var(--sp-primary)]/40'}`}
                >
                  <div className="aspect-video"><LayoutThumb layout={l} /></div>
                  <div className="pb-1 text-center text-[9px] text-[var(--sp-muted)]">{LAYOUT_META[l].name}</div>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-[var(--sp-muted)]">解析大纲后可为每页单独切换版式</p>
          )}
        </div>

        {r && (
          <div className="space-y-1.5 rounded-md border border-[var(--sp-border)] bg-[var(--sp-bg)] p-3 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[var(--sp-secondary)]">生成质量报告</span>
              <button type="button" onClick={() => wb.setReport(null)} className="cursor-pointer text-[10px] text-[var(--sp-muted)] hover:underline">收起</button>
            </div>
            <p>共 {r.pages} 页 · 平均填充率 {r.avgFill}%</p>
            {r.splitCount > 0 && <p className="text-[var(--sp-warning)]">已自动拆分 {r.splitCount} 页过密内容</p>}
            <p className={`flex items-center gap-1 ${r.overflowCount === 0 ? 'text-[var(--sp-success)]' : 'text-[var(--sp-warning)]'}`}>
              {r.overflowCount === 0 ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
              {r.overflowCount === 0 ? '无溢出页面' : `${r.overflowCount} 页内容偏多`}
            </p>
            <p className={`flex items-center gap-1 ${r.contrastOk ? 'text-[var(--sp-success)]' : 'text-[var(--sp-error)]'}`}>
              {r.contrastOk ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
              对比度 {r.contrast}:1 {r.contrastOk ? '(AA 通过)' : '(未达标)'}
            </p>
            {r.blankCount > 0 && <p className="text-[var(--sp-error)]">{r.blankCount} 页完全空白</p>}
          </div>
        )}
      </fieldset>
      <div className="bg-[var(--sp-bg)] p-4">
        {wb.generating ? (
          <div className="flex items-center justify-between text-xs text-[var(--sp-muted)]">
            <span className="flex items-center gap-1.5"><Loader2 className="h-3.5 w-3.5 animate-spin" />{wb.generationStage === 'review' ? '正在复核排版' : `正在整理内容，已处理 ${wb.progress} 页`}</span>
            <button type="button" onClick={wb.cancelGenerate} className="cursor-pointer font-medium text-[var(--sp-error)] hover:underline">中断</button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              if (wb.status === 'generated' || wb.status === 'exported') setConfirmOpen(true);
              else void wb.generate();
            }}
            disabled={wb.slides.length === 0 || wb.loading}
            className="min-h-11 w-full cursor-pointer rounded-md bg-[var(--sp-primary)] py-3 text-sm font-bold text-white shadow-lg transition-all hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
          >
            生成完整设计稿
          </button>
        )}
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>重新整理当前 {wb.slides.length} 页？</AlertDialogTitle>
            <AlertDialogDescription>
              将根据当前页面顺序适度扩写和调整内容，手动改过的文字保留。生成后可撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirmOpen(false);
                void wb.generate();
              }}
            >
              继续生成
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
