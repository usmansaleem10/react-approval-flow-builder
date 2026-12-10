/* A small, consistent stroke icon set (16px grid, 1.5px stroke). Decorative by default. */
import type { ReactNode, SVGProps } from 'react';

export type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'> & { readonly size?: number };

function icon(paths: ReactNode, displayName: string) {
  function Icon({ size = 16, ...props }: IconProps) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
        {...props}
      >
        {paths}
      </svg>
    );
  }
  Icon.displayName = displayName;
  return Icon;
}

export const StageIcon = icon(
  <>
    <rect x="2.5" y="2.5" width="11" height="11" rx="2.5" />
    <path d="M5.5 6h5M5.5 8.5h5M5.5 11h3" />
  </>,
  'StageIcon',
);
export const ApprovalIcon = icon(
  <>
    <circle cx="6.5" cy="5" r="2.25" />
    <path d="M2.5 13c.4-2.3 2-3.5 4-3.5 1 0 1.9.3 2.6.9" />
    <path d="m9.75 12 1.5 1.5 2.75-3" />
  </>,
  'ApprovalIcon',
);
export const NotificationIcon = icon(
  <>
    <path d="M4 10.5V7a4 4 0 0 1 8 0v3.5l1 1.5H3z" />
    <path d="M6.75 14h2.5" />
  </>,
  'NotificationIcon',
);
export const TaskIcon = icon(
  <>
    <circle cx="8" cy="8" r="2" />
    <path d="M8 2v1.5M8 12.5V14M2 8h1.5M12.5 8H14M3.75 3.75l1.06 1.06M11.19 11.19l1.06 1.06M3.75 12.25l1.06-1.06M11.19 4.81l1.06-1.06" />
  </>,
  'TaskIcon',
);
export const DecisionIcon = icon(
  <>
    <path d="M8 2v4M8 6 4 10v4M8 6l4 4v4" />
  </>,
  'DecisionIcon',
);
export const EndIcon = icon(
  <>
    <circle cx="8" cy="8" r="5.5" />
    <rect x="6" y="6" width="4" height="4" rx="0.75" />
  </>,
  'EndIcon',
);
export const StartIcon = icon(<path d="M6 4.5v7l5.5-3.5z" />, 'StartIcon');
export const CustomIcon = icon(
  <>
    <path d="M8 2.5 13.5 5.5v5L8 13.5 2.5 10.5v-5z" />
    <path d="m2.5 5.5 5.5 3 5.5-3M8 8.5v5" />
  </>,
  'CustomIcon',
);
export const GripIcon = icon(
  <g fill="currentColor" stroke="none">
    <circle cx="6" cy="4" r="1" />
    <circle cx="10" cy="4" r="1" />
    <circle cx="6" cy="8" r="1" />
    <circle cx="10" cy="8" r="1" />
    <circle cx="6" cy="12" r="1" />
    <circle cx="10" cy="12" r="1" />
  </g>,
  'GripIcon',
);
export const PlusIcon = icon(<path d="M8 3.5v9M3.5 8h9" />, 'PlusIcon');
export const MoreIcon = icon(
  <g fill="currentColor" stroke="none">
    <circle cx="3.5" cy="8" r="1.1" />
    <circle cx="8" cy="8" r="1.1" />
    <circle cx="12.5" cy="8" r="1.1" />
  </g>,
  'MoreIcon',
);
export const UndoIcon = icon(<path d="M5.5 3.5 2.5 6.5l3 3M2.5 6.5H10a3.5 3.5 0 0 1 0 7H7" />, 'UndoIcon');
export const RedoIcon = icon(<path d="m10.5 3.5 3 3-3 3M13.5 6.5H6a3.5 3.5 0 0 0 0 7h3" />, 'RedoIcon');
export const ZoomInIcon = icon(
  <>
    <circle cx="7" cy="7" r="4.5" />
    <path d="m13.5 13.5-3.3-3.3M5 7h4M7 5v4" />
  </>,
  'ZoomInIcon',
);
export const ZoomOutIcon = icon(
  <>
    <circle cx="7" cy="7" r="4.5" />
    <path d="m13.5 13.5-3.3-3.3M5 7h4" />
  </>,
  'ZoomOutIcon',
);
export const FitIcon = icon(
  <path d="M2.5 6V3.5a1 1 0 0 1 1-1H6M10 2.5h2.5a1 1 0 0 1 1 1V6M13.5 10v2.5a1 1 0 0 1-1 1H10M6 13.5H3.5a1 1 0 0 1-1-1V10" />,
  'FitIcon',
);
export const AlertIcon = icon(
  <>
    <path d="M7.13 2.5a1 1 0 0 1 1.74 0l5.4 9.5a1 1 0 0 1-.87 1.5H2.6a1 1 0 0 1-.87-1.5z" />
    <path d="M8 6.5v2.75M8 11.25v.01" />
  </>,
  'AlertIcon',
);
export const CheckIcon = icon(<path d="m3.5 8.5 3 3 6-7" />, 'CheckIcon');
export const CloseIcon = icon(<path d="m4 4 8 8M12 4l-8 8" />, 'CloseIcon');
export const CopyIcon = icon(
  <>
    <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
    <path d="M10.5 5.5v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2" />
  </>,
  'CopyIcon',
);
export const DownloadIcon = icon(<path d="M8 2.5v8M4.5 7 8 10.5 11.5 7M3 13.5h10" />, 'DownloadIcon');
export const UploadIcon = icon(<path d="M8 10.5v-8M4.5 6 8 2.5 11.5 6M3 13.5h10" />, 'UploadIcon');
export const LayersIcon = icon(
  <>
    <path d="M8 2.5 13.5 5.5 8 8.5 2.5 5.5z" />
    <path d="m2.5 8.5 5.5 3 5.5-3M2.5 11 8 14l5.5-3" />
  </>,
  'LayersIcon',
);
export const TrashIcon = icon(
  <path d="M3 4.5h10M6.5 4.5V3a.5.5 0 0 1 .5-.5h2a.5.5 0 0 1 .5.5v1.5M4.5 4.5l.6 8.1a1 1 0 0 0 1 .9h3.8a1 1 0 0 0 1-.9l.6-8.1" />,
  'TrashIcon',
);
export const ChevronDownIcon = icon(<path d="m4 6 4 4 4-4" />, 'ChevronDownIcon');
