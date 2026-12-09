import { LayoutDashboard, Settings2 } from "lucide-react";

// `nav: false` pages are routes only: the editor opens from a show, not from the sidebar.
export const pages = [
  { id: "dashboard", label: "Shows", icon: LayoutDashboard },
  { id: "editor", label: "Show", nav: false },
  { id: "setup", label: "Settings", icon: Settings2 },
];

/** Label for the mobile header and tab title; the editor is named after its show. */
export function pageLabel(id, showName) {
  if (id === "editor") return showName?.trim() || "New show";
  return pages.find((p) => p.id === id)?.label ?? "";
}
