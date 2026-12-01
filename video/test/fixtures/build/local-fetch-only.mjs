// Loaded into the build under test (NODE_OPTIONS=--import, see build-report.test.mjs).
// fetch may reach the local stub server only, so a build that ignores PAXA_API_URL fails
// loudly instead of calling the real voice service.
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' ? input : input.url);
  if (url.hostname !== '127.0.0.1') throw new Error(`test guard: blocked a real network request to ${url.host}`);
  return realFetch(input, init);
};
