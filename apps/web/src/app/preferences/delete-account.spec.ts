import { TestBed } from '@angular/core/testing';
import Keycloak from 'keycloak-js';
import { me } from '../../testing/me';
import { RealApp, textOf } from '../../testing/real-app';

const DELETE = 'DELETE /api/me';
const BUTTON = 'Delete my account';

describe('Delete account', () => {
  let app: RealApp;

  async function open(roles: ('user' | 'admin')[] = ['user']) {
    app = await RealApp.open('/preferences', { roles });
    await app.answer('GET /api/me', me());
  }
  const field = () => app.find<HTMLInputElement>('#delete-word')!;
  const problem = () => textOf(app.find('#delete-word-error'));
  const signOut = () => TestBed.inject(Keycloak).logout;

  it('deletes after the word DELETE, then signs out', async () => {
    await open();
    await app.fill('#delete-word', ' DELETE ');
    await app.press(BUTTON);
    expect(signOut()).not.toHaveBeenCalled();
    const { request } = await app.answer(DELETE, null, 204);
    expect(request.body).toBeNull();
    expect(signOut()).toHaveBeenCalledTimes(1);
    // The login page is on its way. Until then nothing can be pressed again.
    await app.press(BUTTON);
    await app.expectNoCall();
  });

  it.each(['', 'delete', 'Delete', 'DELETE me', '{{word}}'])('refuses "%s"', async (word) => {
    await open();
    await app.fill('#delete-word', word);
    await app.press(BUTTON);
    expect(problem()).toBe('Type DELETE in capital letters to confirm.');
    expect(field().getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(field());
    await app.expectNoCall();
    await app.fill('#delete-word', 'DELETE');
    expect(problem()).toBe('');
  });

  it('sends one call for two quick presses', async () => {
    await open();
    await app.fill('#delete-word', 'DELETE');
    app.control(BUTTON).click();
    app.control(BUTTON).click();
    await app.settled();
    expect(field().readOnly).toBe(true);
    await app.answer(DELETE, null, 204);
    await app.expectNoCall();
  });

  it('says when it did not work, and can try again', async () => {
    await open();
    await app.fill('#delete-word', 'DELETE');
    await app.press(BUTTON);
    await app.fail(DELETE, 502, 'identity_provider_failed');
    expect(app.toasts).toEqual(['Something went wrong on our side. Try again in a moment.']);
    expect(signOut()).not.toHaveBeenCalled();
    expect(field().value).toBe('DELETE');
    expect(app.focused).toBe(BUTTON);
    await app.press(BUTTON);
    await app.answer(DELETE, null, 204);
    expect(signOut()).toHaveBeenCalledTimes(1);
  });

  it('signs out also when the user has left the page meanwhile', async () => {
    await open();
    await app.fill('#delete-word', 'DELETE');
    await app.press(BUTTON);
    await app.router.navigateByUrl('/nowhere');
    await app.settled();
    await app.answer(DELETE, null, 204);
    expect(signOut()).toHaveBeenCalledTimes(1);
  });

  it('is not there for an admin, whom the API refuses', async () => {
    await open(['user', 'admin']);
    expect(app.find('#name')).toBeTruthy();
    expect(app.find('#delete-word')).toBeNull();
  });
});
