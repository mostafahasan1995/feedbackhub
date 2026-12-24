import prototype from '../../../../docs/design/prototype.html' with { loader: 'text' };
import tokens from './tokens.css' with { loader: 'text' };

const block = (text: string) => /^:root\{\n.*?^\}/ms.exec(text)?.[0];

describe('tokens.css', () => {
  it("holds the prototype's token block, character by character", () => {
    expect(block(prototype)).toContain('--shadow:');
    expect(block(tokens)).toBe(block(prototype));
  });
});
