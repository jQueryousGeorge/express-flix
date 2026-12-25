/**
 * @jest-environment node
 */

// Must come before the requires: Babel is off in jest.config.js, so this isn't hoisted
jest.mock('axios', () => ({ get: jest.fn() }));

const request = require('supertest');
const axios = require('axios');

const app = require('../../app');

const movie = { id: 1, title: 'Test Movie', release_date: '2024-01-01', overview: 'Test overview', vote_average: 7.5 };
const show = { id: 1396, name: 'Test Show', first_air_date: '2008-01-20', overview: 'Show overview', vote_average: 8.9 };
const person = { id: 7, name: 'Test Actor', popularity: 5, character: 'Hero' };

// Endpoint -> response data. Anything not listed answers 404, like TMDB does.
const responses = {
    '/trending/movie/week': { results: [movie] },
    '/movie/top_rated': { results: [{ ...movie, title: 'Top Movie' }] },
    '/movie/upcoming': { results: [movie] },
    '/movie/now_playing': { results: [movie] },
    '/search/movie': { results: [movie] },
    '/search/tv': { results: [show] },
    '/search/person': { results: [person] },
    '/movie/1': { ...movie, genres: [{ name: 'Drama' }], runtime: 120, status: 'Released' },
    '/movie/1/credits': { cast: [person] },
    '/movie/1/similar': { results: [] },
    '/tv/1396': {
        ...show,
        genres: [{ name: 'Drama' }],
        number_of_seasons: 5,
        number_of_episodes: 62,
        networks: [{ name: 'AMC' }],
        seasons: [{ name: 'Season 1', air_date: '2008-01-20', episode_count: 7 }]
    },
    '/tv/1396/credits': { cast: [person] },
    '/tv/1396/similar': { results: [{ ...show, id: 2, name: 'Similar Show' }] },
    '/person/7': { ...person, birthday: '1926-06-01', deathday: '1962-08-04' },
    '/person/7/combined_credits': {
        cast: [
            { ...movie, media_type: 'movie', popularity: 1 },
            { ...show, media_type: 'tv', popularity: 2 },
            { ...show, media_type: 'tv', popularity: 2 }
        ]
    },
    '/person/7/images': { profiles: [] }
};

function mockTMDB(url) {
    const data = responses[url.replace('https://api.themoviedb.org/3', '')];
    return data
        ? Promise.resolve({ data })
        : Promise.reject(Object.assign(new Error('Not found'), { response: { status: 404 } }));
}

beforeEach(() => {
    axios.get.mockReset().mockImplementation(mockTMDB);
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
        expect(axios.get).toHaveBeenCalledTimes(1);
    });

    test.each([
        ['movie', '/movie/1?from=a%20%26%20b'],
        ['tv', '/tv/1396?from=a%20%26%20b'],
        ['actor', '/actor/7?from=a%20%26%20b']
    ])('%s search links to the matching details page', async (searchType, link) => {
        const { text } = await request(app).get('/').query({ query: 'a & b', searchType }).expect(200);
        expect(text).toContain(`href="${link}"`);
        expect(axios.get.mock.calls[0][1].params.query).toBe('a & b');
    });

    test('shows an error when TMDB is unavailable', async () => {
        axios.get.mockRejectedValue(new Error('timeout'));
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

    test('actor filmography links by media type, without duplicates', async () => {
        const { text } = await request(app).get('/actor/7').expect(200);
        expect(text).toContain('href="/movie/1"');
        expect(text.match(/href="\/tv\/1396"/g)).toHaveLength(1);
        expect(text).toContain('aged 36');
    });

    test.each(['/movie/999', '/tv/999', '/actor/999', '/tv/abc', '/nope'])('%s is a 404', async url => {
        await request(app).get(url).expect(404);
    });

    test('a TMDB failure is not reported as "not found"', async () => {
        axios.get.mockRejectedValue(new Error('timeout'));
        const { text } = await request(app).get('/tv/1396').expect(502);
        expect(text).not.toContain('not found');
    });

    test('search text cannot inject script into the back button', async () => {
        const { text } = await request(app).get('/movie/1').query({ from: `');alert(1)//"><script>` }).expect(200);
        expect(text).not.toContain('onclick="handleBackNavigation');
        expect(text).not.toContain('"><script>');
    });
});
