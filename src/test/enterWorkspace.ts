import { fireEvent, screen } from '@testing-library/react';

export const ENTRY_BALL = '打开页面切换器';
export const PICKER_DIALOG = '选择页面';

/**
 * Every launch starts on the entry screen: the ball over the Dusk background. Tests that
 * exercise the workspace open the 收藏夹页 the way a user does — activate the ball, then
 * the front card — so the same navigation code path is covered.
 */
export function enterWorkspace(pageLabel = '收藏夹页'): void {
  fireEvent.click(screen.getByRole('button', { name: ENTRY_BALL }));
  fireEvent.click(screen.getByRole('group', { name: pageLabel }));
}
