import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ChevronLeft, ChevronRight, Download, Loader2, Pencil } from 'lucide-react';
import type { Slide } from '@shared/types/api';
import { getTheme, themeContrast } from '@shared/lib/themes';
import { useWorkbench } from '@/hooks/useWorkbench';
import { exportPptx } from '@/lib/pptxExport';
import { loadTransitionPreset } from '@/lib/slideTransitions';
import AppShell from '@/components/custom/AppShell';
import OutlinePanel from '@/components/custom/OutlinePanel';
import ThemePanel from '@/components/custom/ThemePanel';
import SlidePreview from '@/components/custom/SlidePreview';
import SlideEditDialog from '@/components/custom/SlideEditDialog';
import PresentationMode from '@/components/custom/PresentationMode';

type Tab = 'outline' | 'preview' | 'style';

const TABS: { id: Tab; label: string }[] = [
  { id: 'outline', label: '大纲' },
  { id: 'preview', label: '预览' },
  { id: 'style', label: '样式' },
];

const SAMPLE_SLIDE: Slide = {
  id: 'sample',
  title: '行业增长趋势与市场规模',
  bullets: ['2025 年市场规模突破 120 亿人民币', '复合年增长率 (CAGR) 保持在 25% 以上', '企业级 AI 应用采纳率提升 150%'],
  contentType: 'T3',
  alternatives: ['T9'],
  confidence: 0.92,
  evidence: '示例页面',
  density: 'moderate',
  layout: null,
  edited: false,
};

const SAMPLE_OUTLINE = `一、市场背景与现状
1. 行业增长趋势
- 2025 年市场规模从 80 亿增长到 120 亿，同比增长 50%
- 复合年增长率保持在 25% 以上
2. 核心痛点分析
- 选模板耗时过长
- 逐页调版效率低
- 风格不统一
二、解决方案
1. 智能解析引擎
- 首先识别大纲层级，然后判断内容类型，最后匹配版式
2. 总结与下一步
- 总结：一键生成专业设计稿
- 下一步：导出 .pptx 并微调`;

function savedText(state: string, at: Date | null): string {
  if (state === 'saving') return '正在保存…';
  if (state === 'error') return '保存失败，点击重试';
  if (state === 'saved' && at) return `已自动保存 ${at.toLocaleTimeString('zh-CN', { hour12: false })}`;
  return '尚未保存';
}

const Index = () => {
  const [params] = useSearchParams();
  const wb = useWorkbench(params.get('project'));
  const [tab, setTab] = useState<Tab>('outline');
  const [editOpen, setEditOpen] = useState(false);
  const [presenting, setPresenting] = useState(false);
  const [exporting, setExporting] = useState(false);

  const theme = getTheme(wb.themeId);
  const hasSlides = wb.slides.length > 0;
  const idx = hasSlides ? Math.min(wb.current, wb.slides.length - 1) : 0;
  const slide = hasSlides ? wb.slides[idx] : SAMPLE_SLIDE;
  const total = hasSlides ? wb.slides.length : 1;
  const contrast = themeContrast(theme);
  const densityLabel = { sparse: '稀疏', moderate: '适中', dense: '密集' }[slide.density];
  const densityPct = { sparse: 30, moderate: 65, dense: 95 }[slide.density];

  const handleExport = async () => {
    if (!hasSlides) {
      toast.error('请先解析大纲再导出');
      return;
    }
    setExporting(true);
    try {
      const file = await exportPptx(wb.name, wb.slides, theme, wb.aspect, loadTransitionPreset().pptxKind);
      await wb.setExported();
      toast.success(`已导出 ${file}`);
    } catch {
      toast.error('导出失败，请稍后重试');
    } finally {
      setExporting(false);
    }
  };

  const actions = (
    <button
      type="button"
      onClick={handleExport}
      disabled={exporting || wb.generating || wb.loading}
      className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md bg-[var(--sp-primary)] px-3 text-sm font-semibold text-white shadow-md transition-all hover:opacity-90 disabled:opacity-60 sm:px-4"
    >
      {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4 sm:hidden" />}
      导出 .pptx
    </button>
  );

  const footer = (
    <footer className="flex min-h-8 items-center justify-between gap-3 bg-[var(--sp-secondary)] px-4 py-1 text-[10px] text-white/60">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex shrink-0 items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--sp-success)]" />
          系统就绪
        </span>
        <label className="flex min-w-0 items-center gap-1">
          <span className="shrink-0">项目:</span>
          <input
            value={wb.name}
            onChange={(e) => wb.rename(e.target.value)}
            aria-label="项目名称"
            className="min-w-0 flex-1 truncate border-b border-transparent bg-transparent text-white/80 outline-none focus:border-white/40"
          />
        </label>
      </div>
      <button type="button" disabled={wb.saveState !== 'error'} onClick={() => void wb.save()} className="shrink-0 disabled:cursor-default">{savedText(wb.saveState, wb.lastSavedAt)}</button>
    </footer>
  );

  return (
    <AppShell actions={actions} footer={footer}>
      <div className="flex min-h-0 w-full flex-col lg:flex-row">
        <div className="flex shrink-0 border-b border-[var(--sp-border)] bg-white lg:hidden">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-11 flex-1 cursor-pointer text-sm font-medium ${tab === t.id ? 'border-b-2 border-[var(--sp-primary)] text-[var(--sp-primary)]' : 'text-[var(--sp-muted)]'}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <aside className={`${tab === 'outline' ? 'flex' : 'hidden'} min-h-0 w-full flex-1 border-r border-[var(--sp-border)] lg:flex lg:w-80 lg:flex-none`}>
          <div className="h-full w-full">
            <OutlinePanel wb={wb} />
          </div>
        </aside>

        <section className={`${tab === 'preview' ? 'flex' : 'hidden'} min-h-0 min-w-0 flex-1 flex-col items-center overflow-y-auto bg-[var(--sp-bg)] p-4 lg:flex lg:p-8`}>
          {wb.loading ? (
            <div className="flex flex-1 items-center gap-2 text-sm text-[var(--sp-muted)]">
              <Loader2 className="h-4 w-4 animate-spin" />
              正在载入项目…
            </div>
          ) : (
            <>
              <div className="mb-4 flex w-full max-w-4xl items-center justify-between gap-2 rounded-2xl border border-[var(--sp-border)] bg-white p-2 shadow-sm">
                <div className="flex items-center gap-1">
                  <button type="button" aria-label="上一页" disabled={idx === 0} onClick={() => wb.setCurrent(idx - 1)} className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-md text-[var(--sp-muted)] hover:bg-[var(--sp-bg)] disabled:opacity-30">
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="px-2 text-xs font-medium">第 {idx + 1} / {total} 页</span>
                  <button type="button" aria-label="下一页" disabled={idx >= total - 1} onClick={() => wb.setCurrent(idx + 1)} className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-md text-[var(--sp-muted)] hover:bg-[var(--sp-bg)] disabled:opacity-30">
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" disabled={wb.generating} onClick={wb.toggleAspect} title="切换画布比例" className="min-h-10 cursor-pointer rounded-md border border-[var(--sp-border)] px-3 text-xs font-medium hover:bg-[var(--sp-bg)] disabled:opacity-50">
                    {wb.aspect}
                  </button>
                  <button
                    type="button"
                    onClick={() => (hasSlides ? setPresenting(true) : toast.error('请先解析大纲'))}
                    className="min-h-10 cursor-pointer rounded-md bg-[var(--sp-primary)]/10 px-3 text-xs font-medium text-[var(--sp-primary)] hover:bg-[var(--sp-primary)]/20"
                  >
                    演示模式
                  </button>
                </div>
              </div>

              <div className="group relative w-full max-w-4xl overflow-hidden rounded-sm border border-[var(--sp-border)] shadow-2xl">
                <SlidePreview slide={slide} theme={theme} aspect={wb.aspect} index={idx} total={total} showWarnings />
                {hasSlides && (
                  <div className="pointer-events-none absolute inset-0 flex items-end justify-center pb-3 opacity-100 transition-all lg:items-center lg:pb-0 lg:opacity-0 lg:group-hover:bg-black/5 lg:group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={() => setEditOpen(true)}
                      disabled={wb.generating}
                      className="pointer-events-auto flex min-h-10 cursor-pointer items-center gap-2 rounded-full bg-white px-4 text-xs font-bold text-[var(--sp-secondary)] shadow-xl transition-transform hover:scale-105 sm:px-6 sm:text-sm"
                    >
                      <Pencil className="h-4 w-4" />
                      编辑本页内容
                    </button>
                  </div>
                )}
              </div>

              {!hasSlides && (
                <div className="mt-4 flex w-full max-w-4xl flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-[var(--sp-border)] bg-white p-4 text-sm text-[var(--sp-muted)]">
                  <span>这是示例页面。粘贴大纲并点击「解析大纲」即可生成你自己的设计稿。</span>
                  <button
                    type="button"
                    onClick={() => {
                      wb.changeOutline(SAMPLE_OUTLINE);
                      setTab('outline');
                    }}
                    className="min-h-10 cursor-pointer rounded-md border border-[var(--sp-border)] px-3 text-xs font-medium text-[var(--sp-primary)] hover:bg-[var(--sp-bg)]"
                  >
                    载入示例大纲
                  </button>
                </div>
              )}

              <div className="mt-6 grid w-full max-w-4xl grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
                <div className="rounded-2xl border border-[var(--sp-border)] bg-white p-4 shadow-sm">
                  <div className="mb-1 text-[10px] font-bold uppercase text-[var(--sp-muted)]">内容密度</div>
                  <div className="flex items-center gap-2">
                    <span className="text-lg font-bold text-[var(--sp-success)]">{densityLabel}</span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--sp-border)]">
                      <div className="h-full bg-[var(--sp-success)]" style={{ width: `${densityPct}%` }} />
                    </div>
                  </div>
                </div>
                <div className="rounded-2xl border border-[var(--sp-border)] bg-white p-4 shadow-sm">
                  <div className="mb-1 text-[10px] font-bold uppercase text-[var(--sp-muted)]">对比度校验</div>
                  <div className="flex items-center gap-2">
                    <span className={`text-lg font-bold ${Number(contrast) >= 4.5 ? 'text-[var(--sp-success)]' : 'text-[var(--sp-error)]'}`}>{Number(contrast) >= 4.5 ? '通过' : '未达标'}</span>
                    <span className="text-xs text-[var(--sp-muted)]">{contrast}:1 (AA)</span>
                  </div>
                </div>
                <div className="rounded-2xl border border-[var(--sp-border)] bg-white p-4 shadow-sm">
                  <div className="mb-1 text-[10px] font-bold uppercase text-[var(--sp-muted)]">AI 置信度</div>
                  <div className="flex items-center gap-2">
                    <span className="text-lg font-bold text-[var(--sp-primary)]">{Math.round(slide.confidence * 100)}%</span>
                    <span className="truncate text-xs text-[var(--sp-muted)]">{slide.confidence >= 0.6 ? '语义匹配精准' : '建议人工确认'}</span>
                  </div>
                </div>
              </div>
            </>
          )}
        </section>

        <aside className={`${tab === 'style' ? 'flex' : 'hidden'} min-h-0 w-full flex-1 border-l border-[var(--sp-border)] lg:flex lg:w-72 lg:flex-none`}>
          <div className="h-full w-full">
            <ThemePanel wb={wb} />
          </div>
        </aside>
      </div>

      {hasSlides && (
        <SlideEditDialog
          slide={slide}
          open={editOpen}
          onOpenChange={setEditOpen}
          onSave={(title, bullets) => {
            wb.patchSlide(slide.id, { title, bullets });
            setEditOpen(false);
            toast.success('已更新本页内容');
          }}
        />
      )}
      {presenting && hasSlides && (
        <PresentationMode slides={wb.slides} index={idx} theme={theme} aspect={wb.aspect} onIndex={wb.setCurrent} onClose={() => setPresenting(false)} />
      )}
    </AppShell>
  );
};

export default Index;
