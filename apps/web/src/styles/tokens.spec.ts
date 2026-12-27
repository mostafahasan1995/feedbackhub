import prototype from '../../../../docs/design/prototype.html' with { loader: 'text' };
import theme from '../../../../deploy/keycloak/themes/feedbackhub/login/resources/css/feedbackhub.css' with {
  loader: 'text',
};
import tokens from './tokens.css' with { loader: 'text' };

const block = (text: string) => /^:root\{\n.*?^\}/ms.exec(text)?.[0];

describe('the tokens', () => {
  it.each([
    ['tokens.css', tokens],
    ["the theme of Keycloak's sign-in pages", theme],
  ])('%s holds the token block of the prototype, character by character', (_, copy) => {
    expect(block(prototype)).toContain('--shadow:');
    expect(block(copy)).toBe(block(prototype));
  });
});
