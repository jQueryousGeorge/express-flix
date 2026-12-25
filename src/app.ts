import path from 'node:path';
import express, { type Response } from 'express';
import expressLayouts from 'express-ejs-layouts';
import { calculateAge, formatDate, formatYear } from './format';
import {
    fetchTMDB,
    isNotFound,
    type Credits,
    type FilmographyCredit,
    type MovieDetails,
    type MovieSummary,
    type Paged,
    type PersonDetails,
    type PersonImages,
    type PersonSummary,
    type TVDetails,
    type TVSummary
} from './tmdb';

type SearchType = 'movie' | 'tv' | 'actor';

interface Pagination {
    page: number;
    totalPages: number;
    previousUrl: string | null;
    nextUrl: string | null;
}

interface IndexViewData {
    query: string;
    searchType: SearchType;
    heading: string;
    results: (MovieSummary | TVSummary | PersonSummary)[];
    pagination: Pagination | null;
    trending: MovieSummary[];
    topRated: MovieSummary[];
    upcoming: MovieSummary[];
    nowPlaying: MovieSummary[];
    error: string | null;
}

const ROOT = path.join(__dirname, '..');

// TMDB refuses pages above this, even when total_pages is higher
const MAX_PAGE = 500;

// TMDB genre IDs for TV talk shows and news
const GUEST_APPEARANCE_GENRES = [10767, 10763];

// Search types offered in the navbar, mapped to TMDB endpoints
const SEARCH_ENDPOINTS: Record<SearchType, string> = {
    movie: '/search/movie',
    tv: '/search/tv',
    actor: '/search/person'
};

// Movie lists shown on the homepage and on their own page via /?category=
const CATEGORIES = {
    now_playing: { heading: 'Now Playing', endpoint: '/movie/now_playing' },
    trending: { heading: 'Trending This Week', endpoint: '/trending/movie/week' },
    upcoming: { heading: 'Coming Soon', endpoint: '/movie/upcoming' },
    top_rated: { heading: 'Top Rated', endpoint: '/movie/top_rated' }
};

const app = express();

// Set EJS as the template engine
app.set('view engine', 'ejs');
app.set('views', path.join(ROOT, 'views'));

// Set up EJS layouts
app.use(expressLayouts);
app.set('layout', 'layout');

// Date helpers available in every template
app.locals.formatYear = formatYear;
app.locals.formatDate = formatDate;

// Static files
app.use(express.static(path.join(ROOT, 'public')));

// Route for the homepage, category lists and search functionality
app.get('/', async (req, res) => {
    const query = getStringParam(req.query.query);
    const requestedType = getStringParam(req.query.searchType);
    const searchType = isKeyOf(SEARCH_ENDPOINTS, requestedType) ? requestedType : 'movie';
    const category = getStringParam(req.query.category);
    const page = getPageParam(req.query.page);

    const viewData: IndexViewData = {
        query,
        searchType,
        heading: '',
        results: [],
        pagination: null,
        trending: [],
        topRated: [],
        upcoming: [],
        nowPlaying: [],
        error: null
    };

    try {
        if (query) {
            const data = await fetchTMDB<Paged<MovieSummary | TVSummary | PersonSummary>>(
                SEARCH_ENDPOINTS[searchType],
                { query, page }
            );
            viewData.heading = `Results for "${query}"`;
            viewData.results = data.results;
            viewData.pagination = getPagination(data, { query, searchType });
        } else if (isKeyOf(CATEGORIES, category)) {
            const data = await fetchTMDB<Paged<MovieSummary>>(CATEGORIES[category].endpoint, { page });
            viewData.heading = CATEGORIES[category].heading;
            viewData.results = data.results;
            viewData.pagination = getPagination(data, { category });
        } else {
            // Fetch all movie categories in parallel for better performance
            const [trending, topRated, upcoming, nowPlaying] = await Promise.all([
                fetchTMDB<Paged<MovieSummary>>(CATEGORIES.trending.endpoint),
                fetchTMDB<Paged<MovieSummary>>(CATEGORIES.top_rated.endpoint),
                fetchTMDB<Paged<MovieSummary>>(CATEGORIES.upcoming.endpoint),
                fetchTMDB<Paged<MovieSummary>>(CATEGORIES.now_playing.endpoint)
            ]);

            viewData.trending = trending.results.slice(0, 6);
            viewData.topRated = topRated.results.slice(0, 6);
            viewData.upcoming = upcoming.results.slice(0, 6);
            viewData.nowPlaying = nowPlaying.results.slice(0, 3);
        }

        res.render('index', viewData);
    } catch (error) {
        logError('Error fetching data', error);
        res.status(502).render('index', {
            ...viewData,
            error: process.env.TMDB_API_KEY
                ? "We couldn't load data from TMDB. Please try again in a moment."
                : 'No TMDB API key is set. Add TMDB_API_KEY to your .env file and restart the server.'
        });
    }
});

// Only numeric IDs are valid on the detail routes
app.param('id', (_req, res, next, id: string) => {
    if (/^\d+$/.test(id)) {
        return next();
    }
    renderNotFound(res);
});

// Route for movie details
app.get('/movie/:id', async (req, res) => {
    const { id } = req.params;

    try {
        const [details, credits, similar] = await Promise.all([
            fetchTMDB<MovieDetails>(`/movie/${id}`),
            fetchTMDB<Credits>(`/movie/${id}/credits`),
            fetchTMDB<Paged<MovieSummary>>(`/movie/${id}/similar`)
        ]);

        res.render('movie-details', {
            movie: { ...details, credits, similar: similar.results.slice(0, 4) },
            searchQuery: getStringParam(req.query.from),
            title: `${details.title} - Movie Details`
        });
    } catch (error) {
        renderDetailsError(res, error, 'Movie');
    }
});

// Route for TV show details
app.get('/tv/:id', async (req, res) => {
    const { id } = req.params;

    try {
        const [details, credits, similar] = await Promise.all([
            fetchTMDB<TVDetails>(`/tv/${id}`),
            fetchTMDB<Credits>(`/tv/${id}/credits`),
            fetchTMDB<Paged<TVSummary>>(`/tv/${id}/similar`)
        ]);

        res.render('tv-details', {
            show: { ...details, credits, similar: similar.results.slice(0, 4) },
            searchQuery: getStringParam(req.query.from),
            title: `${details.name} - TV Show Details`
        });
    } catch (error) {
        renderDetailsError(res, error, 'TV show');
    }
});

// Route for actor details
app.get('/actor/:id', async (req, res) => {
    const { id } = req.params;

    try {
        const [details, credits, images] = await Promise.all([
            fetchTMDB<PersonDetails>(`/person/${id}`),
            fetchTMDB<{ cast: FilmographyCredit[] }>(`/person/${id}/combined_credits`),
            fetchTMDB<PersonImages>(`/person/${id}/images`)
        ]);

        res.render('actor-details', {
            actor: {
                ...details,
                credits: { cast: prepareFilmography(credits.cast) },
                images,
                age: calculateAge(details.birthday, details.deathday)
            },
            searchQuery: getStringParam(req.query.from),
            title: `${details.name} - Actor Details`
        });
    } catch (error) {
        renderDetailsError(res, error, 'Actor');
    }
});

// Anything else is a 404
app.use((_req, res) => renderNotFound(res));

// Log only the message: the full axios error contains the API key
function logError(context: string, error: unknown): void {
    console.error(`${context}: ${error instanceof Error ? error.message : 'Unknown error'}`);
}

function renderNotFound(res: Response, message = 'Page not found'): void {
    res.status(404).render('error', { message, title: 'Not Found' });
}

// Show "not found" only when TMDB says so, not when the request itself failed
function renderDetailsError(res: Response, error: unknown, label: string): void {
    logError(`Error fetching ${label} details`, error);

    if (isNotFound(error)) {
        return renderNotFound(res, `${label} not found`);
    }
    res.status(502).render('error', {
        message: "We couldn't load data from TMDB. Please try again in a moment.",
        title: 'Error'
    });
}

function isKeyOf<T extends object>(object: T, key: string): key is Extract<keyof T, string> {
    return Object.hasOwn(object, key);
}

// Query params can arrive as arrays or objects; only accept plain strings
function getStringParam(value: unknown): string {
    return typeof value === 'string' ? value.trim() : '';
}

function getPageParam(value: unknown): number {
    const page = Number(getStringParam(value));
    return Number.isInteger(page) && page >= 1 ? Math.min(page, MAX_PAGE) : 1;
}

// Previous/next links that keep the current search or category
function getPagination(data: Paged<unknown>, params: Record<string, string>): Pagination | null {
    const { page } = data;
    const totalPages = Math.min(data.total_pages, MAX_PAGE);
    if (totalPages <= 1) return null;

    const urlFor = (target: number) => `/?${new URLSearchParams({ ...params, page: String(target) })}`;
    return {
        page,
        totalPages,
        previousUrl: page > 1 ? urlFor(page - 1) : null,
        nextUrl: page < totalPages ? urlFor(page + 1) : null
    };
}

// Best-known titles first, listing each once even if the actor had several roles in it.
// Talk show and news appearances are left out: there are hundreds and they bury the acting work.
function prepareFilmography(cast: FilmographyCredit[]): FilmographyCredit[] {
    const seen = new Set<string>();
    return cast
        .filter(credit => !credit.genre_ids.some(genre => GUEST_APPEARANCE_GENRES.includes(genre)))
        .sort((a, b) => b.vote_count - a.vote_count)
        .filter(({ media_type, id }) => {
            const key = `${media_type}-${id}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
}

export default app;
