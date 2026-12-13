export type ImageAvailability = 'available' | 'unavailable' | 'error';

export function createAvailabilityProbe(fetcher: typeof fetch = fetch) {
  let cached: Promise<ImageAvailability> | undefined;
  return (): Promise<ImageAvailability> => {
    if (cached) return cached;
    const request: Promise<ImageAvailability> = fetcher('/api/ai/outfit-image')
      .then(async (response) => {
        if (!response.ok) return 'error';
        const body = await response.json();
        return body.enabled === true ? 'available' : body.enabled === false ? 'unavailable' : 'error';
      })
      .catch(() => 'error');
    cached = request;
    void request.then((result) => { if (result === 'error' && cached === request) cached = undefined; });
    return request;
  };
}
