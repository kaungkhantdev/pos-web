import { InitialsPipe } from './initials.pipe';

describe('InitialsPipe', () => {
  it.each([
    ['Somchai Kaewsri', 'SK'],
    ['Anna Maria Lee', 'AL'],
    ['admin', 'A'],
    ['  ', ''],
    [undefined, ''],
  ])('%s → %s', (name, initials) => expect(new InitialsPipe().transform(name)).toBe(initials));
});
