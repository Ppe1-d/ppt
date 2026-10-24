import { useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import { Settings } from 'lucide-react';
import { Toaster } from '@/components/ui/sonner';
import AiSettingsDialog from '@/components/custom/AiSettingsDialog';

const VARS = {
  '--sp-primary': '#0A5CFF',
  '--sp-secondary': '#1E293B',
  '--sp-accent': '#7C3AED',
  '--sp-bg': '#F8FAFC',
  '--sp-border': '#E2E8F0',
  '--sp-muted': '#64748B',
  '--sp-success': '#10B981',
  '--sp-warning': '#F59E0B',
  '--sp-error': '#EF4444',
  background: '#F8FAFC',
  color: '#0F172A',
} as CSSProperties;

interface Props {
  actions?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}

function UnbuiltLink({ label, text }: { label: string; text: string }) {
  return (
    <a
      href="#/"
      data-omniflow-feature-status="unbuilt"
      onClick={(e) => {
        e.preventDefault();
        toast.info(text);
      }}
      className="hidden cursor-pointer transition-colors hover:text-[var(--sp-primary)] md:inline"
    >
      {label}
    </a>
  );
}

export default function AppShell({ actions, footer, children }: Props) {
  const { pathname } = useLocation();
  const [aiOpen, setAiOpen] = useState(false);
  return (
    <div className="flex h-dvh flex-col" style={VARS}>
      <nav className="sticky top-0 z-40 border-b border-[var(--sp-border)] bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-screen-2xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--sp-primary)] font-bold text-white">P</div>
            <span className="hidden text-xl font-bold tracking-tight text-[var(--sp-secondary)] sm:inline">
              智能PPT设计助手
            </span>
          </Link>
          <div className="flex items-center gap-3 sm:gap-6">
            <div className="flex items-center gap-4 text-sm font-medium text-[var(--sp-muted)]">
              <Link to="/projects" className={`transition-colors hover:text-[var(--sp-primary)] ${pathname === '/projects' ? 'text-[var(--sp-primary)]' : ''}`}>
                我的项目
              </Link>
              <UnbuiltLink label="品牌包" text="品牌包功能即将上线" />
              <UnbuiltLink label="模板库" text="模板库功能即将上线" />
            </div>
            <div className="hidden h-6 w-px bg-[var(--sp-border)] sm:block" />
            <button
              type="button"
              onClick={() => setAiOpen(true)}
              aria-label="AI 设置"
              title="AI 设置"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-[var(--sp-border)] text-[var(--sp-muted)] transition-colors hover:text-[var(--sp-primary)]"
            >
              <Settings className="h-4 w-4" />
            </button>
            {actions}
            <div className="hidden h-8 w-8 items-center justify-center rounded-full border border-[var(--sp-accent)]/30 bg-[var(--sp-accent)]/20 text-xs font-bold text-[var(--sp-accent)] sm:flex">SL</div>
          </div>
        </div>
      </nav>
      <main className="flex min-h-0 flex-1 overflow-hidden">{children}</main>
      {footer}
      <AiSettingsDialog open={aiOpen} onOpenChange={setAiOpen} />
      <Toaster />
    </div>
  );
}
