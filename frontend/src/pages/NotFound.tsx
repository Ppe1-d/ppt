import { Link } from 'react-router-dom';

const NotFound = () => (
  <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[#F8FAFC] px-6 text-center">
    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#0A5CFF] text-xl font-bold text-white">P</div>
    <h1 className="text-2xl font-bold text-[#1E293B]">页面不存在</h1>
    <p className="text-sm text-[#64748B]">你访问的地址没有对应内容，回到工作台继续制作吧。</p>
    <Link to="/" className="inline-flex min-h-11 items-center rounded-md bg-[#0A5CFF] px-5 text-sm font-semibold text-white hover:opacity-90">
      返回工作台
    </Link>
  </div>
);

export default NotFound;
