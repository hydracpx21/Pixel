import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function base({ size = 20, ...props }: IconProps) {
  return {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    ...props,
  };
}

export function PixelMark({ size = 36, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" {...props}>
      <path
        d="M24 3 45 24 24 45 3 24Z"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <path
        d="M24 13.5 34.5 24 24 34.5 13.5 24Z"
        fill="currentColor"
        fillOpacity="0.92"
      />
      <path d="M24 19.5 28.5 24 24 28.5 19.5 24Z" fill="#0b0b0e" />
    </svg>
  );
}

export function IconHomeFilled({ size = 20, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M11.35 3.2a1 1 0 0 1 1.3 0l8.25 7.1a1 1 0 0 1 .35.76V20a1 1 0 0 1-1 1h-5.1a1 1 0 0 1-1-1v-5.15h-4.3V20a1 1 0 0 1-1 1H3.75a1 1 0 0 1-1-1v-8.94a1 1 0 0 1 .35-.76Z" />
    </svg>
  );
}

export function IconHome(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4 10.6 12 4l8 6.6V19a1.4 1.4 0 0 1-1.4 1.4h-4.1v-5.6H9.5v5.6H5.4A1.4 1.4 0 0 1 4 19Z" />
    </svg>
  );
}

export function IconFolder(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3.5 7.6c0-1 .8-1.8 1.8-1.8h4l2 2.2h7.4c1 0 1.8.8 1.8 1.8v7.6c0 1-.8 1.8-1.8 1.8H5.3c-1 0-1.8-.8-1.8-1.8Z" />
    </svg>
  );
}

export function IconCube(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M12 3.4 20 7.7v8.6l-8 4.3-8-4.3V7.7Z" />
      <path d="m4 7.7 8 4.3 8-4.3M12 12v8.6" />
    </svg>
  );
}

export function IconGrid(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="4" y="4" width="6.4" height="6.4" rx="1.2" />
      <rect x="13.6" y="4" width="6.4" height="6.4" rx="1.2" />
      <rect x="4" y="13.6" width="6.4" height="6.4" rx="1.2" />
      <rect x="13.6" y="13.6" width="6.4" height="6.4" rx="1.2" />
    </svg>
  );
}

export function IconGear(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="12" r="3.1" />
      <path d="M19.2 12a7.3 7.3 0 0 0-.1-1.2l2-1.5-1.9-3.3-2.4 1a7.2 7.2 0 0 0-2.1-1.2L14.4 3h-3.8l-.3 2.8a7.2 7.2 0 0 0-2.1 1.2l-2.4-1L3.9 9.3l2 1.5a7.3 7.3 0 0 0 0 2.4l-2 1.5 1.9 3.3 2.4-1a7.2 7.2 0 0 0 2.1 1.2l.3 2.8h3.8l.3-2.8a7.2 7.2 0 0 0 2.1-1.2l2.4 1 1.9-3.3-2-1.5c.1-.4.1-.8.1-1.2Z" />
    </svg>
  );
}

export function IconInfo(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="12" r="8.4" />
      <path d="M12 11v5.2" />
      <circle cx="12" cy="7.9" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconLogout(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M14.5 4.5h3.1c.9 0 1.6.7 1.6 1.6v11.8c0 .9-.7 1.6-1.6 1.6h-3.1" />
      <path d="M10 8.2 13.8 12 10 15.8M13.8 12H4.4" />
    </svg>
  );
}

export function IconSearch(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="11" cy="11" r="6.6" />
      <path d="m16 16 4 4" />
    </svg>
  );
}

export function IconArrowLeft(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M19.5 12h-15M10.2 5.7 3.9 12l6.3 6.3" />
    </svg>
  );
}

export function IconArrowRight(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4.5 12h15M13.8 5.7l6.3 6.3-6.3 6.3" />
    </svg>
  );
}

export function IconChevronRight(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="m9.5 5.5 6.5 6.5-6.5 6.5" />
    </svg>
  );
}

export function IconClose(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="m6 6 12 12M18 6 6 18" />
    </svg>
  );
}

export function IconClock(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M12 7.6V12l3 1.9" />
    </svg>
  );
}

export function IconDots(props: IconProps) {
  return (
    <svg width={props.size ?? 20} height={props.size ?? 20} viewBox="0 0 24 24" fill="currentColor" {...props}>
      <circle cx="5.5" cy="12" r="1.55" />
      <circle cx="12" cy="12" r="1.55" />
      <circle cx="18.5" cy="12" r="1.55" />
    </svg>
  );
}

export function IconChart(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M5 20V10.5M12 20V4.6M19 20v-6.4" strokeWidth="2.2" />
    </svg>
  );
}

export function IconMegaphone(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4 10.2v3.6c0 .8.7 1.5 1.5 1.5H8l7.8 4V4.7L8 8.7H5.5C4.7 8.7 4 9.4 4 10.2Z" />
      <path d="M8 15.3v3.2c0 .9.7 1.6 1.6 1.6h.6c.9 0 1.6-.7 1.6-1.6v-2.3" />
    </svg>
  );
}

export function IconUsers(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="9" cy="8.5" r="3.2" />
      <path d="M3.5 19.2c0-3.1 2.5-5.2 5.5-5.2s5.5 2.1 5.5 5.2" />
      <path d="M16 5.7a3 3 0 0 1 0 5.7" />
      <path d="M17.2 13.8c2.1.5 3.3 2.3 3.3 4.4" />
    </svg>
  );
}

export function IconServer(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="3.5" y="4" width="17" height="6" rx="1.6" />
      <rect x="3.5" y="14" width="17" height="6" rx="1.6" />
      <path d="M7 7h.01M7 17h.01" />
      <path d="M11 7h6M11 17h6" />
    </svg>
  );
}

export function IconChat(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4 5.5h16v10H9l-4.5 3.4v-3.4H4Z" />
      <path d="M8 9h8M8 12h5" />
    </svg>
  );
}

export function IconBolt(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M13.4 2.8 5.2 13.4h5.2l-.9 7.8 8.3-10.7h-5.3Z" />
    </svg>
  );
}

export function IconMagnet(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M5.5 3.5v8.7a6.5 6.5 0 0 0 13 0V3.5" />
      <path d="M5.5 8.3h4.2M14.3 8.3h4.2" />
    </svg>
  );
}

export function IconFrame(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4 9V5.4c0-.8.6-1.4 1.4-1.4H9M15 4h3.6c.8 0 1.4.6 1.4 1.4V9M20 15v3.6c0 .8-.6 1.4-1.4 1.4H15M9 20H5.4c-.8 0-1.4-.6-1.4-1.4V15" />
    </svg>
  );
}

export function IconPlus(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function IconDownload(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M12 4v10.6M7.6 10.4 12 14.8l4.4-4.4" />
      <path d="M4.6 17.4v1.2c0 .9.7 1.6 1.6 1.6h11.6c.9 0 1.6-.7 1.6-1.6v-1.2" />
    </svg>
  );
}

export function IconLayers(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="m12 3.6 8.4 4.2L12 12 3.6 7.8Z" />
      <path d="m3.6 12 8.4 4.2 8.4-4.2M3.6 16.2 12 20.4l8.4-4.2" />
    </svg>
  );
}

export function IconPlay(props: IconProps) {
  return (
    <svg width={props.size ?? 20} height={props.size ?? 20} viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M7.6 4.8a1 1 0 0 1 1.5-.86l10 7.2a1 1 0 0 1 0 1.72l-10 7.2a1 1 0 0 1-1.5-.86Z" />
    </svg>
  );
}

export function IconTrash(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4.8 6.8h14.4M9.6 6.8V4.9c0-.5.4-.9.9-.9h3c.5 0 .9.4.9.9v1.9" />
      <path d="M6.6 6.8 7.4 19c.05.7.6 1.2 1.3 1.2h6.6c.7 0 1.25-.5 1.3-1.2l.8-12.2" />
      <path d="M10.4 10.4v6M13.6 10.4v6" />
    </svg>
  );
}

export function IconFolderOpen(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3.4 8.1c0-.9.7-1.6 1.6-1.6h3.6l2 2.1h7.3c.9 0 1.6.7 1.6 1.6v1.1" />
      <path d="M4.6 19.4h13.6c.7 0 1.3-.5 1.5-1.2l1.6-6.3H6.1L4.6 18.2Z" />
    </svg>
  );
}

export function IconEdit(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M15.4 4.6 19.4 8.6 9.2 18.8l-4.6.9.9-4.6Z" />
      <path d="m13.6 6.4 4 4" />
    </svg>
  );
}

export function IconCheck(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="m4.8 12.6 4.6 4.6 9.8-10.4" />
    </svg>
  );
}

export function IconImage(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="3.6" y="4.8" width="16.8" height="14.4" rx="1.8" />
      <circle cx="9" cy="9.6" r="1.5" />
      <path d="m5 17 4.6-4.6 3.3 3.3 2.6-2.6L20 17.5" />
    </svg>
  );
}

export function IconMusic(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M9.4 18V6.4l9-1.8v11.2" />
      <ellipse cx="6.7" cy="18.2" rx="2.7" ry="2.2" />
      <ellipse cx="15.7" cy="15.9" rx="2.7" ry="2.2" />
    </svg>
  );
}

export function IconCode(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="m8.4 7.4-5 4.6 5 4.6M15.6 7.4l5 4.6-5 4.6M13.4 4.8l-2.8 14.4" />
    </svg>
  );
}

export function IconChevronDown(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="m6 9.5 6 6 6-6" />
    </svg>
  );
}

export function IconMonitor(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="3.2" y="4.4" width="17.6" height="12" rx="1.8" />
      <path d="M9 20h6M12 16.4V20" />
    </svg>
  );
}

export function IconPause(props: IconProps) {
  return (
    <svg width={props.size ?? 20} height={props.size ?? 20} viewBox="0 0 24 24" fill="currentColor" {...props}>
      <rect x="6.4" y="4.6" width="4" height="14.8" rx="1.2" />
      <rect x="13.6" y="4.6" width="4" height="14.8" rx="1.2" />
    </svg>
  );
}

export function IconStop(props: IconProps) {
  return (
    <svg width={props.size ?? 20} height={props.size ?? 20} viewBox="0 0 24 24" fill="currentColor" {...props}>
      <rect x="5.4" y="5.4" width="13.2" height="13.2" rx="1.8" />
    </svg>
  );
}

export function IconCursor(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="m5 3.8 14.2 7.4-6.4 1.7-2.6 6.2Z" />
    </svg>
  );
}

export function IconMove(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M12 3.4v17.2M3.4 12h17.2M9.4 6l2.6-2.6L14.6 6M9.4 18l2.6 2.6 2.6-2.6M6 9.4 3.4 12 6 14.6M18 9.4l2.6 2.6-2.6 2.6" />
    </svg>
  );
}

export function IconRotate(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M19.4 12a7.4 7.4 0 1 1-2.2-5.3" />
      <path d="M19.8 4.2v4.6h-4.6" />
    </svg>
  );
}

export function IconScale(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4.4 19.6 19.6 4.4" />
      <path d="M13.4 4.4h6.2v6.2M4.4 13.4v6.2h6.2" />
    </svg>
  );
}

export function IconUndo(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M8.4 6.6 3.8 11.2l4.6 4.6" />
      <path d="M4.2 11.2h9.2a5.6 5.6 0 0 1 0 11.2H9.4" transform="translate(0 -2)" />
    </svg>
  );
}

export function IconRedo(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="m15.6 6.6 4.6 4.6-4.6 4.6" />
      <path d="M19.8 11.2h-9.2a5.6 5.6 0 0 0 0 11.2h4" transform="translate(0 -2)" />
    </svg>
  );
}

export function IconEye(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M2.8 12S6.3 5.8 12 5.8 21.2 12 21.2 12 17.7 18.2 12 18.2 2.8 12 2.8 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export function IconEyeOff(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4.2 8.4C3.2 9.6 2.8 12 2.8 12S6.3 18.2 12 18.2c1.9 0 3.5-.7 4.8-1.6M9.6 6.2A9.7 9.7 0 0 1 12 5.8c5.7 0 9.2 6.2 9.2 6.2a17 17 0 0 1-2.4 3.2" />
      <path d="M3.6 3.6 20.4 20.4" />
    </svg>
  );
}

export function IconSun(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.4 5.4l1.6 1.6M17 17l1.6 1.6M18.6 5.4 17 7M7 17l-1.6 1.6" />
    </svg>
  );
}

export function IconTerminal(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="3.2" y="4.6" width="17.6" height="14.8" rx="2" />
      <path d="m7.4 9.4 3 2.6-3 2.6M13 15h4" />
    </svg>
  );
}

export function IconBug(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M8.2 7.6a3.8 3.8 0 0 1 7.6 0" />
      <rect x="7" y="9" width="10" height="10.4" rx="5" />
      <path d="M12 9v10.4M7 12.4H3.6M20.4 12.4H17M7.6 17.6l-2.6 2M16.4 17.6l2.6 2M7.4 8.2 5.2 6M16.6 8.2 18.8 6" />
    </svg>
  );
}

export function IconFilm(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="3.2" y="4.4" width="17.6" height="15.2" rx="2" />
      <path d="M7.4 4.4v15.2M16.6 4.4v15.2M3.2 12h17.6M3.2 8.2h4.2M3.2 15.8h4.2M16.6 8.2h4.2M16.6 15.8h4.2" />
    </svg>
  );
}

export function IconLock(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="4.8" y="10.2" width="14.4" height="9.6" rx="2" />
      <path d="M8.2 10.2V7.6a3.8 3.8 0 0 1 7.6 0v2.6" />
    </svg>
  );
}

export function IconRefresh(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M19.6 11.4a7.6 7.6 0 1 1-1.8-4.6" />
      <path d="M20 4.2v5h-5" />
    </svg>
  );
}

export function IconPanelLeft(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="3.4" y="4.4" width="17.2" height="15.2" rx="2" />
      <path d="M9.4 4.4v15.2" />
      <path d="M5.4 8h1.8M5.4 11h1.8" />
    </svg>
  );
}

export function IconPanelRight(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="3.4" y="4.4" width="17.2" height="15.2" rx="2" />
      <path d="M14.6 4.4v15.2" />
      <path d="M16.8 8h1.8M16.8 11h1.8" />
    </svg>
  );
}

export function IconPanelBottom(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="3.4" y="4.4" width="17.2" height="15.2" rx="2" />
      <path d="M3.4 14.2h17.2" />
      <path d="M6 16.4h3M10.4 16.4h3" />
    </svg>
  );
}

export function IconSave(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4.4 5.6c0-.9.7-1.6 1.6-1.6h10l4 4v10.4c0 .9-.7 1.6-1.6 1.6H6c-.9 0-1.6-.7-1.6-1.6Z" />
      <path d="M7.6 4v4.4h7.2V4M8.4 20v-5.6h7.2V20" />
    </svg>
  );
}

export function IconSphere(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="12" r="8.4" />
      <path d="M3.8 12h16.4M12 3.6c2.6 2.2 4 5.2 4 8.4s-1.4 6.2-4 8.4M12 3.6c-2.6 2.2-4 5.2-4 8.4s1.4 6.2 4 8.4" />
    </svg>
  );
}

export function IconCamera({ size = 20, ...props }: IconProps) {
  return (
    <svg {...base({ size, ...props })}>
      <rect x="2.5" y="7" width="13" height="10" rx="2.2" />
      <path d="M15.5 10.4 21 7.4v9.2l-5.5-3" />
    </svg>
  );
}

export function IconWireframe(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <rect x="3.5" y="3.5" width="17" height="17" rx="2" />
      <path d="M3.5 12h17M12 3.5v17M3.5 3.5 20.5 20.5M20.5 3.5 3.5 20.5" />
    </svg>
  );
}

export function IconExpand(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M8.5 3.5H3.5v5M15.5 3.5h5v5M8.5 20.5h-5v-5M20.5 15.5v5h-5" />
    </svg>
  );
}

export function IconCollapse(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3.5 8.5h5v-5M20.5 8.5h-5v-5M3.5 15.5h5v5M20.5 15.5h-5v5" />
    </svg>
  );
}
