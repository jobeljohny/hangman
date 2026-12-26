import { env } from 'cloudflare:test';
import { beforeAll, describe, expect, it } from 'vitest';
import { clueOf } from '../src/game-logic';
import { call, createProfile, liveRun, missingKeys, readGuest, setupAuth, userSession, writeGuest, wrongKeysFor } from './helpers';

beforeAll(setupAuth);

type MovieRow = { year: number | null; genres: string | null };
const movieRow = (id: number) =>
  env.DB.prepare('SELECT year, genres FROM movies WHERE id = ?').bind(id).first<MovieRow>() as Promise<MovieRow>;

/** The view fields expected for a movie row. */
function expectedClue(row: MovieRow) {
  return {
    year: row.year ?? undefined,
    genres: row.genres ? row.genres.split(', ') : undefined,
  };
}

describe('clueOf', () => {
  it('splits genres, keeps at most two and omits unknown fields', () => {
    expect(clueOf({ year: 1999, genres: 'Action, Science Fiction' })).toEqual({ year: 1999, genres: ['Action', 'Science Fiction'] });
    expect(clueOf({ year: 2001, genres: 'Drama,Comedy , Horror' })).toEqual({ year: 2001, genres: ['Drama', 'Comedy'] });
    expect(clueOf({ year: null, genres: null })).toEqual({});
    expect(clueOf({ year: undefined, genres: '  ' })).toEqual({});
  });
});

describe('clue in the game view', () => {
  it('guest runs carry the clue of the current movie from round start, across rounds', async () => {
    const start = await call('POST', '/api/games/start');
    let state = await readGuest(start.body.stateToken);
    expect({ year: start.body.year, genres: start.body.genres }).toEqual(expectedClue(await movieRow(state.movieId)));

    // Win the round, then the next round shows the new movie's clue.
    let res: any = start;
    for (const key of missingKeys(state.title, state.guessedKeys)) {
      res = await call('POST', '/api/games/guess', { body: { key, stateToken: res.body.stateToken } });
    }
    expect(res.body.status).toBe('round_won');
    const next = await call('POST', '/api/games/next', { body: { stateToken: res.body.stateToken } });
    expect(next.status).toBe(200);
    state = await readGuest(next.body.stateToken);
    expect({ year: next.body.year, genres: next.body.genres }).toEqual(expectedClue(await movieRow(state.movieId)));
  });

  it('signed-in runs store the clue in the session row and return it', async () => {
    const token = await createProfile('u-clue', 'clueless');
    const start = await call('POST', '/api/games/start', { token });
    const run = await liveRun('u-clue');
    const row = await movieRow(run.movieId);
    expect(run.year).toBe(row.year);
    expect(run.genres).toBe(row.genres);
    expect({ year: start.body.year, genres: start.body.genres }).toEqual(expectedClue(row));

    const [first, ...rest] = wrongKeysFor(run.title, 6);
    const guess = await call('POST', '/api/games/guess', { token, body: { key: first, sessionId: start.body.sessionId } });
    expect({ year: guess.body.year, genres: guess.body.genres }).toEqual(expectedClue(row));

    // The finished round's mirror row carries the clue too.
    for (const key of rest) await call('POST', '/api/games/guess', { token, body: { key, sessionId: start.body.sessionId } });
    const session = await userSession('u-clue');
    expect(session).toMatchObject({ movie_id: run.movieId, movie_year: row.year, movie_genres: row.genres, status: 'lost' });
  });

  it('a movie without a clue returns no clue keys', async () => {
    const start = await call('POST', '/api/games/start');
    const state = await readGuest(start.body.stateToken);
    const frozen = await env.DB.prepare("SELECT id FROM movies WHERE title = 'frozen'").first<{ id: number }>();
    const token = await writeGuest({ ...state, movieId: frozen!.id, title: 'frozen', year: null, genres: null, guessedKeys: ['f'], revealedKey: 'f' });
    const res = await call('POST', '/api/games/guess', { body: { key: 'q', stateToken: token } });
    expect(res.status).toBe(200);
    expect(res.body).not.toHaveProperty('year');
    expect(res.body).not.toHaveProperty('genres');
  });

  it('a guest token minted before clues existed still plays', async () => {
    const start = await call('POST', '/api/games/start');
    const { year: _y, genres: _g, ...legacy } = await readGuest(start.body.stateToken);
    const res = await call('POST', '/api/games/guess', { body: { key: 'q', stateToken: await writeGuest(legacy) } });
    expect(res.status).toBe(200);
    expect(res.body).not.toHaveProperty('year');
    expect(res.body).not.toHaveProperty('genres');
  });
});
