import axios from 'axios';

const TMDB_BASE_URL = 'https://api.themoviedb.org/3';

// The parts of TMDB's responses that this app uses

export interface MovieSummary {
    id: number;
    title: string;
    overview: string;
    poster_path: string | null;
    release_date?: string;
    vote_average: number;
}

export interface TVSummary {
    id: number;
    name: string;
    overview: string;
    poster_path: string | null;
    first_air_date?: string;
    vote_average: number;
}

export interface PersonSummary {
    id: number;
    name: string;
    profile_path: string | null;
    known_for_department?: string;
    known_for?: { title?: string; name?: string }[];
    popularity: number;
}

export interface Paged<T> {
    results: T[];
    page: number;
    total_pages: number;
}

export interface Credits {
    cast: { id: number; name: string; character: string; profile_path: string | null }[];
}

interface Named {
    id: number;
    name: string;
}

export interface MovieDetails extends MovieSummary {
    genres: Named[];
    runtime: number | null;
    status: string;
    budget: number;
}

export interface TVDetails extends TVSummary {
    genres: Named[];
    status: string;
    number_of_seasons: number;
    number_of_episodes: number;
    networks: Named[];
    created_by: Named[];
    seasons: (Named & { air_date: string | null; episode_count: number; poster_path: string | null })[];
}

export interface PersonDetails extends PersonSummary {
    biography: string;
    birthday: string | null;
    deathday: string | null;
    place_of_birth: string | null;
    homepage: string | null;
}

export interface FilmographyCredit {
    id: number;
    media_type: 'movie' | 'tv';
    title?: string;
    name?: string;
    character?: string;
    genre_ids: number[];
    vote_count: number;
    poster_path: string | null;
    release_date?: string;
    first_air_date?: string;
}

export interface PersonImages {
    profiles: { file_path: string }[];
}

// Fetch a TMDB endpoint; axios takes care of encoding the params
export async function fetchTMDB<T>(endpoint: string, params: Record<string, string | number> = {}): Promise<T> {
    const response = await axios.get<T>(`${TMDB_BASE_URL}${endpoint}`, {
        params: { api_key: process.env.TMDB_API_KEY, ...params },
        timeout: 10000
    });
    return response.data;
}

export function isNotFound(error: unknown): boolean {
    return axios.isAxiosError(error) && error.response?.status === 404;
}
