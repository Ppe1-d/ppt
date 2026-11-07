import { useRef } from 'react';
import { toast } from 'sonner';
import { ArrowDown, ArrowUp, Merge, Redo2, Scissors, Trash2, Undo2, Upload, Zap, Loader2 } from 'lucide-react';
import { TYPE_META } from '@shared/lib/slideRules';
import type { ContentTypeCode } from '@shared/types/api';
import type { Workbench } from '@/hooks/useWorkbench';
import { Textarea } from '@/components/ui/textarea';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';

const TYPE_CODES = Object.keys(TYPE_META) as ContentTypeCode[];

function confColor(c: number): string {
  if (c >= 0.8) return 'bg-[var(--sp-success)]';
  if (c >= 0.6) return 'bg-[var(--sp-warning)]';
  return 'bg-[var(--sp-error)]';
}

export default function OutlinePanel({ wb }: { wb: Workbench }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const chars = wb.outlineText.replace(/\s/g, '').length;
  const hasSection = wb.slides.some((s) => s.contentType === 'T1');

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/\.(txt|md)$/i.test(file.name)) {
      toast.error('暂仅支持 .txt / .md 文件，.docx 请先复制正文粘贴');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('文件超过 5 MB，请精简后重试');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => wb.changeOutline(String(reader.result || ''));
    reader.onerror = () => toast.error('文件读取失败，请尝试粘贴文本');
    reader.readAsText(file);
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-white">
      <div className="border-b border-[var(--sp-border)] p-4">
        <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--sp-secondary)]">大纲解析</h2>
        <p className="mt-1 text-xs text-[var(--sp-muted)]">粘贴或上传您的大纲内容</p>
      </div>
      <fieldset disabled={wb.generating || wb.loading} className="min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto p-4 disabled:opacity-60">
        <div className="relative">
          <Textarea
            id="outline-input"
            name="outline-input"
            rows={9}
            value={wb.outlineText}
            onChange={(e) => wb.changeOutline(e.target.value)}
            placeholder="在此输入 PPT 大纲..."
            className="resize-none bg-[var(--sp-bg)] pb-6 text-sm"
          />
          <div className="pointer-events-none absolute bottom-2 right-3 text-[10px] text-[var(--sp-muted)]">{chars.toLocaleString()} 字</div>
        </div>
        <div className="space-y-1">
          <label htmlFor="refs-input" className="text-xs font-medium text-[var(--sp-muted)]">
            参考资料（可选）
          </label>
          <Textarea
            id="refs-input"
            name="refs-input"
            rows={3}
            maxLength={6000}
            value={wb.references}
            onChange={(e) => wb.changeReferences(e.target.value)}
            placeholder="粘贴关键数据、案例或链接摘要；生成时优先采用这里的数字与说法"
            className="resize-none bg-[var(--sp-bg)] text-xs"
          />
        </div>
        <input ref={fileRef} type="file" accept=".txt,.md" className="hidden" onChange={onFile} />
        <div className="flex gap-2">
          <button
            type="button"
            onClick={wb.parse}
            disabled={wb.parsing || !wb.outlineText.trim()}
            className="flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-md bg-[var(--sp-secondary)] px-3 text-sm font-medium text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:opacity-50"
          >
            {wb.parsing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
            {wb.parsing ? '正在理解你的大纲…' : '解析大纲'}
          </button>
          <button type="button" onClick={() => fileRef.current?.click()} aria-label="上传大纲文件" className="flex min-h-11 w-11 cursor-pointer items-center justify-center rounded-md border border-[var(--sp-border)] text-[var(--sp-muted)] hover:bg-[var(--sp-bg)]">
            <Upload className="h-4 w-4" />
          </button>
        </div>
        {!wb.outlineText.trim() && <p className="-mt-2 text-[11px] text-[var(--sp-muted)]">请先输入大纲内容</p>}

        {wb.parseMeta && (
          <div className="rounded-md border border-[var(--sp-border)] bg-[var(--sp-bg)] p-2.5 text-[11px] text-[var(--sp-muted)]">
            <div className="flex items-center justify-between">
              <span>{wb.parseMeta.slideCount} 页 · 平均置信度 {Math.round(wb.parseMeta.confidenceAvg * 100)}%</span>
              <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${wb.parseMeta.provider === 'basic' ? 'bg-[var(--sp-warning)]/15 text-[var(--sp-warning)]' : 'bg-[var(--sp-primary)]/10 text-[var(--sp-primary)]'}`}>
                {wb.parseMeta.provider === 'basic' ? '基础模式' : '规则引擎'}
              </span>
            </div>
            {wb.parseMeta.warnings.map((w) => (
              <p key={w} className="mt-1.5 text-[var(--sp-warning)]">⚠ {w}</p>
            ))}
          </div>
        )}

        <div>
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-bold text-[var(--sp-muted)]">结构预览</span>
            <div className="flex items-center gap-1">
              <button type="button" aria-label="撤销" disabled={!wb.canUndo} onClick={wb.undo} className="flex h-8 w-8 cursor-pointer items-center justify-center rounded text-[var(--sp-muted)] hover:bg-[var(--sp-bg)] disabled:opacity-30">
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button type="button" aria-label="重做" disabled={!wb.canRedo} onClick={wb.redo} className="flex h-8 w-8 cursor-pointer items-center justify-center rounded text-[var(--sp-muted)] hover:bg-[var(--sp-bg)] disabled:opacity-30">
                <Redo2 className="h-3.5 w-3.5" />
              </button>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <button type="button" className="min-h-8 cursor-pointer px-1 text-[11px] text-[var(--sp-primary)] hover:underline">一键重排</button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>按标题层级重排？</AlertDialogTitle>
                    <AlertDialogDescription>将根据大纲文本的标题层级重建结构，当前的手动修正会被覆盖，但可以撤销。</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>取消</AlertDialogCancel>
                    <AlertDialogAction onClick={wb.rebuild}>确认重排</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>

          {wb.slides.length === 0 ? (
            <div className="rounded-md border border-dashed border-[var(--sp-border)] p-6 text-center text-xs text-[var(--sp-muted)]">解析后将在这里显示章节 → 页面 的结构树</div>
          ) : (
            <ul className="space-y-1">
              {wb.slides.map((s, i) => {
                const active = i === wb.current;
                const isSection = s.contentType === 'T1';
                const nested = hasSection && !isSection;
                return (
                  <li key={s.id} className={nested ? 'ml-4 border-l-2 border-[var(--sp-border)] pl-3' : ''}>
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => wb.setCurrent(i)}
                      onKeyDown={(e) => e.key === 'Enter' && wb.setCurrent(i)}
                      className={`flex min-h-9 cursor-pointer items-center gap-2 rounded px-2 py-1.5 ${active ? 'border border-[var(--sp-primary)]/20 bg-[var(--sp-primary)]/5' : 'border border-transparent hover:bg-[var(--sp-bg)]'}`}
                    >
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${confColor(s.confidence)}`} title={`置信度 ${Math.round(s.confidence * 100)}%`} />
                      <span className="w-6 shrink-0 text-[10px] font-bold text-[var(--sp-primary)]">{isSection ? 'S' : 'P'}{i + 1}</span>
                      <span className={`min-w-0 flex-1 truncate text-xs ${isSection ? 'font-semibold' : ''}`}>{s.title || '未命名'}</span>
                      {s.edited && <span className="shrink-0 rounded bg-[var(--sp-accent)]/10 px-1 py-0.5 text-[8px] font-bold text-[var(--sp-accent)]">已修正</span>}
                      {s.confidence < 0.6 && <span className="shrink-0 rounded bg-[var(--sp-warning)]/10 px-1 py-0.5 text-[8px] font-bold text-[var(--sp-warning)]">需确认</span>}
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button type="button" onClick={(e) => e.stopPropagation()} className="shrink-0 cursor-pointer rounded bg-[var(--sp-primary)]/10 px-1.5 py-0.5 text-[9px] font-bold text-[var(--sp-primary)]">
                            {s.contentType} {TYPE_META[s.contentType].short}
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {[...s.alternatives, ...TYPE_CODES.filter((t) => t !== s.contentType && !s.alternatives.includes(t))].map((t) => (
                            <DropdownMenuItem key={t} onClick={() => wb.retype(s.id, t)}>
                              {t} {TYPE_META[t].name}
                              {s.alternatives.includes(t) ? ' · 备选' : ''}
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                    {active && (
                      <div className="mt-1 flex flex-wrap items-center gap-1 pl-2">
                        <button type="button" aria-label="上移" disabled={i === 0} onClick={() => wb.moveSlide(s.id, -1)} className="flex h-8 w-8 cursor-pointer items-center justify-center rounded border border-[var(--sp-border)] disabled:opacity-30"><ArrowUp className="h-3.5 w-3.5" /></button>
                        <button type="button" aria-label="下移" disabled={i === wb.slides.length - 1} onClick={() => wb.moveSlide(s.id, 1)} className="flex h-8 w-8 cursor-pointer items-center justify-center rounded border border-[var(--sp-border)] disabled:opacity-30"><ArrowDown className="h-3.5 w-3.5" /></button>
                        <button type="button" aria-label="合并下一页" disabled={i === wb.slides.length - 1} onClick={() => wb.mergeNext(s.id)} className="flex h-8 w-8 cursor-pointer items-center justify-center rounded border border-[var(--sp-border)] disabled:opacity-30"><Merge className="h-3.5 w-3.5" /></button>
                        <button type="button" aria-label="拆分本页" disabled={s.bullets.length < 2} onClick={() => wb.splitSlide(s.id)} className="flex h-8 w-8 cursor-pointer items-center justify-center rounded border border-[var(--sp-border)] disabled:opacity-30"><Scissors className="h-3.5 w-3.5" /></button>
                        <button type="button" aria-label="删除本页" onClick={() => wb.deleteSlide(s.id)} className="flex h-8 w-8 cursor-pointer items-center justify-center rounded border border-[var(--sp-error)]/30 text-[var(--sp-error)]"><Trash2 className="h-3.5 w-3.5" /></button>
                        <p className="w-full pr-2 text-[10px] leading-snug text-[var(--sp-muted)]">{s.evidence}</p>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </fieldset>
    </div>
  );
}
