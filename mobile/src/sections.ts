import { SITE_URL } from "@/lib/config";

// The More tab's groups, as the web sidebar's areas (src/components/life/nav.ts).
// `path` is the app's expo-router path; `href` is the web page a pin is stored
// under in `nav_pins`, so a page pinned on either side shows on both. Body has
// no web page of its own, so its pin is app-only.
export type Group = "Health" | "EO" | "Marketing" | "Settings";
export type Section = { key: string; title: string; path: string; href: string; group: Group; icon: string };

export const GROUPS: Group[] = ["Health", "EO", "Marketing", "Settings"];

export const SECTIONS: Section[] = [
  { key: "fitness", title: "Fitness", path: "/fitness", href: "/life/health", group: "Health", icon: "barbell-outline" },
  { key: "training", title: "Training", path: "/health/training", href: "/life/health/training", group: "Health", icon: "timer-outline" },
  { key: "food", title: "Food", path: "/food", href: "/life/health/nutrition", group: "Health", icon: "restaurant-outline" },
  { key: "medical", title: "Medical", path: "/health/medical", href: "/life/health/medical", group: "Health", icon: "medkit-outline" },
  { key: "body", title: "Body", path: "/body", href: "/life/body", group: "Health", icon: "heart-outline" },
  { key: "forum", title: "Forum", path: "/eo", href: "/life/eo", group: "EO", icon: "people-outline" },
  { key: "presentations", title: "Presentations", path: "/eo/presentations", href: "/life/eo/presentations", group: "EO", icon: "easel-outline" },
  { key: "marketing", title: "Overview", path: "/marketing", href: "/life/marketing", group: "Marketing", icon: "megaphone-outline" },
  { key: "calendar", title: "Calendar", path: "/marketing/calendar", href: "/life/marketing/calendar", group: "Marketing", icon: "calendar-outline" },
  { key: "campaigns", title: "Campaigns", path: "/marketing/campaigns", href: "/life/marketing/campaigns", group: "Marketing", icon: "rocket-outline" },
  { key: "accounts", title: "Accounts", path: "/settings/accounts", href: "/life/settings/accounts", group: "Settings", icon: "key-outline" },
  { key: "addresses", title: "Addresses", path: "/settings/addresses", href: "/life/settings/addresses", group: "Settings", icon: "home-outline" },
  { key: "ids", title: "IDs", path: "/settings/ids", href: "/life/settings/ids", group: "Settings", icon: "card-outline" },
  { key: "sources", title: "Sources", path: "/sources", href: "/life/sources", group: "Settings", icon: "cloud-download-outline" },
  { key: "memories", title: "Memories", path: "/memories", href: "/life/memories", group: "Settings", icon: "images-outline" },
  { key: "timeline", title: "Timeline", path: "/timeline", href: "/life/timeline", group: "Settings", icon: "git-commit-outline" },
];

// The website's own origin, with or without www.
const SITE = new RegExp(`^https?://(www\\.)?${SITE_URL.replace(/^https?:\/\/(www\.)?/, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
export const isSiteLink = (href: string) => SITE_URL !== "" && SITE.test(href);

// A /life link (from Ask, markdown or the web's own hrefs) as the app's route.
// Every section is native, so nothing here leaves the app.
export function appRoute(href: string): string {
  const p = (isSiteLink(href) ? href.replace(SITE, "") : href).replace(/^\/life/, "") || "/";
  if (p === "/health") return "/fitness";
  if (p.startsWith("/health/nutrition")) return "/food";
  if (p.startsWith("/review")) return "/goals/record";
  if (p === "/settings" || p.startsWith("/area")) return "/more";
  return p;
}
