import { QrCode, LogOut, Menu, X } from "lucide-react";
import { Button } from "./components.jsx";
import { pages, pageLabel } from "./pages.js";

export default function AppShell({
  hidden,
  eventName,
  contentPage,
  showName,
  navigate,
  mobileOpen,
  setMobileOpen,
  onShowQr,
  onSignOut,
  overlays,
  children,
}) {
  return (
    <div className="app-shell" hidden={hidden} inert={hidden}>
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>
      <aside className={`sidebar ${mobileOpen ? "mobile-open" : ""}`}>
        <a
          href="#dashboard"
          className="brand"
          onClick={() => navigate("dashboard")}
        >
          <span className="brand-mark">T</span>
          <span>
            TERP<span>LIGHT SHOW</span>
          </span>
        </a>
        <div className="sidebar-context">
          <strong>{eventName}</strong>
          <span>Event</span>
        </div>
        <nav aria-label="Event navigation">
          {pages.filter((p) => p.nav !== false).map(({ id, label, icon: Icon }) => (
            <a
              href={`#${id}`}
              key={id}
              aria-current={contentPage === id ? "page" : undefined}
              className={contentPage === id ? "current" : ""}
              onClick={(e) => {
                e.preventDefault();
                navigate(id);
              }}
            >
              <Icon size={19} strokeWidth={1.7} />
              {label}
            </a>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button onClick={onSignOut}>
            <LogOut size={17} />
            Sign out
          </button>
          <div className="sidebar-footer">
            <span className="umd-mark">M</span>
            <div>UNIVERSITY OF MARYLAND</div>
          </div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="icon-button mobile-toggle"
              aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen(!mobileOpen)}
            >
              {mobileOpen ? <X size={21} /> : <Menu size={21} />}
            </button>
            <strong>{pageLabel(contentPage, showName)}</strong>
          </div>
          <div className="topbar-right">
            <Button id="event-qr-button" icon={QrCode} onClick={onShowQr} disabled={!onShowQr}>
              Show QR code
            </Button>
          </div>
        </header>
        <main id="main-content" className="main-content" tabIndex="-1">
          {children}
        </main>
        <footer className="workspace-footer">
          <span>TERP LIGHT SHOW</span>
          <span>Saved to the coordinator API</span>
        </footer>
      </div>
      {overlays}
    </div>
  );
}
