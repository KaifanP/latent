import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router";
import { SfIcon } from "@/components/icons/SfIcon";
import { cn } from "@/lib/utils";

const navClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    "flex items-center rounded-xl px-2.5 py-2 text-[15px] font-medium transition-all",
    isActive
      ? "bg-paper text-text-main shadow-[0_1px_2px_rgba(80,50,28,0.05),0_8px_18px_-14px_rgba(92,54,28,0.4)]"
      : "text-text-secondary hover:bg-white/55 hover:text-text-main",
  );

const dockClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    "flex min-w-[68px] flex-1 flex-col items-center gap-0.5 rounded-[22px] px-2 py-1.5 text-[11px] font-medium transition-colors",
    isActive
      ? "bg-white text-accent shadow-[0_1px_2px_rgba(90,72,60,0.06),0_8px_16px_-10px_rgba(90,72,60,0.28)]"
      : "text-text-secondary",
  );

export function AppShell() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const isImmersive = location.pathname.endsWith("/chat");

  return (
    <div className="flex h-screen overflow-hidden bg-transparent">
      {open && (
        <button
          type="button"
          className="fixed inset-0 z-20 bg-black/20 md:hidden"
          aria-label="关闭菜单"
          onClick={() => setOpen(false)}
        />
      )}
      <aside
        className={cn(
          "z-30 flex w-[232px] shrink-0 flex-col border-r border-[rgba(90,72,60,0.22)] px-3 py-4",
          "max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:bg-paper-sidebar max-md:transition-transform max-md:duration-300",
          isImmersive && "md:hidden",
          open ? "max-md:translate-x-0" : "max-md:-translate-x-full",
        )}
      >
        <div className="mb-6 px-2.5 pt-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/logo-mark.png"
              alt=""
              className="h-8 w-8 rounded-[8px]"
            />
            <h1 className="wordmark text-text-main">拾映</h1>
          </div>
        </div>
        <nav className="space-y-1" onClick={() => setOpen(false)}>
          <NavLink to="/import" className={navClass}>
            <SfIcon className="mr-3 h-[18px] w-[18px]">
              <path d="M4 6h16M4 12h16M4 18h10" />
            </SfIcon>
            收件箱
          </NavLink>
          <NavLink to="/topics" className={navClass}>
            <SfIcon className="mr-3 h-[18px] w-[18px]">
              <rect x="3" y="3" width="7" height="7" rx="1.5" />
              <rect x="14" y="3" width="7" height="7" rx="1.5" />
              <rect x="3" y="14" width="7" height="7" rx="1.5" />
              <rect x="14" y="14" width="7" height="7" rx="1.5" />
            </SfIcon>
            书架
          </NavLink>
          <NavLink to="/merge" className={navClass}>
            <SfIcon className="mr-3 h-[18px] w-[18px]">
              <path d="M8 4h8a2 2 0 0 1 2 2v14l-6-3-6 3V6a2 2 0 0 1 2-2z" />
            </SfIcon>
            工作台
          </NavLink>
          <div className="mt-4 px-2.5 pt-3">
            <p className="mb-1 text-[12px] font-medium text-text-secondary">更多</p>
          </div>
          <NavLink to="/trial" className={navClass}>
            <SfIcon className="mr-3 h-[18px] w-[18px]">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 16v-4" />
              <path d="M12 8h.01" />
            </SfIcon>
            试用说明
          </NavLink>
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="blur-nav flex items-center justify-between px-4 py-3 md:hidden">
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="flex h-9 w-9 items-center justify-center rounded-full text-text-main hover:bg-black/5"
              onClick={() => setOpen(true)}
              aria-label="打开菜单"
            >
              <SfIcon className="h-5 w-5">
                <line x1="4" y1="7" x2="20" y2="7" />
                <line x1="4" y1="12" x2="20" y2="12" />
                <line x1="4" y1="17" x2="14" y2="17" />
              </SfIcon>
            </button>
            <div className="flex items-center gap-2">
              <img
                src="/logo-mark.png"
                alt=""
                className="h-7 w-7 rounded-[8px]"
              />
              <span className="wordmark text-[22px]">拾映</span>
            </div>
          </div>
        </div>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col pb-28 md:pb-0">
          <Outlet />
        </div>
        <nav className="material-dock fixed inset-x-3 bottom-3 z-20 flex md:hidden">
          <NavLink to="/import" className={dockClass}>
            <SfIcon className="h-[18px] w-[18px]">
              <path d="M4 6h16M4 12h16M4 18h10" />
            </SfIcon>
            收件箱
          </NavLink>
          <NavLink to="/topics" className={dockClass}>
            <SfIcon className="h-[18px] w-[18px]">
              <rect x="3" y="3" width="7" height="7" rx="1.5" />
              <rect x="14" y="3" width="7" height="7" rx="1.5" />
              <rect x="3" y="14" width="7" height="7" rx="1.5" />
              <rect x="14" y="14" width="7" height="7" rx="1.5" />
            </SfIcon>
            书架
          </NavLink>
          <NavLink to="/merge" className={dockClass}>
            <SfIcon className="h-[18px] w-[18px]">
              <path d="M8 4h8a2 2 0 0 1 2 2v14l-6-3-6 3V6a2 2 0 0 1 2-2z" />
            </SfIcon>
            工作台
          </NavLink>
          <NavLink to="/trial" className={dockClass}>
            <SfIcon className="h-[18px] w-[18px]">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 16v-4" />
              <path d="M12 8h.01" />
            </SfIcon>
            说明
          </NavLink>
        </nav>
      </div>
    </div>
  );
}
