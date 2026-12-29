import { createContext, useContext } from 'react';

/** True when rendered inside SlidingTabNavigator, which owns the horizontal pager gesture. */
export const TabPagerContext = createContext(false);

export function useInsideTabPager(): boolean {
  return useContext(TabPagerContext);
}
