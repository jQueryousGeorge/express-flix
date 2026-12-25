const express = require('express');
const axios = require('axios');
const path = require('path');
const expressLayouts = require('express-ejs-layouts');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;
const TMDB_BASE_URL = 'https://api.themoviedb.org/3';

// Search types offered in the navbar, mapped to TMDB endpoints
const SEARCH_ENDPOINTS = {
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

// Set EJS as the template engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Set up EJS layouts
app.use(expressLayouts);
app.set('layout', 'layout');

// Date helpers available in every template
app.locals.formatYear = formatYear;
app.locals.formatDate = formatDate;

// Static files
app.use(express.static(path.join(__dirname, 'public')));

// Route for the homepage, category lists and search functionality
app.get('/', async (req, res) => {
    const query = getStringParam(req.query.query);
    const searchType = Object.hasOwn(SEARCH_ENDPOINTS, req.query.searchType) ? req.query.searchType : 'movie';
    const category = Object.hasOwn(CATEGORIES, req.query.category) ? CATEGORIES[req.query.category] : null;

    const viewData = {
        query,
        searchType,
        heading: '',
        results: [],
        trending: [],
        topRated: [],
        upcoming: [],
        nowPlaying: [],
        error: null
    };

    try {
        if (query) {
            const data = await fetchTMDB(SEARCH_ENDPOINTS[searchType], { query });
            viewData.heading = `Results for "${query}"`;
            viewData.results = data.results || [];
        } else if (category) {
            const data = await fetchTMDB(category.endpoint);
            viewData.heading = category.heading;
            viewData.results = data.results || [];
        } else {
            // Fetch all movie categories in parallel for better performance
            const [trending, topRated, upcoming, nowPlaying] = await Promise.all([
                fetchTMDB(CATEGORIES.trending.endpoint),
                fetchTMDB(CATEGORIES.top_rated.endpoint),
                fetchTMDB(CATEGORIES.upcoming.endpoint),
                fetchTMDB(CATEGORIES.now_playing.endpoint)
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
app.param('id', (req, res, next, id) => {
    if (/^\d+$/.test(id)) {
        return next();
    }
    res.status(404).render('error', { message: 'Page not found', title: 'Not Found' });
});

// Route for movie details
app.get('/movie/:id', async (req, res) => {
    const { id } = req.params;

    try {
        const [details, credits, similar] = await Promise.all([
            fetchTMDB(`/movie/${id}`),
            fetchTMDB(`/movie/${id}/credits`),
            fetchTMDB(`/movie/${id}/similar`)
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
            fetchTMDB(`/tv/${id}`),
            fetchTMDB(`/tv/${id}/credits`),
            fetchTMDB(`/tv/${id}/similar`)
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
            fetchTMDB(`/person/${id}`),
            fetchTMDB(`/person/${id}/combined_credits`),
            fetchTMDB(`/person/${id}/images`)
        ]);

        res.render('actor-details', {
            actor: {
                ...details,
                credits: { ...credits, cast: prepareFilmography(credits.cast) },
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
app.use((req, res) => {
    res.status(404).render('error', { message: 'Page not found', title: 'Not Found' });
});

// Fetch a TMDB endpoint; axios takes care of encoding the params
async function fetchTMDB(endpoint, params = {}) {
    const response = await axios.get(`${TMDB_BASE_URL}${endpoint}`, {
        params: { api_key: process.env.TMDB_API_KEY, ...params },
        timeout: 10000
    });
    return response.data;
}

// Log only the message: the full axios error contains the API key
function logError(context, error) {
    console.error(`${context}: ${error.message}`);
}

// Show "not found" only when TMDB says so, not when the request itself failed
function renderDetailsError(res, error, label) {
    logError(`Error fetching ${label} details`, error);
    const notFound = error.response?.status === 404;

    res.status(notFound ? 404 : 502).render('error', {
        message: notFound ? `${label} not found` : "We couldn't load data from TMDB. Please try again in a moment.",
        title: notFound ? 'Not Found' : 'Error'
    });
}

// Query params can arrive as arrays or objects; only accept plain strings
function getStringParam(value) {
    return typeof value === 'string' ? value.trim() : '';
}

// Most popular first, listing each title once even if the actor had several roles in it
function prepareFilmography(cast = []) {
    const seen = new Set();
    return [...cast]
        .sort((a, b) => b.popularity - a.popularity)
        .filter(({ media_type, id }) => {
            const key = `${media_type}-${id}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
}

// TMDB dates are plain YYYY-MM-DD strings, so avoid shifting them into the local timezone
function formatYear(date) {
    return date ? date.slice(0, 4) : 'TBA';
}

function formatDate(date, options = { year: 'numeric', month: 'long', day: 'numeric' }) {
    return date ? new Date(date).toLocaleDateString('en-US', { ...options, timeZone: 'UTC' }) : 'TBA';
}

// Age today, or age at death if a deathday is given
function calculateAge(birthday, deathday) {
    if (!birthday) return null;
    const born = new Date(birthday);
    const end = deathday ? new Date(deathday) : new Date();
    const hadBirthday = end.getUTCMonth() > born.getUTCMonth() ||
        (end.getUTCMonth() === born.getUTCMonth() && end.getUTCDate() >= born.getUTCDate());
    return end.getUTCFullYear() - born.getUTCFullYear() - (hadBirthday ? 0 : 1);
}

// Start the server only when run directly, so tests can import the app
if (require.main === module) {
    if (!process.env.TMDB_API_KEY) {
        console.warn('TMDB_API_KEY is not set. Add it to a .env file (see README.md).');
    }
    app.listen(PORT, () => {
        console.log(`Server is running on http://localhost:${PORT}`);
    });
}

module.exports = app;
