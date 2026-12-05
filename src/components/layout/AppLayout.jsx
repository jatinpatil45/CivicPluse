import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Compass,
  LayoutDashboard,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  PlusCircle,
  ShieldCheck,
  User,
  UserPlus,
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { getInitials } from "../../utils/formatters.js";
import { BrandLogo } from "./BrandLogo.jsx";
import { ConfirmDialog } from "../common/ConfirmDialog.jsx";

export function AppLayout() {
  const { user, profile, isAuthenticated, isAdmin, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    function onKeyDown(e) {
      if (e.key === "Escape") setMobileOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const displayName = profile?.name || user?.displayName || "Citizen";

  const navItems = [
    ...(isAuthenticated
      ? [{ label: "Dashboard", to: "/dashboard", icon: LayoutDashboard }]
      : []),
    ...(isAdmin
      ? [{ label: "Admin Dashboard", to: "/admin", icon: ShieldCheck }]
      : []),
    { label: "Report Issue", to: "/report", icon: PlusCircle },
    { label: "Explore Issues", to: "/explore", icon: Compass },
    { label: "Issue Map", to: "/map", icon: MapPin },
    ...(isAuthenticated
      ? [{ label: "My Profile", to: "/profile", icon: User }]
      : []),
  ];

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
      setLogoutDialogOpen(false);
      toast.success("You have been signed out.", "Signed out");
      navigate("/", { replace: true });
    } catch (error) {
      toast.error(error?.message || "Failed to sign out.");
    } finally {
      setLoggingOut(false);
    }
  }

  const renderNavLinks = (onNavigate) => (
    <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Primary navigation">
      {navItems.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                isActive
                  ? "bg-gradient-to-r from-teal-500/25 to-cyan-500/15 text-teal-300 shadow-inner ring-1 ring-teal-400/30"
                  : "text-slate-300 hover:bg-white/5 hover:text-white"
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="truncate">{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );

  const renderSidebarFooter = (onNavigate) => (
    <div className="border-t border-white/10 p-3.5">
      {isAuthenticated ? (
        <div className="space-y-2.5">
          <Link
            to="/profile"
            onClick={onNavigate}
            className="flex items-center gap-3 rounded-xl bg-white/5 p-2.5 transition hover:bg-white/10"
          >
            {profile?.photoURL ? (
              <img
                src={profile.photoURL}
                alt={displayName}
                className="h-9 w-9 shrink-0 rounded-full object-cover ring-2 ring-teal-400/40"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-500/20 text-xs font-bold text-teal-300 ring-1 ring-teal-400/30">
                {getInitials(displayName)}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-white">
                {displayName}
              </p>
              <p className="truncate text-[11px] text-slate-400">
                {isAdmin ? "Administrator" : "Citizen"}
              </p>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => {
              onNavigate?.();
              setLogoutDialogOpen(true);
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-sm font-medium text-slate-300 transition hover:bg-rose-500/15 hover:text-rose-300"
          >
            <LogOut className="h-4 w-4" />
            <span>Logout</span>
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <Link
            to="/login"
            onClick={onNavigate}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-white/10"
          >
            <LogIn className="h-4 w-4" />
            <span>Sign In</span>
          </Link>
          <Link
            to="/register"
            onClick={onNavigate}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-500 px-3.5 py-2 text-sm font-semibold text-navy-950 transition hover:bg-teal-400"
          >
            <UserPlus className="h-4 w-4" />
            <span>Create Account</span>
          </Link>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F4F7FA]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[10000] focus:rounded-xl focus:bg-teal-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>

      {/* Desktop Dark Navy Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:fixed lg:inset-y-0 bg-navy-900 text-white border-r border-navy-800 shadow-xl z-30">
        <div className="flex h-16 items-center px-5 border-b border-white/10">
          <BrandLogo theme="light" to="/" />
        </div>
        {renderNavLinks()}
        {renderSidebarFooter()}
      </aside>

      {/* Mobile Top Header */}
      <div className="fixed inset-x-0 top-0 z-30 flex h-14 items-center justify-between bg-navy-900 px-4 text-white shadow-md lg:hidden">
        <BrandLogo theme="light" to="/" size="sm" />
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav-drawer"
          className="rounded-xl p-2 text-slate-200 hover:bg-white/10"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation backdrop"
            className="fixed inset-0 h-full w-full cursor-default bg-navy-950/70 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside
            id="mobile-nav-drawer"
            aria-label="Mobile navigation"
            className="fixed inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-navy-900 text-white shadow-2xl"
          >
            <div className="flex h-14 items-center justify-between border-b border-white/10 px-4">
              <BrandLogo theme="light" to="/" size="sm" />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavLinks(() => setMobileOpen(false))}
            {renderSidebarFooter(() => setMobileOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 lg:pl-64 pt-14 lg:pt-0 min-w-0 focus:outline-none"
      >
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </div>
      </main>

      <ConfirmDialog
        open={logoutDialogOpen}
        title="Sign out of CivicPulse?"
        description="You can sign back in anytime to submit reports, support community issues, and track status updates."
        confirmLabel="Sign Out"
        variant="primary"
        busy={loggingOut}
        onConfirm={handleLogout}
        onCancel={() => setLogoutDialogOpen(false)}
      />
    </div>
  );
}
