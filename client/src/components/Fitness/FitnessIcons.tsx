import React from 'react';
import Icon from '@ant-design/icons/lib/components/Icon';
import type { CustomIconComponentProps } from '@ant-design/icons/lib/components/Icon';

// ─── Dumbbell ─────────────────────────────────────────────────────────────────
const DumbbellSvg: React.FC = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" width="1em" height="1em">
    {/* Left weight plate */}
    <rect x="0.5" y="7.5" width="3.5" height="9" rx="1.5" />
    {/* Left collar */}
    <rect x="4" y="9.5" width="2.5" height="5" rx="0.75" />
    {/* Bar */}
    <rect x="6.5" y="11" width="11" height="2" />
    {/* Right collar */}
    <rect x="17.5" y="9.5" width="2.5" height="5" rx="0.75" />
    {/* Right weight plate */}
    <rect x="20" y="7.5" width="3.5" height="9" rx="1.5" />
  </svg>
);

export const DumbbellIcon: React.FC<Partial<CustomIconComponentProps>> = (props) => (
  <Icon component={DumbbellSvg} {...props} />
);

// ─── Weight Scale ─────────────────────────────────────────────────────────────
const WeightScaleSvg: React.FC = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" width="1em" height="1em">
    {/* Scale arc body (semicircle + rectangle base) */}
    <path
      fill="currentColor"
      d="M5 12a7 7 0 0 1 14 0v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8z"
    />
    {/* Display screen cutout using evenodd */}
    <rect x="7.5" y="13.5" width="9" height="4" rx="0.75" fill="white" opacity="0.85" />
    {/* Scale needle */}
    <line
      x1="12" y1="12"
      x2="9.5" y2="7"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
    {/* Center pivot dot */}
    <circle cx="12" cy="12" r="1.2" fill="currentColor" />
    {/* Tick marks on the arc */}
    <line x1="5.5" y1="11.5" x2="6.5" y2="10.5" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
    <line x1="18.5" y1="11.5" x2="17.5" y2="10.5" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
    <line x1="12" y1="5.1" x2="12" y2="6.1" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
  </svg>
);

export const WeightScaleIcon: React.FC<Partial<CustomIconComponentProps>> = (props) => (
  <Icon component={WeightScaleSvg} {...props} />
);

// ─── Walking Person in Circle ─────────────────────────────────────────────────
const WalkingInCircleSvg: React.FC = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" width="1em" height="1em">
    {/* Outer circle ring */}
    <path
      fill="currentColor"
      d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8z"
    />
    {/* Head */}
    <circle cx="12.8" cy="7.4" r="1.2" fill="currentColor" />
    {/* Body / torso */}
    <line x1="12.5" y1="8.6" x2="11.8" y2="12.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    {/* Left arm (forward) */}
    <line x1="12" y1="10" x2="9.5" y2="11.8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    {/* Right arm (back) */}
    <line x1="12.5" y1="9.8" x2="15" y2="8.8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    {/* Left leg (forward — longer stride) */}
    <line x1="11.8" y1="12.5" x2="10" y2="16.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    {/* Right leg (back — shorter trail) */}
    <line x1="11.8" y1="12.5" x2="14" y2="16" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

export const WalkingInCircleIcon: React.FC<Partial<CustomIconComponentProps>> = (props) => (
  <Icon component={WalkingInCircleSvg} {...props} />
);

// ─── Droplet (water) ──────────────────────────────────────────────────────────
const DropletSvg: React.FC = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" width="1em" height="1em">
    <path d="M12 2.5c-.4 0-.8.2-1 .5C8.2 6.6 5 10.4 5 14.2A7 7 0 0 0 12 21a7 7 0 0 0 7-6.8c0-3.8-3.2-7.6-6-11.2-.2-.3-.6-.5-1-.5Z" />
  </svg>
);

export const DropletIcon: React.FC<Partial<CustomIconComponentProps>> = (props) => (
  <Icon component={DropletSvg} {...props} />
);

// ─── Footprints (steps) ───────────────────────────────────────────────────────
const FootprintsSvg: React.FC = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" width="1em" height="1em">
    <ellipse cx="8" cy="8" rx="3" ry="5" />
    <rect x="5.5" y="14.5" width="5" height="5" rx="2.5" />
    <ellipse cx="16" cy="6" rx="3" ry="4.5" />
    <rect x="13.5" y="12" width="5" height="5" rx="2.5" />
  </svg>
);

export const FootprintsIcon: React.FC<Partial<CustomIconComponentProps>> = (props) => (
  <Icon component={FootprintsSvg} {...props} />
);
