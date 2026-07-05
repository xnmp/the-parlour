import { useSyncExternalStore } from 'react';
import { connection } from '../net/connection';
import type { StoreState } from '../net/reducer';

/** Subscribe a component to the whole store. */
export function useStore(): StoreState {
  return useSyncExternalStore(connection.subscribe, connection.getState);
}
