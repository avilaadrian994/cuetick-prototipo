import { createContext, useContext } from 'react';
import type { Config } from '../data/types';
import type { Validity } from '../store/logic';

export interface CanvasCtxValue {
  cfg: Config;
  applied: Config;
  editing: boolean;
  relatedNodes: Set<string>;
  relatedKeys: Set<string>; // target keys touched by the selection
  hasSelection: boolean;
  /** while dragging a link: validity per target key */
  linkTargets: Map<string, Validity> | null;
  connectingFrom: string | null;
  /** while dragging an account: valid group ids */
  accountDrag: { accId: string; valid: Set<string>; over: string | null } | null;
  pendingNodes: Set<string>;
  conflictNodes: Set<string>;
  startAccountDrag: (accId: string, e: React.PointerEvent) => void;
}

export const CanvasCtx = createContext<CanvasCtxValue>(null as unknown as CanvasCtxValue);
export const useCanvas = () => useContext(CanvasCtx);
