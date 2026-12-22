import React from 'react';
import { cn } from '../lib/utils';

/** Small tricolour mark shared by the public and signed-in navigation. */
export const BrandMark: React.FC<{ className?: string }> = ({ className }) => (
  <span
    aria-hidden
    className={cn('relative grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-white ring-1 ring-rule', className)}
  >
    <span className="absolute left-[7px] top-[8px] h-[3px] w-5 -rotate-[22deg] rounded-full bg-[#ef8a24]" />
    <span className="absolute left-[7px] top-[14px] h-[3px] w-5 rounded-full bg-white ring-1 ring-rule/50" />
    <span className="absolute left-[7px] top-[20px] h-[3px] w-5 rotate-[22deg] rounded-full bg-[#16834d]" />
  </span>
);
