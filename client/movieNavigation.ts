/**
 * Handles navigation when the back button is clicked
 * If the visitor came from another page of this site, returns there, which
 * keeps their search and page number
 * If they opened the page directly, falls back to the search or the homepage
 *
 * @param searchQuery - The original search query if coming from search results
 * @param searchType - The type of search it was: movie, tv or actor
 */
function handleBackNavigation(searchQuery: string, searchType: string): void {
    if (document.referrer.startsWith(`${window.location.origin}/`)) {
        window.history.back();
    } else if (searchQuery) {
        window.location.href = `/?${new URLSearchParams({ query: searchQuery, searchType })}`;
    } else {
        window.location.href = '/';
    }
}

document.querySelectorAll<HTMLButtonElement>('[data-back-button]').forEach(button => {
    button.addEventListener('click', () => {
        handleBackNavigation(button.dataset.searchQuery ?? '', button.dataset.searchType ?? 'movie');
    });
});

export {};
