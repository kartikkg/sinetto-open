"use client";
import { APP_NAME } from "@/lib/brand";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import {
  Compass, Tv, Film, Calendar, Bookmark, Sparkles,
  BarChart3, Bell, Search, User, Settings, LogOut, ChevronDown, Menu, X,
  ListVideo, ShieldAlert, MessageCircle, SquarePen, UsersRound, Trophy,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { SearchOverlay } from "@/components/layout/search-overlay";
import { signOutFully } from "@/lib/sign-out";
import { easeOut, snappy } from "@/lib/motion";

const menuMotion = {
  initial: { opacity: 0, y: -6, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -4, scale: 0.98 },
  transition: { duration: 0.16, ease: easeOut },
};

// No Home: the app opens on Discover ("/" redirects there, see next.config.ts).
const navItems = [
  { href: "/discover", label: "Discover", icon: Compass },
  { href: "/movies", label: "Movies", icon: Film },
  { href: "/shows", label: "TV Shows", icon: Tv },
  { href: "/lists", label: "Lists", icon: ListVideo },
  { href: "/clubs", label: "Clubs", icon: UsersRound },
  { href: "/watchlist", label: "My List", icon: Bookmark },
  { href: "/for-you", label: "For You", icon: Sparkles },
  { href: "/calendar", label: "Calendar", icon: Calendar },
];

/** Personal pages, in the profile menu (and the mobile menu). */
const personalItems = [
  { href: "/challenges", label: "Challenges", icon: Trophy },
  { href: "/statistics", label: "Statistics", icon: BarChart3 },
];

// Icons only appear in the mobile bottom bar; the middle one is the post button.
const POST_ITEM = { href: "/compose", label: "Post", icon: SquarePen };
const byHref = (href: string) => navItems.find((i) => i.href === href)!;
const mobileItems = [byHref("/discover"), byHref("/movies"), POST_ITEM, byHref("/shows"), byHref("/watchlist")];

export function Navbar() {
  // The cached home renders at its internal path; the active tab must match "/".
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [unread, setUnread] = useState(0);
  const [isAdmin, setIsAdmin] = useState(false);
  const [unreadMessages, setUnreadMessages] = useState(0);
  // Bumped when a count grows while you're here, to ring the icon once. The
  // first check of a visit sets the baseline without ringing.
  const [rings, setRings] = useState({ bell: 0, messages: 0 });
  const seen = useRef<{ bell: number; messages: number } | null>(null);
  const signedIn = !!session?.user;
  // The session arrives from the browser, so the first paint doesn't know who
  // you are. Showing "Sign In" then would flash the wrong thing at everyone
  // signed in; an empty slot of the same size waits instead.
  const authUnknown = status === "loading";

  // Unread notifications, rechecked as you move around. Opening the
  // notifications page reads them all.
  useEffect(() => {
    if (!signedIn) return;
    if (pathname === "/notifications") {
      setUnread(0);
      return;
    }
    let cancelled = false;
    fetch("/api/user/notifications")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { unread?: number; unreadMessages?: number; isAdmin?: boolean } | null) => {
        if (cancelled || !data) return;
        const bell = data.unread ?? 0;
        const messages = pathname.startsWith("/messages/") ? 0 : (data.unreadMessages ?? 0);
        if (seen.current) {
          const before = seen.current;
          if (bell > before.bell || messages > before.messages) {
            setRings((r) => ({ bell: r.bell + Number(bell > before.bell), messages: r.messages + Number(messages > before.messages) }));
          }
        }
        seen.current = { bell, messages };
        setUnread(bell);
        setUnreadMessages(messages);
        setIsAdmin(!!data.isAdmin);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [signedIn, pathname]);

  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 60);
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Menus close when you navigate or press Escape.
  useEffect(() => {
    setMobileMenuOpen(false);
    setProfileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileMenuOpen && !profileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setMobileMenuOpen(false);
      setProfileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileMenuOpen, profileOpen]);

  // "/" or ⌘K opens search, the way it reads in the search box's own hint.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const typing = !!target?.closest("input, textarea, select, [contenteditable=true]");
      const shortcut = e.key === "k" && (e.metaKey || e.ctrlKey);
      if (!shortcut && (e.key !== "/" || typing || e.metaKey || e.ctrlKey || e.altKey)) return;
      e.preventDefault();
      setSearchOpen(true);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />

      <header
        className={cn(
          "fixed top-0 z-40 w-full transition-colors duration-300",
          scrolled ? "glass border-b border-white/[0.06]" : "bg-gradient-to-b from-black/80 via-black/40 to-transparent"
        )}
      >
        <div className="pt-safe flex h-16 items-center gap-6 px-4 sm:px-8 xl:px-12">
          {/* Wordmark */}
          <Link href="/discover" className="shrink-0">
            <span className="text-xl font-extrabold uppercase tracking-tighter text-primary sm:text-2xl">
              {APP_NAME}
            </span>
          </Link>

          {/* Desktop nav — plain text links */}
          <nav className="hidden items-center gap-3 lg:flex xl:gap-5">
            {navItems.map(({ href, label }) => {
              const active = pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative whitespace-nowrap py-1 text-sm transition-colors",
                    active
                      ? "font-semibold text-white"
                      : "text-[#e5e5e5] hover:text-[#b3b3b3]"
                  )}
                >
                  {label}
                  {active && (
                    <m.span
                      layoutId="nav-underline"
                      className="absolute -bottom-1 left-0 right-0 h-0.5 rounded-full bg-primary"
                      transition={snappy}
                    />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Right actions */}
          <div className="ml-auto flex items-center gap-4">
            <button
              onClick={() => setSearchOpen(true)}
              aria-label="Search"
              // Icons are 20px; the halo makes a finger-sized target without moving anything.
              className="relative text-white transition-colors hover:text-[#b3b3b3] before:absolute before:-inset-2 before:content-['']"
            >
              <Search className="h-5 w-5" />
            </button>

            {session ? (
              <>
                <Link
                  href="/messages"
                  aria-label={unreadMessages > 0 ? `Messages, ${unreadMessages} unread` : "Messages"}
                  className="relative hidden text-white transition-colors hover:text-[#b3b3b3] sm:block before:absolute before:-inset-2 before:content-['']"
                >
                  <Ring count={rings.messages}>
                    <MessageCircle className="h-5 w-5" />
                  </Ring>
                  {unreadMessages > 0 && <UnreadBadge count={unreadMessages} className="absolute -right-2 -top-1.5" />}
                </Link>

                <Link
                  href="/notifications"
                  aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
                  className="relative block text-white transition-colors hover:text-[#b3b3b3] before:absolute before:-inset-2 before:content-['']"
                >
                  <Ring count={rings.bell}>
                    <Bell className="h-5 w-5" />
                  </Ring>
                  {unread > 0 && <UnreadBadge count={unread} className="absolute -right-2 -top-1.5" />}
                </Link>

                <div className="relative">
                  <button
                    onClick={() => setProfileOpen(!profileOpen)}
                    aria-expanded={profileOpen}
                    aria-haspopup="menu"
                    className="flex items-center gap-1.5"
                  >
                    {session.user?.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={session.user.image} alt="" className="h-8 w-8 rounded object-cover" referrerPolicy="no-referrer" />
                    ) : (
                      <span className="flex h-8 w-8 items-center justify-center rounded bg-primary text-sm font-bold text-primary-foreground">
                        {session.user?.name?.charAt(0)?.toUpperCase() ?? "U"}
                      </span>
                    )}
                    <ChevronDown
                      className={cn(
                        "hidden h-3.5 w-3.5 text-white transition-transform duration-200 sm:block",
                        profileOpen && "rotate-180"
                      )}
                    />
                  </button>

                  {profileOpen && (
                    <div className="fixed inset-0 z-40" onClick={() => setProfileOpen(false)} />
                  )}
                  <AnimatePresence>
                    {profileOpen && (
                      <m.div
                        key="profile-menu"
                        {...menuMotion}
                        className="absolute right-0 top-full z-50 mt-2 w-56 origin-top-right overflow-hidden rounded border border-white/15 bg-black/95 shadow-xl"
                      >
                        <div className="border-b border-white/10 p-3">
                          <p className="truncate text-sm font-medium text-white">{session.user?.name}</p>
                          <p className="truncate text-xs text-white/60">{session.user?.email}</p>
                        </div>
                        <div className="p-1">
                          <Link
                            href="/profile"
                            onClick={() => setProfileOpen(false)}
                            className="flex w-full items-center gap-2.5 rounded px-3 py-2 text-sm text-white hover:bg-white/10"
                          >
                            <User className="h-4 w-4" /> Your profile
                          </Link>
                          {personalItems.map(({ href, label, icon: Icon }) => (
                            <Link
                              key={href}
                              href={href}
                              onClick={() => setProfileOpen(false)}
                              className="flex w-full items-center gap-2.5 rounded px-3 py-2 text-sm text-white hover:bg-white/10"
                            >
                              <Icon className="h-4 w-4" /> {label}
                            </Link>
                          ))}
                          {isAdmin && (
                            <Link
                              href="/admin"
                              onClick={() => setProfileOpen(false)}
                              className="flex w-full items-center gap-2.5 rounded px-3 py-2 text-sm text-white hover:bg-white/10"
                            >
                              <ShieldAlert className="h-4 w-4" /> Moderation
                            </Link>
                          )}
                          <Link
                            href="/notifications"
                            onClick={() => setProfileOpen(false)}
                            className="flex w-full items-center gap-2.5 rounded px-3 py-2 text-sm text-white hover:bg-white/10 sm:hidden"
                          >
                            <Bell className="h-4 w-4" /> Notifications
                            {unread > 0 && <UnreadBadge count={unread} className="ml-auto" />}
                          </Link>
                          <Link
                            href="/messages"
                            onClick={() => setProfileOpen(false)}
                            className="flex w-full items-center gap-2.5 rounded px-3 py-2 text-sm text-white hover:bg-white/10 sm:hidden"
                          >
                            <MessageCircle className="h-4 w-4" /> Messages
                            {unreadMessages > 0 && <UnreadBadge count={unreadMessages} className="ml-auto" />}
                          </Link>
                          <Link
                            href="/settings"
                            onClick={() => setProfileOpen(false)}
                            className="flex w-full items-center gap-2.5 rounded px-3 py-2 text-sm text-white hover:bg-white/10"
                          >
                            <Settings className="h-4 w-4" /> Settings
                          </Link>
                          <button
                            onClick={async () => {
                              setProfileOpen(false);
                              await signOutFully();
                            }}
                            className="flex w-full items-center gap-2.5 rounded px-3 py-2 text-left text-sm text-white hover:bg-white/10"
                          >
                            <LogOut className="h-4 w-4" /> Sign out of {APP_NAME}
                          </button>
                        </div>
                      </m.div>
                    )}
                  </AnimatePresence>
                </div>
              </>
            ) : authUnknown ? (
              <div className="h-8 w-8 rounded bg-white/5" aria-hidden />
            ) : (
              <div className="flex items-center gap-3">
                <Link
                  href="/auth/signin"
                  className="relative whitespace-nowrap text-sm text-white transition-colors hover:text-[#b3b3b3] before:absolute before:-inset-2 before:content-['']"
                >
                  Sign In
                </Link>
                <Link
                  href="/auth/signup"
                  className="hidden whitespace-nowrap rounded bg-primary px-4 py-1.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 sm:inline-block"
                >
                  Get Started
                </Link>
              </div>
            )}

            <button
              className="relative h-5 w-5 text-white lg:hidden before:absolute before:-inset-2 before:content-['']"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label={mobileMenuOpen ? "Close menu" : "Menu"}
              aria-expanded={mobileMenuOpen}
            >
              <AnimatePresence initial={false}>
                <m.span
                  key={mobileMenuOpen ? "close" : "open"}
                  className="absolute inset-0"
                  initial={{ opacity: 0, rotate: -90 }}
                  animate={{ opacity: 1, rotate: 0 }}
                  exit={{ opacity: 0, rotate: 90 }}
                  transition={{ duration: 0.18, ease: easeOut }}
                >
                  {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
                </m.span>
              </AnimatePresence>
            </button>
          </div>
        </div>

        {/* Mobile dropdown */}
        <AnimatePresence>
        {mobileMenuOpen && (
          <m.div
            key="mobile-menu"
            className="glass overflow-hidden border-t border-white/10 lg:hidden"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: easeOut }}
          >
            <nav className="grid grid-cols-2 gap-1 p-3">
              {[...navItems, ...personalItems].map(({ href, label, icon: Icon }) => {
                const active = pathname.startsWith(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      "flex items-center gap-2 rounded px-3 py-2.5 text-sm transition-colors",
                      active ? "bg-white/10 text-white" : "text-[#b3b3b3] hover:bg-white/5 hover:text-white"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {label}
                  </Link>
                );
              })}
            </nav>
          </m.div>
        )}
        </AnimatePresence>
      </header>

      {/* Mobile bottom nav */}
      <nav className="glass pb-safe fixed bottom-0 left-0 right-0 z-40 border-t border-white/10 lg:hidden">
        <div className="grid grid-cols-5">
          {mobileItems.map(({ href, label, icon: Icon }) => {
            const active = pathname.startsWith(href);
            if (href === POST_ITEM.href) {
              return (
                <Link key={href} href={href} aria-label="Write a post" className="group flex min-h-[3.25rem] items-center justify-center">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/30 transition-transform duration-150 group-active:scale-90 motion-reduce:group-active:scale-100">
                    <Icon className="h-5 w-5" />
                  </span>
                </Link>
              );
            }
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group flex min-h-[3.25rem] flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-medium transition-colors",
                  active ? "text-white" : "text-[#8c8c8c]"
                )}
              >
                <span className="relative flex h-7 w-12 items-center justify-center transition-transform duration-150 group-active:scale-90 motion-reduce:group-active:scale-100">
                  {active && (
                    <m.span
                      layoutId="tab-pill"
                      className="absolute inset-0 rounded-full bg-primary/20"
                      transition={snappy}
                    />
                  )}
                  <Icon className={cn("relative h-5 w-5 shrink-0 transition-colors", active && "text-primary")} />
                </span>
                <span className="truncate leading-tight">{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}

function UnreadBadge({ count, className }: { count: number; className?: string }) {
  const label = count > 9 ? "9+" : String(count);
  return (
    // Keyed by the number, so it springs in again each time the count changes.
    <m.span
      key={label}
      aria-hidden
      initial={{ scale: 0.3, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 600, damping: 15 }}
      className={cn(
        "flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-none text-primary-foreground",
        className
      )}
    >
      {label}
    </m.span>
  );
}

/** Gives an icon a quick shake each time `count` goes up. */
function Ring({ count, children }: { count: number; children: React.ReactNode }) {
  return (
    <m.span
      key={count}
      className="flex origin-top"
      initial={count ? { rotate: 0 } : false}
      animate={count ? { rotate: [0, -18, 14, -10, 6, 0] } : { rotate: 0 }}
      transition={{ duration: 0.75, ease: "easeInOut" }}
    >
      {children}
    </m.span>
  );
}
