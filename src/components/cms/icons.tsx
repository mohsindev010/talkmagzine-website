/** Small line icons for the CMS. Inline SVG so there is no icon dependency. */
const PATHS = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
  article: "M5 3h10l4 4v14H5zM14 3v5h5M8 12h8M8 16h8M8 8h3",
  page: "M6 3h12v18H6zM9 7h6M9 11h6M9 15h4",
  image: "M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15.5 9.5a1.5 1.5 0 1 0 0-.01",
  tag: "M3 3h8l10 10-8 8L3 11zM7.5 7.5a1 1 0 1 0 0-.01",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
  layout: "M3 4h18v16H3zM3 10h18M10 10v10",
  menu: "M3 5h18v4H3zM3 15h18M3 19h12",
  pen: "M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 3",
  alert: "M12 3 2 20h20zM12 10v4M12 17v.01",
  check: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-6",
  plus: "M12 5v14M5 12h14",
  upload: "M12 16V4M7 9l5-5 5 5M4 16v4h16v-4",
  external: "M14 4h6v6M20 4l-9 9M18 14v6H4V6h6",
  logout: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11",
} as const;

export type IconName = keyof typeof PATHS;

export function CmsIcon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg className="cms-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
