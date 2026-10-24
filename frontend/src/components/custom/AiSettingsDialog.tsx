import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Eye, EyeOff, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { api, type AiProviderInfo, type SearchProviderInfo } from '@/lib/api';
import { PROVIDER_FALLBACK, SEARCH_PROVIDER_FALLBACK, STYLE_OPTIONS, loadAiSettings, saveAiSettings, type AiSettings } from '@/lib/aiSettings';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function AiSettingsDialog({ open, onOpenChange }: Props) {
  const [settings, setSettings] = useState<AiSettings>(() => loadAiSettings());
  const [providers, setProviders] = useState<AiProviderInfo[]>([]);
  const [testing, setTesting] = useState(false);
  const [reveal, setReveal] = useState(false);
  const [remote, setRemote] = useState<{ provider: string; models: string[] } | null>(null);
  const [fetchingModels, setFetchingModels] = useState(false);
  const [searchProviders, setSearchProviders] = useState<SearchProviderInfo[]>([]);
  const [testingSearch, setTestingSearch] = useState(false);

  useEffect(() => {
    if (open) setSettings(loadAiSettings());
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    api.ai
      .listSearchProviders()
      .then((list) => {
        if (alive) setSearchProviders(list);
      })
      .catch(() => {
        if (alive) setSearchProviders([]);
      });
    api.ai
      .listProviders()
      .then((list) => {
        if (alive) setProviders(list);
      })
      .catch(() => {
        if (alive) toast.error('拿不到供应商列表，请确认后端已启动');
      });
    return () => {
      alive = false;
    };
  }, [open]);

  const options = providers.length > 0 ? providers : PROVIDER_FALLBACK;
  const current = options.find((item) => item.id === settings.provider) ?? options[0];
  const modelValue = settings.models[current.id] ?? '';
  const keyValue = settings.keys[current.id] ?? '';

  const setModel = (value: string) =>
    setSettings((prev) => ({ ...prev, models: { ...prev.models, [current.id]: value } }));

  const setKey = (value: string) =>
    setSettings((prev) => ({ ...prev, keys: { ...prev.keys, [current.id]: value } }));

  const handleFetchModels = async () => {
    setFetchingModels(true);
    try {
      const result = await api.ai.listModels({
        provider: current.id,
        apiKey: keyValue || undefined,
      });
      setRemote({ provider: current.id, models: result.models });
      toast.success(
        result.models.length > 0
          ? `拉到 ${result.models.length} 个模型`
          : '该供应商没有返回模型列表',
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '拉取模型失败');
    } finally {
      setFetchingModels(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      const result = await api.ai.ping({
        provider: current.id,
        model: modelValue || undefined,
        apiKey: keyValue || undefined,
      });
      toast.success(`连接正常（${result.model}）：${result.content}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '连接失败');
    } finally {
      setTesting(false);
    }
  };

  const handleSave = () => {
    saveAiSettings(settings);
    toast.success('AI 设置已保存');
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-baseline justify-between">
            <span>AI 生成设置</span>
            <span className="text-xs font-normal text-muted-foreground">v{__APP_VERSION__}</span>
          </DialogTitle>
          <DialogDescription>
            密钥只保存在本浏览器，随请求传给后端转发，不写数据库也不写日志。
            不勾「记住密钥」时，关闭标签页即失效。
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="ai-provider">供应商</Label>
            <Select
              value={current.id}
              onValueChange={(value) => setSettings((prev) => ({ ...prev, provider: value }))}
            >
              <SelectTrigger id="ai-provider">
                <SelectValue placeholder="选择平台" />
              </SelectTrigger>
              <SelectContent>
                {options.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.label}
                    {'configured' in item && !item.configured ? '（服务端未配密钥）' : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="ai-style">内容风格</Label>
            <Select
              value={settings.style}
              onValueChange={(value) => setSettings((prev) => ({ ...prev, style: value }))}
            >
              <SelectTrigger id="ai-style">
                <SelectValue placeholder="选择风格" />
              </SelectTrigger>
              <SelectContent>
                {STYLE_OPTIONS.map((option) => (
                  <SelectItem key={option.id} value={option.id}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {STYLE_OPTIONS.find((option) => option.id === settings.style)?.description}
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="ai-model">模型</Label>
              <button
                type="button"
                onClick={handleFetchModels}
                disabled={fetchingModels}
                className="flex cursor-pointer items-center gap-1 text-xs text-[var(--sp-primary)] hover:underline disabled:opacity-50"
              >
                {fetchingModels ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <RefreshCw className="h-3 w-3" />
                )}
                从平台拉取模型
              </button>
            </div>
            <Input
              id="ai-model"
              list="ai-model-options"
              value={modelValue}
              placeholder={`留空使用默认：${current.defaultModel}`}
              onChange={(event) => setModel(event.target.value)}
            />
            <datalist id="ai-model-options">
              {(remote && remote.provider === current.id ? remote.models : current.models).map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
            {remote && remote.provider === current.id && (
              <p className="text-xs text-muted-foreground">已从平台拉到 {remote.models.length} 个模型，点输入框选择</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="ai-key">API 密钥</Label>
            <div className="flex gap-2">
              <Input
                id="ai-key"
                type={reveal ? 'text' : 'password'}
                value={keyValue}
                placeholder={current.id === 'ollama' ? '本地 Ollama 不需要密钥' : '粘贴该平台的 API Key'}
                autoComplete="off"
                onChange={(event) => setKey(event.target.value)}
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={reveal ? '隐藏密钥' : '显示密钥'}
                onClick={() => setReveal((value) => !value)}
              >
                {reveal ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-md border p-3">
            <div className="space-y-0.5">
              <Label htmlFor="ai-refine">生成后视觉复核</Label>
              <p className="text-xs text-muted-foreground">
                {('vision' in current ? Boolean((current as { vision?: boolean }).vision) : true)
                  ? '把每页截图发回模型修正版面，会多一次逐页调用'
                  : (current as { visionHint?: string }).visionHint ?? '当前平台没有视觉能力，开启也会被跳过'}
              </p>
            </div>
            <Switch
              id="ai-refine"
              checked={settings.refine}
              onCheckedChange={(checked) => setSettings((prev) => ({ ...prev, refine: checked }))}
            />
          </div>

          <div className="flex items-center justify-between rounded-md border p-3">
            <div className="space-y-0.5">
              <Label htmlFor="ai-vision">当前模型支持看图</Label>
              <p className="text-xs text-muted-foreground">
                注册表没标记视觉能力的平台或自建网关可在这里手动开启，开启后二轮复核照常发送截图
              </p>
            </div>
            <Switch
              id="ai-vision"
              checked={settings.visionOverride}
              onCheckedChange={(checked) => setSettings((prev) => ({ ...prev, visionOverride: checked }))}
            />
          </div>

          <div className="space-y-3 rounded-md border p-3">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label htmlFor="ai-search">生成前联网检索</Label>
                <p className="text-xs text-muted-foreground">按大纲标题检索资料并入参考资料；检索失败不影响生成</p>
              </div>
              <Switch
                id="ai-search"
                checked={settings.search.enabled}
                onCheckedChange={(checked) =>
                  setSettings((prev) => ({ ...prev, search: { ...prev.search, enabled: checked } }))
                }
              />
            </div>

            {settings.search.enabled && (
              <>
                <Select
                  value={settings.search.provider}
                  onValueChange={(value) =>
                    setSettings((prev) => ({ ...prev, search: { ...prev.search, provider: value } }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="选择搜索源" />
                  </SelectTrigger>
                  <SelectContent>
                    {(searchProviders.length > 0 ? searchProviders : SEARCH_PROVIDER_FALLBACK).map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {(() => {
                  const list = searchProviders.length > 0 ? searchProviders : SEARCH_PROVIDER_FALLBACK;
                  const active = list.find((item) => item.id === settings.search.provider) ?? list[0];
                  return (
                    <p className="text-xs text-muted-foreground">
                      {active.freeNote} ·{' '}
                      <a href={active.docUrl} target="_blank" rel="noreferrer" className="text-[var(--sp-primary)] underline">
                        申请地址
                      </a>
                    </p>
                  );
                })()}
                <div className="flex gap-2">
                  <Input
                    type="password"
                    value={settings.search.keys[settings.search.provider] ?? ''}
                    placeholder="该搜索源的 API Key"
                    autoComplete="off"
                    onChange={(event) =>
                      setSettings((prev) => ({
                        ...prev,
                        search: {
                          ...prev.search,
                          keys: { ...prev.search.keys, [prev.search.provider]: event.target.value },
                        },
                      }))
                    }
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={testingSearch}
                    onClick={async () => {
                      setTestingSearch(true);
                      try {
                        const result = await api.ai.testSearch({
                          provider: settings.search.provider,
                          apiKey: settings.search.keys[settings.search.provider] || undefined,
                          query: '智能 PPT 生成',
                        });
                        toast.success(`检索正常，返回 ${result.hits.length} 条`);
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : '检索失败');
                      } finally {
                        setTestingSearch(false);
                      }
                    }}
                  >
                    {testingSearch && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    测试检索
                  </Button>
                </div>
              </>
            )}
          </div>

          <div className="flex items-center justify-between rounded-md border p-3">
            <div className="space-y-0.5">
              <Label htmlFor="ai-remember">记住密钥</Label>
              <p className="text-xs text-muted-foreground">关闭后仅在当前标签页内有效</p>
            </div>
            <Switch
              id="ai-remember"
              checked={settings.remember}
              onCheckedChange={(checked) => setSettings((prev) => ({ ...prev, remember: checked }))}
            />
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={handleTest} disabled={testing}>
            {testing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            测试连接
          </Button>
          <Button type="button" onClick={handleSave}>
            保存
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
