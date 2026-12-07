import { QrCode, HelpCircle, RotateCcw, Menu, X } from "lucide-react";
import { Button, Notice } from "./components.jsx";
import { pages } from "./pages.js";

export default function AppShell({
  hidden,
  eventName,
  contentPage,
  navigate,
  mobileOpen,
  setMobileOpen,
  storageError,
  onShowQr,
  onOpenGuide,
  onOpenReset,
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
          <span>Classroom demo</span>
        </div>
        <nav aria-label="Coordinator navigation">
          {pages.map(({ id, label, icon: Icon }) => (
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
          <button onClick={onOpenGuide}>
            <HelpCircle size={18} />
            Workflow guide
          </button>
          <button onClick={onOpenReset}>
            <RotateCcw size={17} />
            Reset demo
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
            <strong>{pages.find((p) => p.id === contentPage)?.label}</strong>
          </div>
          <div className="topbar-right">
            <Button id="event-qr-button" icon={QrCode} onClick={onShowQr}>
              Show QR code
            </Button>
          </div>
        </header>
        <main id="main-content" className="main-content" tabIndex="-1">
          {storageError && (
            <Notice error>
              Browser storage is unavailable. Your changes will last for this
              open page only.
            </Notice>
          )}
          {children}
        </main>
        <footer className="workspace-footer">
          <span>TERP LIGHT SHOW</span>
          <span>
            {storageError
              ? "Browser storage unavailable"
              : "Front-end demo · Saved in this browser"}
          </span>
        </footer>
      </div>
      {overlays}
    </div>
  );
}
