// tests/integration/api.test.ts

import axios from 'axios';
import request from 'supertest';
import app from '../../src/app';

jest.mock('axios', () => ({
    __esModule: true,
    default: {
        get: jest.fn(),
        isAxiosError: (error: { isAxiosError?: boolean }) => Boolean(error?.isAxiosError)
    }
}));

const mockGet = jest.mocked(axios.get);

// The params sent with the first TMDB request
const requestParams = () => (mockGet.mock.calls[0][1] as { params: Record<string, unknown> }).params;

const movie = { id: 1, title: 'Test Movie', release_date: '2024-01-01', overview: 'Test overview', vote_average: 7.5 };
const show = { id: 1396, name: 'Test Show', first_air_date: '2008-01-20', overview: 'Show overview', vote_average: 8.9 };
const person = { id: 7, name: 'Test Actor', popularity: 5, character: 'Hero' };
const paged = (results: object[], page = 1, total_pages = 1) => ({ results, page, total_pages });

// Endpoint -> response data. Anything not listed answers 404, like TMDB does.
const responses: Record<string, object> = {
    '/trending/movie/week': paged([movie], 2, 9999),
    '/movie/top_rated': paged([{ ...movie, title: 'Top Movie' }]),
    '/movie/upcoming': paged([movie]),
    '/movie/now_playing': paged([movie]),
    '/search/movie': paged([movie], 1, 3),
    '/search/tv': paged([show]),
    '/search/person': paged([person]),
    '/movie/1': { ...movie, genres: [{ name: 'Drama' }], runtime: 120, status: 'Released' },
    '/movie/1/credits': { cast: [person] },
    '/movie/1/similar': paged([]),
    '/tv/1396': {
        ...show,
        genres: [{ name: 'Drama' }],
        number_of_seasons: 5,
        number_of_episodes: 62,
        networks: [{ name: 'AMC' }],
        seasons: [{ name: 'Season 1', air_date: '2008-01-20', episode_count: 7 }]
    },
    '/tv/1396/credits': { cast: [person] },
    '/tv/1396/similar': paged([{ ...show, id: 2, name: 'Similar Show' }]),
    '/person/7': { ...person, birthday: '1926-06-01', deathday: '1962-08-04' },
    '/person/7/combined_credits': {
        cast: [
            { ...movie, media_type: 'movie', genre_ids: [18], vote_count: 10 },
            { ...show, media_type: 'tv', genre_ids: [18], vote_count: 500 },
            { ...show, media_type: 'tv', genre_ids: [18], vote_count: 500 },
            { ...show, id: 5, name: 'Talk Show', media_type: 'tv', genre_ids: [10767], vote_count: 900 }
        ]
    },
    '/person/7/images': { profiles: [] }
};

async function mockTMDB(url: string) {
    const data = responses[url.replace('https://api.themoviedb.org/3', '')];
    if (!data) {
        throw Object.assign(new Error('Not found'), { isAxiosError: true, response: { status: 404 } });
    }
    return { data };
}

beforeEach(() => {
    mockGet.mockReset().mockImplementation(mockTMDB);
});

describe('Homepage and search', () => {
    test('homepage shows every section', async () => {
        const { text } = await request(app).get('/').expect(200).expect('Content-Type', /html/);
        ['Now Playing', 'Trending This Week', 'Coming Soon', 'Top Rated'].forEach(heading => {
            expect(text).toContain(heading);
        });
    });

    test('category page lists only that category', async () => {
        const { text } = await request(app).get('/?category=top_rated').expect(200);
        expect(text).toContain('Top Movie');
        expect(text).not.toContain('aria-label="Pagination"');
        expect(mockGet).toHaveBeenCalledTimes(1);
    });

    test.each([
        ['movie', '/movie/1?from=a%20%26%20b'],
        ['tv', '/tv/1396?from=a%20%26%20b'],
        ['actor', '/actor/7?from=a%20%26%20b']
    ])('%s search links to the matching details page', async (searchType, link) => {
        const { text } = await request(app).get('/').query({ query: 'a & b', searchType }).expect(200);
        expect(text).toContain(`href="${link}"`);
        expect(requestParams().query).toBe('a & b');
    });

    test('search results link to the next page only', async () => {
        const { text } = await request(app).get('/').query({ query: 'a & b' }).expect(200);
        expect(text).toContain('Page 1 of 3');
        expect(text).toContain('href="/?query=a+%26+b&amp;searchType=movie&amp;page=2"');
        expect(text).not.toContain('rel="prev"');
    });

    test('category pages request the page asked for, within TMDB\'s limit', async () => {
        const { text } = await request(app).get('/?category=trending&page=2').expect(200);
        expect(requestParams().page).toBe(2);
        expect(text).toContain('Page 2 of 500');
        expect(text).toContain('href="/?category=trending&amp;page=1"');
        expect(text).toContain('href="/?category=trending&amp;page=3"');
    });

    test.each(['abc', '-1', '1.5'])('page=%s falls back to the first page', async page => {
        await request(app).get('/').query({ category: 'trending', page }).expect(200);
        expect(requestParams().page).toBe(1);
    });

    test('shows an error when TMDB is unavailable', async () => {
        mockGet.mockRejectedValue(new Error('timeout'));
        const { text } = await request(app).get('/?query=test').expect(502);
        expect(text).toContain('role="alert"');
        expect(text).not.toContain('No results found');
    });
});

describe('Details pages', () => {
    test('movie page shows the right year and links to its cast', async () => {
        const { text } = await request(app).get('/movie/1').expect(200);
        expect(text).toContain('2024 • 120 min • Drama');
        expect(text).toContain('href="/actor/7"');
    });

    test('TV page shows show details, seasons and similar shows', async () => {
        const { text } = await request(app).get('/tv/1396').expect(200);
        ['Test Show', 'January 20, 2008', 'AMC', 'Season 1', 'href="/tv/2"'].forEach(content => {
            expect(text).toContain(content);
        });
    });

    test('actor filmography lists best-known titles once each, without talk shows', async () => {
        const { text } = await request(app).get('/actor/7').expect(200);
        expect(text).toContain('href="/movie/1"');
        expect(text.match(/href="\/tv\/1396"/g)).toHaveLength(1);
        expect(text.indexOf('href="/tv/1396"')).toBeLessThan(text.indexOf('href="/movie/1"'));
        expect(text).not.toContain('Talk Show');
        expect(text).toContain('aged 36');
    });

    test.each(['/movie/999', '/tv/999', '/actor/999', '/tv/abc', '/nope'])('%s is a 404', async url => {
        await request(app).get(url).expect(404);
    });

    test('a TMDB failure is not reported as "not found"', async () => {
        mockGet.mockRejectedValue(new Error('timeout'));
        const { text } = await request(app).get('/tv/1396').expect(502);
        expect(text).not.toContain('not found');
    });

    test('search text cannot inject script into the back button', async () => {
        const { text } = await request(app).get('/movie/1').query({ from: `');alert(1)//"><script>` }).expect(200);
        expect(text).not.toContain('onclick="handleBackNavigation');
        expect(text).not.toContain('"><script>');
    });
});
