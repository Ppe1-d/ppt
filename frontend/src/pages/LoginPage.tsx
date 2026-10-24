import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';

export default function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result =
        mode === 'login'
          ? await api.auth.login({ email, password })
          : await api.auth.register({ email, password });
      login(result.token, result.user);
      toast.success(mode === 'login' ? '已登录' : `注册成功，当前角色：${result.user.role}`);
      navigate('/', { replace: true });
    } catch (err) {
      const base = err instanceof Error ? err.message : '操作失败';
      const message = /不正确|INVALID|401/.test(base) ? `${base}；如果还没有账号，请先切换到「注册」` : base;
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
        <div className="space-y-1">
          <h1 className="text-lg font-bold text-[#1E293B]">智能PPT设计助手</h1>
          <p className="text-xs text-[#64748B]">
            {mode === 'login' ? '登录后项目会保存在你的账号下' : '首个注册的账号自动成为管理员'}
          </p>
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-[#475569]">邮箱</span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm outline-none focus:border-[#0A5CFF]"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-[#475569]">密码（至少 8 位）</span>
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm outline-none focus:border-[#0A5CFF]"
          />
        </label>

        {error && (
          <p className="rounded-md bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]">{error}</p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="w-full cursor-pointer rounded-md bg-[#0A5CFF] py-2.5 text-sm font-bold text-white disabled:opacity-50"
        >
          {busy ? '处理中…' : mode === 'login' ? '登录' : '注册'}
        </button>

        <button
          type="button"
          onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
          className="w-full cursor-pointer text-xs text-[#0A5CFF] hover:underline"
        >
          {mode === 'login' ? '没有账号？点这里注册（首个账号自动成为管理员）' : '已有账号？登录'}
        </button>
      </form>
    </div>
  );
}
