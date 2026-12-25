// Search functionality with proper error handling and loading states
const SEARCH_TIMEOUT_MS = 10000;

const searchForm = getElement<HTMLFormElement>('#searchForm');
const searchInput = getElement<HTMLInputElement>('#searchInput');
const searchTypeSelect = getElement<HTMLSelectElement>('select[name="searchType"]');
const searchButton = getElement<HTMLButtonElement>('#searchButton');
const loadingState = getElement<HTMLElement>('#loadingState');
const resultsSection = getElement<HTMLElement>('#resultsSection');

// The request in flight, so a newer one can replace it
let currentRequest: AbortController | null = null;

// Event Listeners
searchForm.addEventListener('submit', handleSearch);
window.addEventListener('popstate', () => {
    syncFormWithUrl();
    void loadResults(window.location.href);
});

function getElement<T extends Element>(selector: string): T {
    const element = document.querySelector<T>(selector);
    if (!element) {
        throw new Error(`Missing element: ${selector}`);
    }
    return element;
}

function handleSearch(event: SubmitEvent): void {
    event.preventDefault();

    const searchTerm = searchInput.value.trim();
    if (!searchTerm) {
        showErrorMessage('Please enter a search term');
        return;
    }

    const searchUrl = new URL('/', window.location.origin);
    searchUrl.searchParams.set('query', searchTerm);
    searchUrl.searchParams.set('searchType', searchTypeSelect.value);

    // Results are swapped in place on the homepage; every other page redirects there
    if (window.location.pathname !== '/') {
        window.location.href = searchUrl.toString();
        return;
    }

    window.history.pushState({}, '', searchUrl);
    void loadResults(searchUrl.toString());
}

// Fetch a homepage URL and swap its results into the current page
async function loadResults(url: string): Promise<void> {
    currentRequest?.abort();
    const request = new AbortController();
    currentRequest = request;

    let timedOut = false;
    const timeoutId = setTimeout(() => {
        timedOut = true;
        request.abort();
    }, SEARCH_TIMEOUT_MS);

    setLoading(true);

    try {
        const response = await fetch(url, { signal: request.signal });
        if (!response.ok) {
            throw new Error(`Search failed with status: ${response.status}`);
        }

        const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
        const newResultsSection = doc.getElementById('resultsSection');
        if (!newResultsSection) {
            throw new Error('Could not find results section in response');
        }
        if (currentRequest === request) {
            resultsSection.innerHTML = newResultsSection.innerHTML;
        }
    } catch (error) {
        // A newer search replaced this one, so there is nothing to report
        if (currentRequest !== request) return;

        console.error('Search error:', error);
        showErrorMessage(timedOut
            ? 'Search timed out. Please try again.'
            : 'An error occurred while searching. Please try again.');
    } finally {
        clearTimeout(timeoutId);
        if (currentRequest === request) {
            currentRequest = null;
            setLoading(false);
        }
    }
}

// Match the form to the URL after browser back/forward navigation
function syncFormWithUrl(): void {
    const { searchParams } = new URL(window.location.href);
    searchInput.value = searchParams.get('query') ?? '';
    searchTypeSelect.value = searchParams.get('searchType') ?? 'movie';
}

function showErrorMessage(message: string): void {
    const errorDiv = document.createElement('div');
    errorDiv.className = 'fixed top-4 right-4 z-50 flex items-center bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded';
    errorDiv.setAttribute('role', 'alert');
    errorDiv.textContent = message;

    const closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.className = 'ml-4 text-xl leading-none text-red-500';
    closeButton.setAttribute('aria-label', 'Close');
    closeButton.textContent = '×';
    closeButton.addEventListener('click', () => errorDiv.remove());

    errorDiv.append(closeButton);
    document.body.append(errorDiv);
    setTimeout(() => errorDiv.remove(), 5000);
}

function setLoading(isLoading: boolean): void {
    loadingState.classList.toggle('hidden', !isLoading);
    resultsSection.classList.toggle('opacity-50', isLoading);
    searchButton.disabled = isLoading;
    searchButton.classList.toggle('opacity-75', isLoading);
}

export {};
