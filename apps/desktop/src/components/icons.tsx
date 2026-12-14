import type { ReactNode } from 'react'

/** Decorative: the control an icon sits in has the name. */
function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className="size-4 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  )
}

export const SelectIcon = () => (
  <Icon>
    <path d="M4 2v10.5l2.7-2.6 1.7 4 1.8-.8-1.7-3.9h3.8z" />
  </Icon>
)

export const RectangleIcon = () => (
  <Icon>
    <rect x="2" y="3.5" width="12" height="9" rx="0.75" />
  </Icon>
)

export const EllipseIcon = () => (
  <Icon>
    <ellipse cx="8" cy="8" rx="6.25" ry="4.75" />
  </Icon>
)

export const ArrowIcon = () => (
  <Icon>
    <path d="M3 13 13 3M6.5 3H13v6.5" />
  </Icon>
)

export const FreehandIcon = () => (
  <Icon>
    <path d="M1.75 10.5c2-6 4.5-7.5 5.25-5.5s-2.5 6-.5 6.5S10 6 11.5 6.5s-.5 4 .75 4.5 2-1 2-1" />
  </Icon>
)

export const TextIcon = () => (
  <Icon>
    <path d="M3 5V3h10v2M8 3v10M6 13h4" />
  </Icon>
)

export const MarkerIcon = () => (
  <Icon>
    <circle cx="8" cy="8" r="6.25" />
    <path d="M6.75 6.25 8.5 5v6" />
  </Icon>
)

export const StrokeWidthIcon = () => (
  <Icon>
    <path d="M2 3.5h12" strokeWidth="1" />
    <path d="M2 7.25h12" strokeWidth="2" />
    <path d="M2 12h12" strokeWidth="3.25" />
  </Icon>
)

export const DeleteIcon = () => (
  <Icon>
    <path d="M2.5 4.25h11M6 4.25V2.5h4v1.75M4 4.25l.6 9.25h6.8l.6-9.25M6.75 6.75v4.25M9.25 6.75v4.25" />
  </Icon>
)

export const UndoIcon = () => (
  <Icon>
    <path d="M5.5 2.5 2.5 5.5l3 3M2.5 5.5h7a4 4 0 0 1 0 8H6" />
  </Icon>
)

export const RedoIcon = () => (
  <Icon>
    <path d="m10.5 2.5 3 3-3 3M13.5 5.5h-7a4 4 0 0 0 0 8H10" />
  </Icon>
)

export const CopyIcon = () => (
  <Icon>
    <rect x="5.5" y="5.5" width="8" height="8" rx="1.25" />
    <path d="M10.5 5.5V3.75c0-.7-.55-1.25-1.25-1.25h-5.5c-.7 0-1.25.55-1.25 1.25v5.5c0 .7.55 1.25 1.25 1.25H5.5" />
  </Icon>
)

export const CheckIcon = () => (
  <Icon>
    <path d="m3 8.5 3.25 3.25L13 5" />
  </Icon>
)

export const ExportIcon = () => (
  <Icon>
    <path d="M8 10V2M5 4.75 8 2l3 2.75M4.5 7H3v6.5h10V7h-1.5" />
  </Icon>
)

export const CloseIcon = () => (
  <Icon>
    <path d="m4 4 8 8M12 4l-8 8" />
  </Icon>
)

export const ImageIcon = () => (
  <Icon>
    <rect x="2" y="2.75" width="12" height="10.5" rx="1.25" />
    <circle cx="5.5" cy="6" r="1" />
    <path d="m2.5 11.5 3.25-3 2.25 2 2.75-3.25 3 3.25" />
  </Icon>
)

export const EyeIcon = () => (
  <Icon>
    <path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8s-2.4 4.5-6.5 4.5S1.5 8 1.5 8z" />
    <circle cx="8" cy="8" r="2" />
  </Icon>
)

export const EyeOffIcon = () => (
  <Icon>
    <path d="M6.2 3.8A6.6 6.6 0 0 1 8 3.5c4.1 0 6.5 4.5 6.5 4.5a11 11 0 0 1-1.7 2.2M4.2 4.9C2.4 6.1 1.5 8 1.5 8s2.4 4.5 6.5 4.5a6.4 6.4 0 0 0 3.4-1" />
    <path d="M6.6 6.6a2 2 0 0 0 2.8 2.8M2 2l12 12" />
  </Icon>
)
