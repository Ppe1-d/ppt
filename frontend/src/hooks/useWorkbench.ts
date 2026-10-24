import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import type { AspectRatio, ContentTypeCode, LayoutId, ParseMeta, ProjectInput, ProjectStatus, Slide } from '@shared/types/api';
import { parseOutline } from '@shared/lib/outlineParser';
import { computeDensity, computeMetrics, newId } from '@shared/lib/slideRules';
import { DEFAULT_THEME_ID, contrastRatio, getTheme } from '@shared/lib/themes';
import { api } from '@/lib/api';
import { aiCredentials, loadAiSettings } from '@/lib/aiSettings';
import { captureSlides } from '@/lib/captureSlides';

interface HistState {
  slides: Slide[];
  past: Slide[][];
  future: Slide[][];
}

type HistAction =
  | { type: 'apply'; fn: (s: Slide[]) => Slide[] }
  | { type: 'replace'; slides: Slide[] }
  | { type: 'streamBegin' }
  | { type: 'streamSet'; slides: Slide[] }
  | { type: 'undo' }
  | { type: 'redo' };

function histReducer(state: HistState, action: HistAction): HistState {
  switch (action.type) {
    case 'apply':
      return { slides: action.fn(state.slides), past: [...state.past.slice(-29), state.slides], future: [] };
    case 'replace':
      return { slides: action.slides, past: [], future: [] };
    // 流式生成开始时记一次历史，之后每来一页只覆盖当前内容，避免撤销栈被逐页刷屏
    case 'streamBegin':
      return { slides: [], past: [...state.past.slice(-29), state.slides], future: [] };
    case 'streamSet':
      return { ...state, slides: action.slides };
    case 'undo': {
      if (state.past.length === 0) return state;
      const prev = state.past[state.past.length - 1];
      return { slides: prev, past: state.past.slice(0, -1), future: [state.slides, ...state.future] };
    }
    case 'redo': {
      if (state.future.length === 0) return state;
      return { slides: state.future[0], past: [...state.past, state.slides], future: state.future.slice(1) };
    }
    default:
      return state;
  }
}

export interface QualityReport {
  pages: number;
  avgFill: number;
  overflowCount: number;
  blankCount: number;
  contrast: number;
  contrastOk: boolean;
  splitCount: number;
}

export type SaveState = 'idle' | 'saving' | 'saved' | 'error';
const DEFAULT_NAME = '未命名项目';

export function useWorkbench(paramId: string | null) {
  const navigate = useNavigate();
  const [hist, dispatch] = useReducer(histReducer, { slides: [], past: [], future: [] });
  const [projectId, setProjectId] = useState<string | null>(null);
  const [name, setName] = useState(DEFAULT_NAME);
  const [outlineText, setOutlineText] = useState('');
  const [references, setReferences] = useState('');
  const [sources, setSources] = useState<Array<{ title: string; url: string }>>([]);
  const [themeId, setThemeId] = useState(DEFAULT_THEME_ID);
  const [aspect, setAspect] = useState<AspectRatio>('16:9');
  const [status, setStatus] = useState<ProjectStatus>('draft');
  const [current, setCurrent] = useState(0);
  const [parseMeta, setParseMeta] = useState<ParseMeta | null>(null);
  const [parsing, setParsing] = useState(false);
  const [loading, setLoading] = useState(Boolean(paramId));
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [dirty, setDirty] = useState(0);
  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [report, setReport] = useState<QualityReport | null>(null);

  const projectIdRef = useRef<string | null>(null);
  const savingRef = useRef(false);
  const pendingRef = useRef(false);
  const cancelRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const latest = useRef({ name, outlineText, slides: hist.slides, themeId, aspect, status });

  useEffect(() => {
    latest.current = { name, outlineText, slides: hist.slides, themeId, aspect, status };
  });

  const markDirty = useCallback(() => setDirty((d) => d + 1), []);

  const edit = useCallback(
    (fn: (s: Slide[]) => Slide[]) => {
      dispatch({ type: 'apply', fn });
      markDirty();
    },
    [markDirty]
  );

  const save = useCallback(async () => {
    const s = latest.current;
    if (s.slides.length === 0 && !s.outlineText.trim()) return;
    if (savingRef.current) {
      pendingRef.current = true;
      return;
    }
    savingRef.current = true;
    setSaveState('saving');
    const input: ProjectInput = {
      name: s.name.trim() || DEFAULT_NAME,
      outlineText: s.outlineText,
      slides: s.slides,
      themeId: s.themeId,
      aspect: s.aspect,
      status: s.status,
      sources,
    };
    try {
      if (projectIdRef.current) {
        await api.updateProject(projectIdRef.current, input);
      } else {
        const created = await api.createProject(input);
        projectIdRef.current = created.id;
        setProjectId(created.id);
        navigate(`/?project=${created.id}`, { replace: true });
      }
      setSaveState('saved');
      setLastSavedAt(new Date());
    } catch {
      setSaveState('error');
    } finally {
      savingRef.current = false;
      if (pendingRef.current) {
        pendingRef.current = false;
        setDirty((d) => d + 1);
      }
    }
  }, [navigate]);

  useEffect(() => {
    if (dirty === 0) return;
    const t = setTimeout(() => {
      void save();
    }, 1200);
    return () => clearTimeout(t);
  }, [dirty, save]);

  useEffect(() => {
    if (!paramId || paramId === projectIdRef.current) return;
    let alive = true;
    api
      .getProject(paramId)
      .then((p) => {
        if (!alive) return;
        projectIdRef.current = p.id;
        setProjectId(p.id);
        setName(p.name);
        setOutlineText(p.outlineText);
        setThemeId(p.themeId);
        setAspect(p.aspect);
        setStatus(p.status);
        setSources(p.sources ?? []);
        setCurrent(0);
        dispatch({ type: 'replace', slides: p.slides });
        setSaveState('saved');
        setLastSavedAt(new Date(p.updatedAt));
      })
      .catch(() => {
        if (!alive) return;
        toast.error('未找到该项目，已为你新建工作区');
        navigate('/', { replace: true });
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [paramId, navigate]);

  const parse = useCallback(async () => {
    if (!outlineText.trim()) {
      toast.error('请先输入大纲内容');
      return;
    }
    setParsing(true);
    let result;
    try {
      result = await api.parseOutline(outlineText);
    } catch {
      result = parseOutline(outlineText);
      result.meta.provider = 'basic';
      toast.warning('解析服务暂不可用，已切换到基础模式');
    }
    edit(() => result.slides);
    setParseMeta(result.meta);
    setCurrent(0);
    setStatus('draft');
    if (name === DEFAULT_NAME && result.slides[0]) setName(result.slides[0].title.slice(0, 40));
    setParsing(false);
    if (result.slides.length === 0) toast.error('未识别到有效内容，请检查大纲');
    else toast.success(`解析完成，共识别 ${result.slides.length} 页`);
  }, [outlineText, name, edit]);

  const patchSlide = useCallback(
    (id: string, patch: Partial<Slide>, manual = true) => {
      edit((list) =>
        list.map((s) => {
          if (s.id !== id) return s;
          const next = { ...s, ...patch };
          if (patch.bullets || patch.title !== undefined) next.density = computeDensity(next.title, next.bullets);
          if (manual) next.edited = true;
          return next;
        })
      );
    },
    [edit]
  );

  const moveSlide = useCallback(
    (id: string, dir: -1 | 1) => {
      edit((list) => {
        const i = list.findIndex((s) => s.id === id);
        const j = i + dir;
        if (i < 0 || j < 0 || j >= list.length) return list;
        const copy = [...list];
        [copy[i], copy[j]] = [copy[j], copy[i]];
        return copy.map((s, k) => (k === j ? { ...s, edited: true } : s));
      });
      setCurrent((c) => Math.max(0, c + dir));
    },
    [edit]
  );

  const deleteSlide = useCallback(
    (id: string) => {
      edit((list) => list.filter((s) => s.id !== id));
      setCurrent((c) => Math.max(0, Math.min(c, hist.slides.length - 2)));
    },
    [edit, hist.slides.length]
  );

  const mergeNext = useCallback(
    (id: string) => {
      edit((list) => {
        const i = list.findIndex((s) => s.id === id);
        if (i < 0 || i >= list.length - 1) return list;
        const a = list[i];
        const b = list[i + 1];
        const bullets = [...a.bullets, b.title, ...b.bullets];
        const merged = { ...a, bullets, density: computeDensity(a.title, bullets), edited: true };
        return [...list.slice(0, i), merged, ...list.slice(i + 2)];
      });
    },
    [edit]
  );

  const splitSlide = useCallback(
    (id: string) => {
      edit((list) => {
        const i = list.findIndex((s) => s.id === id);
        if (i < 0 || list[i].bullets.length < 2) return list;
        const s = list[i];
        const half = Math.ceil(s.bullets.length / 2);
        const first = { ...s, bullets: s.bullets.slice(0, half), edited: true };
        const second = { ...s, id: newId(), title: `${s.title}（续）`, bullets: s.bullets.slice(half), edited: true };
        first.density = computeDensity(first.title, first.bullets);
        second.density = computeDensity(second.title, second.bullets);
        return [...list.slice(0, i), first, second, ...list.slice(i + 1)];
      });
    },
    [edit]
  );

  const retype = useCallback(
    (id: string, type: ContentTypeCode) => {
      edit((list) =>
        list.map((s) =>
          s.id !== id || s.contentType === type
            ? s
            : { ...s, contentType: type, alternatives: [s.contentType, ...s.alternatives.filter((t) => t !== type)], edited: true, evidence: '用户手动指定类型' }
        )
      );
    },
    [edit]
  );

  const setLayout = useCallback((id: string, layout: LayoutId | null) => patchSlide(id, { layout }), [patchSlide]);

  const rebuild = useCallback(() => {
    if (!outlineText.trim()) {
      toast.error('请先输入大纲内容');
      return;
    }
    const result = parseOutline(outlineText);
    edit(() => result.slides);
    setParseMeta(result.meta);
    setCurrent(0);
    toast.success('已按标题层级重排，可撤销');
  }, [outlineText, edit]);

  const undo = useCallback(() => {
    dispatch({ type: 'undo' });
    markDirty();
  }, [markDirty]);
  const redo = useCallback(() => {
    dispatch({ type: 'redo' });
    markDirty();
  }, [markDirty]);

  const applyTheme = useCallback(
    (id: string) => {
      setThemeId(id);
      markDirty();
      toast.success(`已应用主题「${getTheme(id).name}」`);
    },
    [markDirty]
  );

  const toggleAspect = useCallback(() => {
    setAspect((a) => (a === '16:9' ? '4:3' : '16:9'));
    markDirty();
  }, [markDirty]);

  const changeReferences = useCallback((next: string) => setReferences(next), []);

  const changeOutline = useCallback(
    (v: string) => {
      setOutlineText(v);
      markDirty();
    },
    [markDirty]
  );

  const rename = useCallback(
    (v: string) => {
      setName(v);
      markDirty();
    },
    [markDirty]
  );

  const cancelGenerate = useCallback(() => {
    cancelRef.current = true;
    abortRef.current?.abort();
  }, []);

  const generate = useCallback(async () => {
    if (hist.slides.length === 0) {
      toast.error('请先解析大纲');
      return;
    }
    cancelRef.current = false;
    abortRef.current = new AbortController();
    setGenerating(true);
    setProgress(0);

    const collected: Slide[] = [];
    const warnings: string[] = [];
    let began = false;
    let model = '';
    let durationMs = 0;
    let failure = '';

    const track = (slides: Slide[]) => {
      if (!began) {
        dispatch({ type: 'streamBegin' });
        began = true;
      }
      dispatch({ type: 'streamSet', slides });
    };

    try {
      await api.ai.generateSlidesStream(
        { ...aiCredentials(), outlineText: latest.current.outlineText, references, aspect },
        {
          onSlide: (slide) => {
            collected.push(slide);
            track([...collected]);
            setProgress(collected.length);
          },
          onWarning: (message) => warnings.push(message),
          onSources: (hits) => {
            setSources(hits);
            toast.info(`联网检索到 ${hits.length} 条资料`);
          },
          onDone: (info) => {
            model = info.model;
            durationMs = info.durationMs;
          },
        },
        abortRef.current.signal,
      );
    } catch (err) {
      failure = err instanceof Error ? err.message : String(err);
    }

    if (cancelRef.current) {
      setGenerating(false);
      toast.info(
        collected.length > 0
          ? `已中断，保留已生成的 ${collected.length} 页`
          : '已中断生成，页面未改动',
      );
      return;
    }

    const base = collected.length > 0 ? collected : hist.slides;
    if (collected.length === 0) {
      toast.warning(`AI 生成失败，已回退本地规则：${failure}。可在右上角齿轮里检查密钥与风格设置`);
    } else {
      toast.success(
        `AI 生成 ${collected.length} 页（${model}${durationMs > 0 ? `，${(durationMs / 1000).toFixed(1)}s` : ''}）`,
      );
    }
    if (warnings.length > 0) {
      toast.warning(warnings[0] + (warnings.length > 1 ? ` 等 ${warnings.length} 条调整` : ''));
    }

    let splitCount = 0;
    const result: Slide[] = [];
    for (const s of base) {
      if (s.bullets.length >= 2 && computeMetrics(s, aspect).overflow) {
        const half = Math.ceil(s.bullets.length / 2);
        const a = { ...s, bullets: s.bullets.slice(0, half) };
        const b = { ...s, id: newId(), title: `${s.title}（续）`, bullets: s.bullets.slice(half) };
        a.density = computeDensity(a.title, a.bullets);
        b.density = computeDensity(b.title, b.bullets);
        result.push(a, b);
        splitCount++;
      } else {
        result.push(s);
      }
    }
    track(result);
    setProgress(result.length);

    // 第二轮：把每页截图发回视觉模型，按补丁修正版面。失败或模型无视觉能力时静默保留初版。
    let finals = result;
    const settings = loadAiSettings();
    if (settings.refine) {
      try {
        const shots = await captureSlides(result, getTheme(themeId), aspect);
        const review = await api.ai.refine({ ...aiCredentials(settings), slides: result, images: shots });
        if (!review.skipped && review.patches.length > 0) {
          finals = result.map((slide, i) => {
            const patch = review.patches.find((item) => item.index === i);
            if (!patch) return slide;
            const next = { ...slide };
            if (patch.bullets && patch.bullets.length > 0) next.bullets = patch.bullets;
            if (patch.contentType) next.contentType = patch.contentType as Slide['contentType'];
            if (patch.layout !== undefined) next.layout = (patch.layout ?? null) as Slide['layout'];
            if (patch.graphic !== undefined) next.graphic = patch.graphic ?? null;
            next.density = computeDensity(next.title, next.bullets);
            return next;
          });
          track(finals);
          toast.success(
            `视觉复核修正了 ${review.patches.length} 页${review.model ? `（${review.model}）` : ''}`,
          );
        }
      } catch {
        // 静默保留初版：二轮失败不应影响已经生成好的页面
      }
    }

    const metrics = finals.map((s) => computeMetrics(s, aspect));
    const theme = getTheme(themeId);
    const contrast = Math.round(contrastRatio(theme.colors.text, theme.colors.background) * 10) / 10;
    setReport({
      pages: finals.length,
      avgFill: Math.round((metrics.reduce((sum, m) => sum + m.fill, 0) / Math.max(1, metrics.length)) * 100),
      overflowCount: metrics.filter((m) => m.overflow).length,
      blankCount: finals.filter((s) => !s.title.trim() && s.bullets.length === 0).length,
      contrast,
      contrastOk: contrast >= 4.5,
      splitCount,
    });
    setStatus('generated');
    markDirty();
    setGenerating(false);
  }, [hist.slides, aspect, themeId, markDirty, references]);

  const setExported = useCallback(async () => {
    setStatus('exported');
    if (!projectIdRef.current) {
      await save();
    }
    if (projectIdRef.current) {
      try {
        await api.markExported(projectIdRef.current);
      } catch {
        toast.warning('导出记录同步失败');
      }
    }
  }, [save]);

  return {
    slides: hist.slides,
    canUndo: hist.past.length > 0,
    canRedo: hist.future.length > 0,
    projectId,
    name,
    outlineText,
    references,
    sources,
    themeId,
    aspect,
    status,
    current,
    parseMeta,
    parsing,
    loading,
    saveState,
    lastSavedAt,
    generating,
    progress,
    report,
    setReport,
    setCurrent,
    changeOutline,
    changeReferences,
    rename,
    parse,
    patchSlide,
    moveSlide,
    deleteSlide,
    mergeNext,
    splitSlide,
    retype,
    setLayout,
    rebuild,
    undo,
    redo,
    applyTheme,
    toggleAspect,
    generate,
    cancelGenerate,
    setExported,
  };
}

export type Workbench = ReturnType<typeof useWorkbench>;
