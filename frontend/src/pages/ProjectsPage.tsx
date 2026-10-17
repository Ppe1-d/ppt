import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { FileText, Loader2, Plus, Trash2 } from 'lucide-react';
import type { ProjectStatus, ProjectSummary } from '@shared/types/api';
import { getTheme } from '@shared/lib/themes';
import { api } from '@/lib/api';
import AppShell from '@/components/custom/AppShell';
import { Input } from '@/components/ui/input';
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

const STATUS_LABEL: Record<ProjectStatus, string> = { draft: '草稿', generated: '已生成', exported: '已导出' };
const FILTERS: { id: ProjectStatus | 'all'; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'draft', label: '草稿' },
  { id: 'generated', label: '已生成' },
  { id: 'exported', label: '已导出' },
];

function fmt(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('zh-CN', { hour12: false });
}

export default function ProjectsPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ProjectStatus | 'all'>('all');
  const [toDelete, setToDelete] = useState<ProjectSummary | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    api
      .listProjects()
      .then((list) => {
        if (!alive) return;
        setItems(list);
        setError(null);
      })
      .catch((e: unknown) => {
        if (alive) setError(e instanceof Error ? e.message : '加载失败');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setLoading(true);
    setAttempt((a) => a + 1);
  }, []);

  const visible = useMemo(
    () => items.filter((p) => (filter === 'all' || p.status === filter) && p.name.toLowerCase().includes(query.trim().toLowerCase())),
    [items, filter, query]
  );

  const confirmDelete = async () => {
    if (!toDelete) return;
    const target = toDelete;
    setToDelete(null);
    try {
      await api.deleteProject(target.id);
      setItems((list) => list.filter((p) => p.id !== target.id));
      toast.success('项目已删除');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : '删除失败');
    }
  };

  return (
    <AppShell>
      <div className="w-full overflow-y-auto">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-[var(--sp-secondary)]">我的项目</h1>
              <p className="mt-1 text-sm text-[var(--sp-muted)]">所有项目都会自动保存，随时回来继续编辑。</p>
            </div>
            <Link to="/" className="inline-flex min-h-11 items-center gap-2 rounded-md bg-[var(--sp-primary)] px-4 text-sm font-semibold text-white hover:opacity-90">
              <Plus className="h-4 w-4" />
              新建项目
            </Link>
          </div>

          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="按名称搜索项目" className="bg-white sm:max-w-xs" />
            <div className="flex flex-wrap gap-1.5">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`min-h-9 cursor-pointer rounded-full px-3 text-xs font-medium ${filter === f.id ? 'bg-[var(--sp-primary)] text-white' : 'border border-[var(--sp-border)] bg-white text-[var(--sp-muted)] hover:bg-[var(--sp-bg)]'}`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6">
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-20 text-sm text-[var(--sp-muted)]">
                <Loader2 className="h-4 w-4 animate-spin" />
                正在加载项目…
              </div>
            ) : error ? (
              <div className="rounded-xl border border-[var(--sp-error)]/30 bg-white p-8 text-center">
                <p className="text-sm text-[var(--sp-error)]">{error}</p>
                <button type="button" onClick={retry} className="mt-3 min-h-10 cursor-pointer rounded-md border border-[var(--sp-border)] px-4 text-sm hover:bg-[var(--sp-bg)]">重试</button>
              </div>
            ) : visible.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--sp-border)] bg-white p-10 text-center">
                <FileText className="mx-auto h-8 w-8 text-[var(--sp-muted)]" />
                <p className="mt-3 text-sm text-[var(--sp-muted)]">{items.length === 0 ? '还没有项目，去工作台粘贴一份大纲开始吧。' : '没有符合条件的项目。'}</p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {visible.map((p) => {
                  const theme = getTheme(p.themeId);
                  return (
                    <div key={p.id} className="flex flex-col overflow-hidden rounded-xl border border-[var(--sp-border)] bg-white shadow-sm">
                      <button
                        type="button"
                        onClick={() => navigate(`/?project=${p.id}`)}
                        className="flex aspect-video w-full cursor-pointer flex-col justify-center gap-2 p-5 text-left"
                        style={{ background: theme.colors.background }}
                      >
                        <div style={{ width: 36, height: 4, borderRadius: 4, background: theme.colors.primary }} />
                        <span className="line-clamp-2 text-base font-bold" style={{ color: theme.colors.secondary }}>{p.firstTitle || p.name}</span>
                      </button>
                      <div className="flex flex-1 flex-col gap-2 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="min-w-0 truncate text-sm font-semibold">{p.name}</h3>
                          <span className="shrink-0 rounded bg-[var(--sp-primary)]/10 px-1.5 py-0.5 text-[10px] font-bold text-[var(--sp-primary)]">{STATUS_LABEL[p.status]}</span>
                        </div>
                        <p className="text-xs text-[var(--sp-muted)]">{p.slideCount} 页 · {theme.name} · 导出 {p.exportCount} 次</p>
                        <p className="text-[11px] text-[var(--sp-muted)]">最后编辑 {fmt(p.updatedAt)}</p>
                        <div className="mt-auto flex gap-2 pt-2">
                          <button type="button" onClick={() => navigate(`/?project=${p.id}`)} className="min-h-10 flex-1 cursor-pointer rounded-md bg-[var(--sp-secondary)] text-xs font-medium text-white hover:bg-black">继续编辑</button>
                          <button type="button" aria-label="删除项目" onClick={() => setToDelete(p)} className="flex min-h-10 w-10 cursor-pointer items-center justify-center rounded-md border border-[var(--sp-error)]/30 text-[var(--sp-error)] hover:bg-[var(--sp-error)]/5">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <AlertDialog open={toDelete !== null} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除项目？</AlertDialogTitle>
            <AlertDialogDescription>「{toDelete?.name}」将被永久删除，此操作无法撤销。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete}>确认删除</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppShell>
  );
}
