/**
 * Handles navigation when the back button is clicked
 * Provides contextual navigation based on where the user came from
 * If user came from search results, it returns to those results
 * Otherwise, it performs standard browser back navigation
 * 
 * @param {string} searchQuery - The original search query if coming from search results
 * @param {string} searchType - The type of search it was: movie, tv or actor
 */
function handleBackNavigation(searchQuery, searchType) {
    // If we have a search query and we came from search results
    if (searchQuery && document.referrer.includes('/?query=')) {
        const params = new URLSearchParams({ query: searchQuery, searchType });
        window.location.href = `/?${params}`;
    }
    // If we came from another movie page or any other page
    else if (window.history.length > 1) {
        window.history.back();
    }
    // If the page was opened directly, there is nothing to go back to
    else {
        window.location.href = '/';
    }
}

document.querySelectorAll('[data-back-button]').forEach(button => {
    button.addEventListener('click', () => {
        handleBackNavigation(button.dataset.searchQuery, button.dataset.searchType);
    });
});
