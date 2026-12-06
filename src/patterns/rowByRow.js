import { sweep } from './sweep.js';

export function rowByRow({ direction, ...options }) {
  if (direction !== 'down' && direction !== 'up') {
    throw new RangeError('direction must be down or up');
  }
  return sweep(options, { byColumn: false, reverse: direction === 'up' });
}
