import { convertToParamMap } from '@angular/router';
import { bootstrapData } from '../../testing/bootstrap-data';
import { readView, toAddress, toApiQuery } from './view';

const plain = bootstrapData().settings;
const own = bootstrapData({
  'list.sort': 'top',
  'list.status': 's1',
  'list.category': 'c1',
}).settings;
const read = (address: Record<string, string>, settings = plain) =>
  readView(convertToParamMap(address), settings);

describe('the view of the board', () => {
  it('is the global default for an empty address', () => {
    expect(toApiQuery(read({}))).toEqual({ sort: 'new', page: '1' });
  });

  it('takes the defaults of the user for what the address leaves out', () => {
    expect(toApiQuery(read({}, own))).toEqual({
      sort: 'top',
      status: 's1',
      category: 'c1',
      page: '1',
    });
    expect(toApiQuery(read({ sort: 'new', status: 's2' }, own))).toEqual({
      sort: 'new',
      status: 's2',
      category: 'c1',
      page: '1',
    });
  });

  it('can switch off a default filter', () => {
    const view = read({ status: 'any', category: 'any' }, own);
    expect(toApiQuery(view)).toEqual({ sort: 'top', page: '1' });
    expect(toAddress(view, own)).toEqual({ status: 'any', category: 'any' });
  });

  it('gives values written by hand to the API as they are', () => {
    expect(toApiQuery(read({ pageSize: '1000', sort: 'x', mine: 'maybe', page: '-1' }))).toEqual({
      pageSize: '1000',
      sort: 'x',
      mine: 'maybe',
      page: '-1',
    });
  });

  it.each([
    [{}, plain],
    [{ mine: 'true', status: 's2', category: 'c2', q: 'dark ', sort: 'top', page: '2' }, plain],
    [{ pageSize: '25' }, plain],
    [{}, own],
    [{ sort: 'new', status: 'any', category: 'c2', page: '3' }, own],
  ])('comes back to the same address %o', (address, settings) => {
    expect(toAddress(read(address, settings), settings)).toEqual(address);
  });

  it('leaves the defaults out of the address', () => {
    expect(toAddress(read({ sort: 'new', page: '1', status: 'any' }), plain)).toEqual({});
  });
});
