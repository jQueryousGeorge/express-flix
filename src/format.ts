// TMDB dates are plain YYYY-MM-DD strings, so avoid shifting them into the local timezone
type TMDBDate = string | null | undefined;

export function formatYear(date: TMDBDate): string {
    return date ? date.slice(0, 4) : 'TBA';
}

export function formatDate(
    date: TMDBDate,
    options: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'long', day: 'numeric' }
): string {
    return date ? new Date(date).toLocaleDateString('en-US', { ...options, timeZone: 'UTC' }) : 'TBA';
}

// Age today, or age at death if a deathday is given
export function calculateAge(birthday: TMDBDate, deathday?: TMDBDate): number | null {
    if (!birthday) return null;
    const born = new Date(birthday);
    const end = deathday ? new Date(deathday) : new Date();
    const hadBirthday = end.getUTCMonth() > born.getUTCMonth() ||
        (end.getUTCMonth() === born.getUTCMonth() && end.getUTCDate() >= born.getUTCDate());
    return end.getUTCFullYear() - born.getUTCFullYear() - (hadBirthday ? 0 : 1);
}
