import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import Keycloak from 'keycloak-js';
import { firstValueFrom, NEVER } from 'rxjs';
import { fakeKeycloak } from '../../testing/fake-keycloak';
import { Messages } from '../messages/messages';
import { ApiError, showsItsOwnErrors } from './api-error';
import { errorInterceptor, messageFor } from './error-interceptor';

describe('errorInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let messages: Messages;
  let keycloak: ReturnType<typeof fakeKeycloak>;

  beforeEach(() => {
    keycloak = fakeKeycloak();
    TestBed.configureTestingModule({
      providers: [
        { provide: Keycloak, useValue: keycloak },
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    messages = TestBed.inject(Messages);
  });

  const shown = () => messages.list().map((message) => message.text);

  async function fail(status: number, body: object | string, options = {}): Promise<ApiError> {
    const result = firstValueFrom(http.get('/api/x', options)).catch((error: unknown) => error);
    backend.expectOne('/api/x').flush(body, { status, statusText: 'x' });
    const error = await result;
    expect(error).toBeInstanceOf(ApiError);
    return error as ApiError;
  }

  it.each([
    [400, 'errors.unknown'],
    // Still signed in: Keycloak was away when the token had to be renewed.
    [401, 'errors.server'],
    [403, 'errors.forbidden'],
    [404, 'errors.notFound'],
    [409, 'errors.conflict'],
    [429, 'errors.tooMany'],
    [500, 'errors.server'],
    [503, 'errors.server'],
  ])('turns status %i into the message %s', async (status, text) => {
    const error = await fail(status, { status, title: 't', detail: 'why', code: 'some_code' });
    expect(error).toMatchObject({ status, code: 'some_code', detail: 'why', fields: {} });
    expect(shown()).toEqual([text]);
  });

  it('says that the session has ended, also in a form, which shows its errors itself', async () => {
    keycloak.authenticated = false;
    const error = await fail(401, { status: 401, code: 'unauthorized' });
    expect(shown()).toEqual(['errors.signedOut']);
    expect(messageFor(error)).toBe('errors.signedOut');
  });

  it('does not wait for ever for an answer', () => {
    http.get('/api/x').subscribe({ error: () => undefined });
    const { request } = backend.expectOne('/api/x');
    expect(request.timeout).toBe(30_000);
  });

  describe('when the answer does not come in time', () => {
    const tooLate = () => new DOMException('signal timed out', 'TimeoutError') as unknown;

    it.each(['POST', 'PUT', 'PATCH', 'DELETE'])(
      'says after a %s that it may be saved already',
      async (method) => {
        const result = firstValueFrom(http.request(method, '/api/x')).catch((e: unknown) => e);
        backend.expectOne('/api/x').error(tooLate() as ProgressEvent);
        const error = (await result) as ApiError;
        expect(error.status).toBe(0);
        expect(shown()).toEqual(['errors.noAnswer']);
        // A form shows its errors itself, with the same text.
        expect(messageFor(error)).toBe('errors.noAnswer');
      },
    );

    it('says after a GET that there is no connection', async () => {
      const result = firstValueFrom(http.get('/api/x')).catch((e: unknown) => e);
      backend.expectOne('/api/x').error(tooLate() as ProgressEvent);
      await result;
      expect(shown()).toEqual(['errors.offline']);
    });
  });

  describe('the wait for a fresh token', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('ends too, and nothing was sent', () => {
      TestBed.resetTestingModule().configureTestingModule({
        providers: [
          { provide: Keycloak, useValue: keycloak },
          // The second one stands for the step that adds the token.
          provideHttpClient(withInterceptors([errorInterceptor, () => NEVER])),
          provideHttpClientTesting(),
        ],
      });
      messages = TestBed.inject(Messages);
      const failed = vi.fn();
      TestBed.inject(HttpClient).post('/api/x', {}).subscribe({ error: failed });
      vi.advanceTimersByTime(29_000);
      expect(failed).not.toHaveBeenCalled();
      vi.advanceTimersByTime(2_000);
      expect(failed).toHaveBeenCalledWith(expect.any(ApiError));
      expect(shown()).toEqual(['errors.offline']);
    });

    it('has a limit of its own: a call that was sent is not "no connection"', () => {
      const failed = vi.fn();
      http.post('/api/x', {}).subscribe({ error: failed });
      backend.expectOne('/api/x');
      vi.advanceTimersByTime(31_000);
      expect(failed).not.toHaveBeenCalled();
    });
  });

  it('gives the form its field errors and shows no message', async () => {
    const error = await fail(400, {
      status: 400,
      title: 'Bad Request',
      detail: 'Some fields are not valid.',
      code: 'validation_failed',
      errors: [
        { field: 'title', message: 'too short' },
        { field: 'title', message: 'second' },
        { field: 'description', message: 'missing' },
      ],
    });
    expect(error.fields).toEqual({ title: 'too short', description: 'missing' });
    expect(shown()).toEqual([]);
  });

  it('stays silent when the screen shows the error itself', async () => {
    const error = await fail(500, { code: 'x' }, { context: showsItsOwnErrors() });
    expect(error.status).toBe(500);
    expect(shown()).toEqual([]);
  });

  it('copes with an answer that is not problem+json', async () => {
    const error = await fail(502, '<html>Bad gateway</html>');
    expect(error).toMatchObject({ status: 502, code: '', detail: '', fields: {} });
    expect(shown()).toEqual(['errors.server']);
  });

  it('says that there is no connection', async () => {
    const result = firstValueFrom(http.get('/api/x')).catch((error: unknown) => error);
    backend.expectOne('/api/x').error(new ProgressEvent('error'));
    expect(await result).toMatchObject({ status: 0 });
    expect(shown()).toEqual(['errors.offline']);
  });

  it('lets an answer through', async () => {
    const result = firstValueFrom(http.get('/api/x'));
    backend.expectOne('/api/x').flush({ ok: true });
    expect(await result).toEqual({ ok: true });
    expect(shown()).toEqual([]);
  });
});
