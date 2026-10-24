import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import type { Theme } from '@shared/lib/themes';
import { api, type ServerThemeTemplate } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';

const SCENES = ['business', 'academic', 'creative', 'minimal'] as const;

const EMPTY: Theme = {
  id: '',
  name: '',
  scene: 'business',
  reason: '',
  keywords: [],
  dataFriendly: true,
  colors: {
    primary: '#2563EB',
    secondary: '#1E293B',
    accent: '#7C3AED',
    background: '#F8FAFC',
    surface: '#FFFFFF',
    text: '#0F172A',
    textMuted: '#475569',
  },
  fonts: { title: 'Microsoft YaHei', body: 'Microsoft YaHei', stack: '"Microsoft YaHei", sans-serif' },
};

export default function AdminTemplatesPage() {
  const { user, logout } = useAuth();
  const [templates, setTemplates] = useState<ServerThemeTemplate[]>([]);
  const [draft, setDraft] = useState<Theme>(() => ({ ...EMPTY, colors: { ...EMPTY.colors } }));
  const [batch, setBatch] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    try {
      setTemplates(await api.templates.listThemes());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '加载失败');
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await api.templates.createTheme({
        ...draft,
        keywords: draft.keywords.length ? draft.keywords : [draft.name],
      });
      toast.success('模板已上传');
      setDraft({ ...EMPTY, colors: { ...EMPTY.colors } });
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '上传失败');
    } finally {
      setBusy(false);
    }
  };

  const importBatch = async () => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(batch);
    } catch {
      toast.error('JSON 解析失败，请检查格式');
      return;
    }
    const list = Array.isArray(parsed) ? parsed : [parsed];
    setBusy(true);
    let ok = 0;
    const failures: string[] = [];
    for (const item of list) {
      try {
        const theme = item as Theme;
        await api.templates.createTheme({
          ...theme,
          keywords: Array.isArray(theme.keywords) && theme.keywords.length > 0 ? theme.keywords : [theme.name],
        });
        ok += 1;
      } catch (err) {
        failures.push(`${(item as Theme)?.id ?? '?'}: ${err instanceof Error ? err.message : '失败'}`);
      }
    }
    setBusy(false);
    await refresh();
    if (ok > 0) toast.success(`导入成功 ${ok} 个`);
    if (failures.length > 0) toast.error(`${failures.length} 个失败：${failures.slice(0, 2).join('；')}`);
    if (failures.length === 0) setBatch('');
  };

  const colorField = (key: keyof Theme['colors'], label: string) => (
    <label key={key} className="flex items-center gap-2 text-xs text-[#475569]">
      <input
        type="color"
        value={draft.colors[key]}
        onChange={(e) => setDraft((prev) => ({ ...prev, colors: { ...prev.colors, [key]: e.target.value.toUpperCase() } }))}
        className="h-7 w-9 cursor-pointer rounded border border-[#E2E8F0]"
      />
      {label}
    </label>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] p-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold text-[#1E293B]">主题模板管理</h1>
            <p className="text-xs text-[#64748B]">管理员上传后，用户端主题面板会出现该模板（停用即隐藏）</p>
          </div>
          <div className="flex items-center gap-3 text-xs text-[#64748B]">
            <span>{user?.email}（{user?.role}）</span>
            <Link to="/" className="text-[#0A5CFF] hover:underline">返回工作台</Link>
            <button type="button" onClick={logout} className="cursor-pointer text-[#EF4444] hover:underline">退出</button>
          </div>
        </div>

        <div className="space-y-2 rounded-xl border border-[#E2E8F0] bg-white p-5">
          <p className="text-xs font-medium text-[#475569]">批量导入 JSON（单个对象或数组，字段同主题结构）</p>
          <textarea
            value={batch}
            onChange={(e) => setBatch(e.target.value)}
            rows={5}
            spellCheck={false}
            placeholder={`[{"id":"campus-green","name":"校园绿","scene":"academic","colors":{...},"fonts":{...}}]`}
            className="w-full resize-y rounded-md border border-[#E2E8F0] p-3 font-mono text-xs outline-none focus:border-[#0A5CFF]"
          />
          <button type="button" onClick={importBatch} disabled={busy || !batch.trim()}
            className="cursor-pointer rounded-md border border-[#0A5CFF] px-4 py-2 text-sm font-bold text-[#0A5CFF] disabled:opacity-50">
            {busy ? '导入中…' : '批量导入'}
          </button>
        </div>

        <form onSubmit={submit} className="grid gap-4 rounded-xl border border-[#E2E8F0] bg-white p-5 md:grid-cols-2">
          <label className="space-y-1 text-xs text-[#475569]">
            <span>模板 id（小写字母/数字/连字符）</span>
            <input required pattern="[a-z0-9-]{2,40}" value={draft.id} onChange={(e) => setDraft({ ...draft, id: e.target.value })}
              className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm outline-none focus:border-[#0A5CFF]" />
          </label>
          <label className="space-y-1 text-xs text-[#475569]">
            <span>名称</span>
            <input required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm outline-none focus:border-[#0A5CFF]" />
          </label>
          <label className="space-y-1 text-xs text-[#475569]">
            <span>场景</span>
            <select value={draft.scene} onChange={(e) => setDraft({ ...draft, scene: e.target.value as Theme['scene'] })}
              className="w-full cursor-pointer rounded-md border border-[#E2E8F0] px-3 py-2 text-sm">
              {SCENES.map((scene) => <option key={scene} value={scene}>{scene}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-xs text-[#475569]">
            <span>说明</span>
            <input value={draft.reason} onChange={(e) => setDraft({ ...draft, reason: e.target.value })}
              className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm outline-none focus:border-[#0A5CFF]" />
          </label>

          <div className="md:col-span-2">
            <p className="mb-2 text-xs font-medium text-[#475569]">配色</p>
            <div className="flex flex-wrap gap-3">
              {colorField('primary', '主色')}
              {colorField('secondary', '标题')}
              {colorField('accent', '强调')}
              {colorField('background', '背景')}
              {colorField('surface', '卡片')}
              {colorField('text', '正文')}
              {colorField('textMuted', '弱化')}
            </div>
          </div>

          <div className="md:col-span-2">
            <button type="submit" disabled={busy}
              className="cursor-pointer rounded-md bg-[#0A5CFF] px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
              {busy ? '上传中…' : '上传模板'}
            </button>
          </div>
        </form>

        <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
          <table className="w-full text-sm">
            <thead className="bg-[#F8FAFC] text-left text-xs text-[#64748B]">
              <tr><th className="px-4 py-2">模板</th><th className="px-4 py-2">场景</th><th className="px-4 py-2">配色</th><th className="px-4 py-2">状态</th><th className="px-4 py-2">操作</th></tr>
            </thead>
            <tbody>
              {templates.length === 0 && (
                <tr><td className="px-4 py-6 text-center text-xs text-[#94A3B8]" colSpan={5}>还没有上传模板</td></tr>
              )}
              {templates.map((record) => (
                <tr key={record.theme.id} className="border-t border-[#E2E8F0]">
                  <td className="px-4 py-2">{record.theme.name}<span className="ml-2 text-[10px] text-[#94A3B8]">{record.theme.id}</span></td>
                  <td className="px-4 py-2 text-xs">{record.theme.scene}</td>
                  <td className="px-4 py-2">
                    <div className="flex gap-1">
                      {[record.theme.colors.primary, record.theme.colors.background, record.theme.colors.accent, record.theme.colors.text].map((color) => (
                        <span key={color} className="h-4 w-4 rounded-sm border border-black/10" style={{ background: color }} />
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-2 text-xs">{record.enabled ? '启用' : '停用'}</td>
                  <td className="px-4 py-2">
                    <button type="button" className="mr-3 cursor-pointer text-xs text-[#0A5CFF] hover:underline"
                      onClick={async () => { await api.templates.setEnabled(record.theme.id, !record.enabled); await refresh(); }}>
                      {record.enabled ? '停用' : '启用'}
                    </button>
                    <button type="button" className="cursor-pointer text-xs text-[#EF4444] hover:underline"
                      onClick={async () => { await api.templates.removeTheme(record.theme.id); await refresh(); }}>
                      删除
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
