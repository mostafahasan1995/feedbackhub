import { pageNumbers } from './pager';

describe('pageNumbers', () => {
  it.each([
    [1, 1, [1]],
    [2, 3, [1, 2, 3]],
    [4, 7, [1, 2, 3, 4, 5, 6, 7]],
    [1, 8, [1, 2, 0, 8]],
    [3, 8, [1, 2, 3, 4, 0, 8]],
    [5, 9, [1, 0, 4, 5, 6, 0, 9]],
    [99, 100, [1, 0, 98, 99, 100]],
  ])('page %i of %i', (page, last, expected) => {
    // 0 stands for a gap.
    expect(pageNumbers(page, last)).toEqual(expected);
  });
});
