import { sweep } from './sweep.js';

export function colByCol({ direction, ...options }) {
  if (direction !== 'right' && direction !== 'left') {
    throw new RangeError('direction must be right or left');
  }
  return sweep(options, { byColumn: true, reverse: direction === 'left' });
}
