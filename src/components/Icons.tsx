import type { ReactNode } from "react";
import ToolIcon from "./ToolIcon";

function Svg({ children }: { children: ReactNode }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const InfoIcon = () => (
  <Svg>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5M12 7.5v.01" />
  </Svg>
);

export const HelpIcon = () => (
  <Svg>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1.9-1.1 1.7v.3M12 16.5v.01" />
  </Svg>
);

export const LayersIcon = () => (
  <Svg>
    <path d="M12 4l9 4.5-9 4.5-9-4.5z" />
    <path d="M4.5 13.2 12 17l7.5-3.8" />
    <path d="M4.5 17.2 12 21l7.5-3.8" />
  </Svg>
);

export const MenuIcon = () => (
  <Svg>
    <path d="M4 6h16M4 12h16M4 18h16" />
  </Svg>
);

export const GearIcon = () => (
  <Svg>
    <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
    <circle cx="12" cy="12" r="3" />
  </Svg>
);

export const UndoIcon = () => (
  <Svg>
    <path d="M8 4 4 8l4 4" />
    <path d="M5 8h9a5 5 0 0 1 0 10h-3" />
  </Svg>
);

export const RedoIcon = () => (
  <Svg>
    <path d="m16 4 4 4-4 4" />
    <path d="M19 8h-9a5 5 0 0 0 0 10h3" />
  </Svg>
);

export const MoreIcon = () => (
  <Svg>
    <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3" />
  </Svg>
);

export const TrashIcon = () => (
  <Svg>
    <path d="M4 6h16M9 6V3h6v3" />
    <path d="M6 6l1 15h10l1-15" />
    <path d="M10 10v7M14 10v7" />
  </Svg>
);

export const LinkIcon = () => (
  <Svg>
    <path d="M11 6.5l2-2a4.2 4.2 0 0 1 6 6l-2 2" />
    <path d="M13 17.5l-2 2a4.2 4.2 0 0 1-6-6l2-2" />
    <path d="M9.5 14.5l5-5" />
  </Svg>
);

export const ImageDownIcon = () => (
  <Svg>
    <path d="M12 4H4v16h16v-8" />
    <path d="M4 17l5-5 4 4 2-2 5 5" />
    <path d="M8.5 8.5h.01" strokeWidth="3" />
    <path d="M18 3v7M15 7l3 3 3-3" />
  </Svg>
);

export const OverlayIcon = () => (
  <Svg>
    <path d="M7 17H2V4h17v3" />
    <rect x="10" y="10" width="12" height="10" rx="1" />
  </Svg>
);

export const MapIcon = () => (
  <Svg>
    <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" />
    <path d="M9 4v14M15 6v14" />
  </Svg>
);

export const UsersIcon = () => (
  <Svg>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M3 20a6 6 0 0 1 12 0" />
    <path d="M15.5 4.7a3.5 3.5 0 0 1 0 6.6M18 14.5a6 6 0 0 1 3 5.5" />
  </Svg>
);

export const EyeIcon = () => (
  <Svg>
    <path d="M2 12c2.5-4.5 6-7 10-7s7.5 2.5 10 7c-2.5 4.5-6 7-10 7s-7.5-2.5-10-7z" />
    <circle cx="12" cy="12" r="3" />
  </Svg>
);

export const SaveIcon = () => (
  <Svg>
    <path d="M12 3v11M7 9l5 5 5-5" />
    <path d="M4 15v5h16v-5" />
  </Svg>
);

export const PlusIcon = () => (
  <Svg>
    <path d="M12 5v14M5 12h14" />
  </Svg>
);

export const PlayIcon = () => (
  <Svg>
    <path d="M7 5v14l11-7z" />
  </Svg>
);

export const PauseIcon = () => (
  <Svg>
    <path d="M7 5h3v14H7zM14 5h3v14h-3z" />
  </Svg>
);

export const StopIcon = () => (
  <Svg>
    <path d="M6 6h12v12H6z" />
  </Svg>
);

export const PencilIcon = () => (
  <Svg>
    <path d="M15.5 3.5l5 5L9 20H4v-5z" />
    <path d="M13 6l5 5" />
  </Svg>
);

export const HistoryIcon = () => (
  <Svg>
    <path d="M4.3 9a8 8 0 1 1-.3 4" />
    <path d="M3 4v5h5" />
    <path d="M12 8v4l3 2" />
  </Svg>
);

export const CopyIcon = () => (
  <Svg>
    <path d="M9 9h11v11H9z" />
    <path d="M15 9V4H4v11h5" />
  </Svg>
);

export const KeyIcon = () => (
  <Svg>
    <circle cx="7.5" cy="16.5" r="3.5" />
    <path d="M10 14 20 4M15 9l3 3M17.5 6.5l2 2" />
  </Svg>
);

export const LogOutIcon = () => (
  <Svg>
    <path d="M10 4H4v16h6" />
    <path d="M20 12H9M16 8l4 4-4 4" />
  </Svg>
);

export const LockIcon = () => (
  <Svg>
    <path d="M5 11h14v10H5z" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    <path d="M12 15v2" />
  </Svg>
);

export const ShieldIcon = () => (
  <Svg>
    <path d="M12 3l8 3v6c0 4.6-3.2 7.8-8 9-4.8-1.2-8-4.4-8-9V6z" />
  </Svg>
);

export const ChartIcon = () => (
  <Svg>
    <path d="M4 20h16M7 16v-4M12 16V6M17 16V9" />
  </Svg>
);

export const GlobeIcon = () => (
  <Svg>
    <circle cx="12" cy="12" r="9" />
    <path d="M3.5 9h17M3.5 15h17" />
    <path d="M12 3c-3.5 3.5-3.5 14.5 0 18M12 3c3.5 3.5 3.5 14.5 0 18" />
  </Svg>
);

export const FlagIcon = () => (
  <Svg>
    <path d="M5 21V4" />
    <path d="M5 4h13l-3 4.5 3 4.5H5" />
  </Svg>
);

export const CollabIcon = () => (
  <svg className="collab-ic" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M1 6 6.500.500 23 17.500 18 23.500z" />
    <path d="M17.500 1 23 6.500 6 23 .500 18z" />
  </svg>
);

export const InboxIcon = () => (
  <Svg>
    <path d="M3 13h5l1.5 3h5l1.5-3h5" />
    <path d="M6 5h12l3 8v7H3v-7z" />
  </Svg>
);

export const BookIcon = () => (
  <Svg>
    <path d="M6 3h13v18H6z" />
    <path d="M10 3v18M4 7h4M4 12h4M4 17h4" />
  </Svg>
);

export const ArcIcon = ({ high }: { high: boolean }) => (
  <svg
    className="arc-ic"
    viewBox="0 0 18 12"
    width="18"
    height="12"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="square"
    aria-hidden="true"
  >
    <path d={high ? "M2 11C4-2 14-2 16 11" : "M2 11C7 6 11 6 16 11"} />
  </svg>
);

export const GunPic = ({ icon }: { icon: string }) =>
  icon ? (
    <img src={`/markers/default/${icon}.svg`} alt="" />
  ) : (
    <i className="gun-pic">
      <ToolIcon id="calc" />
    </i>
  );
